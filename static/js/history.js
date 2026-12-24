let histOrder = null;
let histBoard = false;

async function loadHistory() {
  const q = new URLSearchParams();
  const area = $("hist-area").value.trim();
  const status = $("hist-status").value;
  if (area) q.set("area", area);
  if (status) q.set("status", status);
  const body = $("hist-body");
  body.innerHTML = `<tr><td colspan="10" class="empty"><span class="spin"></span></td></tr>`;
  try {
    const r = await api(`/api/inspections?${q}`);
    state.inspections = r.rows;
    renderHistRows(r.rows);
    renderHistoryChips(r.rows);
  } catch { body.innerHTML = `<tr><td colspan="10" class="empty">Failed to load</td></tr>`; }
}

function filterHistoryRows(base) {
  const term = ($("hist-q") ? $("hist-q").value : "").trim().toLowerCase();
  let rows = base;
  if (term) rows = rows.filter(x =>
    String(x.id).includes(term) || (x.damage_type || "").toLowerCase().includes(term) ||
    (x.area || "").toLowerCase().includes(term) || (x.assigned_to || "").toLowerCase().includes(term) ||
    (x.notes || "").toLowerCase().includes(term));
  if (histOrder) {
    const [k, dir] = histOrder.split(":");
    rows = [...rows].sort((a, b) => {
      const va = a[k] ?? "", vb = b[k] ?? "";
      const cmp = typeof va === "number" ? va - vb : String(va).localeCompare(String(vb));
      return dir === "asc" ? cmp : -cmp;
    });
  }
  return rows;
}

function liveSearchHistory() {
  if (!state.inspections) return;
  if (histBoard) { renderBoard(); return; }
  renderHistoryFiltered(filterHistoryRows(state.inspections));
}

function renderHistRows(rows) {
  renderHistoryFiltered(filterHistoryRows(rows));
}

function slaBadge(x) {
  if (x.status === "Repaired") return "";
  const d = new Date(x.date);
  if (isNaN(d)) return "";
  const days = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
  return days > 30
    ? `<span class="pill critical" style="font-size:9.5px;margin-top:3px">⚠ ${days - 30}d overdue</span>`
    : `<span class="pill progress" style="font-size:9.5px;margin-top:3px">⏳ ${30 - days}d left</span>`;
}

function renderHistoryFiltered(rows) {
  const body = $("hist-body");
  body.innerHTML = rows.length ? rows.map(x => `
      <tr>
        <td><b>#${x.id}</b></td>
        <td>${x.date}</td>
        <td>📍 ${x.area}<br><small style="color:var(--muted)">${x.latitude?.toFixed(4)}, ${x.longitude?.toFixed(4)}</small></td>
        <td>${x.damage_type}</td>
        <td>${pill(x.severity)}${x.verified ? `<br><small class="pill safe" style="font-size:9.5px;margin-top:3px">✓ ${x.verified} citizen-verified</small>` : ""}</td>
        <td style="min-width:90px">${scoreBar(x.score)}</td>
        <td>${Math.round(x.confidence * 100)}%</td>
        <td>${pill(x.status)}${slaBadge(x)}${x.status === "Repaired" && x.repaired_date ? `<br><small style="color:var(--muted)">${x.repaired_date}</small>` : ""}</td>
        <td style="max-width:110px;overflow-wrap:anywhere">${x.assigned_to || '<small style="color:var(--muted)">—</small>'}${x.repair_cost ? `<br><small style="color:#0e7c5b">₹${Number(x.repair_cost).toLocaleString()}</small>` : ""}</td>
        <td style="white-space:nowrap">
          <button class="btn primary" style="padding:6px 10px;font-size:12px" onclick="viewReport(${x.id})"><i class="fa-solid fa-eye"></i></button>
          ${state.user.role !== "public" ? `
          <select class="sel" style="padding:5px 8px;font-size:12px;margin-left:4px" onchange="assignInspection(${x.id}, this.value)">
            <option value="">Assign…</option>
            <option value="N. Kumar (crew A)">Crew A</option>
            <option value="S. Rajesh (crew B)">Crew B</option>
            <option value="M. Priya (crew C)">Crew C</option>
            <option value="Highways Dept">Highways Dept</option>
          </select>
          <select class="sel" style="padding:5px 8px;font-size:12px" onchange="setStatus(${x.id}, this.value)">
            <option ${x.status === "Open" ? "selected" : ""}>Open</option>
            <option ${x.status === "Assigned" ? "selected" : ""}>Assigned</option>
            <option ${x.status === "In Progress" ? "selected" : ""}>In Progress</option>
            <option ${x.status === "Repaired" ? "selected" : ""}>Repaired</option>
          </select>` : ""}
          ${state.user.role === "admin" ? `<button class="btn danger" style="padding:6px 10px;font-size:12px" onclick="delInspection(${x.id})"><i class="fa-solid fa-trash"></i></button>` : ""}
        </td>
      </tr>`).join("") : `<tr><td colspan="10" class="empty">No inspections found</td></tr>`;
}

function sortHistory(k) {
  histOrder = histOrder === k + ":asc" ? k + ":desc" : k + ":asc";
  document.querySelectorAll("#hist-table th.sortable").forEach(th => th.style.color = th.dataset.k === k ? "var(--accent)" : "");
  if (histBoard) renderBoard(); else if (state.inspections) renderHistoryFiltered(filterHistoryRows(state.inspections));
}

function renderHistoryChips(rows) {
  const bar = $("history-chipbar"); if (!bar) return;
  const total = rows.length;
  const sev = {};
  rows.forEach(r => { sev[r.severity] = (sev[r.severity] || 0) + 1; });
  const chips = [
    `<span class="chip">All <b>${total}</b></span>`,
    ...Object.keys(sev).sort().map(s => `<span class="chip ${s.toLowerCase()}">${s} <b>${sev[s]}</b></span>`),
    `<span class="chip" style="margin-left:auto;cursor:pointer" onclick="toggleBoard()">${histBoard ? "✕ Board" : "⇔ Board"}</span>`,
  ];
  bar.innerHTML = chips.join("");
}

async function toggleBoard() {
  histBoard = !histBoard;
  $("board-toggle").innerHTML = histBoard ? `<i class="fa-solid fa-table"></i> Table` : `<i class="fa-solid fa-square-kanban"></i> Board`;
  $("hist-table-card").style.display = histBoard ? "none" : "";
  const bv = $("board-view"); bv.style.display = histBoard ? "" : "none";
  if (histBoard) renderBoard();
}

function renderBoard() {
  const bv = $("board-view"); if (!bv) return;
  const cols = ["Open", "Assigned", "In Progress", "Repaired"];
  const rows = state.inspections || [];
  const filtered = filterHistoryRows(rows);
  bv.innerHTML = `<div class="cards3" id="board-cols"></div>`;
  const wrap = $("board-cols");
  wrap.innerHTML = cols.map(st => `
    <div class="board-col" ondragover="event.preventDefault()" ondrop="dropOnBoard(event,'${st}')">
      <div class="board-col-h" style="background:${st === "Repaired" ? "#2b8a3e" : st === "In Progress" ? "#f59f00" : st === "Assigned" ? "#6741d9" : "#1971c2"}">
        ${st} <span class="bcount">${filtered.filter(x => x.status === st).length}</span>
      </div>
      <div class="board-cards">
        ${filtered.filter(x => x.status === st).map(x => `
          <div class="board-card" draggable="true" ondragstart="dragFromBoard(event,${x.id})" onclick="viewReport(${x.id})">
            <b>#${x.id}</b> ${pill(x.severity)} ${pill(x.status)}<br>
            <span style="font-size:12px">${x.area} · ${x.damage_type} · ${x.score}%</span>
            ${slaBadge(x)}
          </div>`).join("") || `<div class="empty" style="font-size:12px">empty</div>`}
      </div>
    </div>`).join("");
}

function dragFromBoard(e, id) { e.dataTransfer.setData("text/plain", id); }
async function dropOnBoard(e, status) {
  e.preventDefault();
  const id = e.dataTransfer.getData("text/plain");
  if (!id) return;
  await setStatus(parseInt(id), status);
  renderBoard();
}

async function setStatus(id, status) {
  let payload = { status };
  if (status === "Repaired") {
    const cost = prompt(`Repair cost for inspection #${id} in ₹ (optional):`, "");
    if (cost !== null && cost !== "" && isNaN(cost)) { alert("Cost must be a number"); return; }
    if (cost !== null && cost !== "") payload.repair_cost = parseFloat(cost);
  }
  try {
    await api(`/api/inspections/${id}/status`, { method: "PATCH",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    loadHistory();
  } catch (e) { alert(e.message); }
}
async function assignInspection(id, assignee) {
  if (!assignee) return;
  try {
    await api(`/api/inspections/${id}/assign`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignee }) });
    loadHistory();
  } catch (e) { alert(e.message); }
}
async function delInspection(id) {
  if (!confirm(`Delete inspection #${id}?`)) return;
  try {
    await api(`/api/inspections/${id}`, { method: "DELETE" });
    loadHistory();
  } catch (e) { alert(e.message); }
}
function exportHistory() {
  window.location = `/api/report/excel?area=${encodeURIComponent($("hist-area").value.trim() || "All Areas")}`;
}

// ---------- road health trend ----------
let trendChart = null;
async function loadTrend() {
  const area = $("trend-area").value;
  if (!area) return;
  try {
    const r = await api(`/api/trend?area=${encodeURIComponent(area)}`);
    const labels = r.history.map(h => h.date.slice(5));
    const scores = r.history.map(h => h.score);
    const futLabels = r.future.map(f => `+${f.day}d`);
    const futScores = r.future.map(f => f.score);
    const ctx = $("trend-chart"); if (!ctx) return;
    if (trendChart) trendChart.destroy();
    const lastHist = scores.length ? scores[scores.length - 1] : null;
    const allScores = lastHist != null ? [lastHist, ...futScores] : futScores;
    const allLabels = lastHist != null ? ["now", ...futLabels] : futLabels;
    trendChart = new Chart(ctx, {
      type: "line",
      data: {
        labels: labels.length ? [...labels, ...(futLabels.map((l, i) => `+${(i + 1) * 30}d`))] : allLabels,
        datasets: [
          { label: "Damage score", data: labels.length ? [...scores, ...futScores] : allScores,
            borderColor: "#e8590c", backgroundColor: "rgba(232,89,12,.12)", tension: .35, fill: true, pointRadius: 3 },
          { label: "Critical level (80)", data: (labels.length ? [...labels, ...(futLabels.map((l, i) => `+${(i + 1) * 30}d`))] : allLabels).map(() => 80),
            borderColor: "#c92a2a", borderDash: [6, 6], pointRadius: 0, borderWidth: 1.5 },
        ]
      },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: true, position: "bottom", labels: { boxWidth: 12 } } },
        scales: { y: { min: 0, max: 100 }, x: { ticks: { maxTicksLimit: 12 } } } }
    });
  } catch (e) { alert("Trend failed: " + e.message); }
}

function fillTrendAreas() {
  const el = $("trend-area");
  if (!el) return;
  if (!state.locations.length) return;
  el.innerHTML = state.locations.filter(l => l.type !== "District").map(l => `<option>${l.name}</option>`).join("");
}

// ---------- report detail (before/after + QR) ----------
async function viewReport(id) {
  const r = await api(`/api/inspections/${id}`);
  const x = r.row;
  $("rep-detail-left").innerHTML = `
    <div class="section-t" style="margin-top:0"><i class="fa-solid fa-file-circle-check"></i> Inspection #${x.id}</div>
    <p style="font-size:13.5px;line-height:1.8;color:var(--muted)">
      📅 Date: <b>${x.date}</b><br>📍 Area: <b>${x.area}</b><br>
      🛰️ GPS: <b>${x.latitude?.toFixed(5)}, ${x.longitude?.toFixed(5)}</b><br>
      🕳️ Type: <b>${x.damage_type}</b> · ${pill(x.severity)} · ${pill(x.status)}<br>
      🎯 Confidence: <b>${Math.round(x.confidence * 100)}%</b><br>
      🌤️ Weather: ${x.weather} · 🛩️ Source: ${x.source}<br>
      📝 Notes: ${x.notes || "—"}${x.verified ? `<br>👥 Citizen-verified: <b>${x.verified}</b> ×` : ""}</p>
    <div class="section-t"><i class="fa-solid fa-arrows-left-right"></i> Before / After <small style="font-weight:400">(drag slider to compare)</small></div>
    ${x.image_before && x.image_after ? `
    <div class="bcompare">
      <img class="after" src="data:image/jpeg;base64,${x.image_after}" alt="After">
      <div class="bcover"><img class="ba-img" src="data:image/jpeg;base64,${x.image_before}" alt="Before"></div>
      <input type="range" class="ba-slider" min="0" max="100" value="50" oninput="moveSlider(this.value)">
      <div class="ba-label ba-l">Before</div><div class="ba-label ba-r">After</div>
    </div>` : `
    <div class="ba">
      <div class="side"><div class="h">🔍 Original (Before)</div>
        ${x.image_before ? `<img src="data:image/jpeg;base64,${x.image_before}">` : `<div class="empty">No image</div>`}</div>
      <div class="side"><div class="h">🤖 AI Overlay (After - damage highlighted)</div>
        ${x.image_after ? `<img src="data:image/jpeg;base64,${x.image_after}">` : `<div class="empty">No image</div>`}</div>
    </div>`}
    <div class="section-t"><i class="fa-solid fa-qrcode"></i> QR Code - scan to view this report</div>
    <div style="text-align:center">
      <img src="/api/inspections/${x.id}/qr" width="140" style="border-radius:10px;background:#fff;padding:6px">
      <p style="font-size:12px;color:var(--muted)">Scan with any phone camera → opens this report publicly</p>
      <div class="cam-controls" style="justify-content:center;margin-top:8px">
        <button class="btn primary" style="margin-top:0" onclick="window.open('/qr/${x.id}')"><i class="fa-solid fa-qrcode"></i> Open Public QR Card</button>
        <a class="btn wa-btn" style="text-decoration:none;margin-top:0" target="_blank"
           href="https://wa.me/?text=${encodeURIComponent('RoadSafe AI inspection #' + x.id + ' (' + x.area + ', ' + x.severity + ') - ' + location.origin + '/inspection/' + x.id)}">
           <i class="fa-brands fa-whatsapp"></i> Share on WhatsApp</a>
      </div>
    </div>
    <div class="section-t"><i class="fa-solid fa-timeline"></i> Status Timeline</div>
    <div id="timeline-box" style="font-size:12.5px;color:var(--muted)"><span class="spin"></span></div>`;
  $("rep-detail-right").innerHTML = `
    <div class="section-t" style="margin-top:0"><i class="fa-solid fa-gauge-high"></i> Damage & Confidence</div>
    <div style="display:grid;place-items:center">${gaugeHTML(x.score, "Damage Score")}</div>
    <div style="display:grid;place-items:center;margin-top:6px">${gaugeHTML(Math.round(x.confidence * 100), "AI Confidence")}</div>
    <div class="cam-controls" style="justify-content:center;margin-top:14px">
      <button class="btn primary" onclick="window.open('/api/inspections/${x.id}/report')"><i class="fa-solid fa-file-pdf"></i> PDF</button>
      <button class="btn accent" onclick="window.open('/print/${x.id}')"><i class="fa-solid fa-print"></i> Print</button>
      <button class="btn accent" onclick="window.open('/api/inspections/${x.id}/jobcard')"><i class="fa-solid fa-clipboard-list"></i> Job Card</button>
      <button class="btn secondary" onclick="window.open('/qr/${x.id}')"><i class="fa-solid fa-qrcode"></i> QR</button>
      <button class="btn secondary" onclick="go('history')"><i class="fa-solid fa-arrow-left"></i> Back</button>
    </div>
    <div class="section-t" style="margin-top:16px"><i class="fa-solid fa-camera-retro"></i> Repair Evidence</div>
    <div style="font-size:12.5px;color:var(--muted);margin:4px 0 8px">Upload a photo of the completed repair - it appears on the public report and job card.</div>
    <div class="cam-controls">
      <input type="file" id="ev-file" accept="image/*" class="inp" style="flex:1">
      <button class="btn primary" onclick="uploadEvidence(${x.id})"><i class="fa-solid fa-upload"></i> Upload</button>
    </div>
    <p id="ev-msg" style="font-size:12.5px;margin-top:6px"></p>
    ${x.evidence_file ? `
    <div class="section-t" style="margin-top:14px"><i class="fa-solid fa-clapperboard"></i> Video Evidence Replay</div>
    <video controls style="width:100%;border-radius:12px;background:#000" src="/api/evidence/file/${encodeURIComponent(x.evidence_file)}"></video>
    <div style="text-align:center;margin-top:6px"><a class="btn wa-btn" style="text-decoration:none" href="/api/evidence/file/${encodeURIComponent(x.evidence_file)}" download><i class="fa-solid fa-download"></i> Download Video</a></div>`
    : state.user && state.user.role !== "public" ? `
    <div class="section-t" style="margin-top:14px"><i class="fa-solid fa-clapperboard"></i> Add Video Evidence</div>
    <div style="font-size:12.5px;color:var(--muted);margin:4px 0 8px">Attach dashcam / bodycam footage of this inspection (MP4, WebM - max 40MB). Plays back here for crews & auditors.</div>
    <div class="cam-controls">
      <input type="file" id="ev-video" accept="video/*" class="inp" style="flex:1">
      <button class="btn primary" onclick="uploadEvidenceVideo(${x.id})"><i class="fa-solid fa-upload"></i> Upload Video</button>
    </div>` : ""}
    ${x.feedback_rating ? `<div class="section-t" style="margin-top:14px"><i class="fa-solid fa-star"></i> Citizen Feedback</div>
      <div style="font-size:13px;background:var(--bg2);border-radius:10px;padding:10px">⭐ ${x.feedback_rating}/5
      ${x.feedback_note ? `<br><small style="color:var(--muted)">"${x.feedback_note}"</small>` : ""}</div>` : ""}`;
  $("rep-detail-right").querySelectorAll(".gauge-val")[1].style.color = "#339af0";
  loadTimeline(x.id);
  go("report");
}

async function loadTimeline(id) {
  try {
    const r = await api(`/api/inspections/${id}/timeline`);
    const el = $("timeline-box"); if (!el) return;
    if (!r.timeline.length) { el.innerHTML = "No events yet"; return; }
    el.innerHTML = r.timeline.map((t, i) => `
      <div style="display:flex;gap:10px;padding:5px 0;align-items:flex-start">
        <div style="display:flex;flex-direction:column;align-items:center">
          <span style="width:10px;height:10px;border-radius:50%;background:${i === 0 ? "#2b8a3e" : "#12b886"};margin-top:4px;flex-shrink:0"></span>
          ${i < r.timeline.length - 1 ? `<span style="width:2px;flex:1;background:var(--border)"></span>` : ""}
        </div>
        <div style="flex:1"><b style="font-size:13px">${t.event}</b><br><small style="color:var(--muted)">${t.ts} · ${t.by}</small></div>
      </div>`).join("");
  } catch (e) { const el = $("timeline-box"); if (el) el.innerHTML = "Timeline unavailable"; }
}

function moveSlider(v) {
  const cmp = document.querySelector(".bcompare");
  if (!cmp) return;
  cmp.style.setProperty("--split", v + "%");
  const slider = cmp.querySelector(".ba-slider");
  if (slider) slider.style.left = v + "%";
}

function confetti(count = 120) {
  const colors = ["#2b8a3e", "#e8590c", "#f59f00", "#1971c2", "#e64980", "#fff"];
  const w = document.documentElement;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("i");
    el.className = "confetti";
    el.style.left = Math.random() * 100 + "vw";
    el.style.background = colors[i % colors.length];
    el.style.animationDelay = (Math.random() * 0.4) + "s";
    el.style.width = (6 + Math.random() * 8) + "px";
    el.style.height = (10 + Math.random() * 8) + "px";
    w.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }
}

function snapshotReport(viewId) {
  if (!viewId) viewId = "report-card";
  const node = document.getElementById(viewId) || document.querySelector(".card");
  if (!node) { alert("Nothing to snapshot"); return; }
  const win = window.open("", "_blank");
  if (!win) { alert("Allow popups to print a snapshot"); return; }
  win.document.write(`<html><head><title>RoadSafe snapshot</title>
    <link rel="stylesheet" href="/static/css/style.css">
    <style>body{padding:24px;background:#fff;color:#111}</style></head>
    <body>${node.outerHTML}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 450);
}

function keyboardShortcuts(e) {
  const tag = (e.target.tagName || "").toLowerCase();
  if (["input", "textarea", "select", "button"].includes(tag)) return;
  if (state.view === "history") {
    if (e.key === "b") { toggleBoard(); e.preventDefault(); }
    if (e.key === "f") { const q = $("hist-q"); if (q) { q.focus(); q.select(); } e.preventDefault(); }
  }
  if (e.key === "p" && e.ctrlKey) { e.preventDefault(); snapshotPrint(); }
}
document.addEventListener("keydown", keyboardShortcuts);

window.loadHistory = loadHistory; window.setStatus = setStatus;
window.delInspection = delInspection; window.exportHistory = exportHistory;
window.viewReport = viewReport; window.assignInspection = assignInspection;
window.loadTimeline = loadTimeline;
window.loadTrend = loadTrend; window.fillTrendAreas = fillTrendAreas;
window.uploadEvidence = uploadEvidence;
window.uploadEvidenceVideo = uploadEvidenceVideo;
window.sortHistory = sortHistory; window.liveSearchHistory = liveSearchHistory;
window.toggleBoard = toggleBoard; window.renderBoard = renderBoard;
window.dragFromBoard = dragFromBoard; window.dropOnBoard = dropOnBoard;
window.moveSlider = moveSlider; window.confetti = confetti; window.snapshotReport = snapshotReport;

async function uploadEvidence(id) {
  const f = $("ev-file").files[0];
  const msg = $("ev-msg");
  if (!f) { msg.innerHTML = `<span style="color:var(--danger)">Choose a photo first</span>`; return; }
  const fd = new FormData();
  fd.append("photo", f);
  msg.innerHTML = `<span class="spin"></span> Uploading...`;
  try {
    const r = await fetch(`/api/inspections/${id}/evidence`, { method: "POST", body: fd });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || "upload failed");
    msg.innerHTML = `<span style="color:#2b8a3e">✅ Evidence photo saved</span>`;
    viewReport(id);
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

async function uploadEvidenceVideo(id) {
  const f = $("ev-video").files[0];
  const msg = $("ev-msg");
  if (!f) { msg.innerHTML = `<span style="color:var(--danger)">Choose a video first</span>`; return; }
  const fd = new FormData();
  fd.append("video", f);
  msg.innerHTML = `<span class="spin"></span> Uploading video...`;
  try {
    const r = await fetch(`/api/inspections/${id}/evidence/video`, { method: "POST", body: fd });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || "upload failed");
    msg.innerHTML = `<span style="color:#2b8a3e">✅ Video evidence saved</span>`;
    viewReport(id);
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
