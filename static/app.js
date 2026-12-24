const form = document.getElementById("agent-form");
const input = document.getElementById("instruction-input");
const runBtn = document.getElementById("run-btn");
const resetBtn = document.getElementById("reset-btn");
const themeBtn = document.getElementById("theme-btn");
const simpleModeBtn = document.getElementById("simple-mode-btn");
const speakBtn = document.getElementById("speak-btn");
const simpleHub = document.getElementById("simple-hub");
const toggleToolsBtn = document.getElementById("toggle-tools-btn");
const toolsDrawer = document.getElementById("tools-drawer");
const simQrisBtn = document.getElementById("sim-qris-btn");
const simFraudBtn = document.getElementById("sim-fraud-btn");
const toast = document.getElementById("toast");

const summaryPanel = document.getElementById("summary-panel");
const agentSummary = document.getElementById("agent-summary");
const toggleTechBtn = document.getElementById("toggle-tech-btn");
const techTraceBox = document.getElementById("tech-trace-box");
const engineBadge = document.getElementById("engine-badge");
const traceSteps = document.getElementById("trace-steps");

const tabContext = document.getElementById("tab-context");
const tabContent = document.getElementById("tab-content");
const approvalList = document.getElementById("approval-list");
const pendingBadge = document.getElementById("pending-badge");

const manualOrderForm = document.getElementById("manual-order-form");
const receiptForm = document.getElementById("receipt-form");
const receiptBtn = document.getElementById("receipt-btn");
const csvForm = document.getElementById("csv-form");
const webhookInput = document.getElementById("webhook-input");
const webhookSaveBtn = document.getElementById("webhook-save-btn");

let overviewData = null;
let analyticsData = null;
let analyticsPeriod = "weekly";
let activeTab = "orders";
let currentLang = localStorage.getItem("niaga_lang") === "en" ? "en" : "id";
let simpleMode = localStorage.getItem("niaga_simple") === "true";
const expandedApprovals = new Set();
const activeWaBots = new Map(); // orderCode -> { durationSec, remainingSec, reminded, intervalId }

const UI_TEXT = {
  id: {
    cmdTitle: "Asisten AI Pembukuan, Stok & Cek Pembayaran UMKM",
    cmdSub: "Cukup klik atau ketik perintah. Asisten mengecek bukti bayar, stok, dan skor KUR—keputusan penting tetap menunggu persetujuan kamu.",
    cmdPlaceholder: "Ketik atau ucapkan perintah bebas, mis: Cek fraud hari ini, ide promo kopi susu, atau pajak bulan ini...",
    runBtn: "Jalankan Asisten",
    runningBtn: "Mengecek...",
    simpleOn: "Keluar Mode Simpel",
    simpleOff: "Mode Simpel",
    themeDark: "Mode Gelap",
    themeLight: "Mode Terang",
    summaryHeading: "Ringkasan Asisten Hari Ini",
    speakLabel: "🔊 Dengarkan",
    speakStop: "⏹ Berhenti",
    gateHeading: "Persetujuan Pemilik (Approval Gate)",
    simpleFinTitle: "Keuangan Toko Hari Ini & 7 Hari Terakhir",
    sfIn: "Uang Masuk Hari Ini",
    sfProfit: "Untung Bersih Hari Ini",
    sfCash: "Uang Aman di Kas",
    simpleStockTitle: "Status Stok Toko & Cadangan Gudang",
    simpleStockSub: "Tekan tombol + atau - bila Bapak/Ibu punya stok cadangan di gudang agar asisten tidak menyuruh beli barang dobel.",
    chips: [
      { label: "Audit Lengkap Harian", cmd: "Rekap harian: audit transaksi fraud QRIS/transfer, cek stok kritis, siapkan PO restock, dan susun buku kas" },
      { label: "Cek Fraud QRIS", cmd: "Audit transaksi hari ini dan deteksi bukti transfer atau QRIS yang mencurigakan" },
      { label: "Stok & Draf PO", cmd: "Analisis stok kritis dan buatkan draf PO restock ke supplier" },
      { label: "Tanya: Produk Paling Untung?", cmd: "Produk apa yang paling untung hari ini?" },
      { label: "Estimasi Pajak 0,5%", cmd: "Berapa estimasi pajak UMKM 0,5% dari omzet bulan ini?" },
    ],
  },
  en: {
    cmdTitle: "AI Bookkeeping, Inventory & Anti-Fraud Co-Pilot for MSMEs",
    cmdSub: "Click, type, or speak a command. The assistant audits payments, warehouse reserve stock, and KUR readiness—you approve every critical action.",
    cmdPlaceholder: "Type or speak freely, e.g. Audit today's QRIS payments, check low stock, or monthly tax estimate...",
    runBtn: "Run Assistant",
    runningBtn: "Checking...",
    simpleOn: "Exit Simple Mode",
    simpleOff: "Simple Mode",
    themeDark: "Dark Mode",
    themeLight: "Light Mode",
    summaryHeading: "Today's Assistant Summary",
    speakLabel: "🔊 Listen",
    speakStop: "⏹ Stop",
    gateHeading: "Owner Approval Gate (HITL)",
    simpleFinTitle: "Today's Finances & 7-Day Trend",
    sfIn: "Money Received Today",
    sfProfit: "Today's Net Profit",
    sfCash: "Safe Cash Balance",
    simpleStockTitle: "Shop & Warehouse Reserve Stock",
    simpleStockSub: "Tap + or - if you have backup stock in storage so the assistant avoids ordering duplicate supplies.",
    chips: [
      { label: "Full Daily Audit", cmd: "Daily recap: audit QRIS/transfer fraud, check critical stock, draft restock PO, and prepare daily ledger" },
      { label: "Check QRIS Fraud", cmd: "Audit today's transactions and detect suspicious transfer or QRIS receipts" },
      { label: "Stock & Draft PO", cmd: "Analyze critical stock and draft a supplier restock PO" },
      { label: "Ask: Top Profit Item?", cmd: "Which product is the most profitable today?" },
      { label: "0.5% Tax Estimate", cmd: "What is our 0.5% MSME tax estimate for this month?" },
    ],
  },
};

function ut(key) {
  return (UI_TEXT[currentLang] && UI_TEXT[currentLang][key]) || UI_TEXT.id[key] || key;
}

function stopSpeaking() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (speakBtn) {
    speakBtn.classList.remove("speaking");
    speakBtn.textContent = ut("speakLabel");
  }
}

function pickGentleVoice(langPrefix) {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const matching = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(langPrefix));
  if (!matching.length) return null;
  const preferredKeywords = ["gadis", "google bahasa", "natural", "samantha", "zira", "aria", "jenny", "female", "damayanti"];
  for (const kw of preferredKeywords) {
    const found = matching.find((v) => v.name.toLowerCase().includes(kw));
    if (found) return found;
  }
  return matching[0];
}

function speakText(text) {
  if (!("speechSynthesis" in window)) {
    showToast(currentLang === "en" ? "Browser does not support text-to-speech." : "Browser ini belum mendukung suara baca (TTS).");
    return;
  }
  if (window.speechSynthesis.speaking) {
    stopSpeaking();
    return;
  }
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return;
  const utter = new SpeechSynthesisUtterance(clean);
  const langCode = currentLang === "en" ? "en-US" : "id-ID";
  utter.lang = langCode;
  utter.rate = 0.94;
  utter.pitch = 1.02;
  const v = pickGentleVoice(currentLang === "en" ? "en" : "id");
  if (v) utter.voice = v;
  utter.onstart = () => {
    if (speakBtn) {
      speakBtn.classList.add("speaking");
      speakBtn.textContent = ut("speakStop");
    }
  };
  utter.onend = () => stopSpeaking();
  utter.onerror = () => stopSpeaking();
  window.speechSynthesis.speak(utter);
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function renderSimpleHub() {
  if (!simpleHub) return;
  simpleHub.hidden = !simpleMode;
  if (!simpleMode || !overviewData) return;

  const k = overviewData.kpis || {};
  document.getElementById("sf-val-in").textContent = rp(k.verified_revenue_idr);
  document.getElementById("sf-val-profit").textContent = rp(k.today_net_profit_idr);
  document.getElementById("sf-val-cash").textContent = rp(k.current_cash_idr);

  // Render simple 7-day financial bar chart
  const chartBox = document.getElementById("simple-chart-box");
  if (analyticsData && analyticsData.series && analyticsData.series.length) {
    const pts = analyticsData.series.slice(-7);
    const maxV = Math.max(100000, ...pts.map((d) => d.revenue_idr));
    const svgW = Math.max(460, pts.length * 70);
    const svgH = 165;
    const chartH = 105;
    const padT = 22;
    const bars = pts
      .map((d, i) => {
        const x = 14 + i * ((svgW - 28) / pts.length);
        const hRev = Math.max(6, Math.round((d.revenue_idr / maxV) * chartH));
        const hProf = Math.max(5, Math.round((d.profit_idr / maxV) * chartH));
        const yRev = padT + chartH - hRev;
        const yProf = padT + chartH - hProf;
        return `
          <rect x="${x + 4}" y="${yRev}" width="22" height="${hRev}" rx="4" fill="#0f766e"/>
          <rect x="${x + 28}" y="${yProf}" width="22" height="${hProf}" rx="4" fill="#f59e0b"/>
          <text x="${x + 27}" y="${yRev - 5}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--ink-sec)">${rpShort(d.revenue_idr)}</text>
          <text x="${x + 27}" y="${padT + chartH + 17}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink-muted)">${esc(d.label)}</text>
        `;
      })
      .join("");
    const leg1 = currentLang === "en" ? "Sales" : "Uang Masuk";
    const leg2 = currentLang === "en" ? "Net Profit" : "Untung Bersih";
    chartBox.innerHTML = `
      <div class="chart-legend" style="margin-bottom:6px">
        <span><i class="legend-dot" style="background:#0f766e"></i>${leg1}</span>
        <span><i class="legend-dot" style="background:#f59e0b"></i>${leg2}</span>
      </div>
      <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="${svgH}" style="min-width:420px;display:block">
        <line x1="12" y1="${padT + chartH}" x2="${svgW - 12}" y2="${padT + chartH}" stroke="var(--border)" stroke-width="1"/>
        ${bars}
      </svg>
    `;
  } else {
    chartBox.innerHTML = `<p class="empty-note">${currentLang === "en" ? "Loading 7-day financial chart..." : "Memuat grafik keuangan 7 hari..."}</p>`;
    loadAnalytics("weekly");
  }

  // Render Simple Stock & Reserve Cards
  const stockList = document.getElementById("simple-stock-list");
  stockList.innerHTML = (overviewData.products || [])
    .map((p) => {
      const reserve = Number(p.reserve_stock || 0);
      const eff = Number(p.stock) + reserve;
      const isLow = eff < p.min_stock;
      const covered = p.stock < p.min_stock && eff >= p.min_stock;
      const badgeCls = isLow ? "pill-danger" : "pill-ok";
      const badgeTxt = isLow
        ? currentLang === "en"
          ? "LOW STOCK"
          : "MAU HABIS"
        : covered
          ? currentLang === "en"
            ? "SAFE (RESERVE)"
            : "AMAN (ADA GUDANG)"
          : currentLang === "en"
            ? "SAFE"
            : "AMAN";
      const metaTxt =
        currentLang === "en"
          ? `Shop: ${p.stock} · Reserve: ${reserve} (Min ${p.min_stock})`
          : `Toko: ${p.stock} · Gudang: ${reserve} (Min ${p.min_stock})`;
      return `
        <div class="simple-stock-card">
          <div>
            <div class="simple-stock-name">${esc(p.name)}</div>
            <div class="simple-stock-meta">${metaTxt}</div>
            <span class="pill ${badgeCls}" style="margin-top:6px;display:inline-block">${badgeTxt}</span>
          </div>
          <div class="reserve-ctrl" title="Ubah stok cadangan gudang">
            <button type="button" class="reserve-btn" data-rsku="${esc(p.sku)}" data-rval="${Math.max(0, reserve - 2)}">−</button>
            <strong class="num" style="min-width:26px;text-align:center">${reserve}</strong>
            <button type="button" class="reserve-btn" data-rsku="${esc(p.sku)}" data-rval="${reserve + 2}">+</button>
          </div>
        </div>
      `;
    })
    .join("");

  stockList.querySelectorAll(".reserve-btn").forEach((btn) => {
    btn.addEventListener("click", () => updateReserveStock(btn.dataset.rsku, Number(btn.dataset.rval)));
  });
}

async function updateReserveStock(sku, newVal) {
  const res = await fetch(`/api/products/${encodeURIComponent(sku)}/reserve`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reserve_stock: Math.max(0, newVal) }),
  });
  const data = await res.json();
  if (res.ok) {
    renderOverview(data.overview);
    showToast(
      currentLang === "en"
        ? `Warehouse reserve for ${data.updated.name} updated to ${data.updated.reserve_stock} pcs.`
        : `Stok cadangan gudang ${data.updated.name} diubah jadi ${data.updated.reserve_stock} pcs.`
    );
  }
}

function applyUiLanguageAndMode() {
  document.documentElement.lang = currentLang;
  document.documentElement.setAttribute("data-simple", simpleMode ? "true" : "false");
  document.getElementById("cmd-title").textContent = ut("cmdTitle");
  document.querySelector(".cmd-sub").textContent = ut("cmdSub");
  input.placeholder = ut("cmdPlaceholder");
  if (!runBtn.disabled) runBtn.textContent = ut("runBtn");
  simpleModeBtn.textContent = simpleMode ? ut("simpleOn") : ut("simpleOff");
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  themeBtn.textContent = isDark ? ut("themeLight") : ut("themeDark");
  document.getElementById("summary-heading").textContent = ut("summaryHeading");
  document.getElementById("gate-heading").textContent = ut("gateHeading");
  document.getElementById("simple-fin-title").textContent = ut("simpleFinTitle");
  document.getElementById("sf-lbl-in").textContent = ut("sfIn");
  document.getElementById("sf-lbl-profit").textContent = ut("sfProfit");
  document.getElementById("sf-lbl-cash").textContent = ut("sfCash");
  document.getElementById("simple-stock-title").textContent = ut("simpleStockTitle");
  document.getElementById("simple-stock-sub").textContent = ut("simpleStockSub");
  if (speakBtn && !speakBtn.classList.contains("speaking")) {
    speakBtn.textContent = ut("speakLabel");
  }
  document.querySelectorAll(".lang-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.lang === currentLang);
  });
  const chipEls = document.querySelectorAll(".chip");
  ut("chips").forEach((c, i) => {
    if (chipEls[i]) {
      chipEls[i].textContent = c.label;
      chipEls[i].dataset.cmd = c.cmd;
    }
  });
  renderSimpleHub();
  if (overviewData) {
    renderApprovals(overviewData.approvals);
    renderTab();
  }
}

const TAB_DESCRIPTIONS = {
  orders:
    "<strong>Cek Pembayaran Otomatis:</strong> Daftar ini membandingkan bukti bayar dari pembeli (WhatsApp / Beli di Tempat) dengan uang yang benar-benar masuk di rekening &amp; QRIS. Jika nominal beda, bukti dipakai ulang, atau uang belum masuk, asisten langsung menghitung Fraud Risk Score agar toko tidak rugi.",
  analytics:
    "<strong>Laporan Penjualan &amp; Grafik:</strong> Melihat tren omzet &amp; untung bersih selama Mingguan (7 hari) atau Bulanan (30 hari), produk terlaris, perbandingan metode bayar (QRIS vs Transfer), serta ringkasan otomatis asisten. Data hari ini ikut terhitung live.",
  products:
    "<strong>Pantau Stok &amp; Keuntungan:</strong> Menampilkan sisa barang di toko dibandingkan batas aman minimum, plus harga modal dan harga jual. Jika stok hampir habis, asisten otomatis menghitungkan daftar belanja PO ke supplier dan dampak sisa kasnya.",
  ledgers:
    "<strong>Buku Kas Resmi Harian:</strong> Catatan pemasukan sah, modal barang (HPP), potongan biaya QRIS 0,7%, dan untung bersih harian. Data di sini hanya masuk setelah kamu klik Sah-kan, menaikkan Skor Kesiapan KUR, dan siap diunduh jadi PDF.",
  logs:
    "<strong>Catatan Aktivitas:</strong> Rekaman lengkap setiap pengecekan asisten AI, webhook terkirim, dan setiap keputusan pemilik toko—agar semua perubahan data selalu transparan.",
};

function rp(val) {
  return "Rp" + Number(val || 0).toLocaleString("id-ID");
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    toast.hidden = true;
  }, 5000);
}

function renderKpis(kpis) {
  if (!kpis) return;
  document.getElementById("kpi-cash").textContent = rp(kpis.current_cash_idr);
  document.getElementById("kpi-runway").textContent = `Cukup ~${kpis.runway_days} hari operasional`;
  document.getElementById("kpi-cash-po").textContent = rp(kpis.cash_after_pending_po_idr);
  document.getElementById("kpi-runway-po").textContent = `Sisa ~${kpis.runway_after_po_days} hari jika PO disetujui`;
  document.getElementById("kpi-kur").textContent = `${kpis.kur_score} / 100`;
  const kurBar = document.getElementById("kur-bar");
  if (kurBar) kurBar.style.width = `${Math.min(100, Math.max(0, kpis.kur_score))}%`;
  document.getElementById("kpi-kur-tier").textContent = kpis.kur_tier;
  document.getElementById("kpi-fraud").textContent = rp(kpis.held_fraud_idr);
}

function buildApprovalDetailHtml(a) {
  const p = a.payload || {};
  if (a.action_type === "HOLD_SUSPICIOUS_ORDER") {
    const order = (overviewData?.orders || []).find((o) => o.order_code === p.order_code);
    const curItem = order && order.items && order.items[0] ? order.items[0] : { sku: "KSA-01", qty: 1 };
    const prodOptions = (overviewData?.products || [])
      .map(
        (pr) =>
          `<option value="${esc(pr.sku)}" ${pr.sku === curItem.sku ? "selected" : ""}>${esc(pr.name)}</option>`
      )
      .join("");
    const mutText = order
      ? order.mutation_amount_idr !== null && order.mutation_amount_idr !== undefined
        ? `${rp(order.mutation_amount_idr)} (${order.mutation_note})`
        : order.mutation_note || "Belum masuk rekening"
      : "-";
    const signalsHtml = (p.signals || []).length
      ? `<ul class="signal-list">${p.signals.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`
      : "";
    return `
      <div class="detail-kv"><span class="detail-k">Tingkat Risiko Fraud</span><span class="detail-v num" style="color:var(--danger)">${p.fraud_score ?? "-"}/100 (${(p.fraud_score || 0) >= 80 ? "Rawan Fraud" : "Perlu Cek"})</span></div>
      <div class="detail-kv"><span class="detail-k">Kode Pesanan</span><span class="detail-v num">${esc(p.order_code)}</span></div>
      <div class="detail-kv"><span class="detail-k">Pembeli / Asal Bank</span><span class="detail-v">${esc(order?.customer_name || "-")} · ${esc(order?.channel || "-")}</span></div>
      <div class="detail-kv" style="flex-direction:column;align-items:stretch;gap:6px">
        <span class="detail-k">Barang Dipesan (bisa diubah)</span>
        <div class="mini-row">
          <select class="edit-sku" data-order="${esc(p.order_code)}" style="flex:1;height:28px;border-radius:5px;border:1px solid var(--border);background:var(--surface-alt);color:var(--ink);font-size:11.5px;padding:0 6px">${prodOptions}</select>
          <input class="edit-qty" data-order="${esc(p.order_code)}" type="number" min="1" value="${curItem.qty}" style="width:54px;height:28px;border-radius:5px;border:1px solid var(--border);background:var(--surface-alt);color:var(--ink);font-size:11.5px;padding:0 6px" />
          <button type="button" class="btn-secondary save-item-btn" data-order="${esc(p.order_code)}" style="height:28px;font-size:11.5px;padding:0 8px">Ubah</button>
        </div>
      </div>
      <div class="detail-kv"><span class="detail-k">Metode / Kode Ref</span><span class="detail-v num">${esc(order?.payment_method || "-")} · ${esc(order?.payment_ref || "-")}</span></div>
      <div class="detail-kv"><span class="detail-k">Nominal di Struk</span><span class="detail-v num">${rp(p.amount_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">Uang Masuk Bank</span><span class="detail-v num" style="color:var(--danger)">${esc(mutText)}</span></div>
      ${signalsHtml}
    `;
  }
  if (a.action_type === "APPROVE_RESTOCK_PO") {
    const kpis = overviewData?.kpis;
    const rows = (p.items || [])
      .map(
        (it) =>
          `<div class="detail-kv"><span class="detail-k">${esc(it.name)}</span><span class="detail-v num">+${it.suggested_qty} pcs · ${rp(it.est_cost_idr)}</span></div>`
      )
      .join("");
    const simRow = kpis
      ? `<div class="detail-kv"><span class="detail-k">Simulasi Kas Pasca-PO</span><span class="detail-v num" style="color:var(--accent)">${rp(kpis.cash_after_pending_po_idr)} (~${kpis.runway_after_po_days} hari)</span></div>`
      : "";
    return (
      rows +
      `<div class="detail-kv"><span class="detail-k">Supplier</span><span class="detail-v">${esc((p.suppliers || []).join(", "))}</span></div>` +
      `<div class="detail-kv"><span class="detail-k">Total Belanja PO</span><span class="detail-v num">${rp(p.total_cost_idr)}</span></div>` +
      simRow
    );
  }
  if (a.action_type === "FINALIZE_DAILY_LEDGER") {
    return `
      <div class="detail-kv"><span class="detail-k">Tanggal Pembukuan</span><span class="detail-v num">${esc(p.entry_date)}</span></div>
      <div class="detail-kv"><span class="detail-k">Pemasukan Sah</span><span class="detail-v num">${rp(p.verified_revenue_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">Modal Barang (HPP)</span><span class="detail-v num">${rp(p.estimated_cogs_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">Potongan QRIS (0,7%)</span><span class="detail-v num">${rp(p.mdr_fee_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">Untung Bersih</span><span class="detail-v num" style="color:var(--accent)">${rp(p.net_profit_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">Anomali Ditahan</span><span class="detail-v num" style="color:var(--danger)">${rp(p.flagged_amount_idr)}</span></div>
    `;
  }
  return `<code>${esc(JSON.stringify(p))}</code>`;
}

function renderOverview(data) {
  overviewData = data;
  document.getElementById("merchant-name").textContent = data.merchant;
  document.getElementById("cnt-orders").textContent = data.orders.length;
  document.getElementById("cnt-products").textContent = data.products.length;
  document.getElementById("cnt-ledgers").textContent = data.ledgers.length;
  document.getElementById("cnt-logs").textContent = data.audit_logs.length;
  if (webhookInput && document.activeElement !== webhookInput) {
    webhookInput.value = data.webhook_url || "";
  }
  renderKpis(data.kpis);
  renderApprovals(data.approvals);
  renderSimpleHub();
  if (activeTab === "analytics") {
    loadAnalytics(analyticsPeriod);
  } else {
    renderTab();
  }
}

function renderApprovals(approvals) {
  const pending = approvals.filter((a) => a.status === "pending");
  pendingBadge.textContent = `${pending.length} menunggu`;

  if (approvals.length === 0) {
    approvalList.innerHTML = `<p class="empty-note">Belum ada tindakan yang menunggu persetujuan. Klik "Audit Lengkap Harian" atau "Simulasi Fraud Live" di atas.</p>`;
    return;
  }

  approvalList.innerHTML = approvals
    .map((a) => {
      const isOpen = expandedApprovals.has(a.id);
      const p = a.payload || {};
      const fraudTag =
        a.action_type === "HOLD_SUSPICIOUS_ORDER" && p.fraud_score
          ? `<span class="pill ${p.fraud_score >= 80 ? "pill-danger" : "pill-warn"}">${p.fraud_score >= 80 ? "RAWAN FRAUD" : "PERLU CEK"}</span>`
          : a.risk_level === "high"
            ? `<span class="pill pill-danger">RAWAN</span>`
            : a.risk_level === "medium"
              ? `<span class="pill pill-warn">PERLU CEK</span>`
              : `<span class="pill pill-ok">AMAN</span>`;

      let extraLinks = "";
      if (a.status === "approved") {
        const links = [];
        if (p.wa_url) {
          const waText =
            a.action_type === "HOLD_SUSPICIOUS_ORDER"
              ? "Konfirmasi WA ke Pembeli"
              : "Kirim PO ke WA Supplier";
          links.push(`<a class="action-link-btn" href="${esc(p.wa_url)}" target="_blank" rel="noopener">${waText}</a>`);
        }
        if (a.action_type === "APPROVE_RESTOCK_PO") {
          links.push(`<a class="action-link-btn" href="/api/po/${a.id}/pdf" download>Unduh Surat PO PDF</a>`);
        }
        if (links.length) {
          extraLinks = `<div class="action-links">${links.join("")}</div>`;
        }
      }

      let statusHtml = "";
      if (a.action_type === "HOLD_SUSPICIOUS_ORDER") {
        const orderCode = p.order_code || "";
        const botState = activeWaBots.get(orderCode);
        if (a.status === "pending") {
          const waHref = p.wa_url ? `<a class="action-link-btn" href="${esc(p.wa_url)}" target="_blank" rel="noopener">${currentLang === "en" ? "Open Real WA" : "Chat WA Asli"}</a>` : "";
          let botPanel = "";
          if (botState) {
            const reminderBubble = botState.reminded
              ? `<div class="wabot-bubble reminder"><strong>WA Bot (${currentLang === "en" ? "2nd Reminder" : "Pengingat ke-2"}):</strong> ${
                  currentLang === "en"
                    ? `No reply yet for ${esc(orderCode)}. Order will auto-cancel if timer reaches 00:00.`
                    : `Belum ada balasan untuk ${esc(orderCode)}. Pesanan akan otomatis dibatalkan bila waktu habis.`
                }</div>`
              : "";
            botPanel = `
              <div class="wabot-box">
                <div class="wabot-timer-head">
                  <span>🤖 WA Bot ${currentLang === "en" ? "Waiting Reply" : "Menunggu Balasan"}</span>
                  <span class="wabot-clock" data-bot-clock="${esc(orderCode)}">${fmtClock(botState.remainingSec)}</span>
                </div>
                <div class="wabot-bubbles">
                  <div class="wabot-bubble"><strong>WA Bot:</strong> ${
                    currentLang === "en"
                      ? `Hi, please confirm payment for ${esc(orderCode)} (${rp(p.amount_idr)}) before timer ends so we can prepare your order.`
                      : `Halo Kak, mohon kirim bukti bayar sah untuk ${esc(orderCode)} (${rp(p.amount_idr)}) sebelum waktu habis agar pesanan bisa diproses.`
                  }</div>
                  ${reminderBubble}
                </div>
                <div class="wabot-controls">
                  <button type="button" class="btn-approve wabot-resolve-btn" data-order="${esc(orderCode)}" data-action="buyer_verified" style="font-size:11.5px;padding:5px 9px">${currentLang === "en" ? "Sim: Buyer Paid" : "Sim: Pembeli Bayar Sah"}</button>
                  <button type="button" class="btn-danger-solid wabot-resolve-btn" data-order="${esc(orderCode)}" data-action="timeout_cancel" style="font-size:11.5px;padding:5px 9px">${currentLang === "en" ? "Sim: Timeout Cancel" : "Sim: Timeout Batal"}</button>
                  ${waHref}
                </div>
              </div>
            `;
          } else {
            botPanel = `
              <div class="wabot-box">
                <div class="wabot-controls">
                  <select class="wabot-select" data-bot-dur="${esc(orderCode)}" aria-label="Durasi timer WA Bot">
                    <option value="1">${currentLang === "en" ? "Demo: 1 Min" : "Demo: 1 Menit"}</option>
                    <option value="3">${currentLang === "en" ? "Normal: 3 Min" : "Normal: 3 Menit"}</option>
                  </select>
                  <button type="button" class="btn-secondary wabot-start-btn" data-order="${esc(orderCode)}" style="height:32px;font-size:12px">🤖 ${currentLang === "en" ? "Start WA Bot" : "Jalankan WA Bot"}</button>
                  ${waHref}
                </div>
              </div>
            `;
          }
          statusHtml = `<div class="approval-btns">
               <button type="button" class="btn-danger-solid" data-id="${a.id}" data-dec="approved">${currentLang === "en" ? "Hold Order" : "Tahan Pesanan"}</button>
               <button type="button" class="btn-approve" data-id="${a.id}" data-dec="rejected">${currentLang === "en" ? "Valid &amp; Paid" : "Valid &amp; Sudah Dibayar"}</button>
             </div>${botPanel}`;
        } else if (a.status === "approved") {
          const isTimeout = (a.decided_note || "").toLowerCase().includes("timeout");
          statusHtml = `<span class="pill pill-danger">${isTimeout ? (currentLang === "en" ? "AUTO-CANCELLED (TIMEOUT)" : "AUTO-BATAL (WA BOT TIMEOUT)") : currentLang === "en" ? "ORDER HELD" : "PESANAN DITAHAN"}</span>${extraLinks}`;
        } else {
          statusHtml = `<span class="pill pill-ok">${currentLang === "en" ? "VALID · PAID" : "VALID · SUDAH DIBAYAR"}</span>`;
        }
      } else {
        const approveLabel =
          a.action_type === "APPROVE_RESTOCK_PO"
            ? "Setujui &amp; Tambah Stok"
            : a.action_type === "FINALIZE_DAILY_LEDGER"
              ? "Sah-kan Buku Kas"
              : "Setujui";
        const rejectLabel =
          a.action_type === "APPROVE_RESTOCK_PO" ? "Tunda Belanja" : "Batal";
        statusHtml =
          a.status === "pending"
            ? `<div class="approval-btns">
                 <button type="button" class="btn-approve" data-id="${a.id}" data-dec="approved">${approveLabel}</button>
                 <button type="button" class="btn-reject" data-id="${a.id}" data-dec="rejected">${rejectLabel}</button>
               </div>`
            : `<span class="pill ${a.status === "approved" ? "pill-ok" : "pill-warn"}">${a.status === "approved" ? "DISETUJUI" : "DITUNDA / DIBATALKAN"}</span>${extraLinks}`;
      }

      return `
        <article class="approval-card ${a.status !== "pending" ? "decided" : ""}">
          <button type="button" class="approval-header-btn" data-toggle="${a.id}" aria-expanded="${isOpen}">
            <div class="approval-top">
              <span class="approval-title">${esc(a.title)}</span>
              ${fraudTag}
            </div>
            <p class="approval-summary">${esc(a.summary)}</p>
            <span class="detail-toggle-hint">${isOpen ? "Sembunyikan rincian ▲" : "Klik untuk lihat rincian & bukti ▼"}</span>
          </button>
          <div class="approval-detail" ${isOpen ? "" : "hidden"}>
            ${buildApprovalDetailHtml(a)}
          </div>
          ${statusHtml}
        </article>
      `;
    })
    .join("");

  approvalList.querySelectorAll("button[data-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.toggle);
      if (expandedApprovals.has(id)) {
        expandedApprovals.delete(id);
      } else {
        expandedApprovals.add(id);
      }
      renderApprovals(overviewData.approvals);
    });
  });

  approvalList.querySelectorAll(".save-item-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const code = btn.dataset.order;
      const box = btn.closest(".approval-detail");
      const sku = box.querySelector(`.edit-sku[data-order="${code}"]`).value;
      const qty = Number(box.querySelector(`.edit-qty[data-order="${code}"]`).value) || 1;
      btn.disabled = true;
      const res = await fetch(`/api/orders/${encodeURIComponent(code)}/items`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sku, qty }),
      });
      const data = await res.json();
      if (res.ok) {
        renderOverview(data.overview);
        showToast(`Barang pesanan ${code} diperbarui menjadi ${sku} × ${qty}.`);
      } else {
        showToast(data.detail || "Gagal mengubah barang.");
      }
    });
  });

  approvalList.querySelectorAll("button[data-dec]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.id);
      const decision = btn.dataset.dec;
      btn.disabled = true;
      const res = await fetch(`/api/approvals/${id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (res.ok) {
        renderOverview(json.overview);
        showToast(json.outcome.effect + (json.outcome.webhook_sent ? " (Webhook terkirim!)" : ""));
      } else {
        showToast(json.detail || "Gagal memproses keputusan.");
      }
    });
  });

  approvalList.querySelectorAll(".wabot-start-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const code = btn.dataset.order;
      const sel = approvalList.querySelector(`.wabot-select[data-bot-dur="${code}"]`);
      const mins = Number(sel?.value || 1);
      await startWaBotSession(code, mins);
    });
  });

  approvalList.querySelectorAll(".wabot-resolve-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await resolveWaBotSession(btn.dataset.order, btn.dataset.action);
    });
  });
}

async function startWaBotSession(orderCode, durationMinutes) {
  if (activeWaBots.has(orderCode)) {
    clearInterval(activeWaBots.get(orderCode).intervalId);
  }
  await fetch(`/api/orders/${encodeURIComponent(orderCode)}/bot-start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ duration_minutes: durationMinutes }),
  });
  const totalSec = durationMinutes * 60;
  const remindAt = durationMinutes === 1 ? 30 : 60; // 30s left on 1-min demo; minute 2 (60s left) on 3-min normal
  const state = { durationSec: totalSec, remainingSec: totalSec, reminded: false, intervalId: null };
  state.intervalId = setInterval(() => {
    state.remainingSec -= 1;
    const clockEl = approvalList.querySelector(`[data-bot-clock="${orderCode}"]`);
    if (clockEl) clockEl.textContent = fmtClock(state.remainingSec);
    if (!state.reminded && state.remainingSec <= remindAt && state.remainingSec > 0) {
      state.reminded = true;
      renderApprovals(overviewData.approvals);
      showToast(
        currentLang === "en"
          ? `WA Bot sent 2nd reminder for ${orderCode}.`
          : `WA Bot mengirim pengingat ke-2 ke pembeli ${orderCode}.`
      );
    }
    if (state.remainingSec <= 0) {
      resolveWaBotSession(orderCode, "timeout_cancel");
    }
  }, 1000);
  activeWaBots.set(orderCode, state);
  renderApprovals(overviewData.approvals);
  showToast(
    currentLang === "en"
      ? `WA Bot started for ${orderCode} (${durationMinutes} min timer).`
      : `WA Bot aktif untuk ${orderCode} (batas waktu ${durationMinutes} menit).`
  );
}

async function resolveWaBotSession(orderCode, action) {
  const existing = activeWaBots.get(orderCode);
  if (existing) {
    clearInterval(existing.intervalId);
    activeWaBots.delete(orderCode);
  }
  const res = await fetch(`/api/orders/${encodeURIComponent(orderCode)}/bot-resolve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  const data = await res.json();
  if (res.ok) {
    renderOverview(data.overview);
    showToast(data.outcome.effect);
  } else {
    showToast(data.detail || "Gagal menyelesaikan sesi WA Bot.");
  }
}

function rpShort(val) {
  const n = Number(val || 0);
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "jt";
  if (n >= 1000) return Math.round(n / 1000) + "rb";
  return String(n);
}

async function loadAnalytics(period = analyticsPeriod) {
  analyticsPeriod = period;
  const res = await fetch(`/api/analytics?period=${encodeURIComponent(period)}`);
  if (res.ok) {
    analyticsData = await res.json();
    if (activeTab === "analytics") renderTab();
    if (simpleMode) renderSimpleHub();
  }
}

function renderAnalyticsTab() {
  if (!analyticsData) {
    tabContent.innerHTML = `<p class="empty-note">Memuat laporan &amp; grafik penjualan...</p>`;
    loadAnalytics(analyticsPeriod);
    return;
  }
  const s = analyticsData.summary;
  const series = analyticsData.series || [];
  const maxVal = Math.max(100000, ...series.map((d) => d.revenue_idr));

  // Build crisp SVG grouped bar chart (Revenue + Profit)
  const svgW = Math.max(520, series.length * 74);
  const svgH = 205;
  const padL = 14;
  const padB = 34;
  const padT = 26;
  const chartH = svgH - padB - padT;
  const slotW = (svgW - padL * 2) / Math.max(1, series.length);

  const barsSvg = series
    .map((d, idx) => {
      const x0 = padL + idx * slotW + slotW * 0.14;
      const bw = Math.min(24, slotW * 0.34);
      const revH = Math.max(4, Math.round((d.revenue_idr / maxVal) * chartH));
      const profH = Math.max(3, Math.round((d.profit_idr / maxVal) * chartH));
      const yRev = padT + chartH - revH;
      const yProf = padT + chartH - profH;
      const cx = x0 + bw + 2;
      return `
        <g>
          <rect x="${x0.toFixed(1)}" y="${yRev}" width="${bw.toFixed(1)}" height="${revH}" rx="4" fill="#0f766e"/>
          <rect x="${(x0 + bw + 4).toFixed(1)}" y="${yProf}" width="${bw.toFixed(1)}" height="${profH}" rx="4" fill="#f59e0b"/>
          <text x="${cx.toFixed(1)}" y="${Math.max(12, yRev - 6)}" text-anchor="middle" font-size="10" font-family="JetBrains Mono, monospace" fill="var(--ink-sec)">${rpShort(d.revenue_idr)}</text>
          <text x="${cx.toFixed(1)}" y="${svgH - 12}" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--ink-muted)">${esc(d.label)}</text>
        </g>
      `;
    })
    .join("");

  const maxProdRev = Math.max(1, ...(analyticsData.top_products || []).map((p) => p.est_revenue_idr));
  const topProdHtml = (analyticsData.top_products || [])
    .map((p) => {
      const pct = Math.max(10, Math.round((p.est_revenue_idr / maxProdRev) * 100));
      return `
        <div class="chart-row" style="grid-template-columns:150px minmax(0,1fr) 95px">
          <span class="chart-name">${esc(p.name)}</span>
          <div class="chart-track"><div class="chart-fill" style="width:${pct}%;background:var(--accent)"></div></div>
          <span class="chart-val">${rpShort(p.est_revenue_idr)} (${p.est_qty}x)</span>
        </div>
      `;
    })
    .join("");

  const tableRows = [...series]
    .reverse()
    .map(
      (d) => `
      <tr>
        <td data-label="Periode" class="num">${esc(d.full_label)}</td>
        <td data-label="Transaksi" class="num">${d.tx_count} order</td>
        <td data-label="Omzet" class="num">${rp(d.revenue_idr)}</td>
        <td data-label="Untung Bersih" class="num" style="color:var(--accent)"><strong>${rp(d.profit_idr)}</strong></td>
        <td data-label="Fraud Ditahan" class="num" style="color:${d.fraud_blocked_idr > 0 ? "var(--danger)" : "var(--ink-muted)"}">${rp(d.fraud_blocked_idr)}</td>
      </tr>
    `
    )
    .join("");

  tabContent.innerHTML = `
    <div class="analytics-bar">
      <strong style="font-size:14px">Periode Laporan Penjualan</strong>
      <div class="period-toggle">
        <button type="button" class="period-btn ${analyticsPeriod === "weekly" ? "active" : ""}" data-period="weekly">Mingguan (7 Hari)</button>
        <button type="button" class="period-btn ${analyticsPeriod === "monthly" ? "active" : ""}" data-period="monthly">Bulanan (30 Hari)</button>
      </div>
    </div>

    <div class="analytics-insight"><strong>Insight Asisten:</strong> ${esc(analyticsData.insight)}</div>

    <div class="mini-kpi-grid">
      <div class="mini-kpi"><span>Total Omzet (${s.growth_pct >= 0 ? "+" : ""}${s.growth_pct}%)</span><strong>${rp(s.total_revenue_idr)}</strong></div>
      <div class="mini-kpi"><span>Total Untung Bersih</span><strong style="color:var(--accent)">${rp(s.total_profit_idr)}</strong></div>
      <div class="mini-kpi"><span>Rata-Rata Harian</span><strong>${rp(s.avg_daily_revenue_idr)}</strong></div>
      <div class="mini-kpi"><span>Fraud Dicegah</span><strong style="color:var(--danger)">${rp(s.total_fraud_blocked_idr)}</strong></div>
    </div>

    ${
      analyticsData.tax_estimate
        ? `<div class="tax-card">
            <div class="tax-head">
              <div>
                <div class="tax-title">Estimasi Pajak UMKM · ${esc(analyticsData.tax_estimate.regulation)}</div>
                <div class="tax-note">${esc(analyticsData.tax_estimate.status_note)}</div>
              </div>
              <span class="pill ${analyticsData.tax_estimate.is_under_tax_free_limit ? "pill-ok" : "pill-warn"}">
                ${analyticsData.tax_estimate.is_under_tax_free_limit ? "BEBAS PAJAK (< Rp500 Jt/Thn)" : "SETOR 0,5%"}
              </span>
            </div>
            <div class="tax-metrics">
              <span>Omzet 30 Hari: <strong>${rp(analyticsData.tax_estimate.monthly_revenue_idr)}</strong></span>
              <span>Hitungan 0,5%/Bulan: <strong>${rp(analyticsData.tax_estimate.monthly_pph_idr)}</strong></span>
              <span>Proyeksi Setahun: <strong>${rp(analyticsData.tax_estimate.annual_projected_revenue_idr)}</strong></span>
            </div>
          </div>`
        : ""
    }

    <div class="svg-chart-wrap">
      <div class="chart-title">Grafik Tren Omzet vs Untung Bersih (${analyticsPeriod === "monthly" ? "Per Minggu — 30 Hari" : "Harian — 7 Hari"})</div>
      <div class="chart-legend">
        <span><i class="legend-dot" style="background:#0f766e"></i>Omzet Sah</span>
        <span><i class="legend-dot" style="background:#f59e0b"></i>Untung Bersih</span>
      </div>
      <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="${svgH}" style="min-width:${Math.min(svgW, 480)}px;display:block">
        <line x1="${padL}" y1="${padT + chartH}" x2="${svgW - padL}" y2="${padT + chartH}" stroke="var(--border)" stroke-width="1"/>
        ${barsSvg}
      </svg>
    </div>

    <div class="split-analytics">
      <div class="chart-card" style="margin-bottom:0">
        <div class="chart-title">Produk Terlaris &amp; Kontribusi Omzet</div>
        <div class="chart-rows">${topProdHtml}</div>
      </div>
      <div class="chart-card" style="margin-bottom:0">
        <div class="chart-title">Proporsi Metode Bayar &amp; Kanal Belanja</div>
        <div style="font-size:12px;font-weight:700;color:var(--ink-sec)">Metode Pembayaran</div>
        <div class="ratio-stack">
          <div style="width:${s.qris_pct}%;background:#0f766e"></div>
          <div style="width:${s.transfer_pct}%;background:#3b82f6"></div>
        </div>
        <div class="ratio-meta"><span>QRIS: <strong>${s.qris_pct}%</strong></span><span>Transfer Bank: <strong>${s.transfer_pct}%</strong></span></div>

        <div style="font-size:12px;font-weight:700;color:var(--ink-sec)">Asal Pesanan</div>
        <div class="ratio-stack">
          <div style="width:${s.dinein_pct}%;background:#f59e0b"></div>
          <div style="width:${s.online_pct}%;background:#14b8a6"></div>
        </div>
        <div class="ratio-meta" style="margin-bottom:0"><span>Beli di Tempat: <strong>${s.dinein_pct}%</strong></span><span>Online (WA): <strong>${s.online_pct}%</strong></span></div>
      </div>
    </div>

    <table class="data-table">
      <thead>
        <tr><th>Tanggal / Periode</th><th>Transaksi</th><th>Omzet</th><th>Untung Bersih</th><th>Fraud Ditahan</th></tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>
  `;

  tabContent.querySelectorAll(".period-btn").forEach((btn) => {
    btn.addEventListener("click", () => loadAnalytics(btn.dataset.period));
  });
}

function renderTab() {
  if (!overviewData) return;
  tabContext.innerHTML = TAB_DESCRIPTIONS[activeTab] || "";

  if (activeTab === "analytics") {
    renderAnalyticsTab();
    return;
  }

  if (activeTab === "orders") {
    tabContent.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>Kode</th><th>Pembeli</th><th>Metode / Ref</th><th>Klaim Pembeli</th><th>Uang Masuk Bank</th><th>Status</th></tr>
        </thead>
        <tbody>
          ${overviewData.orders
            .map((o) => {
              const cls =
                o.status === "verified"
                  ? "pill-ok"
                  : o.status === "held_fraud" || o.status === "cancelled_timeout"
                    ? "pill-danger"
                    : "pill-warn";
              const statusLabel =
                o.status === "verified"
                  ? "TERVERIFIKASI"
                  : o.status === "cancelled_timeout"
                    ? "BATAL (WA TIMEOUT)"
                    : o.status === "held_fraud"
                      ? "DITAHAN (FRAUD)"
                      : "PERLU CEK";
              const mutOk = o.mutation_amount_idr === o.claimed_amount_idr;
              const mutHtml =
                o.mutation_amount_idr !== null && o.mutation_amount_idr !== undefined
                  ? `<span class="num" style="color:${mutOk ? "var(--accent)" : "var(--danger)"}">${rp(o.mutation_amount_idr)}</span><div class="sub-meta">${esc(o.mutation_note)}</div>`
                  : `<span style="color:var(--danger);font-weight:700">${esc(o.mutation_note || "Belum masuk")}</span>`;
              const extra = o.flag_reason
                ? `<div class="sub-meta" style="color:var(--danger)">${esc(o.flag_reason)}</div>`
                : "";
              return `
                <tr>
                  <td data-label="Kode" class="num">${esc(o.order_code)}</td>
                  <td data-label="Pembeli"><div><strong>${esc(o.customer_name)}</strong><div class="sub-meta">${esc(o.channel)}</div></div></td>
                  <td data-label="Metode / Ref" class="num">${esc(o.payment_method)} · ${esc(o.payment_ref)}</td>
                  <td data-label="Klaim Pembeli" class="num">${rp(o.claimed_amount_idr)}</td>
                  <td data-label="Uang Masuk Bank"><div>${mutHtml}</div></td>
                  <td data-label="Status"><div><span class="pill ${cls}">${statusLabel}</span>${extra}</div></td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;
  } else if (activeTab === "products") {
    const maxMargin = Math.max(
      1,
      ...overviewData.products.map((p) => Math.max(0, p.price_idr - p.cost_idr))
    );
    const chartHtml = `
      <div class="chart-card">
        <div class="chart-title">Grafik Margin Keuntungan per Produk &amp; Indikator Stok</div>
        <div class="chart-rows">
          ${overviewData.products
            .map((p) => {
              const margin = Math.max(0, p.price_idr - p.cost_idr);
              const pct = margin > 0 ? Math.max(8, Math.round((margin / maxMargin) * 100)) : 5;
              const low = p.stock < p.min_stock;
              const barColor = low ? "var(--danger)" : "var(--accent)";
              const labelVal = margin > 0 ? `+${rp(margin)}/pcs` : "Bahan baku";
              return `
                <div class="chart-row">
                  <span class="chart-name">${esc(p.name)}</span>
                  <div class="chart-track"><div class="chart-fill" style="width:${pct}%;background:${barColor}"></div></div>
                  <span class="chart-val">${labelVal}</span>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
    tabContent.innerHTML =
      chartHtml +
      `
      <table class="data-table">
        <thead>
          <tr><th>SKU</th><th>Nama Produk</th><th>Toko / Min</th><th>Cadangan Gudang</th><th>Modal / Harga Jual</th><th>Status</th></tr>
        </thead>
        <tbody>
          ${overviewData.products
            .map((p) => {
              const reserve = Number(p.reserve_stock || 0);
              const eff = Number(p.stock) + reserve;
              const low = eff < p.min_stock;
              const covered = p.stock < p.min_stock && eff >= p.min_stock;
              return `
                <tr>
                  <td data-label="SKU" class="num">${esc(p.sku)}</td>
                  <td data-label="Produk"><div><strong>${esc(p.name)}</strong><div class="sub-meta">Supplier: ${esc(p.supplier)}</div></div></td>
                  <td data-label="Toko / Min" class="num">${p.stock} / ${p.min_stock}</td>
                  <td data-label="Cadangan Gudang">
                    <div class="reserve-ctrl">
                      <button type="button" class="reserve-btn tbl-reserve-btn" data-rsku="${esc(p.sku)}" data-rval="${Math.max(0, reserve - 2)}">−</button>
                      <span class="num" style="min-width:24px;text-align:center">${reserve}</span>
                      <button type="button" class="reserve-btn tbl-reserve-btn" data-rsku="${esc(p.sku)}" data-rval="${reserve + 2}">+</button>
                    </div>
                  </td>
                  <td data-label="Modal / Jual" class="num">${rp(p.cost_idr)} / ${rp(p.price_idr)}</td>
                  <td data-label="Status"><span class="pill ${low ? "pill-danger" : "pill-ok"}">${low ? "STOK KRITIS" : covered ? "AMAN (GUDANG)" : "AMAN"}</span></td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;
    tabContent.querySelectorAll(".tbl-reserve-btn").forEach((btn) => {
      btn.addEventListener("click", () => updateReserveStock(btn.dataset.rsku, Number(btn.dataset.rval)));
    });
  } else if (activeTab === "ledgers") {
    if (overviewData.ledgers.length === 0) {
      tabContent.innerHTML = `<p class="empty-note">Belum ada buku kas yang dikunci hari ini. Jalankan "Audit Lengkap Harian", lalu klik "Sah-kan Buku Kas" di panel kanan.</p>`;
      return;
    }
    tabContent.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>Tanggal</th><th>Pemasukan Sah</th><th>Modal (HPP)</th><th>Potongan QRIS</th><th>Untung Bersih</th><th>Anomali Ditahan</th></tr>
        </thead>
        <tbody>
          ${overviewData.ledgers
            .map(
              (l) => `
              <tr>
                <td data-label="Tanggal" class="num">${esc(l.entry_date)}</td>
                <td data-label="Pemasukan Sah" class="num">${rp(l.verified_revenue_idr)}</td>
                <td data-label="Modal (HPP)" class="num">${rp(l.estimated_cogs_idr)}</td>
                <td data-label="Potongan QRIS" class="num">${rp(l.mdr_fee_idr)}</td>
                <td data-label="Untung Bersih" class="num" style="color:var(--accent)"><strong>${rp(l.net_profit_idr)}</strong></td>
                <td data-label="Anomali Ditahan" class="num" style="color:var(--danger)">${rp(l.flagged_amount_idr)}</td>
              </tr>
            `
            )
            .join("")}
        </tbody>
      </table>
    `;
  } else {
    tabContent.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>Pelaku</th><th>Tindakan</th><th>Keterangan</th></tr>
        </thead>
        <tbody>
          ${overviewData.audit_logs
            .map(
              (l) => `
              <tr>
                <td data-label="Pelaku"><strong>${esc(l.actor)}</strong></td>
                <td data-label="Tindakan" class="num">${esc(l.event)}</td>
                <td data-label="Keterangan">${esc(l.detail)}</td>
              </tr>
            `
            )
            .join("")}
        </tbody>
      </table>
    `;
  }
}

function renderSummaryAndTrace(run) {
  summaryPanel.hidden = false;
  agentSummary.textContent = run.summary;
  engineBadge.textContent = run.engine_mode;
  traceSteps.innerHTML = run.trace
    .map(
      (s) => `
      <div class="trace-item">
        <div class="trace-top">
          <span class="trace-tool">Step ${s.step} · ${esc(s.tool)}()</span>
          <span class="trace-ms">${s.duration_ms} ms</span>
        </div>
        <p class="trace-reason">${esc(s.reason)}</p>
      </div>
    `
    )
    .join("");
}

async function runAgent(instruction) {
  stopSpeaking();
  runBtn.disabled = true;
  runBtn.textContent = ut("runningBtn");
  try {
    const res = await fetch("/api/agent/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instruction, lang: currentLang, simple_mode: simpleMode }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.detail || "Gagal menjalankan asisten.");
      return;
    }
    renderSummaryAndTrace(data.run);
    renderOverview(data.overview);
    showToast(
      currentLang === "en"
        ? "Check complete. Review approval cards on the right."
        : "Pengecekan selesai. Cek kartu persetujuan di kolom kanan."
    );
  } finally {
    runBtn.disabled = false;
    runBtn.textContent = ut("runBtn");
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const cmd = input.value.trim();
  if (cmd) runAgent(cmd);
});

const voiceBtn = document.getElementById("voice-btn");
if (voiceBtn) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let activeRec = null;
  voiceBtn.addEventListener("click", () => {
    if (!SpeechRec) {
      showToast("Browser ini belum mendukung Web Speech API suara. Ketik perintah langsung di kolom atau gunakan browser dengan dukungan mic.");
      return;
    }
    if (activeRec) {
      activeRec.stop();
      return;
    }
    const rec = new SpeechRec();
    rec.lang = currentLang === "en" ? "en-US" : "id-ID";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    activeRec = rec;
    voiceBtn.classList.add("listening");
    showToast(
      currentLang === "en"
        ? "Listening (English)... please speak your command."
        : "Mendengarkan suara (Bahasa Indonesia)... silakan ucapkan perintah."
    );
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        input.value = transcript;
        showToast(`Suara terbaca: "${transcript}"`);
        runAgent(transcript);
      }
    };
    rec.onerror = (ev) => {
      showToast(`Mic suara gagal (${ev.error || "izin ditolak"}). Pastikan izin mikrofon aktif.`);
    };
    rec.onend = () => {
      activeRec = null;
      voiceBtn.classList.remove("listening");
    };
    rec.start();
  });
}

document.querySelectorAll(".chip").forEach((c) => {
  c.addEventListener("click", () => {
    input.value = c.dataset.cmd;
    runAgent(c.dataset.cmd);
  });
});

document.querySelectorAll(".tab-btn").forEach((b) => {
  b.addEventListener("click", () => {
    activeTab = b.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    if (activeTab === "analytics") {
      loadAnalytics(analyticsPeriod);
    } else {
      renderTab();
    }
  });
});

toggleToolsBtn.addEventListener("click", () => {
  toolsDrawer.hidden = !toolsDrawer.hidden;
});

toggleTechBtn.addEventListener("click", () => {
  const isHidden = techTraceBox.hidden;
  techTraceBox.hidden = !isHidden;
  toggleTechBtn.textContent = isHidden
    ? "Sembunyikan Log Teknis Agen"
    : "Lihat Log Teknis Agen (untuk Juri)";
});

simQrisBtn.addEventListener("click", async () => {
  simQrisBtn.disabled = true;
  try {
    const res = await fetch("/api/demo/simulate-qris-in", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      renderOverview(data.overview);
      const msg =
        data.mode === "new_sale"
          ? `QRIS baru masuk: ${data.settled.order_code} (${data.settled.customer_name}, ${rp(data.settled.claimed_amount_idr)}) otomatis TERVERIFIKASI!`
          : `Webhook QRIS masuk: ${data.settled.order_code} (${data.settled.customer_name}, ${rp(data.settled.claimed_amount_idr)}) otomatis TERVERIFIKASI!`;
      showToast(msg);
    } else {
      showToast(data.detail || "Gagal mensimulasikan QRIS masuk.");
    }
  } finally {
    simQrisBtn.disabled = false;
  }
});

simFraudBtn.addEventListener("click", async () => {
  simFraudBtn.disabled = true;
  try {
    const res = await fetch("/api/demo/simulate-fraud", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      renderOverview(data.overview);
      showToast(`Simulasi order fraud ${data.simulated_order.order_code} masuk & langsung terdeteksi di Approval Gate!`);
    }
  } finally {
    simFraudBtn.disabled = false;
  }
});

const moItemsList = document.getElementById("mo-items-list");
const moAddItemBtn = document.getElementById("mo-add-item-btn");
const moAmount = document.getElementById("mo-amount");

const FALLBACK_PRODUCTS = [
  { sku: "KSA-01", name: "Kopi Susu Gula Aren 250ml", price_idr: 22000 },
  { sku: "MTC-02", name: "Matcha Oat Latte", price_idr: 26000 },
  { sku: "RST-03", name: "Roti Srikaya Panggang", price_idr: 16000 },
  { sku: "CRS-04", name: "Butter Croissant", price_idr: 24000 },
];

function getSellableProducts() {
  const prods = (overviewData?.products || []).filter((p) => p.price_idr > p.cost_idr);
  return prods.length ? prods : FALLBACK_PRODUCTS;
}

function syncManualAmount() {
  if (!moItemsList || !moAmount) return;
  const prods = getSellableProducts();
  let total = 0;
  moItemsList.querySelectorAll(".mo-item-row").forEach((row) => {
    const sku = row.querySelector(".mo-row-sku").value;
    const qty = Math.max(1, Number(row.querySelector(".mo-row-qty").value) || 1);
    const prod = prods.find((p) => p.sku === sku);
    if (prod) total += prod.price_idr * qty;
  });
  moAmount.value = total || 22000;
}

function addManualItemRow(defaultSku = "KSA-01", defaultQty = 1) {
  if (!moItemsList) return;
  const prods = getSellableProducts();
  const row = document.createElement("div");
  row.className = "mini-row mo-item-row";
  row.innerHTML = `
    <select class="mo-row-sku" aria-label="Barang">
      ${prods.map((p) => `<option value="${esc(p.sku)}" ${p.sku === defaultSku ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
    </select>
    <input class="mo-row-qty" type="number" min="1" value="${defaultQty}" style="max-width:60px" required />
    <button type="button" class="btn-ghost mo-remove-row" title="Hapus barang" style="padding:0 8px">×</button>
  `;
  row.querySelector(".mo-row-sku").addEventListener("change", syncManualAmount);
  row.querySelector(".mo-row-qty").addEventListener("input", syncManualAmount);
  row.querySelector(".mo-remove-row").addEventListener("click", () => {
    if (moItemsList.querySelectorAll(".mo-item-row").length > 1) {
      row.remove();
      syncManualAmount();
    }
  });
  moItemsList.appendChild(row);
  syncManualAmount();
}

if (moAddItemBtn) {
  moAddItemBtn.addEventListener("click", () => addManualItemRow("MTC-02", 1));
}
if (moItemsList && moItemsList.children.length === 0) {
  addManualItemRow("KSA-01", 1);
}

manualOrderForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const items = [];
  moItemsList.querySelectorAll(".mo-item-row").forEach((row) => {
    items.push({
      sku: row.querySelector(".mo-row-sku").value,
      qty: Math.max(1, Number(row.querySelector(".mo-row-qty").value) || 1),
    });
  });
  const res = await fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customer_name: document.getElementById("mo-name").value,
      channel: document.getElementById("mo-channel").value,
      payment_method: document.getElementById("mo-method").value,
      claimed_amount_idr: Number(moAmount.value),
      items,
    }),
  });
  const data = await res.json();
  if (res.ok) {
    manualOrderForm.reset();
    moItemsList.innerHTML = "";
    addManualItemRow("KSA-01", 1);
    toolsDrawer.hidden = true;
    renderOverview(data.overview);
    showToast(`Pesanan ${data.order.order_code} (${items.length} jenis barang, ref ${data.order.payment_ref}) masuk & muncul di Approval Gate.`);
  } else {
    showToast(data.detail || "Gagal menambah pesanan.");
  }
});

receiptForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = document.getElementById("receipt-file").files[0];
  if (!file) return;
  receiptBtn.disabled = true;
  receiptBtn.textContent = "Memindai struk...";
  try {
    const b64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const res = await fetch("/api/receipt/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        mime_type: file.type || "image/jpeg",
        image_base64: b64,
        sku: document.getElementById("rc-sku").value,
        qty: Number(document.getElementById("rc-qty").value) || 1,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      receiptForm.reset();
      toolsDrawer.hidden = true;
      renderOverview(data.overview);
      showToast(`Struk valid (${data.extracted.bank_or_wallet}): ${data.order.order_code} — ${rp(data.extracted.claimed_amount_idr)} (${data.extracted.payment_ref}).`);
    } else {
      showToast(data.detail || "Gambar ditolak: bukan bukti transfer atau struk QRIS.");
    }
  } finally {
    receiptBtn.disabled = false;
    receiptBtn.textContent = "Scan & Verifikasi Struk";
  }
});

csvForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = document.getElementById("csv-file").files[0];
  if (!file) {
    showToast("Pilih file .csv terlebih dahulu.");
    return;
  }
  const text = await file.text();
  const res = await fetch("/api/import/csv", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csv_text: text }),
  });
  const data = await res.json();
  if (res.ok) {
    csvForm.reset();
    renderOverview(data.overview);
    showToast(`${data.imported} pesanan dari CSV berhasil diimpor & diaudit.`);
  } else {
    showToast(data.detail || "Gagal mengimpor CSV.");
  }
});

webhookSaveBtn.addEventListener("click", async () => {
  const res = await fetch("/api/settings/webhook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ webhook_url: webhookInput.value }),
  });
  const data = await res.json();
  if (res.ok) {
    showToast(data.webhook_url ? "Webhook notifikasi berhasil disimpan." : "Webhook dinonaktifkan.");
  } else {
    showToast(data.detail || "URL webhook tidak valid.");
  }
});

resetBtn.addEventListener("click", async () => {
  const res = await fetch("/api/demo/reset", { method: "POST" });
  const data = await res.json();
  expandedApprovals.clear();
  summaryPanel.hidden = true;
  techTraceBox.hidden = true;
  renderOverview(data.overview);
  showToast("Data demo Kopi & Roti Senja dikembalikan ke kondisi awal.");
});

themeBtn.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme") || "light";
  const next = cur === "light" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", next);
  themeBtn.textContent = next === "dark" ? ut("themeLight") : ut("themeDark");
});

if (simpleModeBtn) {
  simpleModeBtn.addEventListener("click", () => {
    simpleMode = !simpleMode;
    localStorage.setItem("niaga_simple", simpleMode ? "true" : "false");
    applyUiLanguageAndMode();
    if (simpleMode) loadAnalytics("weekly");
    showToast(
      simpleMode
        ? currentLang === "en"
          ? "Simple Mode ON — large text, clean financials & simple AI wording."
          : "Mode Simpel AKTIF — teks besar, keuangan ringkas, & bahasa super mudah."
        : currentLang === "en"
          ? "Switched back to Full Dashboard."
          : "Kembali ke tampilan lengkap."
    );
  });
}

if (speakBtn) {
  speakBtn.addEventListener("click", () => {
    speakText(agentSummary.textContent);
  });
}

document.querySelectorAll(".lang-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    stopSpeaking();
    currentLang = btn.dataset.lang === "en" ? "en" : "id";
    localStorage.setItem("niaga_lang", currentLang);
    applyUiLanguageAndMode();
  });
});

applyUiLanguageAndMode();
fetch("/api/overview")
  .then((r) => r.json())
  .then((d) => {
    renderOverview(d);
    syncManualAmount();
    if (simpleMode) loadAnalytics("weekly");
  });
