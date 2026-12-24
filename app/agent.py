"""Agentic task decomposition, real Gemini Function Calling + Vision OCR, and offline-safe fallback."""

from __future__ import annotations

import json
import os
import re
import time
from typing import Any

import httpx

from app.tools import (
    tool_analyze_stock_and_margin,
    tool_audit_transactions,
    tool_draft_restock_po,
    tool_prepare_daily_ledger,
    tool_query_store_data,
)

GEMINI_TOOL_DECLARATIONS = [
    {
        "functionDeclarations": [
            {
                "name": "audit_transactions",
                "description": "Cocokkan semua pesanan pelanggan terhadap mutasi rekening/QRIS untuk mendeteksi bukti transfer palsu, duplikat QRIS, atau transaksi pending.",
                "parameters": {"type": "OBJECT", "properties": {}},
            },
            {
                "name": "analyze_stock_and_margin",
                "description": "Cek stok produk yang di bawah batas minimum serta hitung laba bersih harian setelah potongan MDR QRIS 0,7%.",
                "parameters": {"type": "OBJECT", "properties": {}},
            },
            {
                "name": "draft_restock_po",
                "description": "Susun draf Purchase Order (PO) ke supplier untuk SKU stok kritis dan kirim ke Approval Gate pemilik.",
                "parameters": {"type": "OBJECT", "properties": {}},
            },
            {
                "name": "prepare_daily_ledger",
                "description": "Susun pembukuan kas harian formal dan kirim ke Approval Gate pemilik untuk disahkan.",
                "parameters": {"type": "OBJECT", "properties": {}},
            },
            {
                "name": "query_store_data",
                "description": "Jawab pertanyaan bebas pemilik toko tentang produk paling untung, stok kritis, total omzet, atau kerugian fraud dari database SQLite.",
                "parameters": {"type": "OBJECT", "properties": {}},
            },
        ]
    }
]


def _get_gemini_key() -> str:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if key:
        return key
    env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env")
    if os.path.exists(env_path):
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line.startswith("GEMINI_API_KEY="):
                        return line.split("=", 1)[1].strip().strip('"').strip("'")
        except OSError:
            pass
    return ""


def _plan_tasks_deterministic(instruction: str) -> list[dict[str, str]]:
    low = instruction.lower()
    is_question = any(k in low for k in ("apa ", "berapa", "mana ", "siapa", "paling untung", "tanya", "?"))
    if is_question and not any(k in low for k in ("rekap", "siapkan po", "buatkan draf", "audit lengkap")):
        return [{"tool": "query_store_data", "reason": "Ambil angka langsung dari database toko untuk menjawab pertanyaan pemilik."}]

    want_audit = any(k in low for k in ("audit", "fraud", "qris", "transfer", "transaksi", "order", "semua", "rekap", "harian", "bayar"))
    want_stock = any(k in low for k in ("stok", "stock", "margin", "laba", "untung", "restock", "po", "belanja", "semua", "rekap", "harian"))
    want_po = any(k in low for k in ("restock", "po", "belanja", "supplier", "semua", "harian"))
    want_ledger = any(k in low for k in ("kas", "buku", "ledger", "rekap", "laporan", "semua", "harian"))

    if not any((want_audit, want_stock, want_po, want_ledger)):
        return [{"tool": "query_store_data", "reason": "Ambil ringkasan data toko terkini dari SQLite."}]

    steps = []
    if want_audit:
        steps.append({"tool": "audit_transactions", "reason": "Cocokkan klaim bayar pelanggan terhadap mutasi rekening/QRIS dan hitung Fraud Risk Score."})
    if want_stock or want_po or want_ledger:
        steps.append({"tool": "analyze_stock_and_margin", "reason": "Hitung stok produk kritis serta untung bersih setelah potongan MDR QRIS 0,7%."})
    if want_po:
        steps.append({"tool": "draft_restock_po", "reason": "Susun draf belanja PO ke supplier dan ajukan ke Persetujuan Pemilik."})
    if want_ledger:
        steps.append({"tool": "prepare_daily_ledger", "reason": "Siapkan buku kas resmi harian untuk disahkan oleh pemilik usaha."})
    return steps


GEMINI_MODEL_CANDIDATES = [
    os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash",
]

_SHARED_HTTP_CLIENT: httpx.AsyncClient | None = None


def _get_http_client() -> httpx.AsyncClient:
    global _SHARED_HTTP_CLIENT
    if _SHARED_HTTP_CLIENT is None or _SHARED_HTTP_CLIENT.is_closed:
        _SHARED_HTTP_CLIENT = httpx.AsyncClient(
            timeout=httpx.Timeout(12.0, connect=4.0),
            limits=httpx.Limits(max_keepalive_connections=10, max_connections=20),
        )
    return _SHARED_HTTP_CLIENT


async def _post_gemini(body: dict[str, Any], api_key: str, timeout: float = 12.0) -> tuple[httpx.Response | None, str]:
    """Call Gemini API across active Flash model candidates using a persistent keep-alive client."""
    last_resp = None
    last_model = GEMINI_MODEL_CANDIDATES[0]
    seen: set[str] = set()
    client = _get_http_client()
    for model in GEMINI_MODEL_CANDIDATES:
        if model in seen:
            continue
        seen.add(model)
        last_model = model
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        try:
            resp = await client.post(url, json=body, timeout=timeout)
            last_resp = resp
            if resp.status_code == 200:
                return resp, model
            if resp.status_code not in (404, 503):
                return resp, model
        except Exception:
            continue
    return last_resp, last_model


async def _plan_with_gemini_tools(instruction: str) -> tuple[list[str] | None, str]:
    """Real Gemini Function Calling planner."""
    api_key = _get_gemini_key()
    if not api_key:
        return None, ""
    body = {
        "systemInstruction": {
            "parts": [
                {
                    "text": (
                        "Kamu adalah NiagaAgent untuk UMKM Indonesia. Pilih tool yang tepat untuk menyelesaikan instruksi pemilik toko. "
                        "Panggil satu atau lebih function declaration yang tersedia sesuai kebutuhan."
                    )
                }
            ]
        },
        "contents": [{"role": "user", "parts": [{"text": instruction}]}],
        "tools": GEMINI_TOOL_DECLARATIONS,
        "toolConfig": {"functionCallingConfig": {"mode": "ANY"}},
    }
    try:
        resp, used_model = await _post_gemini(body, api_key, timeout=10.0)
        if not resp or resp.status_code != 200:
            return None, ""
        parts = resp.json()["candidates"][0]["content"].get("parts", [])
        called = [p["functionCall"]["name"] for p in parts if "functionCall" in p]
        return (called or None), used_model
    except Exception:
        return None, ""


def _compact_trace_for_prompt(trace: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Strip bulky nested arrays/URLs from trace so Gemini summarizes 2x faster."""
    compact = []
    for step in trace:
        out = step.get("output") or {}
        tool = step.get("tool")
        if tool == "audit_transactions":
            slim = {
                "verified_count": out.get("verified_count"),
                "verified_total_idr": out.get("verified_total_idr"),
                "suspicious_count": out.get("suspicious_count"),
                "suspicious_total_idr": out.get("suspicious_total_idr"),
            }
        elif tool == "analyze_stock_and_margin":
            slim = {
                "low_stock_count": out.get("low_stock_count"),
                "low_stock_names": [i.get("name") for i in out.get("low_stock_items", [])],
                "covered_by_reserve": [i.get("name") for i in out.get("covered_by_reserve", [])],
                "net_profit_idr": out.get("net_profit_idr"),
            }
        elif tool == "draft_restock_po":
            slim = {"po_created": out.get("po_created"), "total_cost_idr": out.get("total_cost_idr")}
        elif tool == "prepare_daily_ledger":
            slim = {"ledger_ready": True, "net_profit_idr": out.get("net_profit_idr")}
        else:
            slim = {
                "answer": out.get("answer"),
                "top_margin": (out.get("top_margin_product") or {}).get("name"),
                "weekly_rev": (out.get("weekly_summary") or {}).get("total_revenue_idr"),
                "monthly_rev": (out.get("monthly_summary") or {}).get("total_revenue_idr"),
                "tax": out.get("tax_estimate"),
            }
        compact.append({"tool": tool, "result": slim})
    return compact


async def _summarize_with_gemini(
    instruction: str,
    trace: list[dict[str, Any]],
    lang: str = "id",
    simple_mode: bool = False,
) -> str | None:
    api_key = _get_gemini_key()
    if not api_key:
        return None
    tool_names = [t.get("tool") for t in trace]
    is_qa_only = bool(tool_names) and all(t == "query_store_data" for t in tool_names)
    is_en = lang.lower() == "en"
    slim_data = json.dumps(_compact_trace_for_prompt(trace), ensure_ascii=False)

    if simple_mode:
        style_rule = (
            "Jawab dalam 2 kalimat SANGAT SEDERHANA dan hangat untuk orang tua (tanpa istilah MDR/HPP/SKU — pakai uang masuk, untung bersih, stok gudang)."
            if not is_en
            else "Reply in 2 VERY SIMPLE, warm sentences for senior shop owners (no jargon like MDR/COGS/SKU)."
        )
    else:
        style_rule = (
            "Jawab dalam 2-3 kalimat bahasa Indonesia sehari-hari yang padat dan konkret."
            if not is_en
            else "Reply in 2-3 clear, concise English sentences with concrete numbers."
        )

    if is_qa_only:
        prompt = f"Asisten NiagaAgent 'Kopi & Roti Senja'. {style_rule} Jawab langsung berdasarkan data: {slim_data}\nPertanyaan: {instruction}"
    else:
        prompt = f"Ringkas hasil audit toko. {style_rule} Sebut angka pesanan aman, mencurigakan, stok kurang/cadangan gudang, dan cek Persetujuan Pemilik di kanan.\nData: {slim_data}"
    try:
        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"maxOutputTokens": 180, "temperature": 0.3},
        }
        resp, _ = await _post_gemini(body, api_key, timeout=8.0)
        if not resp or resp.status_code != 200:
            return None
        return resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
    except Exception:
        return None


class ReceiptValidationError(ValueError):
    """Raised when an uploaded image is not a valid payment/transfer receipt."""


async def transcribe_audio_with_gemini(audio_b64: str, mime_type: str, lang: str = "id") -> str:
    """Transcribe short voice command audio (webm/ogg/mp4/wav) using Gemini 3.5 Flash-Lite."""
    api_key = _get_gemini_key()
    if not audio_b64:
        raise ValueError("Rekaman suara kosong.")
    if not api_key:
        raise ValueError("GEMINI_API_KEY belum terpasang untuk transkripsi suara server.")

    lang_hint = "Bahasa Inggris" if lang.lower() == "en" else "Bahasa Indonesia"
    prompt = (
        f"Transkripsikan rekaman perintah suara pemilik toko UMKM ini ke teks {lang_hint} yang rapi dan akurat. "
        "Kembalikan HANYA teks transkripsi murni tanpa tanda kutip, tanpa penjelasan tambahan. "
        "Jika tidak ada suara ucapan yang jelas, kembalikan string kosong."
    )
    body = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inlineData": {"mimeType": mime_type or "audio/webm", "data": audio_b64}},
                ]
            }
        ]
    }
    resp, _ = await _post_gemini(body, api_key, timeout=20.0)
    if resp is None or resp.status_code != 200:
        code = resp.status_code if resp is not None else "network"
        raise ValueError(f"Gagal mentranskripsi suara (status {code}). Coba lagi.")
    try:
        cands = resp.json().get("candidates") or []
        parts = (cands[0].get("content") or {}).get("parts") or [] if cands else []
        text = "".join(p.get("text", "") for p in parts).strip()
        return text.strip('"').strip("'").strip()
    except Exception as exc:
        raise ValueError("Hasil transkripsi suara tidak terbaca.") from exc


async def extract_receipt_with_vision(image_b64: str, mime_type: str, filename: str) -> dict[str, Any]:
    """Strictly verify & extract Indonesian bank transfer / QRIS receipt via Gemini 2.5 Flash Vision."""
    api_key = _get_gemini_key()
    if not image_b64:
        raise ReceiptValidationError("File gambar kosong. Unggah screenshot bukti transfer atau struk QRIS.")

    if not api_key:
        raise ReceiptValidationError(
            "Fitur Scan Foto Bukti Bayar memerlukan GEMINI_API_KEY di environment atau file .env agar dapat memvalidasi struk & membaca nominal secara akurat."
        )

    prompt = (
        "Analisis gambar ini dengan ketat. Apakah gambar ini benar-benar bukti transfer bank, struk ATM, "
        "mutasi mobile banking, atau bukti pembayaran QRIS/e-wallet (BCA, BRI, Mandiri, BNI, BSI, SeaBank, GoPay, OVO, DANA, ShopeePay, dll.)?\n"
        "Jika BUKAN bukti pembayaran (misal diagram, meme, foto biasa, dokumen non-pembayaran), set is_payment_receipt=false.\n"
        "Jika YA, baca nominal transaksi persis seperti di gambar (angka bulat Rupiah tanpa sen/desimal ,00, misal Rp 200.000,00 -> 200000), "
        "nama bank/e-wallet pengirim, nama pengirim/penerima jika terlihat, jenis metode (QRIS atau Transfer), dan kode referensi/transaksi.\n"
        'Kembalikan HANYA JSON murni tanpa markdown: {"is_payment_receipt": true, "reject_reason": "", '
        '"sender_name": "Nama Pengirim atau kosong", "bank_or_wallet": "BCA", "payment_method": "Transfer", '
        '"payment_ref": "kode ref", "claimed_amount_idr": 200000}'
    )
    body = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inlineData": {"mimeType": mime_type or "image/jpeg", "data": image_b64}},
                ]
            }
        ]
    }
    resp, used_model = await _post_gemini(body, api_key, timeout=20.0)
    if resp is None:
        raise ReceiptValidationError("Gagal menghubungi layanan pembaca struk. Cek koneksi internet lalu coba lagi.")

    if resp.status_code != 200:
        raise ReceiptValidationError(f"Layanan pembaca struk sedang sibuk/limit (HTTP {resp.status_code}). Coba lagi sebentar.")

    try:
        raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
        m = re.search(r"\{.*\}", raw, re.S)
        if not m:
            raise ReceiptValidationError("Gagal membaca format struk dari gambar ini.")
        parsed = json.loads(m.group(0))
    except ReceiptValidationError:
        raise
    except Exception as exc:
        raise ReceiptValidationError("Gambar tidak dapat dikenali sebagai bukti pembayaran.") from exc

    if not parsed.get("is_payment_receipt"):
        reason = parsed.get("reject_reason") or "Gambar bukan bukti transfer bank atau pembayaran QRIS."
        raise ReceiptValidationError(f"Ditolak: {reason}")

    # Parse Rupiah amount accurately (strip trailing ,00 / .00 decimals before digits)
    amt_raw = str(parsed.get("claimed_amount_idr", "0")).strip()
    amt_raw = re.sub(r"[,.]00$", "", amt_raw)
    amt = int(re.sub(r"[^\d]", "", amt_raw) or 0)
    if amt <= 0:
        raise ReceiptValidationError("Nominal pembayaran pada struk tidak terbaca jelas. Pastikan foto tidak buram.")

    bank = str(parsed.get("bank_or_wallet") or "Bank/E-Wallet").strip()
    sender = str(parsed.get("sender_name") or "").strip()
    method = str(parsed.get("payment_method") or ("QRIS" if "qris" in bank.lower() else "Transfer")).strip()
    ref = str(parsed.get("payment_ref") or "").strip()
    if not ref or ref.lower() in ("none", "null", "n/a", "-"):
        prefix = "QR" if method.upper() == "QRIS" else "TRF"
        ref = f"{prefix}-{int(time.time()) % 100000}"

    display_customer = f"{sender} ({bank})" if sender else f"Pembeli via {bank}"
    return {
        "source": f"{used_model} Vision",
        "customer_name": display_customer,
        "bank_or_wallet": bank,
        "payment_method": method,
        "payment_ref": ref,
        "claimed_amount_idr": amt,
    }


async def run_agent_workflow(instruction: str, lang: str = "id", simple_mode: bool = False) -> dict[str, Any]:
    reason_map = {
        "audit_transactions": "Cocokkan klaim bayar pelanggan terhadap mutasi rekening/QRIS dan hitung Fraud Risk Score.",
        "analyze_stock_and_margin": "Hitung stok produk kritis (memperhitungkan stok cadangan gudang) serta untung bersih.",
        "draft_restock_po": "Susun draf belanja PO ke supplier dan ajukan ke Persetujuan Pemilik.",
        "prepare_daily_ledger": "Siapkan buku kas resmi harian untuk disahkan oleh pemilik usaha.",
        "query_store_data": "Ambil data langsung dari SQLite untuk menjawab pertanyaan pemilik toko.",
    }

    gemini_calls, used_model = await _plan_with_gemini_tools(instruction)
    if gemini_calls:
        steps = [{"tool": t, "reason": reason_map.get(t, "Eksekusi tool pilihan Gemini Agent.")} for t in gemini_calls if t in reason_map]
        engine_mode = f"{used_model} (Real Function Calling)"
    else:
        steps = _plan_tasks_deterministic(instruction)
        engine_mode = "Local Deterministic Tool-Agent (Offline-Safe)"

    trace: list[dict[str, Any]] = []
    tx_res = None
    stock_res = None
    po_res = None
    ledger_res = None
    qa_res = None

    for idx, step in enumerate(steps, start=1):
        t0 = time.perf_counter()
        name = step["tool"]
        if name == "audit_transactions":
            tx_res = tool_audit_transactions()
            output = tx_res
        elif name == "analyze_stock_and_margin":
            stock_res = tool_analyze_stock_and_margin()
            output = stock_res
        elif name == "draft_restock_po":
            po_res = tool_draft_restock_po(stock_res)
            output = po_res
        elif name == "prepare_daily_ledger":
            ledger_res = tool_prepare_daily_ledger(tx_res, stock_res)
            output = ledger_res
        elif name == "query_store_data":
            qa_res = tool_query_store_data(instruction)
            output = qa_res
        else:
            output = {}

        trace.append(
            {
                "step": idx,
                "tool": name,
                "reason": step["reason"],
                "duration_ms": max(1, int((time.perf_counter() - t0) * 1000)),
                "output": output,
            }
        )

    is_en = lang.lower() == "en"
    gemini_sum = await _summarize_with_gemini(instruction, trace, lang=lang, simple_mode=simple_mode)
    if gemini_sum:
        summary = gemini_sum
    elif qa_res and not any((tx_res, stock_res, po_res, ledger_res)):
        if is_en:
            top = qa_res.get("top_margin_product") or {}
            summary = (
                f"Today's verified sales are Rp{qa_res['verified_revenue_idr']:,} with Rp{qa_res['held_fraud_idr']:,} in suspicious orders blocked. "
                f"Top profit item is {top.get('name', 'Matcha Oat Latte')}."
            )
        else:
            summary = qa_res["answer"]
    else:
        parts = []
        if tx_res:
            if is_en:
                parts.append(
                    f"Today, {tx_res['verified_count']} orders are safely paid (Rp{tx_res['verified_total_idr']:,}), "
                    f"and {tx_res['suspicious_count']} suspicious orders (Rp{tx_res['suspicious_total_idr']:,}) need your check."
                )
            elif simple_mode:
                parts.append(
                    f"Hari ini ada {tx_res['verified_count']} pembeli yang uangnya sudah masuk (Rp{tx_res['verified_total_idr']:,}), "
                    f"dan {tx_res['suspicious_count']} pesanan mencurigakan (Rp{tx_res['suspicious_total_idr']:,}) yang perlu Bapak/Ibu cek."
                )
            else:
                parts.append(
                    f"Dari pengecekan hari ini, {tx_res['verified_count']} pesanan sudah cocok masuk rekening (Rp{tx_res['verified_total_idr']:,}), "
                    f"dan ada {tx_res['suspicious_count']} pesanan bermasalah senilai Rp{tx_res['suspicious_total_idr']:,} yang perlu kamu cek."
                )
        if stock_res:
            if is_en:
                parts.append(
                    f"{stock_res['low_stock_count']} items are low on stock (after checking warehouse reserve), with Rp{stock_res['net_profit_idr']:,} net profit."
                )
            elif simple_mode:
                parts.append(
                    f"Untung bersih sementara Rp{stock_res['net_profit_idr']:,}, dan ada {stock_res['low_stock_count']} barang yang stoknya mau habis."
                )
            else:
                parts.append(
                    f"Ada {stock_res['low_stock_count']} barang yang stoknya menipis (sudah memperhitungkan stok cadangan gudang), dengan perkiraan untung bersih Rp{stock_res['net_profit_idr']:,}."
                )
        if po_res and po_res.get("po_created"):
            parts.append(
                "Please review and tap Approve or Reject on the right panel."
                if is_en
                else "Silakan cek kartu di sebelah kanan lalu klik Setujui atau Tahan."
            )
        elif ledger_res:
            parts.append(
                "Today's cashbook is ready for your approval on the right."
                if is_en
                else "Catatan kas hari ini siap disahkan di kolom kanan."
            )
        summary = " ".join(parts)

    return {
        "instruction": instruction,
        "lang": "en" if is_en else "id",
        "simple_mode": simple_mode,
        "engine_mode": engine_mode,
        "steps_executed": len(trace),
        "trace": trace,
        "summary": summary,
    }
