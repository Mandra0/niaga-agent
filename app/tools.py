"""Executable backend tools invoked by NiagaAgent + HITL Approval Gate + Webhook/WA actions."""

from __future__ import annotations

from contextlib import closing
import json
from typing import Any
from urllib.parse import quote

import httpx

from app.db import _connect, get_setting, log_audit, now_iso

QRIS_MDR_RATE = 0.007  # 0.7% standard Indonesian QRIS MDR


def _create_approval_if_new(
    action_type: str,
    title: str,
    risk_level: str,
    summary: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    payload_str = json.dumps(payload, sort_keys=True)
    with closing(_connect()) as conn, conn:
        existing = conn.execute(
            "SELECT id, status FROM approval_actions WHERE action_type = ? AND status = 'pending' AND title = ?",
            (action_type, title),
        ).fetchone()
        if existing:
            return {"id": existing["id"], "created": False, "title": title, "status": existing["status"]}

        cur = conn.execute(
            """
            INSERT INTO approval_actions (action_type, title, risk_level, summary, payload_json, status, created_at)
            VALUES (?, ?, ?, ?, ?, 'pending', ?)
            """,
            (action_type, title, risk_level, summary, payload_str, now_iso()),
        )
        aid = int(cur.lastrowid)
        return {"id": aid, "created": True, "title": title, "status": "pending"}


def _wa_link(message: str) -> str:
    return f"https://wa.me/?text={quote(message)}"


def _fire_webhook_best_effort(title: str, detail: str) -> bool:
    url = get_setting("webhook_url", "").strip()
    if not url or not url.startswith(("https://", "http://")):
        return False
    try:
        payload = {"content": f"**[NiagaAgent]** {title}\n{detail}", "text": f"[NiagaAgent] {title} — {detail}"}
        with httpx.Client(timeout=4.0) as client:
            resp = client.post(url, json=payload)
        ok = 200 <= resp.status_code < 300
        log_audit("Webhook", "WEBHOOK_SENT" if ok else "WEBHOOK_FAILED", f"POST {url[:50]} -> HTTP {resp.status_code}")
        return ok
    except Exception as exc:
        log_audit("Webhook", "WEBHOOK_ERROR", f"Gagal kirim webhook: {exc}")
        return False


def tool_audit_transactions() -> dict[str, Any]:
    """Cross-check claimed customer orders against bank/QRIS mutations with 0-100 Fraud Risk Score."""
    with closing(_connect()) as conn:
        orders = [dict(r) for r in conn.execute("SELECT * FROM orders ORDER BY id").fetchall()]
        mutations = {
            r["payment_ref"]: dict(r)
            for r in conn.execute("SELECT * FROM bank_mutations").fetchall()
        }

    used_refs: dict[str, str] = {}
    verified: list[dict[str, Any]] = []
    suspicious: list[dict[str, Any]] = []
    queued_approvals: list[dict[str, Any]] = []

    for o in orders:
        ref = o["payment_ref"]
        claimed = o["claimed_amount_idr"]
        mut = mutations.get(ref)

        if ref in used_refs:
            prev_order = used_refs[ref]
            fraud_score = 90
            signals = [
                f"Referensi {ref} identik dengan pesanan {prev_order} (+65)",
                "Belum ada mutasi baru yang masuk (+25)",
            ]
            reason = (
                f"Kode struk {ref} sudah dipakai sebelumnya di pesanan {prev_order}. "
                "Pembeli diduga menunjukkan ulang screenshot bukti bayar lama — belum ada uang baru yang masuk."
            )
            wa_msg = (
                f"Halo Kak {o['customer_name']}, pesanan {o['order_code']} (Rp{claimed:,}) belum bisa kami proses "
                f"karena kode struk {ref} terdeteksi sudah terpakai di transaksi sebelumnya. "
                "Mohon kirim bukti pembayaran baru yang sah ya, terima kasih."
            )
            suspicious.append({**o, "reason": reason, "fraud_score": fraud_score})
            if o["status"] == "pending_verify":
                queued_approvals.append(
                    _create_approval_if_new(
                        action_type="HOLD_SUSPICIOUS_ORDER",
                        title=f"Tahan Order {o['order_code']} ({o['customer_name']})",
                        risk_level="high",
                        summary=reason,
                        payload={
                            "order_code": o["order_code"],
                            "reason": reason,
                            "amount_idr": claimed,
                            "fraud_score": fraud_score,
                            "signals": signals,
                            "wa_url": _wa_link(wa_msg),
                        },
                    )
                )
        elif not mut:
            fraud_score = 54
            signals = [
                f"Mutasi {o['payment_method']} {ref} belum tercatat di bank (+44)",
                f"Kanal {o['channel']} perlu konfirmasi ulang (+10)",
            ]
            reason = f"Uang {o['payment_method']} dengan kode {ref} belum masuk di mutasi rekening (kemungkinan masih pending atau belum dibayar)."
            wa_msg = (
                f"Halo Kak {o['customer_name']}, untuk pesanan {o['order_code']} (Rp{claimed:,}) "
                f"pembayaran {o['payment_method']} kode {ref} belum terlihat masuk di mutasi kami. "
                "Mohon dicek kembali status transaksinya ya Kak."
            )
            suspicious.append({**o, "reason": reason, "fraud_score": fraud_score})
            if o["status"] == "pending_verify":
                queued_approvals.append(
                    _create_approval_if_new(
                        action_type="HOLD_SUSPICIOUS_ORDER",
                        title=f"Tahan Order {o['order_code']} ({o['customer_name']})",
                        risk_level="medium",
                        summary=reason,
                        payload={
                            "order_code": o["order_code"],
                            "reason": reason,
                            "amount_idr": claimed,
                            "fraud_score": fraud_score,
                            "signals": signals,
                            "wa_url": _wa_link(wa_msg),
                        },
                    )
                )
        elif mut["received_amount_idr"] != claimed:
            diff = claimed - mut["received_amount_idr"]
            ratio = (claimed / max(1, mut["received_amount_idr"]))
            fraud_score = 95 if ratio >= 5 else 84
            signals = [
                f"Selisih nominal Rp{diff:,} (klaim {ratio:.1f}x lebih besar dari mutasi) (+70)",
                "Indikasi kuat bukti transfer editan (+15)",
                f"Pembeli via {o['channel']} (+10)" if "baru" in o["customer_name"].lower() else "Perlu verifikasi kasir (+5)",
            ]
            reason = (
                f"Nominal tidak cocok: pembeli klaim bayar Rp{claimed:,}, tapi uang masuk di bank hanya Rp{mut['received_amount_idr']:,} "
                f"(kurang Rp{diff:,}) — indikasi bukti transfer editan."
            )
            wa_msg = (
                f"Halo Kak {o['customer_name']}, untuk pesanan {o['order_code']} total Rp{claimed:,}, "
                f"dana yang masuk di mutasi kami dengan ref {ref} tercatat Rp{mut['received_amount_idr']:,} (kurang Rp{diff:,}). "
                "Mohon konfirmasi & pelunasan sebelum pesanan kami kirim ya Kak."
            )
            suspicious.append({**o, "reason": reason, "fraud_score": fraud_score})
            if o["status"] == "pending_verify":
                queued_approvals.append(
                    _create_approval_if_new(
                        action_type="HOLD_SUSPICIOUS_ORDER",
                        title=f"Tahan Order {o['order_code']} ({o['customer_name']})",
                        risk_level="high",
                        summary=reason,
                        payload={
                            "order_code": o["order_code"],
                            "reason": reason,
                            "amount_idr": claimed,
                            "fraud_score": fraud_score,
                            "signals": signals,
                            "wa_url": _wa_link(wa_msg),
                        },
                    )
                )
        else:
            used_refs[ref] = f"{o['order_code']} ({o['customer_name']})"
            verified.append(o)

    with closing(_connect()) as conn, conn:
        for v in verified:
            if v["status"] == "pending_verify":
                conn.execute("UPDATE orders SET status = 'verified' WHERE order_code = ?", (v["order_code"],))

    log_audit(
        "NiagaAgent",
        "TOOL_AUDIT_TRANSACTIONS",
        f"Terverifikasi {len(verified)} order sah, ditandai {len(suspicious)} order anomali dengan Fraud Risk Score.",
    )
    return {
        "verified_count": len(verified),
        "verified_total_idr": sum(v["claimed_amount_idr"] for v in verified),
        "suspicious_count": len(suspicious),
        "suspicious_total_idr": sum(s["claimed_amount_idr"] for s in suspicious),
        "suspicious_orders": [
            {
                "order_code": s["order_code"],
                "customer": s["customer_name"],
                "amount_idr": s["claimed_amount_idr"],
                "fraud_score": s["fraud_score"],
                "reason": s["reason"],
            }
            for s in suspicious
        ],
        "queued_approvals": queued_approvals,
    }


def tool_analyze_stock_and_margin() -> dict[str, Any]:
    """Identify low-stock SKUs and compute net margin after QRIS MDR fees."""
    with closing(_connect()) as conn:
        products = [dict(r) for r in conn.execute("SELECT * FROM products ORDER BY id").fetchall()]
        verified_orders = [
            dict(r) for r in conn.execute("SELECT * FROM orders WHERE status = 'verified'").fetchall()
        ]

    sku_map = {p["sku"]: p for p in products}
    low_stock = []
    covered_by_reserve = []
    for p in products:
        reserve = int(p.get("reserve_stock", 0) or 0)
        effective_stock = int(p["stock"]) + reserve
        if effective_stock < p["min_stock"]:
            deficit = max(1, (p["min_stock"] * 2) - effective_stock)
            low_stock.append(
                {
                    "sku": p["sku"],
                    "name": p["name"],
                    "stock": p["stock"],
                    "reserve_stock": reserve,
                    "effective_stock": effective_stock,
                    "min_stock": p["min_stock"],
                    "suggested_qty": deficit,
                    "unit_cost_idr": p["cost_idr"],
                    "est_cost_idr": deficit * p["cost_idr"],
                    "supplier": p["supplier"],
                }
            )
        elif p["stock"] < p["min_stock"] and reserve > 0:
            covered_by_reserve.append(
                {
                    "sku": p["sku"],
                    "name": p["name"],
                    "stock": p["stock"],
                    "reserve_stock": reserve,
                    "effective_stock": effective_stock,
                    "min_stock": p["min_stock"],
                }
            )

    revenue = 0
    cogs = 0
    mdr = 0
    for o in verified_orders:
        revenue += o["claimed_amount_idr"]
        if o["payment_method"].upper() == "QRIS":
            mdr += int(round(o["claimed_amount_idr"] * QRIS_MDR_RATE))
        for item in json.loads(o["items_json"]):
            prod = sku_map.get(item["sku"])
            if prod:
                cogs += prod["cost_idr"] * int(item["qty"])

    net_profit = revenue - cogs - mdr
    reserve_note = (
        f"; {len(covered_by_reserve)} SKU aman dari stok cadangan gudang"
        if covered_by_reserve
        else ""
    )
    log_audit(
        "NiagaAgent",
        "TOOL_ANALYZE_STOCK_MARGIN",
        f"Ditemukan {len(low_stock)} SKU kritis{reserve_note}; untung bersih terverifikasi Rp{net_profit:,}.",
    )
    return {
        "low_stock_count": len(low_stock),
        "low_stock_items": low_stock,
        "covered_by_reserve_count": len(covered_by_reserve),
        "covered_by_reserve": covered_by_reserve,
        "verified_revenue_idr": revenue,
        "estimated_cogs_idr": cogs,
        "qris_mdr_fee_idr": mdr,
        "net_profit_idr": net_profit,
    }


def tool_draft_restock_po(stock_analysis: dict[str, Any] | None = None) -> dict[str, Any]:
    """Create supplier Purchase Order draft (critical SKUs, or preventive restock for fastest-moving items)."""
    analysis = stock_analysis or tool_analyze_stock_and_margin()
    items = list(analysis.get("low_stock_items", []))
    is_preventive = False

    if not items:
        # Even when all stock + reserve is above min_stock, propose preventive restock for the 2 lowest-buffer products
        with closing(_connect()) as conn:
            prods = [dict(r) for r in conn.execute("SELECT * FROM products ORDER BY (CAST(stock + reserve_stock AS FLOAT) / MAX(1, min_stock)) ASC LIMIT 2").fetchall()]
        is_preventive = True
        for p in prods:
            qty = max(5, p["min_stock"] // 2)
            items.append(
                {
                    "sku": p["sku"],
                    "name": p["name"],
                    "stock": p["stock"],
                    "min_stock": p["min_stock"],
                    "suggested_qty": qty,
                    "unit_cost_idr": p["cost_idr"],
                    "est_cost_idr": qty * p["cost_idr"],
                    "supplier": p["supplier"],
                }
            )

    total_po_cost = sum(i["est_cost_idr"] for i in items)
    suppliers = sorted({i["supplier"] for i in items})
    lines = "\n".join(f"- {i['name']} ({i['sku']}): {i['suggested_qty']} pcs" for i in items)
    wa_msg = f"Halo Supplier, kami dari Kopi & Roti Senja ingin pesan restock:\n{lines}\nEstimasi total: Rp{total_po_cost:,}. Mohon konfirmasi ketersediaan & pengiriman besok pagi."

    if is_preventive:
        title = f"Saran Belanja Stok Antisipasi ({len(items)} SKU — Rp{total_po_cost:,})"
        summary = (
            f"Semua stok saat ini di atas batas minimum, namun {items[0]['name']} & {items[1]['name']} "
            f"punya buffer paling tipis. Asisten menyarankan belanja antisipasi Rp{total_po_cost:,} agar besok tidak kehabisan."
        )
        risk = "low"
    else:
        title = f"Setujui Draf PO Restock ({len(items)} SKU — Rp{total_po_cost:,})"
        summary = (
            f"Restock {len(items)} SKU kritis ({', '.join(i['name'] for i in items[:3])}"
            f"{'...' if len(items) > 3 else ''}) ke {len(suppliers)} supplier. "
            f"Estimasi total belanja: Rp{total_po_cost:,}."
        )
        risk = "medium"

    approval = _create_approval_if_new(
        action_type="APPROVE_RESTOCK_PO",
        title=title,
        risk_level=risk,
        summary=summary,
        payload={
            "items": items,
            "total_cost_idr": total_po_cost,
            "suppliers": suppliers,
            "wa_url": _wa_link(wa_msg),
            "preventive": is_preventive,
        },
    )
    log_audit("NiagaAgent", "TOOL_DRAFT_RESTOCK_PO", summary)
    return {
        "po_created": True,
        "preventive": is_preventive,
        "item_count": len(items),
        "total_cost_idr": total_po_cost,
        "suppliers": suppliers,
        "approval": approval,
    }


def tool_prepare_daily_ledger(
    tx_audit: dict[str, Any] | None = None,
    stock_analysis: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Prepare formal daily ledger entry and queue for owner sign-off."""
    tx = tx_audit or tool_audit_transactions()
    st = stock_analysis or tool_analyze_stock_and_margin()

    payload = {
        "entry_date": now_iso()[:10],
        "verified_revenue_idr": st["verified_revenue_idr"],
        "estimated_cogs_idr": st["estimated_cogs_idr"],
        "mdr_fee_idr": st["qris_mdr_fee_idr"],
        "net_profit_idr": st["net_profit_idr"],
        "flagged_amount_idr": tx["suspicious_total_idr"],
    }
    summary = (
        f"Pemasukan sah Rp{payload['verified_revenue_idr']:,} | "
        f"Modal HPP Rp{payload['estimated_cogs_idr']:,} | Potongan QRIS Rp{payload['mdr_fee_idr']:,} | "
        f"Untung bersih Rp{payload['net_profit_idr']:,} (menahan Rp{payload['flagged_amount_idr']:,} transaksi bermasalah)."
    )
    approval = _create_approval_if_new(
        action_type="FINALIZE_DAILY_LEDGER",
        title=f"Kunci Buku Kas Harian ({payload['entry_date']})",
        risk_level="low",
        summary=summary,
        payload=payload,
    )
    log_audit("NiagaAgent", "TOOL_PREPARE_LEDGER", summary)
    return {"ledger_preview": payload, "approval": approval}


def tool_query_store_data(question: str) -> dict[str, Any]:
    """Answer natural-language merchant questions directly from live SQLite data."""
    with closing(_connect()) as conn:
        products = [dict(r) for r in conn.execute("SELECT * FROM products ORDER BY id").fetchall()]
        orders = [dict(r) for r in conn.execute("SELECT * FROM orders ORDER BY id").fetchall()]
        ledgers = [dict(r) for r in conn.execute("SELECT * FROM ledger_entries ORDER BY id DESC").fetchall()]

    # Compute margin per product
    margins = sorted(
        [
            {
                "sku": p["sku"],
                "name": p["name"],
                "margin_idr": p["price_idr"] - p["cost_idr"],
                "stock": p["stock"],
                "min_stock": p["min_stock"],
            }
            for p in products
            if p["price_idr"] > p["cost_idr"]
        ],
        key=lambda x: x["margin_idr"],
        reverse=True,
    )
    low_stock = [p for p in products if p["stock"] < p["min_stock"]]
    verified_rev = sum(o["claimed_amount_idr"] for o in orders if o["status"] == "verified")
    held_fraud = sum(o["claimed_amount_idr"] for o in orders if o["status"] == "held_fraud")
    pending_cnt = sum(1 for o in orders if o["status"] == "pending_verify")

    low_q = question.lower()
    if any(k in low_q for k in ("untung", "margin", "profit", "laris", "mahal", "tertinggi")):
        top = margins[0] if margins else None
        answer = (
            f"Produk dengan margin tertinggi adalah {top['name']} (untung Rp{top['margin_idr']:,}/pcs, sisa stok {top['stock']}). "
            f"Posisi kedua: {margins[1]['name']} (Rp{margins[1]['margin_idr']:,}/pcs)."
            if top and len(margins) > 1
            else "Belum ada data margin produk."
        )
    elif any(k in low_q for k in ("habis", "kritis", "tipis", "kurang")):
        names = ", ".join(f"{p['name']} (sisa {p['stock']})" for p in low_stock)
        answer = f"Ada {len(low_stock)} produk stok kritis: {names}." if low_stock else "Semua stok produk saat ini aman di atas batas minimum."
    elif any(k in low_q for k in ("fraud", "tipu", "tahan", "rugi", "curang")):
        answer = (
            f"Total potensi kerugian fraud yang sudah resmi ditahan: Rp{held_fraud:,}. "
            f"Saat ini masih ada {pending_cnt} pesanan menunggu pemeriksaan."
        )
    else:
        top = margins[0] if margins else {"name": "-", "margin_idr": 0}
        answer = (
            f"Ringkasan toko saat ini: omzet terverifikasi Rp{verified_rev:,}, fraud ditahan Rp{held_fraud:,}, "
            f"{len(low_stock)} produk stok kritis, buku kas resmi tercatat {len(ledgers)} kali, "
            f"dan produk paling menguntungkan adalah {top['name']} (margin Rp{top['margin_idr']:,}/pcs)."
        )

    from app.db import fetch_sales_analytics

    wk = fetch_sales_analytics("weekly")
    mo = fetch_sales_analytics("monthly")
    low_q = question.lower()
    if any(k in low_q for k in ("pajak", "pph", "tax", "pp 55")):
        tx_info = mo["tax_estimate"]
        answer = (
            f"Estimasi {tx_info['regulation']}: omzet 30 hari Rp{tx_info['monthly_revenue_idr']:,} "
            f"(0,5% = Rp{tx_info['monthly_pph_idr']:,}/bulan). {tx_info['status_note']}"
        )
    elif any(k in low_q for k in ("bulan", "30 hari", "bulanan")):
        answer = mo["insight"]
    elif any(k in low_q for k in ("minggu", "7 hari", "mingguan", "tren")):
        answer = wk["insight"]

    log_audit("NiagaAgent", "TOOL_QUERY_STORE_QA", f"Pertanyaan: '{question[:80]}' -> {answer[:120]}")
    return {
        "question": question,
        "answer": answer,
        "top_margin_product": margins[0] if margins else None,
        "all_product_margins": margins,
        "low_stock_count": len(low_stock),
        "verified_revenue_idr": verified_rev,
        "held_fraud_idr": held_fraud,
        "weekly_summary": wk["summary"],
        "monthly_summary": mo["summary"],
        "tax_estimate": mo["tax_estimate"],
        "top_products_30d": mo["top_products"],
    }


def decide_approval(approval_id: int, decision: str, note: str = "") -> dict[str, Any]:
    """Human-in-the-Loop gate: executes DB mutation + external webhook only after owner decision."""
    if decision not in ("approved", "rejected"):
        raise ValueError("Decision must be 'approved' or 'rejected'.")

    with closing(_connect()) as conn, conn:
        row = conn.execute("SELECT * FROM approval_actions WHERE id = ?", (approval_id,)).fetchone()
        if not row:
            raise KeyError("Approval item not found.")
        if row["status"] != "pending":
            raise ValueError(f"Approval #{approval_id} already decided ({row['status']}).")

        payload = json.loads(row["payload_json"])
        action_type = row["action_type"]
        effect = "Ditolak oleh pemilik — tidak ada perubahan dieksekusi."

        if decision == "approved":
            if action_type == "HOLD_SUSPICIOUS_ORDER":
                conn.execute(
                    "UPDATE orders SET status = 'held_fraud', flag_reason = ? WHERE order_code = ?",
                    (payload["reason"], payload["order_code"]),
                )
                effect = f"Order {payload['order_code']} resmi DITAHAN (jangan serahkan barang sebelum pembeli kirim bukti sah)."
            elif action_type == "APPROVE_RESTOCK_PO":
                for item in payload.get("items", []):
                    conn.execute(
                        "UPDATE products SET stock = stock + ? WHERE sku = ?",
                        (int(item["suggested_qty"]), item["sku"]),
                    )
                effect = f"Belanja PO disetujui: stok {len(payload.get('items', []))} produk ditambah (+Rp{payload['total_cost_idr']:,}). Surat PO PDF & pesan WA siap."
            elif action_type == "FINALIZE_DAILY_LEDGER":
                conn.execute(
                    """
                    INSERT INTO ledger_entries
                    (entry_date, verified_revenue_idr, estimated_cogs_idr, mdr_fee_idr, net_profit_idr, flagged_amount_idr, approved_by, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        payload["entry_date"],
                        payload["verified_revenue_idr"],
                        payload["estimated_cogs_idr"],
                        payload["mdr_fee_idr"],
                        payload["net_profit_idr"],
                        payload["flagged_amount_idr"],
                        "Pemilik UMKM",
                        now_iso(),
                    ),
                )
                effect = f"Buku kas {payload['entry_date']} resmi dikunci — Skor Kesiapan KUR meningkat & siap export PDF."
        elif decision == "rejected" and action_type == "HOLD_SUSPICIOUS_ORDER":
            conn.execute(
                "UPDATE orders SET status = 'verified', flag_reason = '' WHERE order_code = ?",
                (payload["order_code"],),
            )
            effect = f"Peringatan diabaikan pemilik: Order {payload['order_code']} ditandai sudah dibayar / terverifikasi manual."

        conn.execute(
            "UPDATE approval_actions SET status = ?, decided_note = ?, decided_at = ? WHERE id = ?",
            (decision, note.strip(), now_iso(), approval_id),
        )

    log_audit("Pemilik UMKM (HITL)", f"APPROVAL_{decision.upper()}", f"#{approval_id} {row['title']} — {effect}")
    webhook_sent = _fire_webhook_best_effort(row["title"], effect) if decision == "approved" else False
    return {"id": approval_id, "status": decision, "effect": effect, "webhook_sent": webhook_sent}
