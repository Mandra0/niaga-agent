# NiagaAgent — Agentic AI Operations, Bookkeeping & Anti-Fraud Co-Pilot for Indonesian MSMEs

> **GDGoC IPB Tech League 2026 — Software Development Track**  
> **Tema:** *Agentic Era: Human-AI Collaboration in the Digital Economy*  
> **Live Demo (Tanpa Login):** https://niaga-agent.onrender.com

---

## 1. Ringkasan Solusi (Problem & Value Proposition)

Lebih dari 99% unit usaha di Indonesia adalah UMKM mikro (*warung kopi, toko roti, kedai rumahan*) yang masih menghadapi tiga kebocoran operasional harian:

1. **Penipuan Bukti Bayar QRIS & Transfer Editan** — pembeli menunjukkan screenshot struk lama (duplikat) atau nominal editan (mis. klaim Rp120.000, mutasi masuk Rp12.000).
2. **Kehabisan Stok Mendadak & Pembukuan Berantakan** — pemilik tidak sempat menghitung HPP, potongan MDR QRIS 0,7%, dan estimasi pajak PPh Final UMKM 0,5% (PP 55/2022).
3. **Kesulitan Akses Modal / KUR Bank** — karena tidak memiliki buku kas terverifikasi, usaha sehat tetap sulit mengajukan Kredit Usaha Rakyat (KUR).

**NiagaAgent** hadir sebagai **Agentic AI Co-Pilot** yang secara otonom mengaudit pembayaran terhadap mutasi bank, menganalisis margin & stok kritis, menyusun draf Purchase Order (PO) supplier, menghitung estimasi pajak UMKM 0,5%, hingga memantau Skor Kesiapan KUR — **dengan Human-in-the-Loop (HITL) Approval Gate** sehingga tidak ada tindakan finansial berisiko yang dieksekusi tanpa persetujuan pemilik usaha.

---

## 2. Arsitektur Agentic AI & Alur Kolaborasi Manusia–AI

```mermaid
flowchart LR
    Owner["Pemilik UMKM<br/>(Teks / Suara id-ID / Upload Struk)"] --> Planner["NiagaAgent Planner<br/>(Gemini 3.5 Flash-Lite Function Calling)"]
    Planner --> T1["audit_transactions()<br/>Fraud Risk Score 0-100"]
    Planner --> T2["analyze_stock_and_margin()<br/>Stok Kritis & MDR QRIS 0,7%"]
    Planner --> T3["draft_restock_po()<br/>Draf PO & Pesan WA Supplier"]
    Planner --> T4["prepare_daily_ledger()<br/>Buku Kas & Skor KUR"]
    Planner --> T5["query_store_data()<br/>Q&A Bisnis + Data 30 Hari & Pajak"]
    T1 & T3 & T4 --> Gate["Human-in-the-Loop<br/>Approval Gate"]
    Gate -- "Setujui / Tahan / Tolak" --> DB[("SQLite Ledger,<br/>Orders & Audit Log")]
    DB --> Out["Buku Kas PDF · PO PDF<br/>CSV Excel · Grafik 7/30 Hari"]
```

- **Real Function Calling + Offline-Safe Fallback:** Jika `GEMINI_API_KEY` aktif, perencanaan tool dan ringkasan dijalankan oleh **Gemini 3.5 Flash-Lite** (`functionDeclarations`), ditambah **Gemini 3.5 Flash-Lite Vision** untuk validasi & ekstraksi nominal struk transfer/QRIS. Tanpa API key, sistem tetap berjalan penuh menggunakan *Deterministic Tool-Agent*.
- **Risk-Tiered HITL Guardrail:** Setiap aksi berisiko (`HOLD_SUSPICIOUS_ORDER`, `APPROVE_RESTOCK_PO`, `FINALIZE_DAILY_LEDGER`) diklasifikasikan (`RAWAN FRAUD` / `PERLU CEK` / `AMAN`) dan tertahan di kolom **Persetujuan Pemilik** sampai pemilik mengklik keputusan.

---

## 3. Fitur Utama

- **Cek Pembayaran & Anti-Fraud Otomatis:** Mendeteksi bukti transfer editan, duplikat kode QRIS, dan transaksi pending lengkap dengan *Fraud Risk Score (0–100)* dan tombol konfirmasi WhatsApp sekali klik.
- **Scan Foto Bukti Bayar (Vision OCR):** Validasi ketat keaslian bukti transfer/QRIS (menolak gambar non-struk), membaca nominal, asal bank/e-wallet, dan langsung mencocokkan ke mutasi.
- **Simulasi QRIS Masuk & Simulasi Fraud Live:** Memudahkan juri menguji alur webhook pembayaran sah dan deteksi fraud secara instan tanpa login.
- **Manajemen Stok, Margin & Draf PO Supplier:** Rekomendasi belanja stok kritis (atau stok antisipasi saat aman) lengkap dengan **Surat PO PDF** dan pesan WhatsApp siap kirim ke supplier.
- **Laporan & Grafik Penjualan (7 Hari & 30 Hari):** Grafik batang SVG Omzet vs Untung Bersih, produk terlaris, rasio QRIS vs Transfer & Beli di Tempat vs Online, serta **Estimasi Pajak UMKM (PPh Final 0,5% — PP 55/2022)** dengan indikator batas bebas pajak Rp500 juta/tahun.
- **Skor Kesiapan Kredit / KUR (0–100) + Export Resmi:** Export **Buku Kas PDF**, **Surat PO PDF**, dan **CSV Excel**.
- **Perintah Suara (`id-ID` / `en-US`) & Suara Baca Lembut (`🔊 TTS`) + Bilingual `ID / EN`:** Mendukung input perintah suara dan pembacaan ringkasan suara ramah di kedua mode, serta tombol bahasa Indonesia/Inggris.
- **Mode Simpel (Ramah Orang Tua / Gaptek):** 1 klik mengubah tampilan menjadi teks besar kontras tinggi dengan **visual keuangan ringkas (3 kartu + grafik 7 hari)**, kartu status stok gudang, dan bahasa AI tanpa istilah teknis.
- **WA Bot Auto-Confirm (Timer 1 Menit Demo / 3 Menit Normal):** Bot otomatis mengirim konfirmasi ke pembeli pada pesanan bermasalah, mengirim pengingat ke-2, dan otomatis membatalkan pesanan jika waktu habis tanpa balasan (+ tombol `Chat WA Asli`).
- **Stok Cadangan Gudang (`reserve_stock`):** Mencegah AI menyarankan belanja PO dobel ketika stok cadangan di gudang masih cukup untuk menghabiskan stok lama terlebih dahulu.

---

## 4. Tech Stack

| Komponen | Teknologi |
| --- | --- |
| Backend & API | Python 3.12+, FastAPI, Uvicorn, Pydantic |
| AI Agent & Vision | Google Gemini 3.5 Flash-Lite (Function Calling + Vision OCR) via `httpx` |
| Database | SQLite (persisten lokal, zero-setup) |
| Frontend | Vanilla HTML5, CSS3 (Light/Dark Mode, responsif desktop & HP), JavaScript + SVG Charts |
| Dokumen & Export | ReportLab (Buku Kas PDF & Supplier PO PDF), CSV UTF-8 |
| Deployment | Docker (`Dockerfile` siap deploy ke Render / Railway / Fly.io) |

---

## 5. Dataset Sintetis (Tanpa Data Sensitif)

Seluruh data pada aplikasi ini adalah **100% data sintetis/dummy** milik toko fiktif **Kopi & Roti Senja (UMKM Mikro)**:
- 6 SKU produk & bahan baku (harga jual, HPP modal, stok awal, batas minimum, supplier).
- 7 pesanan harian dengan skenario nyata (QRIS sah, Transfer editan, QRIS duplikat, QRIS pending) + 29 hari histori penjualan sintetis untuk analitik mingguan/bulanan.
- Tombol **Reset Demo** di bilah atas mengembalikan seluruh database ke kondisi awal kapan saja.

---

## 6. Cara Menjalankan Lokal

```bash
# 1. Clone repository
git clone https://github.com/Mandra0/niaga-agent.git
cd niaga-agent

# 2. Install dependensi
pip install -r requirements.txt

# 3. (Opsional) Konfigurasi Gemini API Key untuk live Function Calling & Vision OCR
cp .env.example .env
# Edit .env dan isi GEMINI_API_KEY=...

# 4. Jalankan server
uvicorn app.main:app --host 0.0.0.0 --port 8001
```

Buka `http://127.0.0.1:8001` di browser (**tanpa login**).

---

## 7. Pengujian Otomatis (Testing)

```bash
python -W default -m unittest discover -s tests -v
```

Mencakup pengujian end-to-end: alur Agentic HITL, kalkulasi Skor KUR, validasi penolakan gambar non-struk, edit item pesanan inline, simulasi QRIS webhook & fraud live, export PDF/CSV, analitik 7/30 hari + kalkulator PPh Final 0,5%, serta Q&A berbasis data toko.

---

## 8. Deployment Publik (Docker / Render / Railway)

Repository ini dilengkapi [Dockerfile](Dockerfile) yang membaca variabel lingkungan `PORT` secara otomatis:

```bash
docker build -t niaga-agent .
docker run -p 8001:8001 -e GEMINI_API_KEY=your_key niaga-agent
```

---

## 9. Deklarasi Penggunaan AI & Tim Pengembang

- **Pengembang:** Mario Krisna Mahendra (`github.com/Mandra0`) — Telkom University, Informatika.
- **Transparansi AI:** Proyek ini memanfaatkan Google Gemini 3.5 Flash-Lite sebagai mesin *Function Calling* & *Vision OCR* di runtime, serta bantuan asisten coding AI selama proses pengembangan sesuai panduan orisinalitas GDGoC IPB Tech League 2026.
