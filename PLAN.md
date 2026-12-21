# Master Plan — NiagaAgent v1.0 (GDGoC IPB Tech League 2026: Software Development)

**Tema:** *Agentic Era: Human-AI Collaboration in the Digital Economy*
**Target Pengguna Utama:** Pemilik UMKM Mikro/Kecil Indonesia (kuliner/toko/reseller WhatsApp + QRIS/Transfer) yang belum punya staf admin/pembukuan.
**Deadline Pengumpulan Preliminary:** **6 Januari 2027 (23.59 WIB)** *(Kode & fitur inti dikunci setelah 6 Jan; Final Zoom 17 Jan 2027).*

---

## 1. 6 Fitur Pembeda Utama (Locked Scope)

1. **Multi-Channel Input + Upload CSV & Scan Foto Struk (Gemini Vision):**
   - Data demo 1-klik (`Reset Demo`) untuk pengujian cepat juri.
   - Form tambah pesanan & mutasi bank manual.
   - Upload file `.csv` rekap order harian.
   - **Scan Foto Bukti Transfer / Struk QRIS** (Gemini 2.5 Flash Vision OCR + fallback aman) → ekstrak nominal & kode referensi → langsung dicocokkan dengan mutasi bank.
2. **Fraud Risk Score (0–100) + Penjelasan Bukti Anomali:**
   - Setiap transaksi mencurigakan diberi skor risiko numerik (`0–100`) beserta alasan terstruktur (selisih nominal, referensi QRIS dipakai ulang, mutasi belum masuk, kanal pembeli baru).
3. **Real Agentic AI (`Gemini 2.5 Flash` Function Calling + Fallback Anti-Crash):**
   - Memecah perintah pemilik menjadi 4 tool backend (`audit_transactions`, `analyze_stock_and_margin`, `draft_restock_po`, `prepare_daily_ledger`).
   - Ringkasan bahasa sehari-hari yang besar untuk pemilik UMKM awam + toggle **"Lihat Log Teknis Agen (untuk Juri)"**.
4. **Skor Kesiapan Kredit/KUR UMKM (0–100) + Simulasi Sisa Kas Pasca-PO:**
   - Menjawab masalah OJK/BPS (84,8% UMKM sulit dapat kredit karena tanpa pembukuan formal).
   - Menghitung skor kesiapan KUR dari konsistensi pembukuan, rasio laba bersih, & rasio fraud tertahan, plus simulasi dampak belanja PO terhadap sisa kas usaha.
5. **Aksi Eksternal Nyata Pasca-Approval (Human-in-the-Loop):**
   - **Export 2 PDF Formal:** Buku Kas Harian PDF (`/api/ledger/pdf`) + **Surat Purchase Order (PO) Supplier PDF** (`/api/po/{id}/pdf`).
   - **1-Klik Pesan WhatsApp (`wa.me`)** otomatis: draf sopan konfirmasi bukti bayar ke pembeli (saat order ditahan) & daftar belanja ke supplier (saat PO disetujui).
   - **Webhook Notifikasi (Discord/Slack/custom URL):** kirim alert real-time saat pemilik menyetujui aksi berisiko.
6. **Tombol "Simulasi Order Fraud Masuk" (1-Klik Demo Live):**
   - Menyuntikkan skenario penipuan baru secara real-time saat demo di hadapan juri → agen langsung mendeteksi, menaikkan skor risiko, dan mengirim kartu ke Approval Gate.

---

## 2. Arsitektur & Endpoint API
- `GET /api/overview` — ringkasan lengkap (KPI, Credit Readiness Score, Cash Projection, orders, products, approvals, ledgers, audit logs).
- `POST /api/agent/run` — jalankan agen (Gemini Function Calling + offline-safe fallback).
- `POST /api/approvals/{id}/decision` — Human-in-the-Loop Gate (eksekusi DB + trigger Webhook + hasilkan link WA & PDF PO).
- `POST /api/orders` & `POST /api/mutations` — input manual transaksi & mutasi bank.
- `POST /api/import/csv` — unggah CSV rekap pesanan.
- `POST /api/receipt/scan` — unggah foto struk/bukti bayar (Gemini Vision OCR + auto-audit).
- `POST /api/demo/simulate-fraud` — suntik 1 skenario order fraud live + auto-audit.
- `POST /api/settings/webhook` — simpan URL webhook notifikasi opsional.
- `GET /api/ledger/pdf` & `GET /api/po/{approval_id}/pdf` — unduh PDF Buku Kas & Surat PO.

---

## 3. Jadwal Menuju 6 Januari 2027
- **21–24 Des:** Finalisasi seluruh 6 fitur v1.0 + unit tests + uji desktop & HP.
- **25–28 Des:** Push GitHub publik (`README.md` 9 bagian) + deploy live Render/Railway tanpa login.
- **29 Des–2 Jan:** Proposal Teknis (data BPS/Kemenkop/OJK, diagram arsitektur, deklarasi AI) + Poster 4:5 QR + Surat Orisinalitas.
- **3–5 Jan:** Video demo 1-take (2–2,5 menit, 720p+) + unggah 6 berkas di `league.gdgocipb.com` (H-1 sebelum kunci 6 Jan 23.59 WIB).
