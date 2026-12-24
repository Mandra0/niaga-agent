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
    gateDesc: "Klik kartu untuk melihat Fraud Score, bukti mutasi bank, atau daftar belanja sebelum kamu setujui.",
    btnTools: "+ Input / Scan Struk",
    btnSimQris: "Simulasi QRIS Masuk",
    btnSimFraud: "Simulasi Fraud Live",
    btnCsv: "CSV Excel",
    btnPdf: "Buku Kas PDF",
    btnReset: "Reset Demo",
    btnTechShow: "Lihat Log Teknis Agen (untuk Juri)",
    btnTechHide: "Sembunyikan Log Teknis Agen",
    kpiCash: "Saldo Kas Usaha",
    kpiCashPo: "Simulasi Kas Pasca-PO",
    kpiKur: "Skor Kesiapan Kredit / KUR",
    kpiFraud: "Potensi Kerugian Dicegah",
    kpiFraudSub: "Order bermasalah resmi ditahan",
    tabOrders: "Pesanan & Cek Bayar",
    tabAnalytics: "Laporan & Grafik",
    tabProducts: "Stok & Untung",
    tabLedgers: "Buku Kas Resmi",
    tabLogs: "Catatan Aktivitas",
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
    gateDesc: "Click any card to inspect Fraud Score, bank mutation proof, or restock items before approving.",
    btnTools: "+ Add Order / Scan Receipt",
    btnSimQris: "Simulate QRIS In",
    btnSimFraud: "Simulate Live Fraud",
    btnCsv: "Export CSV",
    btnPdf: "Cashbook PDF",
    btnReset: "Reset Demo",
    btnTechShow: "View Agent Tech Log (for Judges)",
    btnTechHide: "Hide Agent Tech Log",
    kpiCash: "Business Cash Balance",
    kpiCashPo: "Post-PO Cash Simulation",
    kpiKur: "KUR Credit Readiness Score",
    kpiFraud: "Potential Loss Prevented",
    kpiFraudSub: "Suspicious orders officially held",
    tabOrders: "Orders & Payments",
    tabAnalytics: "Reports & Charts",
    tabProducts: "Stock & Margin",
    tabLedgers: "Official Cashbook",
    tabLogs: "Activity Log",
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

let activeTtsAudio = null;
let lastTtsKey = "";
let lastTtsUrl = "";

function stopSpeaking() {
  if (activeTtsAudio) {
    try {
      activeTtsAudio.pause();
      activeTtsAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeTtsAudio = null;
  }
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (speakBtn) {
    speakBtn.disabled = false;
    speakBtn.classList.remove("speaking");
    speakBtn.textContent = ut("speakLabel");
  }
}

function detectTextLangClient(text) {
  const low = ` ${String(text || "").toLowerCase()} `;
  const idHits = [" hari ini ", " pesanan ", " untung ", " stok ", " pembeli ", " uang ", " rekening ", " sudah ", " tidak ", " toko ", " gudang ", " pajak ", " omzet ", " yang "].filter((w) => low.includes(w)).length;
  const enHits = [" today", " verified ", " orders ", " profit ", " stock ", " suspicious ", " revenue ", " please ", " approve", " warehouse ", " the ", " and ", " with "].filter((w) => low.includes(w)).length;
  if (idHits > enHits) return "id";
  if (enHits > idHits) return "en";
  return currentLang;
}

function speakBrowserFallback(clean, detectedLang) {
  if (!("speechSynthesis" in window)) {
    stopSpeaking();
    showToast(detectedLang === "en" ? "Text-to-speech unavailable." : "Suara baca tidak tersedia.");
    return;
  }
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = detectedLang === "en" ? "en-US" : "id-ID";
  utter.rate = 0.92;
  utter.pitch = 1.0;
  utter.onstart = () => {
    if (speakBtn) {
      speakBtn.disabled = false;
      speakBtn.classList.add("speaking");
      speakBtn.textContent = ut("speakStop");
    }
  };
  utter.onend = () => stopSpeaking();
  utter.onerror = () => stopSpeaking();
  window.speechSynthesis.speak(utter);
}

async function speakText(text) {
  if (activeTtsAudio || ("speechSynthesis" in window && window.speechSynthesis.speaking)) {
    stopSpeaking();
    return;
  }
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return;

  const detectedLang = detectTextLangClient(clean);
  const cacheKey = `${detectedLang}::${clean}`;

  if (speakBtn) {
    speakBtn.disabled = true;
    speakBtn.textContent = detectedLang === "en" ? "⏳ Loading voice..." : "⏳ Menyiapkan suara...";
  }

  try {
    let audioUrl = "";
    if (cacheKey === lastTtsKey && lastTtsUrl) {
      audioUrl = lastTtsUrl;
    } else {
      const res = await fetch("/api/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, lang: detectedLang }),
      });
      if (!res.ok) throw new Error("neural_tts_failed");
      const blob = await res.blob();
      if (lastTtsUrl) URL.revokeObjectURL(lastTtsUrl);
      lastTtsKey = cacheKey;
      lastTtsUrl = URL.createObjectURL(blob);
      audioUrl = lastTtsUrl;
    }

    const audio = new Audio(audioUrl);
    activeTtsAudio = audio;
    audio.onplay = () => {
      if (speakBtn) {
        speakBtn.disabled = false;
        speakBtn.classList.add("speaking");
        speakBtn.textContent = ut("speakStop");
      }
    };
    audio.onended = () => stopSpeaking();
    audio.onerror = () => stopSpeaking();
    await audio.play();
  } catch {
    speakBrowserFallback(clean, detectedLang);
  }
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
  const gateDescEl = document.getElementById("gate-desc");
  if (gateDescEl) gateDescEl.textContent = ut("gateDesc");
  document.getElementById("simple-fin-title").textContent = ut("simpleFinTitle");
  document.getElementById("sf-lbl-in").textContent = ut("sfIn");
  document.getElementById("sf-lbl-profit").textContent = ut("sfProfit");
  document.getElementById("sf-lbl-cash").textContent = ut("sfCash");
  document.getElementById("simple-stock-title").textContent = ut("simpleStockTitle");
  document.getElementById("simple-stock-sub").textContent = ut("simpleStockSub");
  if (toggleToolsBtn) toggleToolsBtn.textContent = ut("btnTools");
  if (simQrisBtn) simQrisBtn.textContent = ut("btnSimQris");
  if (simFraudBtn) simFraudBtn.textContent = ut("btnSimFraud");
  const csvDl = document.getElementById("csv-dl-btn");
  if (csvDl) csvDl.textContent = ut("btnCsv");
  const pdfDl = document.getElementById("pdf-dl-btn");
  if (pdfDl) pdfDl.textContent = ut("btnPdf");
  if (resetBtn) resetBtn.textContent = ut("btnReset");
  if (toggleTechBtn) toggleTechBtn.textContent = techTraceBox.hidden ? ut("btnTechShow") : ut("btnTechHide");
  const kCash = document.getElementById("kpi-lbl-cash");
  if (kCash) kCash.textContent = ut("kpiCash");
  const kCashPo = document.getElementById("kpi-lbl-cash-po");
  if (kCashPo) kCashPo.textContent = ut("kpiCashPo");
  const kKur = document.getElementById("kpi-lbl-kur");
  if (kKur) kKur.textContent = ut("kpiKur");
  const kFraud = document.getElementById("kpi-lbl-fraud");
  if (kFraud) kFraud.textContent = ut("kpiFraud");
  const kFraudSub = document.getElementById("kpi-fraud-sub");
  if (kFraudSub) kFraudSub.textContent = ut("kpiFraudSub");
  const tMap = { orders: "tabOrders", analytics: "tabAnalytics", products: "tabProducts", ledgers: "tabLedgers", logs: "tabLogs" };
  Object.entries(tMap).forEach(([k, tk]) => {
    const el = document.getElementById(`tlbl-${k}`);
    if (el) el.textContent = ut(tk);
  });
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
    renderKpis(overviewData.kpis);
    renderApprovals(overviewData.approvals);
    renderTab();
  }
}

const TAB_DESCRIPTIONS_EN = {
  orders:
    "<strong>Automatic Payment Verification:</strong> Compares customer payment claims (WhatsApp / Walk-in) against actual bank &amp; QRIS mutations. Flags amount mismatches, reused receipts, or unpaid orders with a Fraud Risk Score.",
  analytics:
    "<strong>Sales Reports &amp; Charts:</strong> View Weekly (7-day) or Monthly (30-day) revenue &amp; net profit trends, best-selling items, QRIS vs Transfer split, and automatic 0.5% MSME tax estimates merged live with today's orders.",
  products:
    "<strong>Stock &amp; Profit Monitor:</strong> Tracks shop stock, warehouse reserve stock, minimum thresholds, and product margins. Reserve stock prevents duplicate supplier POs.",
  ledgers:
    "<strong>Official Daily Cashbook:</strong> Verified income, COGS, 0.7% QRIS fee, and daily net profit. Locked only after Owner Approval, raising KUR Credit Readiness and exportable to PDF.",
  logs:
    "<strong>Activity Audit Log:</strong> Complete transparent trail of every AI tool check, WA Bot event, webhook delivery, and owner approval decision.",
};

function localizeMutationNote(note) {
  if (currentLang !== "en") return note || "Belum masuk";
  const m = String(note || "").toLowerCase();
  if (m.includes("cocok")) return "Matched";
  if (m.includes("selisih")) return "Amount mismatch";
  if (m.includes("duplikat")) return "Duplicate ref";
  if (m.includes("belum")) return "Not received";
  return note || "Not received";
}

function localizeApprovalCopy(a) {
  if (currentLang !== "en") return { title: a.title, summary: a.summary };
  const p = a.payload || {};
  if (a.action_type === "FINALIZE_DAILY_LEDGER") {
    return {
      title: `Lock Daily Cashbook (${p.entry_date || "Today"})`,
      summary: `Verified income ${rp(p.verified_revenue_idr)} | COGS ${rp(p.estimated_cogs_idr)} | QRIS fee ${rp(p.mdr_fee_idr)} | Net profit ${rp(p.net_profit_idr)} (holding ${rp(p.flagged_amount_idr)} suspicious orders).`,
    };
  }
  if (a.action_type === "APPROVE_RESTOCK_PO") {
    const items = p.items || [];
    const names = items.slice(0, 3).map((i) => i.name).join(", ") + (items.length > 3 ? "..." : "");
    const supCnt = (p.suppliers || []).length;
    return {
      title: `Approve Restock PO Draft (${items.length} SKUs — ${rp(p.total_cost_idr)})`,
      summary: `Restock ${items.length} low-stock items (${names}) from ${supCnt} supplier(s). Estimated total cost: ${rp(p.total_cost_idr)}.`,
    };
  }
  if (a.action_type === "HOLD_SUSPICIOUS_ORDER") {
    const order = (overviewData?.orders || []).find((o) => o.order_code === p.order_code);
    const cust = order?.customer_name || "Customer";
    const ref = order?.payment_ref || "-";
    const method = order?.payment_method || "Payment";
    const rLow = String(a.summary || p.reason || "").toLowerCase();
    let enSum = `Suspicious payment detected for ${p.order_code} (${rp(p.amount_idr)}). Verify bank mutation before releasing items.`;
    if (rLow.includes("duplikat") || rLow.includes("dipakai sebelumnya")) {
      enSum = `Receipt code ${ref} was already used on an earlier order. Buyer may be reusing an old screenshot — no new funds received.`;
    } else if (rLow.includes("selisih") || rLow.includes("nominal tidak cocok")) {
      enSum = `Amount mismatch: buyer claimed ${rp(p.amount_idr)}, but bank received ${rp(order?.mutation_amount_idr || 0)} — suspected edited transfer receipt.`;
    } else if (rLow.includes("belum masuk")) {
      enSum = `${method} payment with ref ${ref} has not appeared in bank mutations yet (pending or unpaid).`;
    }
    return {
      title: `Hold Order ${p.order_code} (${cust})`,
      summary: enSum,
    };
  }
  return { title: a.title, summary: a.summary };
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
  const isEn = currentLang === "en";
  document.getElementById("kpi-cash").textContent = rp(kpis.current_cash_idr);
  document.getElementById("kpi-runway").textContent = isEn
    ? `Covers ~${kpis.runway_days} operating days`
    : `Cukup ~${kpis.runway_days} hari operasional`;
  document.getElementById("kpi-cash-po").textContent = rp(kpis.cash_after_pending_po_idr);
  document.getElementById("kpi-runway-po").textContent = isEn
    ? `~${kpis.runway_after_po_days} days left if PO approved`
    : `Sisa ~${kpis.runway_after_po_days} hari jika PO disetujui`;
  document.getElementById("kpi-kur").textContent = `${kpis.kur_score} / 100`;
  const kurBar = document.getElementById("kur-bar");
  if (kurBar) kurBar.style.width = `${Math.min(100, Math.max(0, kpis.kur_score))}%`;
  const tierEn = kpis.kur_score >= 80 ? "Ready for KUR Loan" : kpis.kur_score >= 55 ? "Lock Daily Cashbook" : "Not Ready Yet";
  document.getElementById("kpi-kur-tier").textContent = isEn ? tierEn : kpis.kur_tier;
  document.getElementById("kpi-fraud").textContent = rp(kpis.held_fraud_idr);
}

function buildApprovalDetailHtml(a) {
  const isEn = currentLang === "en";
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
        ? `${rp(order.mutation_amount_idr)} (${localizeMutationNote(order.mutation_note)})`
        : localizeMutationNote(order.mutation_note)
      : "-";
    const signalsHtml = (p.signals || []).length
      ? `<ul class="signal-list">${p.signals.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`
      : "";
    return `
      <div class="detail-kv"><span class="detail-k">${isEn ? "Fraud Risk Level" : "Tingkat Risiko Fraud"}</span><span class="detail-v num" style="color:var(--danger)">${p.fraud_score ?? "-"}/100 (${(p.fraud_score || 0) >= 80 ? (isEn ? "High Risk" : "Rawan Fraud") : isEn ? "Needs Check" : "Perlu Cek"})</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "Order Code" : "Kode Pesanan"}</span><span class="detail-v num">${esc(p.order_code)}</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "Buyer / Channel" : "Pembeli / Asal Bank"}</span><span class="detail-v">${esc(order?.customer_name || "-")} · ${esc(order?.channel || "-")}</span></div>
      <div class="detail-kv" style="flex-direction:column;align-items:stretch;gap:6px">
        <span class="detail-k">${isEn ? "Ordered Item (editable)" : "Barang Dipesan (bisa diubah)"}</span>
        <div class="mini-row">
          <select class="edit-sku" data-order="${esc(p.order_code)}" style="flex:1;height:28px;border-radius:5px;border:1px solid var(--border);background:var(--surface-alt);color:var(--ink);font-size:11.5px;padding:0 6px">${prodOptions}</select>
          <input class="edit-qty" data-order="${esc(p.order_code)}" type="number" min="1" value="${curItem.qty}" style="width:54px;height:28px;border-radius:5px;border:1px solid var(--border);background:var(--surface-alt);color:var(--ink);font-size:11.5px;padding:0 6px" />
          <button type="button" class="btn-secondary save-item-btn" data-order="${esc(p.order_code)}" style="height:28px;font-size:11.5px;padding:0 8px">${isEn ? "Update" : "Ubah"}</button>
        </div>
      </div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "Method / Ref Code" : "Metode / Kode Ref"}</span><span class="detail-v num">${esc(order?.payment_method || "-")} · ${esc(order?.payment_ref || "-")}</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "Claimed on Receipt" : "Nominal di Struk"}</span><span class="detail-v num">${rp(p.amount_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "Bank Received" : "Uang Masuk Bank"}</span><span class="detail-v num" style="color:var(--danger)">${esc(mutText)}</span></div>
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
      ? `<div class="detail-kv"><span class="detail-k">${isEn ? "Post-PO Cash Simulation" : "Simulasi Kas Pasca-PO"}</span><span class="detail-v num" style="color:var(--accent)">${rp(kpis.cash_after_pending_po_idr)} (~${kpis.runway_after_po_days} ${isEn ? "days" : "hari"})</span></div>`
      : "";
    return (
      rows +
      `<div class="detail-kv"><span class="detail-k">${isEn ? "Suppliers" : "Supplier"}</span><span class="detail-v">${esc((p.suppliers || []).join(", "))}</span></div>` +
      `<div class="detail-kv"><span class="detail-k">${isEn ? "Total PO Cost" : "Total Belanja PO"}</span><span class="detail-v num">${rp(p.total_cost_idr)}</span></div>` +
      simRow
    );
  }
  if (a.action_type === "FINALIZE_DAILY_LEDGER") {
    return `
      <div class="detail-kv"><span class="detail-k">${isEn ? "Ledger Date" : "Tanggal Pembukuan"}</span><span class="detail-v num">${esc(p.entry_date)}</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "Verified Income" : "Pemasukan Sah"}</span><span class="detail-v num">${rp(p.verified_revenue_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "COGS (Cost)" : "Modal Barang (HPP)"}</span><span class="detail-v num">${rp(p.estimated_cogs_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "QRIS Fee (0.7%)" : "Potongan QRIS (0,7%)"}</span><span class="detail-v num">${rp(p.mdr_fee_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "Net Profit" : "Untung Bersih"}</span><span class="detail-v num" style="color:var(--accent)">${rp(p.net_profit_idr)}</span></div>
      <div class="detail-kv"><span class="detail-k">${isEn ? "Held Anomalies" : "Anomali Ditahan"}</span><span class="detail-v num" style="color:var(--danger)">${rp(p.flagged_amount_idr)}</span></div>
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
  const isEn = currentLang === "en";
  const pending = approvals.filter((a) => a.status === "pending");
  pendingBadge.textContent = isEn ? `${pending.length} pending` : `${pending.length} menunggu`;

  if (approvals.length === 0) {
    approvalList.innerHTML = `<p class="empty-note">${
      isEn
        ? 'No actions waiting for approval yet. Click "Full Daily Audit" or "Simulate Live Fraud" above.'
        : 'Belum ada tindakan yang menunggu persetujuan. Klik "Audit Lengkap Harian" atau "Simulasi Fraud Live" di atas.'
    }</p>`;
    return;
  }

  approvalList.innerHTML = approvals
    .map((a) => {
      const isOpen = expandedApprovals.has(a.id);
      const p = a.payload || {};
      const loc = localizeApprovalCopy(a);
      const fraudTag =
        a.action_type === "HOLD_SUSPICIOUS_ORDER" && p.fraud_score
          ? `<span class="pill ${p.fraud_score >= 80 ? "pill-danger" : "pill-warn"}">${p.fraud_score >= 80 ? (isEn ? "HIGH FRAUD" : "RAWAN FRAUD") : isEn ? "NEEDS CHECK" : "PERLU CEK"}</span>`
          : a.risk_level === "high"
            ? `<span class="pill pill-danger">${isEn ? "HIGH RISK" : "RAWAN"}</span>`
            : a.risk_level === "medium"
              ? `<span class="pill pill-warn">${isEn ? "NEEDS CHECK" : "PERLU CEK"}</span>`
              : `<span class="pill pill-ok">${isEn ? "SAFE" : "AMAN"}</span>`;

      let extraLinks = "";
      if (a.status === "approved") {
        const links = [];
        if (p.wa_url) {
          const waText =
            a.action_type === "HOLD_SUSPICIOUS_ORDER"
              ? isEn
                ? "Confirm Buyer via WA"
                : "Konfirmasi WA ke Pembeli"
              : isEn
                ? "Send PO to Supplier WA"
                : "Kirim PO ke WA Supplier";
          links.push(`<a class="action-link-btn" href="${esc(p.wa_url)}" target="_blank" rel="noopener">${waText}</a>`);
        }
        if (a.action_type === "APPROVE_RESTOCK_PO") {
          links.push(`<a class="action-link-btn" href="/api/po/${a.id}/pdf" download>${isEn ? "Download PO PDF" : "Unduh Surat PO PDF"}</a>`);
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
            ? isEn
              ? "Approve &amp; Add Stock"
              : "Setujui &amp; Tambah Stok"
            : a.action_type === "FINALIZE_DAILY_LEDGER"
              ? isEn
                ? "Lock Cashbook"
                : "Sah-kan Buku Kas"
              : isEn
                ? "Approve"
                : "Setujui";
        const rejectLabel =
          a.action_type === "APPROVE_RESTOCK_PO"
            ? isEn
              ? "Postpone"
              : "Tunda Belanja"
            : isEn
              ? "Cancel"
              : "Batal";
        statusHtml =
          a.status === "pending"
            ? `<div class="approval-btns">
                 <button type="button" class="btn-approve" data-id="${a.id}" data-dec="approved">${approveLabel}</button>
                 <button type="button" class="btn-reject" data-id="${a.id}" data-dec="rejected">${rejectLabel}</button>
               </div>`
            : `<span class="pill ${a.status === "approved" ? "pill-ok" : "pill-warn"}">${a.status === "approved" ? (isEn ? "APPROVED" : "DISETUJUI") : isEn ? "POSTPONED / CANCELLED" : "DITUNDA / DIBATALKAN"}</span>${extraLinks}`;
      }

      return `
        <article class="approval-card ${a.status !== "pending" ? "decided" : ""}">
          <button type="button" class="approval-header-btn" data-toggle="${a.id}" aria-expanded="${isOpen}">
            <div class="approval-top">
              <span class="approval-title">${esc(loc.title)}</span>
              ${fraudTag}
            </div>
            <p class="approval-summary">${esc(loc.summary)}</p>
            <span class="detail-toggle-hint">${isOpen ? (isEn ? "Hide details ▲" : "Sembunyikan rincian ▲") : isEn ? "Click to view details & proof ▼" : "Klik untuk lihat rincian & bukti ▼"}</span>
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

  const isEn = currentLang === "en";
  const topProd = (analyticsData.top_products || [])[0] || { name: "Kopi Susu Gula Aren", est_qty: 0 };
  const insightText = isEn
    ? `Over the last ${analyticsPeriod === "monthly" ? "30 days" : "7 days"}, verified revenue reached ${rp(s.total_revenue_idr)} (${s.growth_pct >= 0 ? "up" : "down"} ${Math.abs(s.growth_pct)}%) with ${rp(s.total_profit_idr)} net profit across ${s.total_tx} verified orders. Best seller: ${topProd.name} (~${topProd.est_qty} pcs), QRIS accounts for ${s.qris_pct}% of payments, and ${rp(s.total_fraud_blocked_idr)} in fraud was blocked.`
    : analyticsData.insight;

  const taxEst = analyticsData.tax_estimate;
  const taxNoteText =
    taxEst && isEn
      ? taxEst.is_under_tax_free_limit
        ? `Projected annual revenue (${rp(taxEst.annual_projected_revenue_idr)}) is under Indonesia's Rp500,000,000/yr MSME exemption threshold (Individual MSME = Rp0 Final Tax).`
        : `Projected annual revenue (${rp(taxEst.annual_projected_revenue_idr)}) exceeds Rp500M/yr — 0.5% MSME Final Tax applies (~${rp(taxEst.monthly_pph_idr)}/mo).`
      : taxEst?.status_note || "";

  tabContent.innerHTML = `
    <div class="analytics-bar">
      <strong style="font-size:14px">${isEn ? "Sales Report Period" : "Periode Laporan Penjualan"}</strong>
      <div class="period-toggle">
        <button type="button" class="period-btn ${analyticsPeriod === "weekly" ? "active" : ""}" data-period="weekly">${isEn ? "Weekly (7 Days)" : "Mingguan (7 Hari)"}</button>
        <button type="button" class="period-btn ${analyticsPeriod === "monthly" ? "active" : ""}" data-period="monthly">${isEn ? "Monthly (30 Days)" : "Bulanan (30 Hari)"}</button>
      </div>
    </div>

    <div class="analytics-insight"><strong>${isEn ? "Assistant Insight:" : "Insight Asisten:"}</strong> ${esc(insightText)}</div>

    <div class="mini-kpi-grid">
      <div class="mini-kpi"><span>${isEn ? "Total Revenue" : "Total Omzet"} (${s.growth_pct >= 0 ? "+" : ""}${s.growth_pct}%)</span><strong>${rp(s.total_revenue_idr)}</strong></div>
      <div class="mini-kpi"><span>${isEn ? "Total Net Profit" : "Total Untung Bersih"}</span><strong style="color:var(--accent)">${rp(s.total_profit_idr)}</strong></div>
      <div class="mini-kpi"><span>${isEn ? "Daily Average" : "Rata-Rata Harian"}</span><strong>${rp(s.avg_daily_revenue_idr)}</strong></div>
      <div class="mini-kpi"><span>${isEn ? "Fraud Blocked" : "Fraud Dicegah"}</span><strong style="color:var(--danger)">${rp(s.total_fraud_blocked_idr)}</strong></div>
    </div>

    ${
      taxEst
        ? `<div class="tax-card">
            <div class="tax-head">
              <div>
                <div class="tax-title">${isEn ? "MSME Tax Estimate · PP 55/2022 (0.5% Final Tax)" : "Estimasi Pajak UMKM · " + esc(taxEst.regulation)}</div>
                <div class="tax-note">${esc(taxNoteText)}</div>
              </div>
              <span class="pill ${taxEst.is_under_tax_free_limit ? "pill-ok" : "pill-warn"}">
                ${taxEst.is_under_tax_free_limit ? (isEn ? "TAX EXEMPT (< Rp500M/Yr)" : "BEBAS PAJAK (< Rp500 Jt/Thn)") : isEn ? "PAY 0.5%" : "SETOR 0,5%"}
              </span>
            </div>
            <div class="tax-metrics">
              <span>${isEn ? "30-Day Revenue:" : "Omzet 30 Hari:"} <strong>${rp(taxEst.monthly_revenue_idr)}</strong></span>
              <span>${isEn ? "0.5%/Month Calc:" : "Hitungan 0,5%/Bulan:"} <strong>${rp(taxEst.monthly_pph_idr)}</strong></span>
              <span>${isEn ? "Annual Projection:" : "Proyeksi Setahun:"} <strong>${rp(taxEst.annual_projected_revenue_idr)}</strong></span>
            </div>
          </div>`
        : ""
    }

    <div class="svg-chart-wrap">
      <div class="chart-title">${isEn ? "Revenue vs Net Profit Trend" : "Grafik Tren Omzet vs Untung Bersih"} (${analyticsPeriod === "monthly" ? (isEn ? "Weekly — 30 Days" : "Per Minggu — 30 Hari") : isEn ? "Daily — 7 Days" : "Harian — 7 Hari"})</div>
      <div class="chart-legend">
        <span><i class="legend-dot" style="background:#0f766e"></i>${isEn ? "Verified Revenue" : "Omzet Sah"}</span>
        <span><i class="legend-dot" style="background:#f59e0b"></i>${isEn ? "Net Profit" : "Untung Bersih"}</span>
      </div>
      <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="${svgH}" style="min-width:${Math.min(svgW, 480)}px;display:block">
        <line x1="${padL}" y1="${padT + chartH}" x2="${svgW - padL}" y2="${padT + chartH}" stroke="var(--border)" stroke-width="1"/>
        ${barsSvg}
      </svg>
    </div>

    <div class="split-analytics">
      <div class="chart-card" style="margin-bottom:0">
        <div class="chart-title">${isEn ? "Top-Selling Products & Revenue Share" : "Produk Terlaris & Kontribusi Omzet"}</div>
        <div class="chart-rows">${topProdHtml}</div>
      </div>
      <div class="chart-card" style="margin-bottom:0">
        <div class="chart-title">${isEn ? "Payment Method & Order Channel Split" : "Proporsi Metode Bayar & Kanal Belanja"}</div>
        <div style="font-size:12px;font-weight:700;color:var(--ink-sec)">${isEn ? "Payment Method" : "Metode Pembayaran"}</div>
        <div class="ratio-stack">
          <div style="width:${s.qris_pct}%;background:#0f766e"></div>
          <div style="width:${s.transfer_pct}%;background:#3b82f6"></div>
        </div>
        <div class="ratio-meta"><span>QRIS: <strong>${s.qris_pct}%</strong></span><span>${isEn ? "Bank Transfer:" : "Transfer Bank:"} <strong>${s.transfer_pct}%</strong></span></div>

        <div style="font-size:12px;font-weight:700;color:var(--ink-sec)">${isEn ? "Order Channel" : "Asal Pesanan"}</div>
        <div class="ratio-stack">
          <div style="width:${s.dinein_pct}%;background:#f59e0b"></div>
          <div style="width:${s.online_pct}%;background:#14b8a6"></div>
        </div>
        <div class="ratio-meta" style="margin-bottom:0"><span>${isEn ? "Walk-in / Dine-in:" : "Beli di Tempat:"} <strong>${s.dinein_pct}%</strong></span><span>Online (WA): <strong>${s.online_pct}%</strong></span></div>
      </div>
    </div>

    <table class="data-table">
      <thead>
        <tr><th>${isEn ? "Date / Period" : "Tanggal / Periode"}</th><th>${isEn ? "Orders" : "Transaksi"}</th><th>${isEn ? "Revenue" : "Omzet"}</th><th>${isEn ? "Net Profit" : "Untung Bersih"}</th><th>${isEn ? "Fraud Blocked" : "Fraud Ditahan"}</th></tr>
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
  const isEn = currentLang === "en";
  tabContext.innerHTML = (isEn ? TAB_DESCRIPTIONS_EN[activeTab] : TAB_DESCRIPTIONS[activeTab]) || "";

  if (activeTab === "analytics") {
    renderAnalyticsTab();
    return;
  }

  if (activeTab === "orders") {
    tabContent.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>${isEn ? "Code" : "Kode"}</th><th>${isEn ? "Customer" : "Pembeli"}</th><th>${isEn ? "Method / Ref" : "Metode / Ref"}</th><th>${isEn ? "Claimed" : "Klaim Pembeli"}</th><th>${isEn ? "Bank Received" : "Uang Masuk Bank"}</th><th>Status</th></tr>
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
                  ? isEn ? "VERIFIED" : "TERVERIFIKASI"
                  : o.status === "cancelled_timeout"
                    ? isEn ? "CANCELLED (WA TIMEOUT)" : "BATAL (WA TIMEOUT)"
                    : o.status === "held_fraud"
                      ? isEn ? "HELD (FRAUD)" : "DITAHAN (FRAUD)"
                      : isEn ? "NEEDS CHECK" : "PERLU CEK";
              const mutOk = o.mutation_amount_idr === o.claimed_amount_idr;
              const mutNote = localizeMutationNote(o.mutation_note);
              const mutHtml =
                o.mutation_amount_idr !== null && o.mutation_amount_idr !== undefined
                  ? `<span class="num" style="color:${mutOk ? "var(--accent)" : "var(--danger)"}">${rp(o.mutation_amount_idr)}</span><div class="sub-meta">${esc(mutNote)}</div>`
                  : `<span style="color:var(--danger);font-weight:700">${esc(mutNote)}</span>`;
              const extra = o.flag_reason
                ? `<div class="sub-meta" style="color:var(--danger)">${esc(o.flag_reason)}</div>`
                : "";
              const chLabel = isEn && o.channel === "Beli di Tempat" ? "Walk-in" : o.channel;
              return `
                <tr>
                  <td data-label="${isEn ? "Code" : "Kode"}" class="num">${esc(o.order_code)}</td>
                  <td data-label="${isEn ? "Customer" : "Pembeli"}"><div><strong>${esc(o.customer_name)}</strong><div class="sub-meta">${esc(chLabel)}</div></div></td>
                  <td data-label="${isEn ? "Method / Ref" : "Metode / Ref"}" class="num">${esc(o.payment_method)} · ${esc(o.payment_ref)}</td>
                  <td data-label="${isEn ? "Claimed" : "Klaim Pembeli"}" class="num">${rp(o.claimed_amount_idr)}</td>
                  <td data-label="${isEn ? "Bank Received" : "Uang Masuk Bank"}"><div>${mutHtml}</div></td>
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
        <div class="chart-title">${isEn ? "Profit Margin per Product & Stock Health" : "Grafik Margin Keuntungan per Produk & Indikator Stok"}</div>
        <div class="chart-rows">
          ${overviewData.products
            .map((p) => {
              const margin = Math.max(0, p.price_idr - p.cost_idr);
              const pct = margin > 0 ? Math.max(8, Math.round((margin / maxMargin) * 100)) : 5;
              const low = Number(p.stock) + Number(p.reserve_stock || 0) < p.min_stock;
              const barColor = low ? "var(--danger)" : "var(--accent)";
              const labelVal = margin > 0 ? `+${rp(margin)}/pcs` : isEn ? "Raw material" : "Bahan baku";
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
          <tr><th>SKU</th><th>${isEn ? "Product" : "Nama Produk"}</th><th>${isEn ? "Shop / Min" : "Toko / Min"}</th><th>${isEn ? "Warehouse Reserve" : "Cadangan Gudang"}</th><th>${isEn ? "Cost / Sell Price" : "Modal / Harga Jual"}</th><th>Status</th></tr>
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
                  <td data-label="${isEn ? "Product" : "Produk"}"><div><strong>${esc(p.name)}</strong><div class="sub-meta">Supplier: ${esc(p.supplier)}</div></div></td>
                  <td data-label="${isEn ? "Shop / Min" : "Toko / Min"}" class="num">${p.stock} / ${p.min_stock}</td>
                  <td data-label="${isEn ? "Warehouse Reserve" : "Cadangan Gudang"}">
                    <div class="reserve-ctrl">
                      <button type="button" class="reserve-btn tbl-reserve-btn" data-rsku="${esc(p.sku)}" data-rval="${Math.max(0, reserve - 2)}">−</button>
                      <span class="num" style="min-width:24px;text-align:center">${reserve}</span>
                      <button type="button" class="reserve-btn tbl-reserve-btn" data-rsku="${esc(p.sku)}" data-rval="${reserve + 2}">+</button>
                    </div>
                  </td>
                  <td data-label="${isEn ? "Cost / Sell" : "Modal / Jual"}" class="num">${rp(p.cost_idr)} / ${rp(p.price_idr)}</td>
                  <td data-label="Status"><span class="pill ${low ? "pill-danger" : "pill-ok"}">${low ? (isEn ? "LOW STOCK" : "STOK KRITIS") : covered ? (isEn ? "SAFE (RESERVE)" : "AMAN (GUDANG)") : isEn ? "SAFE" : "AMAN"}</span></td>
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
      tabContent.innerHTML = `<p class="empty-note">${
        isEn
          ? 'No daily cashbook locked yet. Run "Full Daily Audit", then click "Lock Cashbook" on the right panel.'
          : 'Belum ada buku kas yang dikunci hari ini. Jalankan "Audit Lengkap Harian", lalu klik "Sah-kan Buku Kas" di panel kanan.'
      }</p>`;
      return;
    }
    tabContent.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>${isEn ? "Date" : "Tanggal"}</th><th>${isEn ? "Verified Income" : "Pemasukan Sah"}</th><th>${isEn ? "COGS" : "Modal (HPP)"}</th><th>${isEn ? "QRIS Fee" : "Potongan QRIS"}</th><th>${isEn ? "Net Profit" : "Untung Bersih"}</th><th>${isEn ? "Held Fraud" : "Anomali Ditahan"}</th></tr>
        </thead>
        <tbody>
          ${overviewData.ledgers
            .map(
              (l) => `
              <tr>
                <td data-label="${isEn ? "Date" : "Tanggal"}" class="num">${esc(l.entry_date)}</td>
                <td data-label="${isEn ? "Verified Income" : "Pemasukan Sah"}" class="num">${rp(l.verified_revenue_idr)}</td>
                <td data-label="${isEn ? "COGS" : "Modal (HPP)"}" class="num">${rp(l.estimated_cogs_idr)}</td>
                <td data-label="${isEn ? "QRIS Fee" : "Potongan QRIS"}" class="num">${rp(l.mdr_fee_idr)}</td>
                <td data-label="${isEn ? "Net Profit" : "Untung Bersih"}" class="num" style="color:var(--accent)"><strong>${rp(l.net_profit_idr)}</strong></td>
                <td data-label="${isEn ? "Held Fraud" : "Anomali Ditahan"}" class="num" style="color:var(--danger)">${rp(l.flagged_amount_idr)}</td>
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
          <tr><th>${isEn ? "Actor" : "Pelaku"}</th><th>${isEn ? "Event" : "Tindakan"}</th><th>${isEn ? "Detail" : "Keterangan"}</th></tr>
        </thead>
        <tbody>
          ${overviewData.audit_logs
            .map(
              (l) => `
              <tr>
                <td data-label="${isEn ? "Actor" : "Pelaku"}"><strong>${esc(l.actor)}</strong></td>
                <td data-label="${isEn ? "Event" : "Tindakan"}" class="num">${esc(l.event)}</td>
                <td data-label="${isEn ? "Detail" : "Keterangan"}">${esc(l.detail)}</td>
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
  const MIC_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" x2="12" y1="19" y2="22" /></svg>`;
  const STOP_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>`;

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const isFirefox = navigator.userAgent.toLowerCase().includes("firefox");

  let voiceActive = false;
  let activeRec = null;
  let mediaRecorder = null;
  let mediaStream = null;
  let audioChunks = [];
  let recTimerId = null;
  let recSeconds = 0;
  let liveTranscribeBusy = false;
  let voiceSessionSeq = 0;
  let baseInputBeforeVoice = "";
  let finalVoiceBuffer = "";

  function resetVoiceUI() {
    voiceActive = false;
    clearInterval(recTimerId);
    recTimerId = null;
    voiceBtn.classList.remove("listening");
    voiceBtn.innerHTML = MIC_SVG;
    voiceBtn.title = currentLang === "en" ? "Voice Command (Click to speak)" : "Perintah Suara (Klik untuk bicara)";
  }

  function releaseMediaStream() {
    if (mediaStream) {
      mediaStream.getTracks().forEach((tr) => tr.stop());
      mediaStream = null;
    }
  }

  function stopVoiceImmediately() {
    if (activeRec) {
      const r = activeRec;
      activeRec = null;
      try {
        r.onend = null;
        r.onerror = null;
        r.onresult = null;
        r.stop();
        r.abort();
      } catch {
        // ignore abort race
      }
      resetVoiceUI();
      input.focus();
      showToast(
        currentLang === "en"
          ? "Voice stopped. Review or edit the command above, then click Run Assistant."
          : "Rekaman suara berhenti. Cek atau perbaiki teks di kolom, lalu klik Jalankan Asisten."
      );
      return;
    }

    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try {
        mediaRecorder.stop();
      } catch {
        releaseMediaStream();
        resetVoiceUI();
      }
      return;
    }

    releaseMediaStream();
    resetVoiceUI();
  }

  async function startMediaRecorderVoice() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast(
        currentLang === "en"
          ? "Microphone requires HTTPS or localhost permission in this browser."
          : "Mikrofon butuh izin browser (buka lewat localhost / HTTPS)."
      );
      return;
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      showToast(
        currentLang === "en"
          ? "Microphone permission denied. Please allow mic access in browser settings."
          : "Izin mikrofon ditolak. Aktifkan izin mic di ikon gembok/alamat browser."
      );
      return;
    }

    audioChunks = [];
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
        ? "audio/ogg;codecs=opus"
        : "";
    mediaRecorder = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream);
    voiceSessionSeq += 1;
    const mySession = voiceSessionSeq;
    baseInputBeforeVoice = input.value.trim();
    liveTranscribeBusy = false;
    voiceActive = true;
    recSeconds = 0;
    voiceBtn.classList.add("listening");
    voiceBtn.innerHTML = STOP_SVG;
    voiceBtn.title = currentLang === "en" ? "Click to STOP recording" : "Klik untuk BERHENTI merekam";

    showToast(
      currentLang === "en"
        ? "Recording live (00:00)... Text updates in the command box every ~2.5s. Click red button to stop."
        : "Merekam live (00:00)... Teks langsung muncul di kolom perintah tiap ~2,5 dtk. Klik tombol merah untuk stop."
    );
    recTimerId = setInterval(() => {
      recSeconds += 1;
      showToast(
        currentLang === "en"
          ? `Recording live (${fmtClock(recSeconds)})... Click red button to stop & edit.`
          : `Merekam live (${fmtClock(recSeconds)})... Klik tombol merah untuk berhenti & koreksi.`
      );
      if (recSeconds >= 25) stopVoiceImmediately();
    }, 1000);

    async function transcribeBlob(blob, actualMime, isFinal) {
      if (blob.size < 400) return false;
      const b64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      const cleanMime = (actualMime || "audio/webm").split(";")[0] || "audio/webm";
      const res = await fetch("/api/voice/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audio_base64: b64, mime_type: cleanMime, lang: currentLang }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      const txt = (data.transcript || "").trim();
      if (!txt) return false;
      if (mySession !== voiceSessionSeq) return false;
      if (!isFinal && !voiceActive) return false;
      input.value = [baseInputBeforeVoice, txt].filter(Boolean).join(" ");
      return true;
    }

    mediaRecorder.ondataavailable = async (ev) => {
      if (ev.data && ev.data.size > 0) {
        audioChunks.push(ev.data);
        // Live preview into command box while still recording (non-overlapping)
        if (voiceActive && !liveTranscribeBusy && audioChunks.length >= 1) {
          liveTranscribeBusy = true;
          try {
            const actualMime = mediaRecorder?.mimeType || "audio/webm";
            const snapBlob = new Blob(audioChunks, { type: actualMime });
            await transcribeBlob(snapBlob, actualMime, false);
          } catch {
            // ignore transient live chunk error; final pass on stop will capture full audio
          } finally {
            liveTranscribeBusy = false;
          }
        }
      }
    };

    mediaRecorder.onstop = async () => {
      const actualMime = mediaRecorder?.mimeType || "audio/webm";
      releaseMediaStream();
      mediaRecorder = null;
      resetVoiceUI();

      const blob = new Blob(audioChunks, { type: actualMime });
      audioChunks = [];
      if (blob.size < 400) {
        showToast(currentLang === "en" ? "Recording too short. Try speaking again." : "Rekaman terlalu singkat. Coba bicara lagi.");
        return;
      }

      showToast(currentLang === "en" ? "Finalizing voice text in command box..." : "Menyelesaikan teks suara di kolom perintah...");
      try {
        const ok = await transcribeBlob(blob, actualMime, true);
        if (!ok && !input.value.trim()) {
          showToast(currentLang === "en" ? "No clear speech detected. Please try again." : "Suara tidak terdengar jelas. Coba ulangi lebih dekat ke mic.");
          return;
        }
        input.focus();
        showToast(
          currentLang === "en"
            ? "Voice preview ready! Edit if needed, then click Run Assistant."
            : "Teks suara siap di kolom! Cek/koreksi dulu lalu klik Jalankan Asisten."
        );
      } catch {
        showToast("Gagal menghubungi layanan transkripsi suara.");
      }
    };

    // Emit audio chunks every 2.5s for live preview inside command box (even on Firefox!)
    mediaRecorder.start(2500);
  }

  function startSpeechApiVoice() {
    const rec = new SpeechRec();
    rec.lang = currentLang === "en" ? "en-US" : "id-ID";
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;

    baseInputBeforeVoice = input.value.trim();
    finalVoiceBuffer = "";
    activeRec = rec;
    voiceActive = true;
    voiceBtn.classList.add("listening");
    voiceBtn.innerHTML = STOP_SVG;
    voiceBtn.title = currentLang === "en" ? "Click to STOP listening" : "Klik untuk BERHENTI mendengar";

    showToast(
      currentLang === "en"
        ? "Listening live... Text appears in the input box. Click red button to stop & edit."
        : "Mendengarkan live... Teks langsung muncul di kolom. Klik tombol merah untuk berhenti & koreksi."
    );

    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const piece = ev.results[i][0]?.transcript || "";
        if (ev.results[i].isFinal) {
          finalVoiceBuffer += (finalVoiceBuffer ? " " : "") + piece.trim();
        } else {
          interim += piece;
        }
      }
      const combined = [baseInputBeforeVoice, finalVoiceBuffer, interim.trim()].filter(Boolean).join(" ");
      input.value = combined;
    };

    rec.onerror = (ev) => {
      const errCode = ev.error || "error";
      activeRec = null;
      resetVoiceUI();
      if (errCode === "network" || errCode === "service-not-allowed") {
        showToast(
          currentLang === "en"
            ? "Browser speech service unavailable — switching to direct mic recording..."
            : "Layanan speech browser tidak tersedia — beralih ke rekaman mic langsung..."
        );
        startMediaRecorderVoice();
        return;
      }
      if (errCode !== "aborted") {
        showToast(
          currentLang === "en"
            ? `Mic stopped (${errCode}). Check mic permission or edit text manually.`
            : `Mic berhenti (${errCode}). Pastikan izin mikrofon aktif.`
        );
      }
    };

    rec.onend = () => {
      if (activeRec === rec) {
        activeRec = null;
        resetVoiceUI();
        if (input.value.trim()) {
          input.focus();
          showToast(
            currentLang === "en"
              ? "Voice preview ready! Edit if needed, then click Run Assistant."
              : "Teks suara siap! Cek/koreksi dulu lalu klik Jalankan Asisten."
          );
        }
      }
    };

    try {
      rec.start();
    } catch {
      activeRec = null;
      resetVoiceUI();
      startMediaRecorderVoice();
    }
  }

  voiceBtn.addEventListener("click", () => {
    if (voiceActive || activeRec || (mediaRecorder && mediaRecorder.state !== "inactive")) {
      stopVoiceImmediately();
      return;
    }
    // Firefox lacks Google's SpeechRecognition backend -> use universal MediaRecorder + Gemini Audio directly
    if (SpeechRec && !isFirefox) {
      startSpeechApiVoice();
    } else {
      startMediaRecorderVoice();
    }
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
  toggleTechBtn.textContent = isHidden ? ut("btnTechHide") : ut("btnTechShow");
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
