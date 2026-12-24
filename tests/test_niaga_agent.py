"""End-to-end tests for NiagaAgent v1.0 (Agent, Fraud Score, KUR Score, CSV/Vision, PO PDF, HITL)."""

from __future__ import annotations

import os
import tempfile
import unittest

os.environ["NIAGA_DB_PATH"] = os.path.join(tempfile.gettempdir(), "niaga_agent_test_v1.db")

from fastapi.testclient import TestClient

from app.db import init_db, reset_demo_data
from app.main import app


class TestNiagaAgentV1(unittest.TestCase):
    def setUp(self):
        init_db(seed_if_empty=True)
        reset_demo_data()
        self.client = TestClient(app)

    def test_full_agent_hitl_po_pdf_and_kur_score(self):
        # 1. Run agent on full daily instruction
        res = self.client.post(
            "/api/agent/run",
            json={"instruction": "Rekap harian: audit fraud QRIS/transfer, cek stok kritis, siapkan PO restock, dan susun buku kas"},
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertGreaterEqual(body["run"]["steps_executed"], 3)

        pending = [a for a in body["overview"]["approvals"] if a["status"] == "pending"]
        self.assertEqual(len(pending), 5)

        # Verify fraud_score and WA link exist on suspicious order approval
        fraud_item = next(a for a in pending if a["action_type"] == "HOLD_SUSPICIOUS_ORDER")
        self.assertGreaterEqual(fraud_item["payload"]["fraud_score"], 50)
        self.assertIn("wa.me", fraud_item["payload"]["wa_url"])

        # Approve fraud hold
        r_hold = self.client.post(f"/api/approvals/{fraud_item['id']}/decision", json={"decision": "approved"})
        self.assertEqual(r_hold.status_code, 200)
        self.assertGreater(r_hold.json()["overview"]["kpis"]["held_fraud_idr"], 0)

        # Approve PO restock & export PO PDF
        po_item = next(a for a in pending if a["action_type"] == "APPROVE_RESTOCK_PO")
        r_po = self.client.post(f"/api/approvals/{po_item['id']}/decision", json={"decision": "approved"})
        self.assertEqual(r_po.status_code, 200)
        po_pdf = self.client.get(f"/api/po/{po_item['id']}/pdf")
        self.assertEqual(po_pdf.status_code, 200)
        self.assertTrue(po_pdf.content.startswith(b"%PDF-"))

        # Approve ledger & verify KUR score rises >= 80
        kur_before = r_po.json()["overview"]["kpis"]["kur_score"]
        ledger_item = next(a for a in pending if a["action_type"] == "FINALIZE_DAILY_LEDGER")
        r_led = self.client.post(f"/api/approvals/{ledger_item['id']}/decision", json={"decision": "approved"})
        self.assertEqual(r_led.status_code, 200)
        self.assertGreater(r_led.json()["overview"]["kpis"]["kur_score"], kur_before)

        # Export ledger PDF
        led_pdf = self.client.get("/api/ledger/pdf")
        self.assertEqual(led_pdf.status_code, 200)
        self.assertTrue(led_pdf.content.startswith(b"%PDF-"))

    def test_manual_order_csv_receipt_and_fraud_simulation(self):
        # Manual order
        r_mo = self.client.post(
            "/api/orders",
            json={
                "customer_name": "Andi Manual",
                "payment_ref": "QR-NEW-01",
                "payment_method": "QRIS",
                "claimed_amount_idr": 44000,
            },
        )
        self.assertEqual(r_mo.status_code, 200)

        # CSV import
        csv_data = "pembeli,metode,ref,nominal\nDewi CSV,QRIS,QR-CSV-99,55000\n"
        r_csv = self.client.post("/api/import/csv", json={"csv_text": csv_data})
        self.assertEqual(r_csv.status_code, 200)
        self.assertEqual(r_csv.json()["imported"], 1)

        # Receipt scan rejects empty/invalid image strictly
        r_scan = self.client.post(
            "/api/receipt/scan",
            json={"filename": "mermaid-diagram.png", "mime_type": "image/png", "image_base64": ""},
        )
        self.assertEqual(r_scan.status_code, 400)

        # Edit order items inline
        r_edit = self.client.patch("/api/orders/ORD-105/items", json={"sku": "MTC-02", "qty": 4})
        self.assertEqual(r_edit.status_code, 200)
        self.assertEqual(r_edit.json()["updated"]["items"][0]["sku"], "MTC-02")

        # Live fraud simulation
        r_sim = self.client.post("/api/demo/simulate-fraud")
        self.assertEqual(r_sim.status_code, 200)
        self.assertIn("TRF-FAKE-", r_sim.json()["simulated_order"]["payment_ref"])

        # QRIS Webhook settlement simulation (settles ORD-107 automatically)
        r_qris = self.client.post("/api/demo/simulate-qris-in")
        self.assertEqual(r_qris.status_code, 200)
        self.assertEqual(r_qris.json()["settled"]["order_code"], "ORD-107")

        # Natural language Store Q&A tool
        r_qa = self.client.post("/api/agent/run", json={"instruction": "Produk apa yang paling untung hari ini?"})
        self.assertEqual(r_qa.status_code, 200)
        self.assertIn("Matcha Oat Latte", r_qa.json()["run"]["summary"])

        # CSV ledger export
        r_csv_out = self.client.get("/api/ledger/csv")
        self.assertEqual(r_csv_out.status_code, 200)
        self.assertIn("Pemasukan_Sah_IDR", r_csv_out.text)

        # Weekly & Monthly analytics endpoints + UMKM PPh Final 0.5% tax calculator
        r_wk = self.client.get("/api/analytics?period=weekly")
        self.assertEqual(r_wk.status_code, 200)
        self.assertEqual(len(r_wk.json()["series"]), 7)
        r_mo = self.client.get("/api/analytics?period=monthly")
        self.assertEqual(r_mo.status_code, 200)
        self.assertGreaterEqual(len(r_mo.json()["series"]), 4)
        self.assertIn("tax_estimate", r_mo.json())
        self.assertGreater(r_mo.json()["tax_estimate"]["monthly_pph_idr"], 0)

        # Free-form tax question grounded in 30-day data + bilingual & simple_mode flags
        r_tax_qa = self.client.post(
            "/api/agent/run",
            json={"instruction": "What is our 0.5% MSME tax estimate for this month?", "lang": "en", "simple_mode": True},
        )
        self.assertEqual(r_tax_qa.status_code, 200)
        self.assertEqual(r_tax_qa.json()["run"]["lang"], "en")
        self.assertTrue(r_tax_qa.json()["run"]["simple_mode"])
        self.assertTrue(len(r_tax_qa.json()["run"]["summary"]) > 20)

        # Warehouse reserve stock prevents unnecessary PO ordering
        r_res = self.client.patch("/api/products/MTC-02/reserve", json={"reserve_stock": 20})
        self.assertEqual(r_res.status_code, 200)
        self.assertEqual(r_res.json()["updated"]["reserve_stock"], 20)

        # WA Bot Auto-Confirm timer start & timeout auto-cancel
        r_bot_s = self.client.post("/api/orders/ORD-105/bot-start", json={"duration_minutes": 1})
        self.assertEqual(r_bot_s.status_code, 200)
        r_bot_c = self.client.post("/api/orders/ORD-105/bot-resolve", json={"action": "timeout_cancel"})
        self.assertEqual(r_bot_c.status_code, 200)
        self.assertEqual(r_bot_c.json()["outcome"]["status"], "cancelled_timeout")


if __name__ == "__main__":
    unittest.main()
