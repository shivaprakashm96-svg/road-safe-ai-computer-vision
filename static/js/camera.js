let stream = null;
let snapshots = [];
let lastResult = null;
let patrolActive = false, patrolTimer = null, patrolScans = 0;

async function startCam() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert("Camera requires a secure connection (HTTPS or localhost).\n\nFix: open the app via http://localhost:5000 — not an IP address like 192.168.x.x.");
    return;
  }
  if (!window.isSecureContext) {
    alert("Camera access is blocked because this page is not a secure context.\n\nFix: open the app via http://localhost:5000, or add your IP to Chrome/Edge settings → chrome://flags → 'Insecure origins treated as secure'.");
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
    $("video").srcObject = stream;
    $("btn-start").disabled = true;
    $("video").classList.remove("hidden");
    $("canvas").classList.add("hidden");
  } catch (e) {
    const name = e && e.name;
    if (name === "NotFoundError" || name === "OverconstrainedError") {
      alert("No camera was found on this device.\n\nFix: connect a webcam or use 'Upload Image' instead.");
    } else if (name === "NotReadableError") {
      alert("Your camera is already in use by another app (e.g. Teams, Zoom, OBS).\n\nFix: close that app, then click Start Camera again.");
    } else if (name === "NotAllowedError") {
      alert("Camera permission was denied.\n\nFix: click the 🔒 icon in the address bar → allow Camera for this site → reload, then Start Camera again.");
    } else {
      alert("Camera access denied: " + name + ".\n\nFix: allow camera permission for this site, or use 'Upload Image' instead.");
    }
  }
}
function stopCam() {
  if (stream) stream.getTracks().forEach(tr => tr.stop());
  stream = null;
  $("btn-start").disabled = false;
  $("video").classList.add("hidden");
  $("canvas").classList.remove("hidden");
}
function snap() {
  if (!stream) { alert("Start the camera first"); return; }
  const v = $("video"), c = $("canvas");
  c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext("2d").drawImage(v, 0, 0);
  c.classList.remove("hidden");
  c.toBlob(b => detect(b), "image/jpeg", 0.85);
}
function uploadImage() {
  $("file-input").click();
}
$("file-input").addEventListener("change", e => {
  const f = e.target.files[0];
  if (!f) return;
  if (stream) stopCam();
  const img = new Image();
  const url = URL.createObjectURL(f);
  img.onload = () => {
    const c = $("canvas");
    c.width = img.width; c.height = img.height;
    c.getContext("2d").drawImage(img, 0, 0);
    c.classList.remove("hidden");
    detect(f);
    URL.revokeObjectURL(url);
  };
  img.src = url;
});

async function detect(file) {
  const btn = $("btn-snap");
  const isPatrol = patrolActive;
  if (isPatrol) patrolScans++;
  if (!isPatrol) {
    btn.disabled = true;
    btn.innerHTML = `<span class="spin"></span> AI Analyzing...`;
  }
  const area = $("cam-area").value || "Gandhipuram";
  const notes = $("cam-notes").value;
  if (!navigator.onLine) {
    // offline field mode: queue the photo, sync when back online
    try {
      const b64 = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(String(fr.result).split(",")[1]);
        fr.onerror = rej;
        fr.readAsDataURL(file);
      });
      queueOfflineDetection(b64, area, notes);
      if (stream) stopCam();
    } catch (e) { }
    if (!isPatrol) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fa-solid fa-camera"></i> Capture & Detect`;
    }
    return;
  }
  const fd = new FormData();
  fd.append("image", file);
  fd.append("area", area);
  fd.append("notes", notes);
  fd.append("source", "camera");
  fd.append("lat", state.userLat || "");
  fd.append("lon", state.userLon || "");
  const done = () => {
    if (!isPatrol) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fa-solid fa-camera"></i> Capture & Detect`;
    }
  };
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45000);
    let r;
    try {
      r = await fetch("/api/detect", { method: "POST", body: fd, signal: ctrl.signal });
    } catch (fe) {
      clearTimeout(t); done();
      alert("Detection failed - network error (" + (fe.name === "AbortError" ? "analysis took too long, try a smaller photo" : "server unreachable") + "). Please try again.");
      return;
    }
    clearTimeout(t);
    if (r.status === 401) { showLogin(); done(); return; }
    let d;
    try { d = await r.json(); }
    catch (je) { done(); alert("Server error (" + r.status + ") - unexpected response. Please try again."); return; }
    if (d.error) { done(); alert(d.error === "Invalid image" ? "The image could not be read - try a clearer photo." : d.error); return; }
    lastResult = d;
    // Render each piece independently so a cosmetic failure can never fake a failed detection.
    try { renderResult(d.result, d.id, d.area); } catch (e) { console.error("renderResult", e); }
    try { renderOverlay($("canvas").toDataURL("image/jpeg", 0.85), d.overlay_b64, d.result, d.id, d.area); } catch (e) { console.error("renderOverlay", e); }
    snapshots.push({ id: d.id, area: d.area, severity: d.result.severity, score: d.result.score, time: new Date().toLocaleTimeString() });
    if (isPatrol) patrolLog.push({ id: d.id, area: d.area, severity: d.result.severity, score: d.result.score, time: new Date().toLocaleTimeString() });
    try { sayText(`${d.result.severity} damage detected. Confidence ${Math.round(d.result.confidence * 100)} percent.`); } catch (e) { }
    if (isPatrol) setPatrolStatus(`Patrol scan #${patrolScans} · ${new Date().toLocaleTimeString()} → ${d.result.severity} at ${d.area} (${d.result.score}%)`);
  } catch (e) {
    done();
    alert("Detection failed: " + (e && e.message ? e.message : e));
    return;
  }
  done();
}

// ---------- auto patrol: scheduled repeated detection ----------
let patrolLog = [];
function togglePatrol() {
  if (patrolTimer) { stopPatrol(); return; }
  if (!stream) { alert("Start the camera first"); return; }
  patrolActive = true;
  patrolScans = 0;
  patrolLog = [];
  const sec = parseInt($("patrol-int").value || "10", 10);
  patrolTimer = setInterval(() => {
    if (!stream) { stopPatrol(); return; }
    snap();
  }, Math.max(4, sec) * 1000);
  const b = $("btn-patrol");
  if (b) { b.innerHTML = '<i class="fa-solid fa-pause"></i> Stop Patrol'; b.classList.add("active"); }
  setPatrolStatus(`Patrol started - scanning every ${sec}s. Results keep saving to History.`);
  snap();
}
function stopPatrol() {
  patrolActive = false;
  if (patrolTimer) clearInterval(patrolTimer);
  patrolTimer = null;
  const b = $("btn-patrol");
  if (b) { b.innerHTML = '<i class="fa-solid fa-rocket"></i> Auto Patrol'; b.classList.remove("active"); }
  if (patrolScans) renderPatrolReport();
}
function setPatrolStatus(t) { const el = $("patrol-status"); if (el) el.textContent = t; }

function renderPatrolReport() {
  const st = $("patrol-status");
  if (!st) return;
  const counts = patrolLog.reduce((a, x) => { a[x.severity] = (a[x.severity] || 0) + 1; return a; }, {});
  const crit = patrolLog.filter(x => x.severity === "Critical").length;
  const avg = patrolLog.length ? Math.round(patrolLog.reduce((s, x) => s + (x.score || 0), 0) / patrolLog.length) : 0;
  const rows = patrolLog.map(x => `${x.time} | ${x.id} | ${x.area} | ${x.severity} | ${x.score}%`).join("\n");
  const txt = `RoadSafe AI - Patrol Ride-Along Report\n${new Date().toLocaleString()}\n\nScans: ${patrolLog.length}\nCritical: ${crit}\nAverage severity score: ${avg}%\n\nDetail:\n${rows || "no detections logged"}`;
  const blob = new Blob([txt], { type: "text/plain" });
  const a = $("patrol-report");
  if (a) { a.href = URL.createObjectURL(blob); a.download = `patrol-report-${Date.now()}.txt`; }
  st.innerHTML = `<b>Patrol ride-along summary</b> (${patrolLog.length} detections): ` +
    Object.entries(counts).map(([s, n]) => `<span class="pill ${String(s).toLowerCase()}">${s} ${n}</span>`).join(" ") +
    ` · avg score <b>${avg}%</b> · ${crit ? `<span class="pill critical">${crit} critical</span>` : "no critical"} · ` +
    (patrolLog.length ? `<a class="btn primary" style="padding:3px 8px;font-size:11px" onclick="document.getElementById('patrol-report').click()"><i class="fa-solid fa-download"></i></a>` : "");
}

$("video-input").addEventListener("change", e => {
  const f = e.target.files[0];
  if (!f) return;
  analyzeVideo(f);
  e.target.value = "";
});

async function analyzeVideo(file) {
  const btn = $("btn-snap");
  btn.disabled = true;
  btn.innerHTML = `<span class="spin"></span> Analyzing Video...`;
  const fd = new FormData();
  fd.append("video", file);
  fd.append("area", $("cam-area").value || "Gandhipuram");
  fd.append("notes", "Video analysis");
  try {
    const r = await fetch("/api/detect/video", { method: "POST", body: fd });
    if (r.status === 401) { showLogin(); return; }
    const d = await r.json();
    if (d.error) { alert(d.error); return; }
    renderVideoResult(d);
  } catch (e) { alert("Video analysis failed: " + e.message); }
  btn.disabled = false;
  btn.innerHTML = `<i class="fa-solid fa-camera"></i> Capture & Detect`;
}

function renderVideoResult(d) {
  const color = d.severity === "Safe" ? "#2b8a3e" : d.severity === "Moderate" ? "#f59f00" : d.severity === "Severe" ? "#e8590c" : "#c92a2a";
  const frames = d.frames.map(f =>
    `<tr><td>#${f.frame}</td><td>${f.type}</td><td>${pill(f.severity)}</td><td style="min-width:80px">${scoreBar(f.score)}</td><td>${f.cracks}</td><td>${f.potholes}</td></tr>`).join("");
  $("cam-result").innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:12px">
      <div style="width:64px;height:64px;border-radius:50%;background:${color};display:grid;place-items:center;font-weight:800;color:#fff;font-size:20px">${d.score}</div>
      <div style="flex:1;min-width:200px">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:4px">
          <span class="pill ${d.severity.toLowerCase()}">${d.severity}</span>
          <span class="pill open">ID #${d.id}</span>
        </div>
        <b>🎬 VIDEO ANALYSIS - ${d.damage_type.toUpperCase()}${d.severity === "Safe" ? "" : " DETECTED"}</b><br>
        <small style="color:var(--muted)">${d.frames.length} frames sampled · ${d.damage_frames} with damage<br>
        Total: ${d.total_cracks} cracks · ${d.total_potholes} potholes${d.alligator ? " · alligator" : ""}</small>
      </div>
      <div class="cam-controls">
        <button class="btn primary" onclick="viewReport(${d.id})"><i class="fa-solid fa-file-lines"></i> Open Report</button>
        <a class="btn wa-btn" target="_blank" rel="noopener" style="text-decoration:none"
           href="https://wa.me/919043608737?text=${encodeURIComponent('RoadSafe AI video survey: ' + d.damage_type + ' (' + d.severity + ', score ' + d.score + '%). Report #' + d.id + ' - ' + location.origin + '/track/' + d.id)}">
           <i class="fa-brands fa-whatsapp"></i> Report via WhatsApp</a>
      </div>
    </div>
    <div class="section-t" style="margin:10px 0 6px"><i class="fa-solid fa-film"></i> Contact Sheet (damaged frames highlighted)</div>
    <img src="data:image/jpeg;base64,${d.sheet_b64}" style="width:100%;border-radius:12px;border:1px solid var(--border)">
    <div class="section-t" style="margin:14px 0 6px"><i class="fa-solid fa-table-list"></i> Per-Frame Results</div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>Frame</th><th>Type</th><th>Severity</th><th>Score</th><th>Cracks</th><th>Potholes</th></tr></thead>
      <tbody>${frames}</tbody>
    </table></div>`;
  $("cam-ba").classList.add("hidden");
}

window.analyzeVideo = analyzeVideo; window.renderVideoResult = renderVideoResult;

// ---------- speedometer gauge ----------
function gaugeHTML(score, label) {
  const angle = Math.min(180, Math.max(0, (score / 100) * 180));
  const rad = (angle * Math.PI) / 180;
  const x = 105 - 78 * Math.cos(rad), y = 105 - 78 * Math.sin(rad);
  const color = score < 40 ? "#2b8a3e" : score < 60 ? "#f59f00" : score < 80 ? "#e8590c" : "#c92a2a";
  return `<div class="gauge-wrap">
    <svg viewBox="0 0 210 120">
      <path d="M 27 105 A 78 78 0 0 1 183 105" fill="none" stroke="var(--border)" stroke-width="14" stroke-linecap="round"/>
      <path d="M 27 105 A 78 78 0 0 1 ${x} ${y}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round"/>
      <line x1="105" y1="105" x2="${x}" y2="${y}" stroke="${color}" stroke-width="4"/>
      <circle cx="105" cy="105" r="7" fill="${color}"/>
    </svg>
    <div class="gauge-val" style="color:${color}">${score}%</div>
    <div class="gauge-lab">${label || "Damage Score"}</div>
  </div>`;
}

function renderResult(res, id, area) {
  const sevIcon = res.severity === "Safe" ? "fa-circle-check" : res.severity === "Moderate" ? "fa-circle-half-stroke" : "fa-triangle-exclamation";
  const sevColor = res.severity === "Safe" ? "#2b8a3e" : res.severity === "Moderate" ? "#f59f00" : res.severity === "Severe" ? "#e8590c" : "#c92a2a";
  const baBtn = res.damage_type !== "none" ? `<button class="btn secondary" onclick="document.getElementById('cam-ba').scrollIntoView({behavior:'smooth'})"><i class="fa-solid fa-arrows-left-right"></i> Before / After</button>` : "";
  const dmgList = res.damages && res.damages.length ? `
    <div class="section-t" style="margin:14px 0 6px"><i class="fa-solid fa-magnifying-glass-location"></i> Detected Damage Details (${res.damages.length})</div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>#</th><th>Type</th><th>Estimated Size</th><th>Detail</th></tr></thead>
      <tbody>${res.damages.map((d, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${d.type === "crack" ? "🔴 Crack" : d.type === "pothole" ? "🟠 Pothole" : "🟣 Alligator cracking"}</td>
          <td>${d.type === "pothole" ? `~${d.size_cm} cm diameter` : d.type === "crack" ? `~${d.size_cm} cm long` : `~${d.size_cm} cm network`}</td>
          <td>${d.type === "crack" ? `elongation ${d.elong}:1` : d.type === "pothole" ? `depth ratio ${d.depth_ratio}` : "network of interconnected cracks"}</td>
        </tr>`).join("")}
      </tbody></table></div>` : "";
  const blurNote = res.blurry ? `<div class="alert-line high"><i class="fa-solid fa-triangle-exclamation"></i><div><b>Blurry / low-quality image</b> - detection confidence reduced. Take a sharper photo for accurate analysis.</div></div>` : "";
  $("cam-result").innerHTML = `
    ${blurNote}
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
      ${gaugeHTML(res.score, "Damage Score")}
      <div style="flex:1;min-width:200px">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
          <i class="fa-solid ${sevIcon}" style="color:${sevColor};font-size:26px"></i>
          <span class="pill ${res.severity.toLowerCase()}">${res.severity}</span>
          <span class="pill open">ID #${id}</span>
        </div>
        <h3 style="margin-bottom:4px">${res.damage_type === "none" ? "✅ Road looks clean" : res.damage_type.toUpperCase() + " DETECTED"}</h3>
        <p style="font-size:13.5px;color:var(--muted);line-height:1.6">
          📍 Area: <b>${area}</b><br>
          🔬 Found: <b>${res.stats.cracks}</b> cracks · <b>${res.stats.potholes}</b> potholes${res.stats.alligator ? " · alligator cracking" : ""}<br>
          🎯 AI Confidence: <b>${Math.round(res.confidence * 100)}%</b> (image sharpness ${Math.round(res.stats.sharpness * 100)}%)</p>
        <div class="cam-controls">
          <button class="btn primary" onclick="viewReport(${id})"><i class="fa-solid fa-file-lines"></i> Open Report</button>
          <button class="btn accent" onclick="genReport('pdf','${area}')"><i class="fa-solid fa-file-pdf"></i> PDF</button>
          ${baBtn}
          <a class="btn wa-btn" target="_blank" rel="noopener" style="text-decoration:none"
             href="https://wa.me/919043608737?text=${encodeURIComponent('RoadSafe AI: ' + area + ' - ' + res.damage_type + ' (' + res.severity + ', score ' + res.score + '%). Report #' + id + ' - ' + location.origin + '/track/' + id)}">
             <i class="fa-brands fa-whatsapp"></i> Report via WhatsApp</a>
        </div>
      </div>
    </div>
    ${dmgList}
    <div class="section-t" style="margin:14px 0 6px"><i class="fa-solid fa-robot"></i> AI Repair Recommendation</div>
    <div style="font-size:13.5px;line-height:1.7;background:var(--card-2);border-radius:12px;padding:12px">${repairRecommendation(res)}</div>`;
}

// ---------- before / after overlay box ----------
function renderOverlay(before, afterB64, res, id, area) {
  const conf = Math.round(res.confidence * 100);
  const box = $("cam-ba");
  box.classList.remove("hidden");
  box.innerHTML = `
    <div class="section-t" style="margin-top:0"><i class="fa-solid fa-arrows-left-right"></i> Before / After - AI Overlay</div>
    <div class="ba">
      <div class="side"><div class="h">📷 Original (Before)</div><img src="${before}" alt="before"></div>
      <div class="side">
        <div class="h">🤖 AI Detection (After)</div>
        <div style="position:relative">
          <img src="data:image/jpeg;base64,${afterB64}" alt="AI overlay">
          <div style="position:absolute;top:8px;left:8px;background:rgba(0,0,0,.75);color:#fff;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">
            🎯 Confidence ${conf}%
          </div>
          <div style="position:absolute;bottom:8px;left:8px;background:rgba(0,0,0,.75);color:#fff;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">
            ${res.damage_type === "none" ? "No damage found" : `${res.stats.cracks} cracks · ${res.stats.potholes} potholes${res.stats.alligator ? " · alligator" : ""}`}
          </div>
          <div style="position:absolute;bottom:8px;right:8px;background:rgba(0,0,0,.75);color:#fff;padding:4px 10px;border-radius:8px;font-size:12px">
            <span style="color:#ff6b6b">■</span> crack &nbsp;<span style="color:#ffa94d">■</span> pothole
          </div>
        </div>
      </div>
    </div>
    <div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap">
      <button class="btn primary" onclick="viewReport(${id})"><i class="fa-solid fa-file-circle-check"></i> Open Full Report</button>
      <button class="btn accent" onclick="genReport('pdf','${area}')"><i class="fa-solid fa-file-pdf"></i> Download PDF</button>
    </div>`;
}

function repairRecommendation(res) {
  if (res.damage_type === "none") {
    return "🟢 <b>No action needed.</b> Road surface is in good condition. Schedule routine monitoring in 90 days.";
  }
  const rec = {
    crack: { cost: "₹800–₹1,500 / 100m", method: "Crack sealing with bituminous emulsion + rubberized sealant, then thin micro-surfacing overlay." },
    pothole: { cost: "₹2,000–₹4,500 / pothole", method: "Cut & patch: square-cut damaged area, apply tack coat, compact hot-mix asphalt in layers, seal edges." },
    alligator: { cost: "₹8,000–₹15,000 / section", method: "Full-depth removal of distressed layer, geotextile stabilization, then dense-graded asphalt overlay." },
  }[res.damage_type] || {};
  const urgency = res.severity === "Critical" ? "🔴 <b>URGENT:</b> repair within 7 days" :
    res.severity === "Severe" ? "🟠 repair within 30 days" :
    res.severity === "Moderate" ? "🟡 schedule repair within 60 days" : "🟢 monitor";
  return `🛠️ <b>${res.damage_type.toUpperCase()}:</b> ${rec.method}<br>
    💰 Estimated cost: ${rec.cost}<br>
    ⏱️ ${urgency} · Weather: avoid patching during rain (bond failure risk)<br>
    👷 Recommended: ${res.severity === "Critical" ? "immediate closure + emergency crew" : "routine maintenance crew with hot mix plant access"}`;
}

// drone
let droneTimer = null;
let droneIdx = 0;
const droneRoute = ["Gandhipuram", "RS Puram", "Avinashi Road", "Sathy Road", "Peelamedu", "Singanallur", "Sulur", "Kuniyamuthur", "Race Course", "DB Road"];
function startDrone() {
  if (droneTimer) return;
  droneIdx = 0;
  const zone = $("drone-area").value || "Coimbatore";
  $("drone-log").textContent = "Taking off...";
  droneTimer = setInterval(() => {
    if (droneIdx >= droneRoute.length) { stopDrone(); return; }
    const area = droneRoute[droneIdx];
    $("drone-zone").textContent = area;
    $("drone-gps").textContent = coordsOf(area) || "11.0168, 76.9558";
    $("drone-alt").textContent = (120 - droneIdx * 8) + " m";
    $("drone-prog").style.width = ((droneIdx + 1) / droneRoute.length * 100) + "%";
    $("drone-log").textContent = `Scanning ${area}... ${droneIdx + 1}/${droneRoute.length}`;
    runDroneScan(area);
    droneIdx++;
  }, 2200);
}
function coordsOf(area) {
  const l = state.locations.find(x => x.name === area);
  return l ? l.lat.toFixed(4) + ", " + l.lon.toFixed(4) : null;
}
async function runDroneScan(area) {
  const fd = new FormData();
  fd.append("area", area);
  fd.append("source", "drone");
  fd.append("notes", "Coimbatore drone survey");
  const r = await fetch("/api/detect", { method: "POST", body: fd });
  const d = await r.json();
  if (d.error) return;
  const res = d.result;
  const box = $("drone-result");
  const card = document.createElement("div");
  card.style.cssText = "border:1px solid var(--border);border-radius:12px;padding:10px;margin-top:8px;display:flex;gap:10px;align-items:center;font-size:13px;text-align:left";
  card.innerHTML = `<div style="flex:1"><b>🛩️ ${area}</b><br><small style="color:var(--muted)">${res.damage_type} · ${res.stats.potholes} potholes · conf ${Math.round(res.confidence * 100)}%</small></div>
    <span class="pill ${res.severity.toLowerCase()}">${res.severity} ${res.score}%</span>
    <button class="btn primary" style="padding:5px 9px;font-size:11px" onclick="viewReport(${d.id})">View</button>`;
  box.appendChild(card);
  box.scrollTop = box.scrollHeight;
  $("repair-reco").innerHTML = `<b>${area} zone:</b><br>${repairRecommendation(res)}`;
}
function stopDrone() {
  if (droneTimer) { clearInterval(droneTimer); droneTimer = null; }
  $("drone-log").textContent = "🛬 Drone landed - survey complete";
  $("drone-prog").style.width = "100%";
}

window.startCam = startCam; window.stopCam = stopCam; window.snap = snap;
window.uploadImage = uploadImage; window.startDrone = startDrone; window.stopDrone = stopDrone;
window.togglePatrol = togglePatrol; window.stopPatrol = stopPatrol;
window.renderResult = renderResult;
