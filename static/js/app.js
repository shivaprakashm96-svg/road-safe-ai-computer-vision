// ---------- core state ----------
const state = {
  user: null,
  lang: localStorage.getItem("lang") || "en",
  theme: localStorage.getItem("theme") || "light",
  locations: [],
  inspections: [],
  map: null,
  charts: {},
};

window.state = state;

const I18N = {
  en: {
    dashboard: "Dashboard", map: "Map", camera: "Live Detection", drone: "Drone Mode",
    history: "History", reports: "Reports", predict: "Prediction", login: "Login",
    register: "Create public account", demoCreds: "Demo: kowshika/admin123 · engineer/eng123 · public/pub123",
    ledger: "Audit Ledger", leaderboard: "Leaderboard",
    logout: "Logout", voice: "Voice", startCam: "Start Camera", capture: "Capture & Detect",
    upload: "Upload Image", area: "Area / Street", notes: "Notes (optional)",
    startHint: "Start the camera or upload a road photo to run AI detection",
    myLoc: "My Location", droneSub: "Aerial road scan of Coimbatore zone (simulated feed)",
    droneHint: "Drone feed will appear here. Coimbatore drone access granted for survey mode.",
    listening: "Listening... speak now",
    openReport: "Open Report",
    loginTag: "Sign in to scan, predict & fix road damage",
  },
  ta: {
    dashboard: "டாஷ்போர்டு", map: "வரைபடம்", camera: "நேரடி கண்டறிதல்", drone: "ட்ரோன் முறை",
    history: "வரலாறு", reports: "அறிக்கைகள்", predict: "முன்னறிவிப்பு", login: "உள்நுழைக",
    register: "பொது கணக்கு உருவாக்கு", demoCreds: "டெமோ: kowshika/admin123 · engineer/eng123 · public/pub123",
    ledger: "தணிக்கை பதிவேடு", leaderboard: "மேலிலோப் பட்டியல்",
    logout: "வெளியேறு", voice: "குரல்", startCam: "கேமரா தொடங்கு", capture: "படம் & கண்டறி",
    upload: "படத்தை பதிவேற்று", area: "பகுதி / தெரு", notes: "குறிப்புகள் (விருப்பம்)",
    startHint: "AI கண்டறிதலுக்கு கேமராவைத் தொடங்கவும் அல்லது சாலை புகைப்படத்தை பதிவேற்றவும்",
    myLoc: "என் இடம்", droneSub: "கோவை மண்டலத்தின் வான்வழி சாலை ஸ்கேன்",
    droneHint: "ட்ரோன் காட்சி இங்கே தோன்றும். கோவை ட்ரோன் அணுகல் வழங்கப்பட்டது.",
    listening: "கேட்கிறேன்... பேசுங்கள்",
    openReport: "அறிக்கையை திற",
    loginTag: "சாலை சேதத்தை ஸ்கேன், கணிப்பு & சரிசெய்ய உள்நுழைக",
  },
  hi: {
    dashboard: "डैशबोर्ड", map: "नक्शा", camera: "लाइव जांच", drone: "ड्रोन मोड",
    history: "इतिहास", reports: "रिपोर्ट", predict: "पूर्वानुमान", login: "लॉगिन",
    register: "सार्वजनिक खाता बनाएं", demoCreds: "डेमो: kowshika/admin123 · engineer/eng123 · public/pub123",
    ledger: "ऑडिट लेज़र", leaderboard: "लीडरबोर्ड",
    logout: "लॉगआउट", voice: "आवाज़", startCam: "कैमरा शुरू करें", capture: "फोटो और जांच",
    upload: "फोटो अपलोड करें", area: "क्षेत्र / सड़क", notes: "नोट (वैकल्पिक)",
    startHint: "AI जांच के लिए कैमरा शुरू करें या सड़क की फोटो अपलोड करें",
    myLoc: "मेरा स्थान", droneSub: "कोयंबटूर क्षेत्र का हवाई सड़क सर्वेक्षण",
    droneHint: "ड्रोन फ़ीड यहां दिखाई देगा। सर्वेक्षण मोड के लिए ड्रोन एक्सेस दिया गया है।",
    listening: "सुन रहा हूँ... बोलिए",
    openReport: "रिपोर्ट खोलें",
    loginTag: "सड़क क्षति को स्कैन, अनुमान & मरम्मत के लिए लॉगिन करें",
  },
};

const t = (k) => I18N[state.lang][k] || I18N.en[k] || k;

const NAV = [
  ["dashboard", "fa-gauge-high", "dashboard"],
  ["map", "fa-map-location-dot", "map"],
  ["camera", "fa-video", "camera"],
  ["drone", "fa-helicopter", "drone"],
  ["history", "fa-clock-rotate-left", "history"],
  ["gallery", "fa-images", "gallery"],
  ["reports", "fa-file-lines", "reports"],
  ["districts", "fa-building-shield", "districts"],
  ["predict", "fa-chart-line", "predict"],
  ["leaderboard", "fa-trophy", "leaderboard"],
  ["ledger", "fa-link", "ledger"],
];
const MOBNAV = [
  ["dashboard", "fa-gauge-high", "dashboard"],
  ["map", "fa-map-location-dot", "map"],
  ["camera", "fa-video", "camera"],
  ["gallery", "fa-images", "gallery"],
  ["history", "fa-clock-rotate-left", "history"],
];

const $ = (id) => document.getElementById(id);
const api = async (url, opts = {}) => {
  const r = await fetch(url, opts);
  if (r.status === 401) { showLogin(); throw new Error("login"); }
  if (r.status === 403) { alert("You don't have permission for this action"); throw new Error("forbidden"); }
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || r.status); }
  return r.json();
};

// ---------- init ----------
async function init() {
  applyTheme();
  if (!localStorage.getItem("lang")) {
    const l = (navigator.language || "en").toLowerCase();
    state.lang = l.startsWith("ta") ? "ta" : l.startsWith("hi") ? "hi" : "en";
    localStorage.setItem("lang", state.lang);
  }
  applyLang();
  buildNav();
  initLoginFX();
  try {
    const me = await api("/api/me");
    if (me.user) { state.user = me.user; showApp(); }
    else showLogin();
  } catch { showLogin(); }
  initChat();
}

// ---------- login stage effects ----------
let _sentryCount = 0;
function initLoginFX() {
  const wrap = $("view-login");
  if (!wrap || wrap.dataset.fx) return;
  wrap.dataset.fx = "1";
  // rising road-glyph particles
  const host = $("particles");
  if (host) {
    const glyphs = ["🛣️", "🕳️", "🚧", "🛑", "🚗", "⛔", "🛞"];
    for (let i = 0; i < 26; i++) {
      const p = document.createElement("i");
      p.textContent = glyphs[i % glyphs.length];
      p.style.left = Math.random() * 100 + "vw";
      p.style.fontSize = (14 + Math.random() * 22) + "px";
      p.style.animationDuration = (9 + Math.random() * 14) + "s";
      p.style.animationDelay = (-Math.random() * 20) + "s";
      host.appendChild(p);
    }
  }
  // sentinel live counter
  const el = $("sentry-count");
  if (el && !_sentryCount) {
    try { api("/api/stats").then(s => { _sentryCount = 1; el.textContent = s.damage + " damages tracked"; }); } catch (e) { }
  }
  // subtle 3D tilt
  const card = $("login-card");
  let raf = null;
  document.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    const dx = (e.clientX - r.left) / r.width - .5;
    const dy = (e.clientY - r.top) / r.height - .5;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { card.style.transform = `rotateY(${dx * 7}deg) rotateX(${-dy * 7}deg)`; });
  });
  card.addEventListener("pointerleave", () => { cancelAnimationFrame(raf); card.style.transform = "rotateY(0deg) rotateX(0deg)"; });
  // cursor-tracking robot head
  const robot = $("robot");
  if (robot) {
    const min = (v, m) => Math.max(-m, Math.min(m, v));
    document.addEventListener("pointermove", (e) => {
      const r = robot.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      // -1..1 offset from robot center
      const nx = (e.clientX - cx) / (window.innerWidth / 2);
      const ny = (e.clientY - cy) / (window.innerHeight / 2);
      robot.style.setProperty("--rx", (nx * 28).toFixed(1));   // turn left/right (Y-axis rotation)
      robot.style.setProperty("--ry", (-ny * 16).toFixed(1));  // tilt up/down (X-axis rotation)
      // move pupils slightly toward cursor
      robot.querySelectorAll(".robot-eye .pupil").forEach(p => {
        p.style.transform = `translate(${(nx * 7).toFixed(1)}px, ${(ny * 6).toFixed(1)}px)`;
      });
    });
  }
  // enter-to-login on password
  $("lpass").addEventListener("keydown", e => { if (e.key === "Enter") doLogin(); });
  $("lkey").addEventListener("keydown", e => { if (e.key === "Enter") doLogin(); });
  wireOtpBoxes();
  pickRole(selectedRole);
}

function buildNav() {
  $("nav").innerHTML = NAV.map(([id, icon, key]) =>
    `<a id="nav-${id}" ${id === "ledger" ? 'href="/ledger" target="_blank"' : `onclick="go('${id}')"`}><i class="fa-solid ${icon}"></i><span data-i18n="${key}">${t(key)}</span></a>`).join("");
  $("mobnav").innerHTML = MOBNAV.map(([id, icon, key]) =>
    `<a id="mnav-${id}" onclick="go('${id}')"><i class="fa-solid ${icon}"></i>${t(key)}</a>`).join("");
  document.querySelectorAll("[data-i18n]").forEach(el => el.textContent = t(el.dataset.i18n));
}

function showLogin() {
  $("view-login").classList.remove("hidden");
  $("view-app").classList.add("hidden");
  initLoginFX();
  pickRole(selectedRole);
}
function showApp() {
  $("view-login").classList.add("hidden");
  $("view-app").classList.remove("hidden");
  $("mobnav").classList.remove("hidden");
  $("mob-open").classList.add("hidden");
  $("site-footer") && $("site-footer").classList.remove("hidden");
  $("user-chip").textContent = `👤 ${state.user.name} (${state.user.role})`;
  const pTrack = $("phone-track-ctl");
  if (pTrack) pTrack.style.display = state.user.role === "public" ? "none" : "flex";
  go("dashboard");
  loadLocations();
  loadStats();
}

// ---------- routing ----------
function go(view) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const el = $(`view-${view}`);
  if (!el) return;
  el.classList.add("active");
  const titles = { dashboard: "Dashboard", map: "Tamil Nadu Map",
    camera: "Live Camera Detection", drone: "Drone Survey - Coimbatore", history: "Inspection History",
    reports: "Reports", predict: "AI Deterioration Prediction", report: "Inspection Report",
    gallery: "Detection Photo Wall", districts: "District Oversight" };
  $("page-title").textContent = titles[view] || "RoadSafe AI";
  document.querySelectorAll(".nav a, #mobnav a").forEach(a => a.classList.remove("active"));
  const n = $(`nav-${view}`); if (n) n.classList.add("active");
  const m = $(`mnav-${view}`); if (m) m.classList.add("active");
  $("sidebar").classList.remove("open");
  $("mob-open").classList.add("hidden");
  if (view === "map") { initMap(); setTimeout(() => { if (state.map) state.map.invalidateSize(); }, 200); loadRouteOptions(); if (state.user) loadZones(); }
  if (view === "history") { loadHistory(); fillTrendAreas(); }
  if (view === "reports") loadReportPreview();
  if (view === "camera") { fillAreaSelect("cam-area"); loadIpcam(); }
  if (view === "drone") fillAreaSelect("drone-area");
  if (view === "predict") fillAreaSelect("pred-area", false);
  if (view === "gallery") loadGallery();
  if (view === "districts") loadDistricts();
  try { applyLang(); } catch (e) { console.error("applyLang error:", e); }
}
function toggleSidebar() { $("sidebar").classList.toggle("open"); $("mob-open").classList.toggle("hidden"); }

// auto-refresh dashboard every 60s while on dashboard view
setInterval(() => {
  try {
    const dash = document.getElementById("view-dashboard");
    if (state.user && dash && dash.classList.contains("active")) loadStats();
  } catch (e) { }
}, 60000);
// notification bell poll
setInterval(() => { try { if (state.user) refreshNotifications(); } catch (e) { } }, 30000);

// ---------- auth ----------
let selectedRole = "admin";
let otpUid = null;
function pickRole(r) {
  selectedRole = r;
  document.querySelectorAll(".role-btn button").forEach(b => b.classList.toggle("active", b.dataset.role === r));
  $("luser").value = r === "admin" ? "kowshika" : r;
  $("lpass").value = r === "admin" ? "admin123" : r === "engineer" ? "eng123" : "pub123";
  $("lkey").value = "";
  $("f-key").classList.toggle("hidden", r !== "admin");
  hideErr(); updatePwMeter();
}
function hideErr() { const e = $("login-err"); e.classList.add("hidden"); e.textContent = ""; }

function togglePw() {
  const inp = $("lpass");
  const ic = document.querySelector("#f-pass .eye i");
  if (inp.type === "password") { inp.type = "text"; ic.className = "fa-solid fa-eye-slash"; }
  else { inp.type = "password"; ic.className = "fa-solid fa-eye"; }
}

function pwScore(p) {
  let s = 0;
  if (p.length >= 4) s += 1;
  if (p.length >= 8) s += 1;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s += 1;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s += 1;
  return s;
}
function updatePwMeter() {
  const m = $("pw-meter"); if (!m) return;
  const p = $("lpass").value;
  m.classList.toggle("hidden", !p);
  const s = pwScore(p);
  const cols = ["#c92a2a", "#e8590c", "#f59f00", "#12b886"];
  const labels = ["Weak", "Fair", "Good", "Strong"];
  [...m.querySelectorAll("i")].forEach((bar, i) => { bar.style.background = i < s ? cols[s - 1] : "rgba(255,255,255,.12)"; });
  const t = m.querySelector("span");
  if (t) t.textContent = s ? labels[s - 1] : "";
}
$("lpass").addEventListener("input", updatePwMeter);

function renderLogBtn(mode) {
  const b = $("logbtn");
  b.classList.remove("loading", "done");
  b.classList.add(mode);
  if (mode !== "loading") setTimeout(() => b.classList.remove(mode), mode === "done" ? 1400 : 250);
}

async function doLogin() {
  hideErr();
  const b = $("logbtn");
  if (b.classList.contains("loading")) return;
  renderLogBtn("loading");
  try {
    const r = await api("/api/login", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: $("luser").value, password: $("lpass").value, access_key: $("lkey").value }) });
    if (r.need_otp) { renderLogBtn(""); openOtp(r.uid); return; }
    state.user = r.user;
    renderLogBtn("done");
    setTimeout(showApp, 500);
  } catch (e) { renderLogBtn(""); $("login-err").textContent = e.message; $("login-err").classList.remove("hidden"); }
}

// ---------- 2FA OTP inline (always visible in login form) ----------
function wireOtpBoxes() {
  const boxes = otpBoxes();
  boxes.forEach((b, i) => {
    b.oninput = () => {
      b.value = b.value.replace(/\D/g, "");
      if (b.value && i < boxes.length - 1) boxes[i + 1].focus();
    };
    b.onkeydown = (e) => {
      if (e.key === "Backspace" && !b.value && i > 0) boxes[i - 1].focus();
      if (e.key === "Enter") submitOtp();
    };
    b.onpaste = (e) => {
      e.preventDefault();
      const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
      digits.split("").forEach((d, k) => { if (boxes[k]) boxes[k].value = d; });
      const n = digits.length;
      (n > 0 ? boxes[Math.min(n, 5)] : boxes[0]).focus();
    };
  });
}
function otpBoxes() { return [...$("otp-boxes").querySelectorAll("input")]; }
function openOtp(uid) {
  otpUid = uid;
  $("login-err").classList.add("hidden");
  const boxes = otpBoxes();
  boxes.forEach(b => b.value = "");
  setTimeout(() => boxes[0].focus(), 150);
}
function closeOtp() { otpUid = null; }
function cancelOtp() { closeOtp(); $("otp-err").textContent = ""; }
function otpCode() {
  return otpBoxes().map(i => i.value).join("");
}
async function submitOtp() {
  const code = otpCode();
  if (code.length !== 6) { $("otp-err").textContent = "Enter all 6 digits"; return; }
  $("otp-err").textContent = "";
  const btn = $("otp-bar").querySelector("button.logbtn.primary");
  const prev = btn.innerHTML;
  btn.innerHTML = '<i class="fa-solid fa-route fa-spin"></i> Verifying…';
  btn.disabled = true;
  try {
    const v = await api("/api/login/verify-otp", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, uid: otpUid }) });
    state.user = v.user;
    closeOtp();
    renderLogBtn("done");
    setTimeout(showApp, 450);
  } catch (e) {
    const msg = e.message || "";
    if (/expired/i.test(msg)) {
      $("otp-err").textContent = "";
      resendOtp(true);
    } else {
      $("otp-err").style.color = "";
      $("otp-err").textContent = msg || "Wrong code";
    }
  }
  btn.innerHTML = prev;
  btn.disabled = false;
}
async function resendOtp(silent) {
  if (!otpUid) { $("otp-err").textContent = "Log in first to receive a code"; return; }
  $("otp-err").textContent = "";
  const btn = $("otp-bar").querySelector("button.logbtn.ghost");
  const prev = btn.innerHTML;
  btn.innerHTML = '<i class="fa-solid fa-rotate-right fa-spin"></i> Sending…';
  btn.disabled = true;
  try {
    const r = await api("/api/login/resend-otp", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid: otpUid }) });
    otpUid = r.uid;
    otpBoxes().forEach(b => b.value = "");
    $("otp-err").style.color = "#12b886";
    $("otp-err").textContent = silent ? "Code expired - new code sent, check your email" : "New code sent - check your email";
    otpBoxes()[0].focus();
  } catch (e) {
    $("otp-err").style.color = "";
    $("otp-err").textContent = e.message || "Could not resend";
  }
  btn.innerHTML = prev;
  btn.disabled = false;
}
function showRegister() {
  const n = prompt("Full name:"); if (!n) return;
  const u = prompt("Username:"); if (!u) return;
  const p = prompt("Password (min 4 chars):"); if (!p) return;
  api("/api/register", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: n, username: u, password: p }) })
    .then(() => { $("luser").value = u; $("lpass").value = p; doLogin(); })
    .catch(e => alert(e.message));
}
async function doLogout() {
  await fetch("/api/logout", { method: "POST" });
  location.reload();
}

// ---------- theme ----------
function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  $("theme-ico").className = `fa-solid ${state.theme === "dark" ? "fa-sun" : "fa-moon"}`;
}
function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", state.theme);
  applyTheme();
}

// ---------- language ----------
function applyLang() {
  $("lang-btn").textContent = state.lang === "en" ? "தமிழ்" : state.lang === "ta" ? "हिन्दी" : "EN";
  document.querySelectorAll("[data-i18n]").forEach(el => {
    el.removeAttribute("data-en");
    el.textContent = t(el.dataset.i18n);
  });
  try { autoTranslate(document.body); } catch (e) { console.error("translate error:", e); }
}
function toggleLang() {
  state.lang = state.lang === "en" ? "ta" : state.lang === "ta" ? "hi" : "en";
  localStorage.setItem("lang", state.lang);
  applyLang();
  buildNav();
}

// ---------- offline field mode ----------
function offlineQueue() {
  try { return JSON.parse(localStorage.getItem("offline_detects") || "[]"); }
  catch { return []; }
}
function saveOfflineQueue(q) {
  localStorage.setItem("offline_detects", JSON.stringify(q));
}
function queueOfflineDetection(imgB64, area, notes) {
  const q = offlineQueue();
  q.push({ img_b64: imgB64, area: area || "Gandhipuram", notes: notes || "",
           ts: new Date().toISOString() });
  saveOfflineQueue(q);
  const el = $("offline-msg");
  if (el) el.textContent = `📴 Offline - saved ${q.length} detection(s). Will upload automatically when back online.`;
}
async function flushOfflineQueue() {
  const q = offlineQueue();
  if (!q.length) return;
  const ok = [];
  for (const item of q) {
    try {
      const blob = await (await fetch(`data:image/jpeg;base64,${item.img_b64}`)).blob();
      const fd = new FormData();
      fd.append("image", blob, "offline.jpg");
      fd.append("area", item.area);
      fd.append("notes", item.notes + " (synced offline)");
      fd.append("source", "mobile");
      const r = await fetch("/api/detect", { method: "POST", body: fd });
      if (r.ok) ok.push(item);
    } catch (e) { }
  }
  saveOfflineQueue(q.filter(x => !ok.includes(x)));
  const left = offlineQueue().length;
  const el = $("offline-msg");
  if (el) el.textContent = left ? `📴 ${left} offline detection(s) still pending` : `✅ All offline detections uploaded (${ok.length})`;
  if (left === 0 && ok.length) loadStats();
}
window.addEventListener("online", () => { try { flushOfflineQueue(); } catch (e) { } });
window.queueOfflineDetection = queueOfflineDetection;
window.flushOfflineQueue = flushOfflineQueue;

// ---------- alerts / notifications bell ----------
let bellCount = 0;
async function refreshNotifications() {
  try {
    const r = await api("/api/notifications");
    bellCount = r.unread;
    const dot = $("bell-dot");
    if (dot) {
      dot.classList.toggle("hidden", bellCount === 0);
      dot.textContent = bellCount > 99 ? "99+" : bellCount;
    }
  } catch (e) { }
}
async function showAlerts() {
  try {
    const r = await api("/api/notifications");
    const list = r.rows.map(a =>
      `<div class="alert-line ${a.kind === 'critical' ? 'critical' : a.kind === 'public' ? 'high' : 'info'}">
        <i class="fa-solid ${a.kind === 'critical' ? 'fa-triangle-exclamation' : a.kind === 'public' ? 'fa-megaphone' : 'fa-circle-info'}"></i>
        <div>${a.text}<br><small>${a.ts}</small></div></div>`).join("") || `<div class="empty">No notifications yet</div>`;
    alertBox("Notifications", `${list}<small style="color:var(--muted)">${r.unread} unread</small>`, async () => {
      await api("/api/notifications/read", { method: "POST" });
      refreshNotifications();
    });
  } catch (e) { }
}
function alertBox(title, html, onOk) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:200;display:grid;place-items:center;padding:16px";
  wrap.innerHTML = `<div style="background:var(--card);border-radius:18px;max-width:440px;width:100%;max-height:80vh;overflow:auto;padding:20px;box-shadow:var(--shadow)">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><b style="font-size:16px">${title}</b><button onclick="this.closest('div[style]').remove()" style="background:none;border:none;font-size:20px;cursor:pointer;color:var(--muted)">×</button></div>
    ${html}
    <button class="btn primary" style="width:100%;justify-content:center;margin-top:12px" onclick="this.closest('div[style]').remove()">OK</button></div>`;
  document.body.appendChild(wrap);
  if (onOk) wrap.querySelector("button.btn").onclick = () => { onOk(); wrap.remove(); };
}

// ---------- voice ----------
let recognition = null, listening = false;
function voiceSupported() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { alert("Voice input is not supported in this browser. Try Chrome."); return null; }
  return SR;
}
function toggleVoice() {
  if (listening) { stopVoice(); return; }
  const SR = voiceSupported(); if (!SR) return;
  recognition = new SR();
  recognition.lang = state.lang === "ta" ? "ta-IN" : state.lang === "hi" ? "hi-IN" : "en-IN";
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onstart = () => {
    listening = true;
    $("voice-hint").classList.remove("hidden");
    $("voice-hint-text").textContent = `${t("listening")} (${recognition.lang})`;
  };
  recognition.onresult = (e) => {
    const text = e.results[0][0].transcript;
    stopVoice();
    handleVoiceCommand(text);
  };
  recognition.onerror = () => stopVoice();
  recognition.onend = () => stopVoice();
  recognition.start();
}
function toggleVoiceChat() {
  const SR = voiceSupported(); if (!SR) return;
  const r = new SR();
  r.lang = state.lang === "ta" ? "ta-IN" : state.lang === "hi" ? "hi-IN" : "en-IN";
  r.onresult = (e) => { $("chat-in").value = e.results[0][0].transcript; sendChat(); };
  r.start();
}
function stopVoice() {
  if (recognition) try { recognition.stop(); } catch {}
  listening = false;
  $("voice-hint").classList.add("hidden");
}
function handleVoiceCommand(cmd) {
  const c = cmd.toLowerCase();
  const say = (txt) => {
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = state.lang === "ta" ? "ta-IN" : state.lang === "hi" ? "hi-IN" : "en-IN";
    u.rate = 0.95;
    speechSynthesis.speak(u);
  };
  const actions = [
    [/pothole|குழி/, () => { if (state.map) state.map.setView([11.0168, 76.9558], 12); go("map"); say("Showing pothole areas on the map"); }],
    [/drone|ட்ரோன்/, () => { go("drone"); say("Opening drone mode"); }],
    [/camera|கேமரா/, () => { go("camera"); say("Opening live camera detection"); }],
    [/report|அறிக்கை/, () => { go("reports"); say("Opening reports"); }],
    [/dashboard|டாஷ்போர்டு/, () => { go("dashboard"); say("Opening dashboard"); }],
    [/history|வரலாறு/, () => { go("history"); say("Opening history"); }],
    [/predict|முன்னறிவிப்பு/, () => { go("predict"); say("Opening prediction"); }],
  ];
  for (const [re, fn] of actions) if (re.test(c)) { fn(); return; }
  openChat();
  $("chat-in").value = cmd;
  sendChat();
}
function sayText(txt) {
  const u = new SpeechSynthesisUtterance(txt);
  u.lang = state.lang === "ta" ? "ta-IN" : state.lang === "hi" ? "hi-IN" : "en-IN";
  u.rate = 0.95;
  const voices = speechSynthesis.getVoices();
  const preferred = voices.find(v => v.lang.startsWith(u.lang.split("-")[0]) && v.localService);
  if (preferred) u.voice = preferred;
  speechSynthesis.speak(u);
}

// ---------- Multilingual Critical Alert Bot ----------
const ALERT_TEMPLATES = {
  en: {
    critical: (area, type, score) => `Critical alert! ${type} detected at ${area} with severity score ${score} percent. Immediate attention required.`,
    repaired: (area) => `Good news! The ${area} inspection has been marked as repaired.`,
    assigned: (area) => `A crew has been assigned to fix the damage at ${area}.`,
    demo: () => `Demo mode activated. Synthetic inspections are appearing on the map.`
  },
  ta: {
    critical: (area, type, score) => `முக்கிய எச்சரிக்கை! ${area} இல் ${type} கண்டறியப்பட்டுள்ளது, தீவிர மதிப்பு ${score} சதவீதம். உடனடி நடவடிக்கை வேண்டும்.`,
    repaired: (area) => `நல்ல செய்தி! ${area} பரிசோதனை திருத்தம் செய்யப்பட்டது என குறிப்பிடப்பட்டுள்ளது.`,
    assigned: (area) => `ஒரு குழு ${area} இல் சேதத்தைப் பறிச் செய்ய ஒதுக்கப்பட்டுள்ளது.`,
    demo: () => `சர்ச்சு முறை ஏவப்பட்டுள்ளது. கிருதிம பரிசோதனைகள் mapa-ல் தோன்றுகின்றன.`
  },
  hi: {
    critical: (area, type, score) => `महत्वपूर्ण चेतावनी! ${area} में ${type} पाया गया है, गंभीरता स्कोर ${score} प्रतिशत। तत्काल कार्रवाई आवश्यक।`,
    repaired: (area) => `अच्छी खबर! ${area} निरीक्षण को ठीक किया गया के रूप में चिह्नित किया गया है।`,
    assigned: (area) => `एक दल को ${area} में क्षति ठीक करने के लिए नियुक्त किया गया है।`,
    demo: () => `डेमो मोड सक्रिय। सिंथेटिक निरीक्षण मानचित्र पर दिखाई दे रहे हैं।`
  }
};

function announceCritical(area, type, score) {
  const t = ALERT_TEMPLATES[state.lang] || ALERT_TEMPLATES.en;
  sayText(t.critical(area, type, score));
}
function announceRepaired(area) {
  const t = ALERT_TEMPLATES[state.lang] || ALERT_TEMPLATES.en;
  sayText(t.repaired(area));
}
function announceAssigned(area) {
  const t = ALERT_TEMPLATES[state.lang] || ALERT_TEMPLATES.en;
  sayText(t.assigned(area));
}
function announceDemo() {
  const t = ALERT_TEMPLATES[state.lang] || ALERT_TEMPLATES.en;
  sayText(t.demo());
}

window.announceCritical = announceCritical;
window.announceRepaired = announceRepaired;
window.announceAssigned = announceAssigned;
window.announceDemo = announceDemo;

// ---------- chatbot ----------
function toggleChat() { $("chat-box").classList.toggle("open"); }
function openChat() { $("chat-box").classList.add("open"); }
async function sendChat() {
  const q = $("chat-in").value.trim();
  if (!q) return;
  const body = $("chat-body");
  body.insertAdjacentHTML("beforeend", `<div class="msg user">${escapeHtml(q)}</div>`);
  $("chat-in").value = "";
  body.scrollTop = body.scrollHeight;
  try {
    const r = await api("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: q, lang: state.lang }) });
    setTimeout(() => {
      body.insertAdjacentHTML("beforeend", `<div class="msg bot">${escapeHtml(r.answer)}</div>`);
      body.scrollTop = body.scrollHeight;
    }, 350);
  } catch { }
}
function initChat() {
  $("chat-body").insertAdjacentHTML("beforeend",
    `<div class="msg bot">வணக்கம்! 👋 I'm the RoadSafe AI assistant.<br>Ask about potholes, repairs, reports, drone surveys, predictions...<br><small style="opacity:.7">Speak in தமிழ் or English - click the 🎤 in the chat box or the Voice button on top.</small></div>`);
}
function escapeHtml(s) {
  return s.replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">").replace(/"/g, "");
}

// ---------- shared ----------
async function loadLocations() {
  try { state.locations = await api("/api/locations"); } catch { state.locations = []; }
}
async function fillAreaSelect(id, all = true) {
  const sel = $(id);
  if (!sel || sel.dataset.filled) return;
  if (!state.locations.length) await loadLocations();
  sel.dataset.filled = "1";
  let html = "";
  if (all) html += `<option value="">All areas</option>`;
  state.locations.filter(l => l.type !== "District" || all).forEach(l => {
    html += `<option value="${l.name}">${l.name} (${l.type})</option>`;
  });
  sel.innerHTML = html;
}
function pill(sev, cls) {
  const map = { Safe: "safe", Moderate: "moderate", Severe: "severe", Critical: "critical" };
  const statusMap = { Open: "open", Assigned: "progress", "In Progress": "progress", Repaired: "repaired" };
  const c = cls || map[sev] || statusMap[sev] || "safe";
  return `<span class="pill ${c}">${sev}</span>`;
}
function scoreBar(score) {
  const color = score < 40 ? "#2b8a3e" : score < 60 ? "#f59f00" : score < 80 ? "#e8590c" : "#c92a2a";
  return `<div class="range-bar"><i style="width:${score}%;background:${color}"></i></div><small style="color:var(--muted)">${score}%</small>`;
}

window.go = go; window.toggleTheme = toggleTheme; window.toggleLang = toggleLang;
window.doLogin = doLogin; window.doLogout = doLogout; window.pickRole = pickRole;
window.togglePw = togglePw; window.submitOtp = submitOtp; window.closeOtp = closeOtp;
window.cancelOtp = cancelOtp; window.resendOtp = resendOtp;
window.showRegister = showRegister; window.toggleSidebar = toggleSidebar;
window.toggleVoice = toggleVoice; window.toggleVoiceChat = toggleVoiceChat;
window.toggleChat = toggleChat; window.sendChat = sendChat; window.showAlerts = showAlerts;
window.onSearch = onSearch;
window.showForgot = showForgot; window.closeForgot = closeForgot; window.sendForgot = sendForgot;
window.handleCredentialResponse = handleCredentialResponse;
init();

// ---------- forgot password ----------
function showForgot() {
  const m = $("forgot-modal");
  if (m) { m.classList.remove("hidden"); setTimeout(() => { const i = $("forgot-email"); if (i) i.focus(); }, 50); }
}
function closeForgot() {
  const m = $("forgot-modal");
  if (m) m.classList.add("hidden");
}
async function sendForgot() {
  const email = $("forgot-email").value.trim();
  const msg = $("forgot-msg"), btn = $("forgot-btn");
  if (!email.includes("@")) { msg.innerHTML = '<span style="color:var(--danger)">Enter a valid email</span>'; return; }
  btn.disabled = true; msg.innerHTML = '<span style="color:var(--muted)">Sending…</span>';
  try {
    const r = await fetch("/api/forgot", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }) });
    const d = await r.json();
    if (d.ok) {
      msg.innerHTML = '<span style="color:#2b8a3e">✅ If that email has an account, a reset link is on its way.</span>';
      btn.innerHTML = '<i class="fa-solid fa-check"></i> Sent';
      setTimeout(closeForgot, 2200);
    } else {
      msg.innerHTML = '<span style="color:var(--danger)">' + escapeHtml(d.error || "Try again") + "</span>";
      btn.disabled = false;
    }
  } catch (e) { msg.innerHTML = '<span style="color:var(--danger)">Network error</span>'; btn.disabled = false; }
}

// ---------- google sign-in ----------
async function handleCredentialResponse(resp) {
  const btn = $("logbtn");
  if (btn) { btn.classList.add("loading"); }
  try {
    const r = await fetch("/api/login/google", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_token: resp.credential }) });
    const d = await r.json();
    if (d.user) { state.user = d.user; showApp(); if (btn) { btn.classList.remove("loading"); btn.classList.add("done"); } }
    else { if (btn) btn.classList.remove("loading"); alert(d.error || "Google sign-in failed"); }
  } catch (e) {
    if (btn) btn.classList.remove("loading");
    alert("Google sign-in failed - try again");
  }
}

// ---------- PWA: service worker registration ----------
if ("serviceWorker" in navigator && location.protocol.startsWith("https")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/static/sw.js").catch(() => {});
  });
}

// search handler used by map view
function onSearch(q) {
  if (!q) { $("suggest-list").classList.add("hidden"); return; }
  api(`/api/search?q=${encodeURIComponent(q)}`).then(r => {
    const list = $("suggest-list");
    if (!r.results.length) { list.classList.add("hidden"); return; }
    list.innerHTML = r.results.map(l =>
      `<div onclick="flyToName('${l.name}', ${l.lat}, ${l.lon})">📍 <b>${l.name}</b> <small style="color:var(--muted)">${l.type} · ${l.lat.toFixed(4)}, ${l.lon.toFixed(4)}</small></div>`).join("");
    list.classList.remove("hidden");
  });
}
