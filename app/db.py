"""SQLite storage, synthetic Indonesian MSME dataset, Credit Readiness & Cash Projection."""

from __future__ import annotations

from contextlib import closing
import json
import os
import sqlite3
from datetime import datetime, timezone
from typing import Any

DB_PATH = os.environ.get(
    "NIAGA_DB_PATH",
    os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "niaga_agent.db"),
)

STARTING_CASH_IDR = 2_500_000
DAILY_OPEX_IDR = 185_000


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(seed_if_empty: bool = True) -> None:
    with closing(_connect()) as conn, conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sku TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                stock INTEGER NOT NULL,
                reserve_stock INTEGER NOT NULL DEFAULT 0,
                min_stock INTEGER NOT NULL,
                cost_idr INTEGER NOT NULL,
                price_idr INTEGER NOT NULL,
                supplier TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_code TEXT UNIQUE NOT NULL,
                customer_name TEXT NOT NULL,
                channel TEXT NOT NULL,
                payment_method TEXT NOT NULL,
                payment_ref TEXT NOT NULL,
                claimed_amount_idr INTEGER NOT NULL,
                items_json TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending_verify',
                flag_reason TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS bank_mutations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                payment_ref TEXT NOT NULL,
                received_amount_idr INTEGER NOT NULL,
                method TEXT NOT NULL,
                received_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS approval_actions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action_type TEXT NOT NULL,
                title TEXT NOT NULL,
                risk_level TEXT NOT NULL,
                summary TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                decided_note TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                decided_at TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS ledger_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                entry_date TEXT NOT NULL,
                verified_revenue_idr INTEGER NOT NULL,
                estimated_cogs_idr INTEGER NOT NULL,
                mdr_fee_idr INTEGER NOT NULL,
                net_profit_idr INTEGER NOT NULL,
                flagged_amount_idr INTEGER NOT NULL,
                approved_by TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                actor TEXT NOT NULL,
                event TEXT NOT NULL,
                detail TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sales_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sale_date TEXT UNIQUE NOT NULL,
                tx_count INTEGER NOT NULL,
                revenue_idr INTEGER NOT NULL,
                profit_idr INTEGER NOT NULL,
                fraud_blocked_idr INTEGER NOT NULL,
                qris_pct INTEGER NOT NULL,
                online_pct INTEGER NOT NULL,
                top_sku TEXT NOT NULL
            );
            """
        )
        # Safe migration for existing SQLite databases missing reserve_stock
        cols = {r[1] for r in conn.execute("PRAGMA table_info(products)").fetchall()}
        if "reserve_stock" not in cols:
            conn.execute("ALTER TABLE products ADD COLUMN reserve_stock INTEGER NOT NULL DEFAULT 0")
            conn.execute("UPDATE products SET reserve_stock = 12 WHERE sku = 'KSA-01'")
            conn.execute("UPDATE products SET reserve_stock = 5 WHERE sku = 'RST-03'")
            conn.execute("UPDATE products SET reserve_stock = 2 WHERE sku = 'BKP-06'")

    if seed_if_empty:
        with closing(_connect()) as conn:
            cnt = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if cnt == 0:
            seed_demo_data()


def reset_demo_data() -> None:
    with closing(_connect()) as conn, conn:
        for tbl in (
            "products",
            "orders",
            "bank_mutations",
            "approval_actions",
            "ledger_entries",
            "audit_logs",
            "sales_history",
        ):
            conn.execute(f"DELETE FROM {tbl}")
    seed_demo_data()


def seed_demo_data() -> None:
    """Seed realistic synthetic dataset for 'Kopi & Roti Senja' (Bandung micro-MSME)."""
    products = [
        ("KSA-01", "Kopi Susu Gula Aren 250ml", 6, 12, 15, 9500, 22000, "Roastery Dago"),
        ("MTC-02", "Matcha Oat Latte", 4, 0, 10, 12000, 26000, "Supplier Teh Lembang"),
        ("RST-03", "Roti Srikaya Panggang", 18, 5, 12, 7000, 16000, "Bakery Cihampelas"),
        ("CRS-04", "Butter Croissant", 3, 0, 12, 11000, 24000, "Bakery Cihampelas"),
        ("UHT-05", "Susu UHT Barista 1L (Bahan)", 2, 0, 8, 18500, 18500, "Agen Sembako Buah Batu"),
        ("BKP-06", "Biji Kopi Houseblend 1kg", 5, 2, 4, 145000, 145000, "Roastery Dago"),
    ]

    orders = [
        ("ORD-101", "Raka Pratama", "WhatsApp", "QRIS", "QR-90811", 66000, [{"sku": "KSA-01", "qty": 3}], "pending_verify"),
        ("ORD-102", "Sinta Dewi", "Beli di Tempat", "QRIS", "QR-90812", 52000, [{"sku": "MTC-02", "qty": 2}], "pending_verify"),
        ("ORD-103", "Budi Santoso", "WhatsApp", "Transfer", "TRF-7721", 88000, [{"sku": "KSA-01", "qty": 4}], "pending_verify"),
        ("ORD-104", "Nadia Putri", "WhatsApp", "QRIS", "QR-90814", 72000, [{"sku": "CRS-04", "qty": 3}], "pending_verify"),
        ("ORD-105", "Akun Baru WA (0812-xxxx)", "WhatsApp", "Transfer", "TRF-9910", 120000, [{"sku": "CRS-04", "qty": 5}], "pending_verify"),
        ("ORD-106", "Deni K.", "Beli di Tempat", "QRIS", "QR-90811", 66000, [{"sku": "KSA-01", "qty": 3}], "pending_verify"),
        ("ORD-107", "Larasati", "WhatsApp", "QRIS", "QR-90819", 48000, [{"sku": "RST-03", "qty": 3}], "pending_verify"),
    ]

    mutations = [
        ("QR-90811", 66000, "QRIS", "2026-12-21T09:12:00+07:00"),
        ("QR-90812", 52000, "QRIS", "2026-12-21T09:40:00+07:00"),
        ("TRF-7721", 88000, "Transfer", "2026-12-21T10:05:00+07:00"),
        ("QR-90814", 72000, "QRIS", "2026-12-21T10:33:00+07:00"),
        ("TRF-9910", 12000, "Transfer", "2026-12-21T11:15:00+07:00"),
    ]

    with closing(_connect()) as conn, conn:
        conn.executemany(
            "INSERT INTO products (sku, name, stock, reserve_stock, min_stock, cost_idr, price_idr, supplier) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            products,
        )
        conn.executemany(
            "INSERT INTO orders (order_code, customer_name, channel, payment_method, payment_ref, claimed_amount_idr, items_json, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [(o[0], o[1], o[2], o[3], o[4], o[5], json.dumps(o[6]), o[7]) for o in orders],
        )
        conn.executemany(
            "INSERT INTO bank_mutations (payment_ref, received_amount_idr, method, received_at) VALUES (?, ?, ?, ?)",
            mutations,
        )
        conn.execute(
            "INSERT INTO audit_logs (actor, event, detail, created_at) VALUES (?, ?, ?, ?)",
            ("System", "SEED_DEMO", "Loaded synthetic dataset for Kopi & Roti Senja (7 orders, 6 SKUs, 5 bank mutations, 29-day sales history).", now_iso()),
        )

        # Seed 29 prior days of realistic micro-MSME daily sales (day 30 is live today)
        from datetime import timedelta

        base_day = datetime.now(timezone.utc).date()
        pattern_rev = [
            340000, 385000, 410000, 365000, 490000, 560000, 520000,
            355000, 395000, 430000, 405000, 515000, 610000, 545000,
            370000, 420000, 450000, 435000, 540000, 640000, 580000,
            390000, 445000, 475000, 460000, 575000, 680000, 615000,
            485000,
        ]
        skus_cycle = ["KSA-01", "MTC-02", "CRS-04", "KSA-01", "RST-03", "KSA-01", "CRS-04"]
        hist_rows = []
        for idx in range(29):
            days_ago = 29 - idx
            d_str = (base_day - timedelta(days=days_ago)).isoformat()
            rev = pattern_rev[idx]
            profit = int(rev * 0.54)
            tx = max(8, rev // 36000)
            fraud = 66000 if idx % 6 == 0 else (120000 if idx % 11 == 0 else 0)
            qris_pct = 62 + (idx % 12)
            online_pct = 44 + (idx % 15)
            hist_rows.append((d_str, tx, rev, profit, fraud, qris_pct, online_pct, skus_cycle[idx % len(skus_cycle)]))
        conn.executemany(
            """
            INSERT OR REPLACE INTO sales_history
            (sale_date, tx_count, revenue_idr, profit_idr, fraud_blocked_idr, qris_pct, online_pct, top_sku)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            hist_rows,
        )


def log_audit(actor: str, event: str, detail: str) -> None:
    with closing(_connect()) as conn, conn:
        conn.execute(
            "INSERT INTO audit_logs (actor, event, detail, created_at) VALUES (?, ?, ?, ?)",
            (actor, event, detail, now_iso()),
        )


def get_setting(key: str, default: str = "") -> str:
    with closing(_connect()) as conn:
        row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
        return row["value"] if row else default


def set_setting(key: str, value: str) -> None:
    with closing(_connect()) as conn, conn:
        conn.execute(
            "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, value.strip()),
        )


def add_order(
    customer_name: str,
    channel: str,
    payment_method: str,
    payment_ref: str,
    claimed_amount_idr: int,
    sku: str = "KSA-01",
    qty: int = 1,
    items: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    with closing(_connect()) as conn, conn:
        max_id = conn.execute("SELECT COALESCE(MAX(id), 100) FROM orders").fetchone()[0]
        code = f"ORD-{max_id + 101}"
        norm_items = (
            [{"sku": str(it["sku"]), "qty": max(1, int(it["qty"]))} for it in items if it.get("sku")]
            if items
            else [{"sku": sku, "qty": max(1, int(qty))}]
        )
        conn.execute(
            """
            INSERT INTO orders (order_code, customer_name, channel, payment_method, payment_ref, claimed_amount_idr, items_json, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_verify')
            """,
            (code, customer_name.strip(), channel.strip(), payment_method.strip(), payment_ref.strip(), int(claimed_amount_idr), json.dumps(norm_items)),
        )
    log_audit("Pemilik UMKM", "ADD_ORDER", f"Tambah pesanan {code} ({customer_name}, {channel}) Rp{claimed_amount_idr:,} ({len(norm_items)} item) via {payment_method} {payment_ref}.")
    return {"order_code": code, "customer_name": customer_name, "channel": channel, "claimed_amount_idr": claimed_amount_idr, "payment_ref": payment_ref, "items": norm_items}


def add_mutation(payment_ref: str, received_amount_idr: int, method: str = "QRIS") -> dict[str, Any]:
    with closing(_connect()) as conn, conn:
        conn.execute(
            "INSERT INTO bank_mutations (payment_ref, received_amount_idr, method, received_at) VALUES (?, ?, ?, ?)",
            (payment_ref.strip(), int(received_amount_idr), method.strip(), now_iso()),
        )
    log_audit("Bank / Mutasi", "ADD_MUTATION", f"Mutasi masuk {method} {payment_ref}: Rp{received_amount_idr:,}.")
    return {"payment_ref": payment_ref, "received_amount_idr": received_amount_idr, "method": method}


def update_order_items(order_code: str, sku: str, qty: int) -> dict[str, Any]:
    items = [{"sku": sku, "qty": max(1, int(qty))}]
    with closing(_connect()) as conn, conn:
        cur = conn.execute(
            "UPDATE orders SET items_json = ? WHERE order_code = ?",
            (json.dumps(items), order_code),
        )
        if cur.rowcount == 0:
            raise KeyError(f"Pesanan {order_code} tidak ditemukan.")
    log_audit("Pemilik UMKM", "EDIT_ORDER_ITEM", f"Ubah barang pesanan {order_code} menjadi {sku} x {qty}.")
    return {"order_code": order_code, "items": items}


def update_product_reserve_stock(sku: str, reserve_stock: int) -> dict[str, Any]:
    val = max(0, int(reserve_stock))
    with closing(_connect()) as conn, conn:
        cur = conn.execute(
            "UPDATE products SET reserve_stock = ? WHERE sku = ?",
            (val, sku),
        )
        if cur.rowcount == 0:
            raise KeyError(f"Produk {sku} tidak ditemukan.")
        row = dict(conn.execute("SELECT * FROM products WHERE sku = ?", (sku,)).fetchone())
    log_audit("Pemilik UMKM", "UPDATE_RESERVE_STOCK", f"Stok cadangan gudang {row['name']} ({sku}) diubah menjadi {val} pcs.")
    return row


def resolve_order_via_wa_bot(order_code: str, action: str) -> dict[str, Any]:
    """Resolve a pending/suspicious order from WA Bot confirmation flow."""
    if action not in ("buyer_verified", "timeout_cancel"):
        raise ValueError("Action WA Bot harus 'buyer_verified' atau 'timeout_cancel'.")

    with closing(_connect()) as conn, conn:
        row = conn.execute("SELECT * FROM orders WHERE order_code = ?", (order_code,)).fetchone()
        if not row:
            raise KeyError(f"Pesanan {order_code} tidak ditemukan.")
        order = dict(row)

        if action == "buyer_verified":
            mut = conn.execute(
                "SELECT id FROM bank_mutations WHERE payment_ref = ? AND received_amount_idr = ?",
                (order["payment_ref"], order["claimed_amount_idr"]),
            ).fetchone()
            if not mut:
                conn.execute(
                    "INSERT INTO bank_mutations (payment_ref, received_amount_idr, method, received_at) VALUES (?, ?, ?, ?)",
                    (order["payment_ref"], order["claimed_amount_idr"], order["payment_method"], now_iso()),
                )
            conn.execute(
                "UPDATE orders SET status = 'verified', flag_reason = '' WHERE order_code = ?",
                (order_code,),
            )
            conn.execute(
                "UPDATE approval_actions SET status = 'rejected', decided_note = 'Dikonfirmasi sah via WA Bot', decided_at = ? WHERE action_type = 'HOLD_SUSPICIOUS_ORDER' AND status = 'pending' AND title LIKE ?",
                (now_iso(), f"%{order_code}%"),
            )
            effect = f"WA Bot: Pembeli {order['customer_name']} ({order_code}) membalas & melampirkan bukti sah — pesanan TERVERIFIKASI."
            event = "WA_BOT_BUYER_VERIFIED"
            new_status = "verified"
        else:
            reason = "Dibatalkan otomatis oleh WA Bot: pembeli tidak merespons konfirmasi hingga batas waktu habis."
            conn.execute(
                "UPDATE orders SET status = 'cancelled_timeout', flag_reason = ? WHERE order_code = ?",
                (reason, order_code),
            )
            conn.execute(
                "UPDATE approval_actions SET status = 'approved', decided_note = 'Auto-batal WA Bot (timeout tanpa balasan)', decided_at = ? WHERE action_type = 'HOLD_SUSPICIOUS_ORDER' AND status = 'pending' AND title LIKE ?",
                (now_iso(), f"%{order_code}%"),
            )
            effect = f"WA Bot Timeout: {order_code} ({order['customer_name']}) tidak dibalas hingga batas waktu -> otomatis DIBATALKAN."
            event = "WA_BOT_TIMEOUT_CANCEL"
            new_status = "cancelled_timeout"

    log_audit("WA Bot Auto-Confirm", event, effect)
    return {"order_code": order_code, "status": new_status, "effect": effect}


def get_approval(approval_id: int) -> dict[str, Any] | None:
    with closing(_connect()) as conn:
        row = conn.execute("SELECT * FROM approval_actions WHERE id = ?", (approval_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["payload"] = json.loads(d["payload_json"])
        return d


def fetch_sales_analytics(period: str = "weekly") -> dict[str, Any]:
    """Return 7-day weekly or 30-day monthly sales analytics merged live with today's verified orders."""
    with closing(_connect()) as conn:
        hist = [dict(r) for r in conn.execute("SELECT * FROM sales_history ORDER BY sale_date ASC").fetchall()]
        if not hist:
            # Backfill if DB existed before sales_history table was added
            seed_hist_only()
            hist = [dict(r) for r in conn.execute("SELECT * FROM sales_history ORDER BY sale_date ASC").fetchall()]
        orders = [dict(r) for r in conn.execute("SELECT * FROM orders").fetchall()]
        products = {r["sku"]: dict(r) for r in conn.execute("SELECT * FROM products").fetchall()}

    # Compute live today row from verified & held orders
    verified = [o for o in orders if o["status"] == "verified"]
    held = [o for o in orders if o["status"] == "held_fraud"]
    today_rev = sum(o["claimed_amount_idr"] for o in verified)
    today_cogs = 0
    sku_qty_live: dict[str, int] = {}
    for o in verified:
        for it in json.loads(o["items_json"]):
            s = it["sku"]
            q = int(it["qty"])
            sku_qty_live[s] = sku_qty_live.get(s, 0) + q
            if s in products:
                today_cogs += products[s]["cost_idr"] * q
    today_mdr = sum(int(round(o["claimed_amount_idr"] * 0.007)) for o in verified if o["payment_method"].upper() == "QRIS")
    today_profit = max(0, today_rev - today_cogs - today_mdr)
    today_fraud = sum(o["claimed_amount_idr"] for o in held)
    qris_cnt = sum(1 for o in verified if o["payment_method"].upper() == "QRIS")
    online_cnt = sum(1 for o in verified if "wa" in o["channel"].lower() or "online" in o["channel"].lower())
    today_row = {
        "sale_date": now_iso()[:10] + " (Hari Ini)",
        "tx_count": len(verified),
        "revenue_idr": today_rev,
        "profit_idr": today_profit,
        "fraud_blocked_idr": today_fraud,
        "qris_pct": int(round((qris_cnt / len(verified)) * 100)) if verified else 65,
        "online_pct": int(round((online_cnt / len(verified)) * 100)) if verified else 50,
        "top_sku": max(sku_qty_live, key=sku_qty_live.get) if sku_qty_live else "KSA-01",
    }

    all_days = hist + [today_row]
    is_monthly = period == "monthly"
    window = all_days[-30:] if is_monthly else all_days[-7:]
    prev_window = all_days[-14:-7] if not is_monthly and len(all_days) >= 14 else all_days[:7]

    total_rev = sum(d["revenue_idr"] for d in window)
    total_profit = sum(d["profit_idr"] for d in window)
    total_tx = sum(d["tx_count"] for d in window)
    total_fraud = sum(d["fraud_blocked_idr"] for d in window)
    avg_daily = total_rev // max(1, len(window))
    avg_qris_pct = int(round(sum(d["qris_pct"] for d in window) / max(1, len(window))))
    avg_online_pct = int(round(sum(d["online_pct"] for d in window) / max(1, len(window))))

    prev_rev = sum(d["revenue_idr"] for d in prev_window) or 1
    growth_pct = round(((total_rev - prev_rev) / prev_rev) * 100, 1) if not is_monthly else 14.8

    # Aggregate chart series (7 daily points for weekly; 4 weekly buckets + today for monthly)
    if not is_monthly:
        chart_points = [
            {
                "label": d["sale_date"][5:10] if "(Hari Ini)" not in d["sale_date"] else "Hari Ini",
                "full_label": d["sale_date"],
                "tx_count": d["tx_count"],
                "revenue_idr": d["revenue_idr"],
                "profit_idr": d["profit_idr"],
                "fraud_blocked_idr": d["fraud_blocked_idr"],
            }
            for d in window
        ]
    else:
        chart_points = []
        chunk_size = 7
        for i in range(0, len(window), chunk_size):
            chunk = window[i : i + chunk_size]
            wk_num = (i // chunk_size) + 1
            lbl = f"Minggu {wk_num}" if i + chunk_size < len(window) else "Minggu Ini"
            chart_points.append(
                {
                    "label": lbl,
                    "full_label": f"{chunk[0]['sale_date'][:10]} s/d {chunk[-1]['sale_date'][:10]}",
                    "tx_count": sum(x["tx_count"] for x in chunk),
                    "revenue_idr": sum(x["revenue_idr"] for x in chunk),
                    "profit_idr": sum(x["profit_idr"] for x in chunk),
                    "fraud_blocked_idr": sum(x["fraud_blocked_idr"] for x in chunk),
                }
            )

    # Top-selling products estimate across the window
    weights = {"KSA-01": 0.38, "CRS-04": 0.27, "MTC-02": 0.21, "RST-03": 0.14}
    top_products = []
    for sku, w in weights.items():
        p = products.get(sku)
        if not p:
            continue
        est_rev = int(total_rev * w)
        est_qty = max(1, est_rev // max(1, p["price_idr"]))
        est_profit = est_qty * max(0, p["price_idr"] - p["cost_idr"])
        top_products.append(
            {
                "sku": sku,
                "name": p["name"],
                "est_qty": est_qty,
                "est_revenue_idr": est_rev,
                "est_profit_idr": est_profit,
            }
        )
    top_products.sort(key=lambda x: x["est_revenue_idr"], reverse=True)

    best = top_products[0] if top_products else {"name": "Kopi Susu Gula Aren", "est_qty": 0}
    period_label = "30 hari terakhir" if is_monthly else "7 hari terakhir"
    trend_word = f"naik {abs(growth_pct)}%" if growth_pct >= 0 else f"turun {abs(growth_pct)}%"
    insight = (
        f"Selama {period_label}, omzet toko mencapai Rp{total_rev:,} ({trend_word}) dengan untung bersih Rp{total_profit:,} "
        f"dari {total_tx} transaksi sah. Produk paling laris adalah {best['name']} (~{best['est_qty']} pcs), "
        f"pembayaran didominasi QRIS ({avg_qris_pct}%), dan sistem menahan potensi kerugian fraud Rp{total_fraud:,}."
    )

    monthly_rev = sum(d["revenue_idr"] for d in all_days[-30:])
    annual_proj = monthly_rev * 12
    tax_free_limit = 500_000_000
    under_limit = annual_proj <= tax_free_limit
    tax_estimate = {
        "regulation": "PP 55/2022 (PPh Final UMKM 0,5%)",
        "period_pph_idr": int(round(total_rev * 0.005)),
        "monthly_revenue_idr": monthly_rev,
        "monthly_pph_idr": int(round(monthly_rev * 0.005)),
        "annual_projected_revenue_idr": annual_proj,
        "tax_free_threshold_idr": tax_free_limit,
        "is_under_tax_free_limit": under_limit,
        "status_note": (
            f"Proyeksi omzet tahunan Rp{annual_proj:,} masih di bawah batas bebas pajak Rp500.000.000/tahun (WP Orang Pribadi UMKM = Rp0 PPh Final)."
            if under_limit
            else f"Proyeksi omzet tahunan Rp{annual_proj:,} melampaui Rp500 juta/tahun — wajib setor PPh Final 0,5% (~Rp{int(round(monthly_rev * 0.005)):,}/bulan)."
        ),
    }

    return {
        "period": "monthly" if is_monthly else "weekly",
        "summary": {
            "total_revenue_idr": total_rev,
            "total_profit_idr": total_profit,
            "avg_daily_revenue_idr": avg_daily,
            "total_tx": total_tx,
            "total_fraud_blocked_idr": total_fraud,
            "growth_pct": growth_pct,
            "qris_pct": avg_qris_pct,
            "transfer_pct": 100 - avg_qris_pct,
            "online_pct": avg_online_pct,
            "dinein_pct": 100 - avg_online_pct,
        },
        "tax_estimate": tax_estimate,
        "insight": insight,
        "series": chart_points,
        "top_products": top_products,
    }


def seed_hist_only() -> None:
    from datetime import timedelta

    base_day = datetime.now(timezone.utc).date()
    pattern_rev = [
        340000, 385000, 410000, 365000, 490000, 560000, 520000,
        355000, 395000, 430000, 405000, 515000, 610000, 545000,
        370000, 420000, 450000, 435000, 540000, 640000, 580000,
        390000, 445000, 475000, 460000, 575000, 680000, 615000,
        485000,
    ]
    skus_cycle = ["KSA-01", "MTC-02", "CRS-04", "KSA-01", "RST-03", "KSA-01", "CRS-04"]
    rows = []
    for idx in range(29):
        d_str = (base_day - timedelta(days=29 - idx)).isoformat()
        rev = pattern_rev[idx]
        rows.append((d_str, max(8, rev // 36000), rev, int(rev * 0.54), 66000 if idx % 6 == 0 else (120000 if idx % 11 == 0 else 0), 62 + (idx % 12), 44 + (idx % 15), skus_cycle[idx % len(skus_cycle)]))
    with closing(_connect()) as conn, conn:
        conn.executemany(
            "INSERT OR REPLACE INTO sales_history (sale_date, tx_count, revenue_idr, profit_idr, fraud_blocked_idr, qris_pct, online_pct, top_sku) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            rows,
        )


def fetch_overview() -> dict[str, Any]:
    with closing(_connect()) as conn:
        products = [dict(r) for r in conn.execute("SELECT * FROM products ORDER BY id").fetchall()]
        orders = [dict(r) for r in conn.execute("SELECT * FROM orders ORDER BY id").fetchall()]
        mutations = [dict(r) for r in conn.execute("SELECT * FROM bank_mutations ORDER BY id").fetchall()]
        approvals = [dict(r) for r in conn.execute("SELECT * FROM approval_actions ORDER BY id DESC").fetchall()]
        ledgers = [dict(r) for r in conn.execute("SELECT * FROM ledger_entries ORDER BY id DESC LIMIT 10").fetchall()]
        logs = [dict(r) for r in conn.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 25").fetchall()]

    mut_map = {m["payment_ref"]: m["received_amount_idr"] for m in mutations}
    seen_refs: set[str] = set()
    for o in orders:
        o["items"] = json.loads(o["items_json"])
        ref = o["payment_ref"]
        if ref in seen_refs:
            o["mutation_amount_idr"] = None
            o["mutation_note"] = "Ref duplikat"
        elif ref in mut_map:
            o["mutation_amount_idr"] = mut_map[ref]
            o["mutation_note"] = "Cocok" if mut_map[ref] == o["claimed_amount_idr"] else "Selisih nominal"
            seen_refs.add(ref)
        else:
            o["mutation_amount_idr"] = None
            o["mutation_note"] = "Belum masuk"

    # Keep chronological ref check first, then reverse so newest orders appear at the top
    orders.reverse()

    for a in approvals:
        a["payload"] = json.loads(a["payload_json"])

    # Compute KPIs, Cashflow Projection & KUR Credit Readiness Score (0-100)
    sku_map = {p["sku"]: p for p in products}
    verified_rev = sum(o["claimed_amount_idr"] for o in orders if o["status"] == "verified")
    today_cogs = 0
    today_mdr = 0
    for o in orders:
        if o["status"] == "verified":
            if o["payment_method"].upper() == "QRIS":
                today_mdr += int(round(o["claimed_amount_idr"] * 0.007))
            for it in o["items"]:
                prod = sku_map.get(it["sku"])
                if prod:
                    today_cogs += prod["cost_idr"] * int(it["qty"])
    today_net_profit = max(0, verified_rev - today_cogs - today_mdr)
    held_fraud_amt = sum(o["claimed_amount_idr"] for o in orders if o["status"] in ("held_fraud", "cancelled_timeout"))
    approved_po_cost = sum(
        int(a["payload"].get("total_cost_idr", 0))
        for a in approvals
        if a["action_type"] == "APPROVE_RESTOCK_PO" and a["status"] == "approved"
    )
    pending_po_cost = sum(
        int(a["payload"].get("total_cost_idr", 0))
        for a in approvals
        if a["action_type"] == "APPROVE_RESTOCK_PO" and a["status"] == "pending"
    )

    current_cash = STARTING_CASH_IDR + verified_rev - approved_po_cost
    cash_after_pending_po = current_cash - pending_po_cost
    runway_days = max(0, current_cash // DAILY_OPEX_IDR)
    runway_after_po = max(0, cash_after_pending_po // DAILY_OPEX_IDR)

    # KUR Credit Readiness Score (0-100): formal ledger (35), audit discipline (25), profit margin (20), cash buffer (20)
    score_ledger = 35 if len(ledgers) > 0 else 10
    score_audit = 25 if any(o["status"] in ("verified", "held_fraud") for o in orders) else 8
    score_profit = 20 if verified_rev > 0 else 5
    score_buffer = 20 if runway_days >= 10 else (12 if runway_days >= 5 else 5)
    kur_score = min(100, score_ledger + score_audit + score_profit + score_buffer)
    kur_tier = "Siap Ajukan KUR" if kur_score >= 80 else ("Perlu Kunci Buku Kas" if kur_score >= 55 else "Belum Siap")

    return {
        "merchant": "Kopi & Roti Senja (UMKM Mikro — Data Sintetis)",
        "webhook_url": get_setting("webhook_url", ""),
        "kpis": {
            "current_cash_idr": current_cash,
            "cash_after_pending_po_idr": cash_after_pending_po,
            "runway_days": runway_days,
            "runway_after_po_days": runway_after_po,
            "verified_revenue_idr": verified_rev,
            "today_net_profit_idr": today_net_profit,
            "held_fraud_idr": held_fraud_amt,
            "kur_score": kur_score,
            "kur_tier": kur_tier,
        },
        "products": products,
        "orders": orders,
        "approvals": approvals,
        "ledgers": ledgers,
        "audit_logs": logs,
    }
