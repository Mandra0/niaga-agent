"""Formal PDF generators: Daily Ledger PDF & Supplier Purchase Order (PO) PDF."""

from __future__ import annotations

import io
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

INK = colors.HexColor("#111827")
MUTED = colors.HexColor("#4B5563")
BORDER = colors.HexColor("#E5E7EB")


def render_ledger_pdf(merchant: str, ledgers: list[dict[str, Any]]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=15 * mm,
        bottomMargin=15 * mm,
        title=f"Buku Kas Harian - {merchant}",
    )
    h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=15, leading=19, textColor=INK)
    sub = ParagraphStyle("sub", fontName="Helvetica", fontSize=9, leading=13, textColor=MUTED)
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=8.8, leading=12.5, textColor=INK)

    story = [
        Paragraph("Laporan Buku Kas Harian — NiagaAgent", h1),
        Paragraph(f"Unit Usaha: <b>{merchant}</b>", sub),
        Spacer(1, 6),
        HRFlowable(width="100%", thickness=0.8, color=BORDER, spaceAfter=10),
    ]

    if not ledgers:
        story.append(Paragraph("Belum ada buku kas harian yang disahkan melalui Approval Gate.", body))
    else:
        rows = [["Tanggal", "Pemasukan Sah", "Modal (HPP)", "MDR QRIS", "Untung Bersih", "Anomali Ditahan"]]
        for l in ledgers:
            rows.append(
                [
                    l["entry_date"],
                    f"Rp{l['verified_revenue_idr']:,}",
                    f"Rp{l['estimated_cogs_idr']:,}",
                    f"Rp{l['mdr_fee_idr']:,}",
                    f"Rp{l['net_profit_idr']:,}",
                    f"Rp{l['flagged_amount_idr']:,}",
                ]
            )
        tbl = Table(rows, colWidths=[24 * mm, 34 * mm, 28 * mm, 24 * mm, 32 * mm, 34 * mm], repeatRows=1)
        tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F3F4F6")),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(tbl)

    doc.build(story)
    return buf.getvalue()


def render_po_pdf(merchant: str, approval: dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    payload = approval.get("payload", {})
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=15 * mm,
        bottomMargin=15 * mm,
        title=f"Purchase Order #{approval['id']} - {merchant}",
    )
    h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=15, leading=19, textColor=INK)
    sub = ParagraphStyle("sub", fontName="Helvetica", fontSize=9, leading=13, textColor=MUTED)
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=9, leading=13, textColor=INK)

    story = [
        Paragraph(f"Surat Pesanan Belanja (Purchase Order) #PO-{approval['id']}", h1),
        Paragraph(
            f"Pemesan: <b>{merchant}</b> &nbsp;|&nbsp; Status: <b>{approval['status'].upper()}</b> &nbsp;|&nbsp; Tanggal: {approval['created_at'][:10]}",
            sub,
        ),
        Spacer(1, 6),
        HRFlowable(width="100%", thickness=0.8, color=BORDER, spaceAfter=10),
    ]

    rows = [["SKU", "Nama Barang", "Supplier", "Qty", "Harga Satuan", "Subtotal"]]
    for it in payload.get("items", []):
        unit_cost = it.get("unit_cost_idr") or (it["est_cost_idr"] // max(1, it["suggested_qty"]))
        rows.append(
            [
                it["sku"],
                it["name"],
                it["supplier"],
                str(it["suggested_qty"]),
                f"Rp{unit_cost:,}",
                f"Rp{it['est_cost_idr']:,}",
            ]
        )
    rows.append(["", "", "", "", "TOTAL", f"Rp{payload.get('total_cost_idr', 0):,}"])

    tbl = Table(rows, colWidths=[20 * mm, 48 * mm, 38 * mm, 14 * mm, 26 * mm, 30 * mm], repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F3F4F6")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(tbl)
    story.append(Spacer(1, 12))
    story.append(Paragraph("Dokumen ini dibuat oleh NiagaAgent dan disahkan melalui Human-in-the-Loop Approval Gate.", body))

    doc.build(story)
    return buf.getvalue()
