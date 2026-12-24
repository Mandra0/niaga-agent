"""FastAPI server for NiagaAgent v1.0."""

from __future__ import annotations

import csv
import io
import os
import random
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.agent import (
    ReceiptValidationError,
    extract_receipt_with_vision,
    run_agent_workflow,
    transcribe_audio_with_gemini,
)
from app.db import (
    _connect,
    add_mutation,
    add_order,
    fetch_overview,
    fetch_sales_analytics,
    get_approval,
    init_db,
    log_audit,
    now_iso,
    reset_demo_data,
    resolve_order_via_wa_bot,
    set_setting,
    update_order_items,
    update_product_reserve_stock,
)
from app.pdf_ledger import render_ledger_pdf, render_po_pdf
from app.tools import decide_approval, tool_audit_transactions

STATIC_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "static")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db(seed_if_empty=True)
    yield


app = FastAPI(title="NiagaAgent — Agentic UMKM Operations", version="1.0.0", lifespan=lifespan)


class AgentRunRequest(BaseModel):
    instruction: str = Field(..., min_length=3, max_length=400)
    lang: str = Field(default="id", pattern="^(id|en)$")
    simple_mode: bool = Field(default=False)


class ReserveStockRequest(BaseModel):
    reserve_stock: int = Field(..., ge=0, le=9999)


class WaBotStartRequest(BaseModel):
    duration_minutes: int = Field(default=1, ge=1, le=5)


class WaBotResolveRequest(BaseModel):
    action: str = Field(..., pattern="^(buyer_verified|timeout_cancel)$")


class VoiceTranscribeRequest(BaseModel):
    audio_base64: str = Field(..., min_length=10)
    mime_type: str = Field(default="audio/webm")
    lang: str = Field(default="id", pattern="^(id|en)$")


class VoiceSpeakRequest(BaseModel):
    text: str = Field(..., min_length=2, max_length=1500)
    lang: str = Field(default="id", pattern="^(id|en)$")


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(approved|rejected)$")
    note: str = Field(default="", max_length=200)


class OrderItemEntry(BaseModel):
    sku: str = Field(..., min_length=2, max_length=20)
    qty: int = Field(default=1, ge=1, le=999)


class ManualOrderRequest(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=80)
    channel: str = Field(default="Beli di Tempat")
    payment_method: str = Field(default="QRIS")
    payment_ref: str = Field(default="", max_length=40)
    claimed_amount_idr: int = Field(..., gt=0)
    sku: str = Field(default="KSA-01")
    qty: int = Field(default=1, ge=1)
    items: list[OrderItemEntry] | None = None


class ManualMutationRequest(BaseModel):
    payment_ref: str = Field(..., min_length=3, max_length=40)
    received_amount_idr: int = Field(..., gt=0)
    method: str = Field(default="QRIS")


class CsvImportRequest(BaseModel):
    csv_text: str = Field(..., min_length=5)


class ReceiptScanRequest(BaseModel):
    filename: str = Field(default="struk.jpg")
    mime_type: str = Field(default="image/jpeg")
    image_base64: str = Field(default="")
    sku: str = Field(default="KSA-01")
    qty: int = Field(default=1, ge=1)


class OrderItemEditRequest(BaseModel):
    sku: str = Field(..., min_length=2, max_length=20)
    qty: int = Field(..., ge=1, le=999)


class WebhookSettingRequest(BaseModel):
    webhook_url: str = Field(default="", max_length=512)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "niaga-agent", "version": "2.0.0"}


@app.get("/api/overview")
def overview():
    return fetch_overview()


@app.get("/api/analytics")
def analytics(period: str = "weekly"):
    p = "monthly" if period == "monthly" else "weekly"
    return fetch_sales_analytics(p)


@app.post("/api/agent/run")
async def agent_run(req: AgentRunRequest):
    result = await run_agent_workflow(req.instruction, lang=req.lang, simple_mode=req.simple_mode)
    return {"run": result, "overview": fetch_overview()}


@app.post("/api/approvals/{approval_id}/decision")
def approval_decision(approval_id: int, req: ApprovalDecisionRequest):
    try:
        outcome = decide_approval(approval_id, req.decision, req.note)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"outcome": outcome, "overview": fetch_overview()}


@app.post("/api/orders")
def create_order(req: ManualOrderRequest):
    ref = req.payment_ref.strip()
    if not ref:
        prefix = "QR" if req.payment_method.upper() == "QRIS" else "TRF"
        ref = f"{prefix}-{random.randint(10000, 99999)}"
    order = add_order(
        customer_name=req.customer_name,
        channel=req.channel,
        payment_method=req.payment_method,
        payment_ref=ref,
        claimed_amount_idr=req.claimed_amount_idr,
        sku=req.sku,
        qty=req.qty,
        items=[it.model_dump() for it in req.items] if req.items else None,
    )
    audit = tool_audit_transactions()
    return {"order": order, "audit": audit, "overview": fetch_overview()}


@app.post("/api/mutations")
def create_mutation(req: ManualMutationRequest):
    mut = add_mutation(req.payment_ref, req.received_amount_idr, req.method)
    audit = tool_audit_transactions()
    return {"mutation": mut, "audit": audit, "overview": fetch_overview()}


@app.post("/api/import/csv")
def import_csv(req: CsvImportRequest):
    reader = csv.DictReader(io.StringIO(req.csv_text.strip()))
    imported = 0
    for row in reader:
        norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        name = norm.get("customer_name") or norm.get("pembeli") or norm.get("nama")
        ref = norm.get("payment_ref") or norm.get("ref") or norm.get("kode_ref")
        amt_raw = norm.get("claimed_amount_idr") or norm.get("nominal") or norm.get("amount") or "0"
        amt = int("".join(ch for ch in amt_raw if ch.isdigit()) or 0)
        if name and ref and amt > 0:
            add_order(
                customer_name=name,
                channel=norm.get("channel") or "WhatsApp",
                payment_method=norm.get("payment_method") or norm.get("metode") or "QRIS",
                payment_ref=ref,
                claimed_amount_idr=amt,
                sku=norm.get("sku") or "KSA-01",
                qty=int(norm.get("qty") or 1),
            )
            imported += 1
    if imported == 0:
        raise HTTPException(
            status_code=400,
            detail="CSV tidak valid. Gunakan header: pembeli,metode,ref,nominal (opsional: channel,sku,qty).",
        )
    audit = tool_audit_transactions()
    return {"imported": imported, "audit": audit, "overview": fetch_overview()}


@app.post("/api/receipt/scan")
async def scan_receipt(req: ReceiptScanRequest):
    try:
        extracted = await extract_receipt_with_vision(req.image_base64, req.mime_type, req.filename)
    except ReceiptValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    order = add_order(
        customer_name=extracted["customer_name"],
        channel=extracted["bank_or_wallet"],
        payment_method=extracted["payment_method"],
        payment_ref=extracted["payment_ref"],
        claimed_amount_idr=extracted["claimed_amount_idr"],
        sku=req.sku,
        qty=req.qty,
    )
    audit = tool_audit_transactions()
    return {"extracted": extracted, "order": order, "audit": audit, "overview": fetch_overview()}


@app.patch("/api/orders/{order_code}/items")
def patch_order_items(order_code: str, req: OrderItemEditRequest):
    try:
        updated = update_order_items(order_code, req.sku, req.qty)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"updated": updated, "overview": fetch_overview()}


@app.patch("/api/products/{sku}/reserve")
def patch_product_reserve(sku: str, req: ReserveStockRequest):
    try:
        updated = update_product_reserve_stock(sku, req.reserve_stock)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"updated": updated, "overview": fetch_overview()}


@app.post("/api/orders/{order_code}/bot-start")
def wa_bot_start(order_code: str, req: WaBotStartRequest):
    log_audit(
        "WA Bot Auto-Confirm",
        "WA_BOT_SENT",
        f"Bot mengirim pesan konfirmasi otomatis ke pembeli {order_code} (batas waktu {req.duration_minutes} menit).",
    )
    return {"order_code": order_code, "duration_minutes": req.duration_minutes, "started_at": now_iso(), "overview": fetch_overview()}


@app.post("/api/orders/{order_code}/bot-resolve")
def wa_bot_resolve(order_code: str, req: WaBotResolveRequest):
    try:
        outcome = resolve_order_via_wa_bot(order_code, req.action)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"outcome": outcome, "overview": fetch_overview()}


@app.post("/api/voice/transcribe")
async def voice_transcribe(req: VoiceTranscribeRequest):
    try:
        transcript = await transcribe_audio_with_gemini(req.audio_base64, req.mime_type, req.lang)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"transcript": transcript}


def _detect_speech_lang(text: str, fallback: str = "id") -> str:
    low = f" {text.lower()} "
    id_markers = (" hari ini ", " pesanan ", " untung ", " stok ", " pembeli ", " uang ", " rekening ", " sudah ", " tidak ", " toko ", " gudang ", " pajak ", " omzet ", " kak", " bapak", " ibu", " rupiah", " yang ")
    en_markers = (" today", " verified ", " orders ", " profit ", " stock ", " suspicious ", " revenue ", " please ", " approve", " warehouse ", " cashbook", " estimate", " the ", " and ", " with ")
    id_hits = sum(1 for m in id_markers if m in low)
    en_hits = sum(1 for m in en_markers if m in low)
    if id_hits > en_hits:
        return "id"
    if en_hits > id_hits:
        return "en"
    return "en" if fallback == "en" else "id"


def _clean_text_for_tts(text: str, lang: str) -> str:
    import re

    s = re.sub(r"[*_`#]+", "", text).strip()
    if lang == "id":
        s = re.sub(r"\bRp\.?\s*([\d.,]+)", r"\1 rupiah", s)
    else:
        s = re.sub(r"\bRp\.?\s*([\d.,]+)", r"\1 rupiah", s)
    return re.sub(r"\s+", " ", s)


_TTS_CACHE: dict[str, bytes] = {}


def _build_tts_params(text: str, lang: str) -> tuple[str, str, str, str]:
    detected_lang = _detect_speech_lang(text, lang)
    clean_text = _clean_text_for_tts(text, detected_lang)
    voice = "en-US-AvaMultilingualNeural" if detected_lang == "en" else "id-ID-GadisNeural"
    # Lively, natural pace for Indonesian (+8%) and smooth natural pace for English (+2%)
    rate = "+2%" if detected_lang == "en" else "+8%"
    return detected_lang, clean_text, voice, rate


@app.get("/api/voice/speak")
async def voice_speak_stream(text: str, lang: str = "id"):
    """Stream warm neural MP3 audio immediately as chunks arrive (low time-to-first-byte)."""
    if not text or len(text.strip()) < 2:
        raise HTTPException(status_code=400, detail="Text required")
    try:
        import edge_tts
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="edge-tts not installed") from exc

    detected_lang, clean_text, voice, rate = _build_tts_params(text[:1500], lang)
    cache_key = f"{voice}|{rate}|{clean_text}"
    if cache_key in _TTS_CACHE:
        return Response(
            content=_TTS_CACHE[cache_key],
            media_type="audio/mpeg",
            headers={"X-Niaga-TTS-Lang": detected_lang, "X-Niaga-TTS-Voice": voice, "Cache-Control": "public, max-age=3600"},
        )

    async def audio_gen():
        collected = bytearray()
        comm = edge_tts.Communicate(clean_text, voice, rate=rate, pitch="+0Hz")
        async for ch in comm.stream():
            if ch["type"] == "audio":
                data = ch["data"]
                collected.extend(data)
                yield data
        if collected:
            if len(_TTS_CACHE) >= 32:
                _TTS_CACHE.pop(next(iter(_TTS_CACHE)))
            _TTS_CACHE[cache_key] = bytes(collected)

    return StreamingResponse(
        audio_gen(),
        media_type="audio/mpeg",
        headers={"X-Niaga-TTS-Lang": detected_lang, "X-Niaga-TTS-Voice": voice},
    )


@app.post("/api/voice/speak")
async def voice_speak(req: VoiceSpeakRequest):
    """Generate warm, natural neural speech (id-ID-GadisNeural / en-US-AvaMultilingualNeural) via Edge-TTS."""
    try:
        import edge_tts
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="edge-tts not installed") from exc

    detected_lang, clean_text, voice, rate = _build_tts_params(req.text, req.lang)
    cache_key = f"{voice}|{rate}|{clean_text}"
    if cache_key in _TTS_CACHE:
        return Response(
            content=_TTS_CACHE[cache_key],
            media_type="audio/mpeg",
            headers={"X-Niaga-TTS-Lang": detected_lang, "X-Niaga-TTS-Voice": voice},
        )

    try:
        comm = edge_tts.Communicate(clean_text, voice, rate=rate, pitch="+0Hz")
        chunks = []
        async for ch in comm.stream():
            if ch["type"] == "audio":
                chunks.append(ch["data"])
        audio_bytes = b"".join(chunks)
        if not audio_bytes:
            raise RuntimeError("Empty audio output")
        if len(_TTS_CACHE) >= 32:
            _TTS_CACHE.pop(next(iter(_TTS_CACHE)))
        _TTS_CACHE[cache_key] = audio_bytes
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"TTS neural gagal: {exc}") from exc

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={"X-Niaga-TTS-Lang": detected_lang, "X-Niaga-TTS-Voice": voice},
    )


@app.post("/api/demo/simulate-fraud")
def simulate_fraud():
    """Inject a live fraudulent transfer scenario for hackathon judge demos."""
    ref = f"TRF-FAKE-{random.randint(1000, 9999)}"
    add_mutation(ref, 15000, "Transfer")
    order = add_order(
        customer_name="Pembeli Baru WA (Simulasi Fraud)",
        channel="WhatsApp",
        payment_method="Transfer",
        payment_ref=ref,
        claimed_amount_idr=150000,
        sku="CRS-04",
        qty=6,
    )
    audit = tool_audit_transactions()
    return {"simulated_order": order, "audit": audit, "overview": fetch_overview()}


@app.post("/api/settings/webhook")
def save_webhook(req: WebhookSettingRequest):
    url = req.webhook_url.strip()
    if url and not url.startswith(("https://", "http://")):
        raise HTTPException(status_code=400, detail="Webhook URL harus diawali https:// atau http://")
    set_setting("webhook_url", url)
    return {"webhook_url": url, "overview": fetch_overview()}


@app.post("/api/demo/reset")
def demo_reset():
    reset_demo_data()
    return {"reset": True, "overview": fetch_overview()}


@app.post("/api/webhook/qris")
def qris_payment_webhook(req: ManualMutationRequest):
    """Payment-gateway style callback: records settled QRIS/bank mutation and auto-reconciles."""
    mut = add_mutation(req.payment_ref, req.received_amount_idr, req.method)
    audit = tool_audit_transactions()
    log_audit("Payment Gateway Webhook", "WEBHOOK_QRIS_SETTLED", f"Mutasi {req.method} {req.payment_ref} Rp{req.received_amount_idr:,} diterima & direkonsiliasi.")
    return {"mutation": mut, "audit": audit, "overview": fetch_overview()}


@app.post("/api/demo/simulate-qris-in")
def simulate_qris_settlement():
    """Simulate QRIS bank callback: settles a pending order, or creates a new instant-settled QRIS sale."""
    from contextlib import closing

    with closing(_connect()) as conn:
        pending_order = conn.execute(
            """
            SELECT o.order_code, o.customer_name, o.payment_ref, o.claimed_amount_idr, o.payment_method
            FROM orders o
            LEFT JOIN bank_mutations m ON o.payment_ref = m.payment_ref
            WHERE m.payment_ref IS NULL AND o.status != 'verified'
            ORDER BY o.id ASC LIMIT 1
            """
        ).fetchone()

    if pending_order:
        add_mutation(pending_order["payment_ref"], pending_order["claimed_amount_idr"], pending_order["payment_method"])
        with closing(_connect()) as conn, conn:
            conn.execute(
                "UPDATE orders SET status = 'verified', flag_reason = '' WHERE order_code = ?",
                (pending_order["order_code"],),
            )
            conn.execute(
                "UPDATE approval_actions SET status = 'rejected', decided_note = 'Auto-settled via QRIS webhook', decided_at = ? WHERE action_type = 'HOLD_SUSPICIOUS_ORDER' AND status = 'pending' AND title LIKE ?",
                (now_iso(), f"%{pending_order['order_code']}%"),
            )
        log_audit(
            "QRIS Webhook Simulator",
            "WEBHOOK_QRIS_SETTLED",
            f"Mutasi {pending_order['payment_ref']} Rp{pending_order['claimed_amount_idr']:,} masuk -> {pending_order['order_code']} otomatis TERVERIFIKASI.",
        )
        return {"mode": "settled_pending", "settled": dict(pending_order), "overview": fetch_overview()}

    # If no pending order left, simulate a brand-new customer paying live via QRIS
    sample_names = ["Fajar Nugroho", "Ayu Lestari", "Dimas Putra", "Rina Amelia", "Bagus Pratama"]
    sample_skus = [("KSA-01", 22000), ("MTC-02", 26000), ("RST-03", 16000), ("CRS-04", 24000)]
    name = random.choice(sample_names)
    sku, price = random.choice(sample_skus)
    qty = random.randint(1, 3)
    amt = price * qty
    ref = f"QR-LIVE-{random.randint(1000, 9999)}"
    add_mutation(ref, amt, "QRIS")
    new_order = add_order(name, "Beli di Tempat", "QRIS", ref, amt, sku=sku, qty=qty)
    tool_audit_transactions()
    log_audit(
        "QRIS Webhook Simulator",
        "WEBHOOK_QRIS_NEW_SALE",
        f"Pembayaran QRIS baru {ref} Rp{amt:,} ({name}) langsung masuk & TERVERIFIKASI otomatis.",
    )
    return {"mode": "new_sale", "settled": new_order, "overview": fetch_overview()}


@app.get("/api/ledger/csv")
def export_ledger_csv():
    data = fetch_overview()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Tanggal", "Pemasukan_Sah_IDR", "Modal_HPP_IDR", "Potongan_QRIS_MDR_IDR", "Untung_Bersih_IDR", "Anomali_Ditahan_IDR", "Disahkan_Oleh"])
    for l in data["ledgers"]:
        writer.writerow([
            l["entry_date"],
            l["verified_revenue_idr"],
            l["estimated_cogs_idr"],
            l["mdr_fee_idr"],
            l["net_profit_idr"],
            l["flagged_amount_idr"],
            l["approved_by"],
        ])
    return Response(
        content=buf.getvalue().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="niaga-agent-buku-kas.csv"'},
    )


@app.get("/api/ledger/pdf")
def export_ledger_pdf():
    data = fetch_overview()
    pdf = render_ledger_pdf(data["merchant"], data["ledgers"])
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="niaga-agent-buku-kas.pdf"'},
    )


@app.get("/api/po/{approval_id}/pdf")
def export_po_pdf(approval_id: int):
    approval = get_approval(approval_id)
    if not approval or approval["action_type"] != "APPROVE_RESTOCK_PO":
        raise HTTPException(status_code=404, detail="Draf PO tidak ditemukan.")
    data = fetch_overview()
    pdf = render_po_pdf(data["merchant"], approval)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="niaga-agent-PO-{approval_id}.pdf"'},
    )


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/")
def index():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))
