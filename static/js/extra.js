// ---------- Batch-2 extras: gallery, IP cam, districts, budget, demo data ----------

function genGeo(fmt) {
  const a = $("rep-area").value.trim() || "All Areas";
  window.open(`/api/report/${fmt}?area=${encodeURIComponent(a)}`);
}

// ---------- photo gallery wall ----------
let _galSel = null;
async function loadGallery() {
  const grid = $("gal-grid");
  if (!grid) return;
  grid.innerHTML = `<div class="empty"><span class="spin"></span></div>`;
  const sev = $("gal-sev").value;
  const area = $("gal-area").value.trim();
  try {
    const q = new URLSearchParams();
    if (sev) q.set("severity", sev);
    if (area) q.set("area", area);
    const r = await api(`/api/gallery?${q}`);
    if (!r.items.length) {
      grid.innerHTML = `<div class="empty">No photos found for this filter. Run detector or citizen reports first.</div>`;
      _galSel = null;
      const sb = $("gal-side-body");
      if (sb) sb.innerHTML = `<div class="empty">Select a photo…</div>`;
      return;
    }
    const staff = state.user && state.user.role !== "public";
    grid.innerHTML = r.items.map(x => `
      <div class="gal-item ${_galSel === x.id ? "sel" : ""}" onclick="selectGal(${x.id})">
        <span class="pill ${x.severity.toLowerCase()} sev">${x.severity}</span>
        <img src="data:image/jpeg;base64,${x.thumb}" loading="lazy" alt="${x.area}">
        <div class="cap"><b>#${x.id} · ${x.damage_type}</b>
          <span style="color:var(--muted)">${x.area}<br>${x.date} · score ${x.score}</span></div>
        ${staff ? `<div class="gal-acts">
          <button title="Update photo" onclick="event.stopPropagation();galUpdate(${x.id})"><i class="fa-solid fa-rotate"></i></button>
          <button title="Delete" onclick="event.stopPropagation();galDelete(${x.id})"><i class="fa-solid fa-trash"></i></button>
        </div>` : ""}
      </div>`).join("");
    if (!r.items.some(x => x.id === _galSel)) selectGal(r.items[0].id, true);
  } catch { grid.innerHTML = `<div class="empty">Failed to load gallery</div>`; }
}

async function selectGal(id, silent) {
  _galSel = id;
  document.querySelectorAll(".gal-item").forEach(el => el.classList.toggle("sel", (el.getAttribute("onclick") || "").includes(`selectGal(${id})`)));
  const sb = $("gal-side-body");
  if (!sb) return;
  sb.innerHTML = `<div class="empty"><span class="spin"></span> Loading #${id}…</div>`;
  try {
    const r = await api(`/api/inspections/${id}`);
    const x = r.row;
    const staff = state.user && state.user.role !== "public";
    sb.innerHTML = `
      ${x.image_before ? `<img src="data:image/jpeg;base64,${x.image_before}" style="width:100%;border-radius:12px;margin-bottom:10px" alt="photo">` : ""}
      <div style="font-size:13.5px;line-height:1.8">
        <b>#${x.id} — ${x.area}</b><br>
        🕳️ ${x.damage_type} · ${pill(x.severity)} · ${pill(x.status)}<br>
        📅 ${x.date} · score ${Math.round(x.score || 0)} · conf ${Math.round((x.confidence || 0) * 100)}%<br>
        🛩️ ${x.source} · ${x.weather || "—"}
      </div>
      ${staff ? `
      <div style="border-top:1px dashed var(--border);margin-top:12px;padding-top:12px">
        <div class="cam-controls">
          <label class="btn secondary" style="cursor:pointer;margin:0"><i class="fa-solid fa-upload"></i> Update Photo
            <input type="file" id="gal-up-file" accept="image/*" class="hidden" onchange="galUpdateUpload(${x.id})"></label>
          <button class="btn danger" onclick="galDelete(${x.id})"><i class="fa-solid fa-trash"></i> Delete</button>
        </div>
        <p id="gal-msg" style="font-size:12px;min-height:16px;margin-top:6px"></p>
      </div>` : ""}
      <div class="cam-controls" style="margin-top:10px">
        <button class="btn primary" style="flex:1;justify-content:center" onclick="window.open('/inspection/${x.id}','_blank')"><i class="fa-solid fa-arrow-up-right-from-square"></i> Public Report</button>
      </div>`;
  } catch (e) { sb.innerHTML = `<div class="empty">Could not load #${id}</div>`; }
}

async function galUpdateUpload(id) {
  const f = $("gal-up-file").files[0];
  const msg = $("gal-msg");
  if (!f) { msg.innerHTML = `<span style="color:var(--danger)">Choose a photo first</span>`; return; }
  const fd = new FormData();
  fd.append("photo", f);
  msg.innerHTML = `<span class="spin"></span> Updating...`;
  try {
    const r = await fetch(`/api/gallery/update/${id}`, { method: "POST", body: fd });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || "update failed");
    msg.innerHTML = `<span style="color:#2b8a3e">✅ Photo updated</span>`;
    loadGallery();
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

async function galDelete(id) {
  if (!confirm(`Delete inspection #${id} from the gallery?`)) return;
  const msg = $("gal-msg");
  if (msg) msg.innerHTML = `<span class="spin"></span> Deleting...`;
  try {
    await api(`/api/inspections/${id}`, { method: "DELETE" });
    _galSel = null;
    loadGallery();
  } catch (e) { if (msg) msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

// ---------- IP / RTSP camera ----------
let _ipcamTimer = null;
async function loadIpcam() {
  const box = $("ipcam-box");
  if (!box) return;
  const isAdmin = state.user && state.user.role === "admin";
  $("ipcam-settings").classList.toggle("hidden", !isAdmin);
  try {
    const s = await api("/api/settings/ipcam");
    $("ipcam-url").value = s.url || "";
    $("ipcam-name").value = s.name || "IP Camera";
    $("ipcam-active").checked = s.active;
    const live = $("ipcam-live");
    if (s.active && s.url) {
      live.innerHTML = `<img src="/api/ipcam/frame?t=${Date.now()}" style="width:100%;max-height:300px;border-radius:10px" onerror="this.closest('#ipcam-live').innerHTML='<div style=\'padding:30px\' class=\'empty\'>No frame yet - check URL or camera reachability</div>'"><div style="font-size:12px;color:var(--muted);margin-top:6px">🛰️ ${s.name} · refreshed every 3s</div>`;
      clearInterval(_ipcamTimer);
      _ipcamTimer = setInterval(() => {
        const img = live.querySelector("img");
        if (img && document.getElementById("view-camera").classList.contains("active")) {
          img.src = `/api/ipcam/frame?t=${Date.now()}`;
        }
      }, 3000);
    } else {
      clearInterval(_ipcamTimer);
      live.innerHTML = `<div><i class="fa-solid fa-video-slash" style="font-size:26px;display:block;margin-bottom:6px"></i>No live feed.<br>Enter a camera IP above, or ask the admin to configure the camera below.</div>`;
    }
  } catch { }
}
async function connectIp() {
  const msg = $("ipcam-msg-ip");
  let raw = $("ipcam-ip").value.trim();
  if (!raw) { msg.innerHTML = `<span style="color:var(--danger)">Enter a camera IP or URL first.</span>`; return; }
  let url = raw;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(raw)) url = "rtsp://" + raw + ":554/stream";
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) url = "http://" + raw;
  msg.innerHTML = `<span class="spin"></span> Connecting to ${url}...`;
  try {
    await api("/api/ipcam/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url })
    });
    $("ipcam-url").value = url;
    msg.innerHTML = `<span style="color:#2b8a3e">✅ Camera connected. Frames update within ~6s.</span>`;
    loadIpcam();
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
async function saveIpcam() {
  const msg = $("ipcam-msg");
  msg.innerHTML = `<span class="spin"></span> Saving...`;
  try {
    await api("/api/settings/ipcam", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: $("ipcam-url").value.trim(), name: $("ipcam-name").value.trim(), active: $("ipcam-active").checked })
    });
    msg.innerHTML = `<span style="color:#2b8a3e">✅ Camera saved. Frames update within ~6s.</span>`;
    loadIpcam();
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

// ---------- district oversight ----------
let distMap = null, distMarkers = [];
async function loadDistricts() {
  const body = $("dist-body");
  if (!body) return;
  body.innerHTML = `<tr><td colspan="7" class="empty"><span class="spin"></span></td></tr>`;
  try {
    const r = await api("/api/districts");
    const maxRisk = Math.max(1, ...r.rows.map(x => x.at_risk));
    body.innerHTML = r.rows.map(x => `
      <tr style="cursor:pointer" onclick="flyToDistrict('${x.name.split("'").join("\\'")}', ${x.lat}, ${x.lon})">
        <td><b>${x.name}</b></td>
        <td>${x.total}</td>
        <td>${x.open} <small style="color:var(--muted)">(${x.avg_score} score)</small></td>
        <td><span class="pill ${x.at_risk > maxRisk * 0.4 ? "critical" : x.at_risk > 0 ? "severe" : "safe"}">${x.at_risk}</span></td>
        <td>${x.avg_score}</td>
        <td style="color:${x.repair_rate >= 50 ? "#2b8a3e" : x.repair_rate >= 20 ? "#f59f00" : "#c92a2a"}"><b>${x.repair_rate}%</b></td>
        <td>₹${x.cost.toLocaleString()}</td>
      </tr>`).join("") || `<tr><td colspan="7" class="empty">No data yet</td></tr>`;
    if (!distMap) {
      distMap = L.map("dist-map").setView([11.4, 78.0], 6);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap" }).addTo(distMap);
    }
    distMarkers.forEach(m => distMap.removeLayer(m));
    distMarkers = r.rows.map(x => {
      const color = x.at_risk > maxRisk * 0.4 ? "#c92a2a" : x.at_risk > 0 ? "#e8590c" : "#2b8a3e";
      const m = L.circleMarker([x.lat, x.lon], {
        radius: 6 + (x.at_risk / maxRisk) * 10, color, fillColor: color, fillOpacity: .75, weight: 1
      }).addTo(distMap);
      m.bindPopup(`<b>${x.name}</b><br>Open: ${x.open} · Critical: ${x.critical}<br>Repair rate: ${x.repair_rate}% · Spend ₹${x.cost.toLocaleString()}`);
      return m;
    });
  } catch { body.innerHTML = `<tr><td colspan="7" class="empty">Failed to load districts</td></tr>`; }
}
function flyToDistrict(name, lat, lon) {
  if (distMap) distMap.setView([lat, lon], 9);
}

// ---------- dashboard extras: budget, agency SLA, demo data, backup email ----------
async function loadExtraDash() {
  const wrap = $("view-dashboard");
  const host = document.createElement("div");
  const role = state.user ? state.user.role : "public";
  const budget = await api("/api/budget").catch(() => null);
  if (role !== "public") {
    let slaHtml = `<div class="empty"><span class="spin"></span></div>`;
    await api("/api/sla/agencies").then(r => {
      slaHtml = r.rows.length ? r.rows.map(a => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
          <div style="flex:1;min-width:0"><b>${a.area}</b> ${a.maint_status !== "Completed" ? `<span class="pill progress" style="font-size:10px">${a.maint_status}</span>` : ""}<br>
            <small style="color:var(--muted)">${a.agency || "no agency"} · ${a.repaired} repairs</small></div>
          ${a.overdue_maint ? `<span class="pill critical" style="font-size:10px">overdue</span>` : ""}
          <b style="color:${a.avg_days && a.avg_days <= 30 ? "#2b8a3e" : a.avg_days && a.avg_days <= 45 ? "#f59f00" : a.avg_days ? "#c92a2a" : "var(--muted)"}">${a.avg_days ? a.avg_days + "d" : "—"}</b>
        </div>`).join("") : `<div class="empty">No agency data yet</div>`;
    }).catch(() => { slaHtml = `<div class="empty">SLA data unavailable</div>`; });
    host.innerHTML += `
    <div class="cards2" style="margin-top:16px">
      <div class="card">
        <div class="k"><i class="fa-solid fa-wallet"></i> Repair Cost Projection</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Rolling 6-month average spend, AI-trend adjusted for next month · backlog = open jobs × avg repair cost</div>
        <div id="budget-body"><div class="empty"><span class="spin"></span></div></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-people-roof"></i> Agency SLA Tracker</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Per-agency repair speed (avg days) + overdue maintenance flags</div>
        <div id="ag-sla-body" style="max-height:280px;overflow:auto">${slaHtml}</div>
      </div>
    </div>`;
    if (budget) {
      const b = budget;
      $("budget-body").innerHTML = `
        <div class="grid2">
          <div class="card" style="box-shadow:none;background:var(--card-2)"><div class="k">Avg Monthly Spend</div><div class="v" style="color:var(--primary-2)">₹${b.avg_monthly.toLocaleString()}</div></div>
          <div class="card" style="box-shadow:none;background:var(--card-2)"><div class="k">Projected Next Month</div><div class="v" style="color:#12b886">₹${b.projected_next.toLocaleString()}</div></div>
          <div class="card" style="box-shadow:none;background:var(--card-2)"><div class="k">Backlog Estimate</div><div class="v" style="color:#f59f00">₹${b.backlog_cost.toLocaleString()}</div></div>
          <div class="card" style="box-shadow:none;background:var(--card-2)"><div class="k">Open Jobs</div><div class="v">${b.open_jobs}</div></div>
        </div>
        <div class="section-t" style="font-size:14px;margin:14px 0 6px">Spend per month</div>
        ${b.series.map(m => `
          <div style="display:flex;align-items:center;gap:8px;font-size:12px;margin-bottom:4px">
            <span style="width:64px;color:var(--muted)">${m.month}</span>
            <div style="flex:1;height:9px;background:var(--card-2);border-radius:5px;overflow:hidden"><div style="height:100%;width:${Math.min(100, m.cost / Math.max(1, b.series[b.series.length - 1].cost) * 100)}%;background:linear-gradient(90deg,#0e7c5b,#12b886)"></div></div>
            <b style="width:90px;text-align:right">₹${m.cost.toLocaleString()}</b>
          </div>`).join("")}`;
    }
  }
  if (role === "admin") {
    host.innerHTML += `
    <div class="cards2" style="margin-top:16px">
      <div class="card" style="border:1px dashed var(--accent)">
        <div class="k"><i class="fa-solid fa-flask"></i> Demo Data Control</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Seed the app with realistic synthetic inspections (AI-generated road images across Tamil Nadu districts) for demos & testing.</div>
        <div class="cam-controls">
          <button class="btn primary" onclick="demoSeed(25)"><i class="fa-solid fa-wand-magic-sparkles"></i> Seed 25</button>
          <button class="btn secondary" onclick="demoSeed(50)"><i class="fa-solid fa-wand-magic-sparkles"></i> Seed 50</button>
          <button class="btn danger" onclick="demoWipe()"><i class="fa-solid fa-trash"></i> Wipe All Data</button>
        </div>
        <p id="demo-msg" style="font-size:12.5px;margin-top:8px"></p>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-envelope-circle-check"></i> Backup by Email</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Email the latest database snapshot to your alert email (SMTP must be configured above).</div>
        <div class="cam-controls">
          <button class="btn accent" onclick="emailBackup()"><i class="fa-solid fa-paper-plane"></i> Email Latest Backup</button>
          <button class="btn secondary" onclick="backupNow()"><i class="fa-solid fa-camera"></i> New Snapshot</button>
        </div>
        <p id="bemail-msg" style="font-size:12.5px;margin-top:8px"></p>
      </div>
      <div class="card" style="border:1px dashed var(--accent);background:linear-gradient(135deg,#fefae0 0%,#fff 100%)">
        <div class="k"><i class="fa-solid fa-film"></i> Live Demo Mode <span class="pulse" style="font-size:10px;background:#f59f00;color:#fff;padding:2px 6px;border-radius:999px">NEW</span></div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">One-click animated "Day in the Life" playback — synthetic inspections appear on the map in real-time for presentations.</div>
        <div class="cam-controls">
          <button class="btn accent" onclick="startDemoMode()"><i class="fa-solid fa-play"></i> Start Demo Animation</button>
          <button class="btn secondary" onclick="stopDemoMode()"><i class="fa-solid fa-stop"></i> Stop</button>
        </div>
        <p id="demo-mode-msg" style="font-size:12.5px;margin-top:8px"></p>
      </div>
    </div>
    <div class="cards2" style="margin-top:16px">
      <div class="card">
        <div class="k"><i class="fa-solid fa-calendar-check"></i> Road Re-Inspection Scheduler</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Auto-remind crews to re-check a road every N days - alerts + dashboard notifications fire on the due date.</div>
        <div class="grid2" style="gap:8px">
          <input class="inp" id="sched-area" placeholder="Area (e.g. Avinashi Road)">
          <input class="inp" id="sched-days" type="number" min="1" max="365" value="30" placeholder="every N days">
        </div>
        <button class="btn accent" style="margin-top:8px" onclick="addSchedule()"><i class="fa-solid fa-plus"></i> Add Schedule</button>
        <div id="sched-body" style="margin-top:8px"></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-scale-balanced"></i> Public Dispute Inbox</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Citizens dispute a detection from its public page. Review & resolve here (audit-logged).</div>
        <div id="disp-body" style="max-height:280px;overflow:auto"></div>
      </div>
    </div>
    <div class="cards2" style="margin-top:16px">
      <div class="card">
        <div class="k"><i class="fa-solid fa-palette"></i> Embed Map Theme Designer</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Style the public live-map widget your agency embeds on its website.</div>
        <div id="theme-body"></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-brands fa-whatsapp"></i> WhatsApp Photo Reporting</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Citizens send a road photo via WhatsApp; the AI files the report automatically.</div>
        <div id="wa-body"></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-robot"></i> Multilingual Voice Bot</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Configure voice alerts for critical detections, repairs, assignments. Supports English, Tamil, Hindi.</div>
        <div class="grid2" style="gap:8px">
          <button class="btn accent" onclick="announceCritical('Avinashi Road', 'Pothole', 92)"><i class="fa-solid fa-volume-high"></i> Test Critical Alert</button>
          <button class="btn secondary" onclick="announceRepaired('RS Puram')"><i class="fa-solid fa-check-circle"></i> Test Repaired</button>
          <button class="btn secondary" onclick="announceAssigned('Gandhipuram')"><i class="fa-solid fa-user-plus"></i> Test Assigned</button>
          <button class="btn secondary" onclick="announceDemo()"><i class="fa-solid fa-film"></i> Test Demo</button>
        </div>
        <div style="margin-top:8px;font-size:12px;color:var(--muted)">
          Voice language follows the app language (top-bar தமிழ் / हिन्दी / English toggle). 
          <br>Uses Web Speech API - ensure browser allows audio autoplay.
        </div>
      </div>
    </div>`;
    loadSchedules(); loadDisputes(); loadEmbedTheme(); loadWaInbound();
  }
  wrap.appendChild(host);
  $("last-refresh") && ($("last-refresh").textContent = "last refreshed " + new Date().toLocaleTimeString());
}

// ---------- track by phone ----------
async function trackByPhone() {
  const phone = $("phone-q").value.trim();
  const el = $("phone-results");
  if (!el) return;
  if (phone.length < 10) { el.classList.remove("hidden"); el.innerHTML = `<div class="card"><div class="empty" style="color:var(--danger)">Enter at least 10 digits of the citizen's mobile number.</div></div>`; el.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
  el.classList.remove("hidden");
  el.innerHTML = `<div class="card"><div class="empty"><span class="spin"></span> Tracking reports for ${phone}...</div></div>`;
  try {
    const r = await api(`/api/track/phone?phone=${encodeURIComponent(phone)}`);
    el.innerHTML = `<div class="card">
      <div class="k"><i class="fa-solid fa-phone-volume"></i> Reports filed with ${r.found} number${r.found === 1 ? "" : "s"}: <b>${phone}</b></div>
      ${r.items.length ? r.items.map(x => `
        <div style="display:flex;gap:10px;align-items:center;padding:7px 0;border-bottom:1px dashed var(--border);font-size:13px">
          <div style="flex:1;min-width:0"><b>#${x.id}</b> ${x.damage_type} · <span class="pill ${x.severity.toLowerCase()}">${x.severity}</span><br>
            <small style="color:var(--muted)">${x.area} · ${x.date}${x.notes ? ` · "${x.notes}"` : ""}</small></div>
          <span class="pill ${x.status === "Repaired" ? "safe" : x.status === "In Progress" ? "progress" : "open"}">${x.status}</span>
          <button class="btn primary" style="padding:5px 9px;font-size:11px" onclick="viewReport(${x.id})">Open</button>
        </div>`).join("") : `<div class="empty">No reports found for this number.</div>`}
    </div>`;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (e) { el.innerHTML = `<div class="card"><div class="empty" style="color:var(--danger)">${e.message}</div></div>`; el.scrollIntoView({ behavior: "smooth", block: "center" }); }
}

// ---------- demo data + backup email ----------
async function demoSeed(n) {
  const msg = $("demo-msg");
  msg.innerHTML = `<span class="spin"></span> Generating ${n} synthetic inspections...`;
  try {
    const r = await api("/api/demo/seed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ count: n }) });
    msg.innerHTML = `<span style="color:#2b8a3e">✅ ${r.created} demo inspections created.</span>`;
    loadStats();
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
async function demoWipe() {
  if (!confirm("Wipe ALL inspections, maintenance & alerts? This cannot be undone. Type WIPE to continue.")) return;
  const w = prompt('Type WIPE to confirm deleting all demo data:');
  if (w !== "WIPE") return;
  const msg = $("demo-msg");
  msg.innerHTML = `<span class="spin"></span> Wiping...`;
  try {
    const r = await api("/api/demo/wipe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "WIPE" }) });
    msg.innerHTML = `<span style="color:#2b8a3e">✅ ${r.deleted} inspections removed.</span>`;
    loadStats();
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
async function emailBackup() {
  const msg = $("bemail-msg");
  msg.innerHTML = `<span class="spin"></span> Sending backup...`;
  try {
    const r = await api("/api/backup/email", { method: "POST" });
    msg.innerHTML = `<span style="color:#2b8a3e">✅ Backup <b>${r.file}</b> emailed to ${r.to}</span>`;
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

// ================= batch-3: safest route, zones, schedules, disputes, embed theme, WhatsApp, enhance, map PDF =================

// ---------- safest route ----------
let routeLayer = null;
async function loadRouteOptions() {
  const f = $("route-from"), t = $("route-to");
  if (!f || !t || f.options.length) return;
  try {
    const d = await api("/api/map_data");
    const opts = (d.coimbatore || []).map(x => `<option value="${x.name}">${x.name} (Coimbatore)</option>`)
      .concat((d.districts || []).map(x => `<option value="${x.name}">${x.name} (District)</option>`)).join("");
    f.innerHTML = opts; t.innerHTML = opts;
    if (d.coimbatore && d.coimbatore[0]) { f.value = d.coimbatore[0].name; t.value = d.coimbatore[Math.min(3, d.coimbatore.length - 1)].name; }
  } catch (e) { }
}
async function planRoute() {
  const out = $("route-out");
  const f = $("route-from").value, t = $("route-to").value;
  out.innerHTML = `<span class="spin"></span> Computing safest route...`;
  try {
    const data = await api("/api/map_data");
    const locs = {};
    (data.coimbatore || []).concat(data.districts || []).forEach(x => locs[x.name] = [x.lat, x.lon]);
    const q = new URLSearchParams({ from_lat: locs[f][0], from_lon: locs[f][1], to_lat: locs[t][0], to_lon: locs[t][1] });
    const r = await api(`/api/safest_route?${q}`);
    if (routeLayer) { routeLayer.clearLayers(); }
    routeLayer = L.layerGroup().addTo(state.map);
    const pts = [[locs[f][0], locs[f][1]]].concat(r.waypoints.map(w => [w.lat, w.lon])).concat([[locs[t][0], locs[t][1]]]);
    const color = r.verdict === "SAFE" ? "#2b8a3e" : r.verdict === "CAUTION" ? "#f59f00" : "#c92a2a";
    L.polyline(pts, { color, weight: 5, opacity: .85 }).addTo(routeLayer);
    r.waypoints.forEach(w => {
      L.circleMarker([w.lat, w.lon], { radius: 7, color, fillColor: color, fillOpacity: .8, weight: 1 })
        .bindPopup(`<b>${w.name}</b> · damage score ${w.score}%<br>${w.km_from} km from start, ${w.km_to} km to end`).addTo(routeLayer);
    });
    L.marker([locs[f][0], locs[f][1]]).addTo(routeLayer).bindPopup(`<b>Start: ${f}</b>`).openPopup();
    L.marker([locs[t][0], locs[t][1]]).addTo(routeLayer).bindPopup(`<b>End: ${t}</b>`);
    state.map.fitBounds(L.latLngBounds(pts), { padding: [40, 40] });
    const meta = r.waypoints.map(w => `<span class="pill ${w.score < 40 ? "safe" : w.score < 60 ? "moderate" : "severe"}">${w.name} ${w.score}%</span>`).join(" ") || "";
    out.innerHTML = `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span class="pill ${r.verdict === "SAFE" ? "safe" : r.verdict === "CAUTION" ? "moderate" : "critical"}">${r.verdict}</span>
        <b>${r.waypoints.length} safe waypoints</b> · ${r.route_km} km via route (${r.direct_km} km straight)
        <small style="color:var(--muted)">worst area score ${r.worst_score}%</small></div>
      <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${meta}</div>`;
  } catch (e) { out.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
function clearRoute() { if (routeLayer) { routeLayer.clearLayers(); routeLayer = null; } $("route-out").innerHTML = ""; }

// ---------- GIS zones ----------
let zoneLayer = null, zoneDraft = null, zoneDraftPts = [];
async function loadZones() {
  const el = $("zones-list");
  if (!el) return;
  el.innerHTML = `<div class="empty"><span class="spin"></span> Loading zones...</div>`;
  try {
    const r = await api("/api/zones");
    if (zoneLayer) zoneLayer.clearLayers();
    zoneLayer = L.layerGroup().addTo(state.map);
    r.rows.forEach(z => {
      const poly = L.polygon(JSON.parse(z.coords), { color: z.color || "#0e7c5b", weight: 3, fillOpacity: .15 })
        .bindPopup(`<b>${z.name}</b><br>Crew: ${z.crew || "—"} · Area: ${z.area || "—"}`).addTo(zoneLayer);
    });
    el.innerHTML = r.rows.length ? r.rows.map(z => `
      <div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
        <span style="width:12px;height:12px;border-radius:3px;background:${z.color || "#0e7c5b"};display:inline-block"></span>
        <div style="flex:1;min-width:0"><b>${z.name}</b><br><small style="color:var(--muted)">crew: ${z.crew || "—"} · ${z.area || "—"}</small></div>
        ${state.user && state.user.role === "admin" ? `<button class="btn danger" style="padding:4px 8px;font-size:11px" onclick="zoneDelete(${z.id}, '${z.name.split("'").join("\\'")}')"><i class="fa-solid fa-trash"></i></button>` : ""}
      </div>`).join("") : `<div class="empty">No zones yet - draw one to assign crew patrol areas.</div>`;
  } catch (e) { el.innerHTML = `<div class="empty" style="color:var(--danger)">${e.message}</div>`; }
}
function startZoneDraw() {
  if (!state.map) { alert("Map not ready"); return; }
  if (zoneDraft) return;
  if (typeof L.Draw === "undefined") { alert("Loading drawing tools..."); const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet.draw/1.0.4/leaflet.draw.js"; document.head.appendChild(s); }
  zoneDraftPts = [];
  zoneDraft = L.polygon([], { color: "#0e7c5b", weight: 3, fillOpacity: .2 }).addTo(state.map);
  state.map.on("click", zoneClickCb);
  setZoneHint("Click 3+ points on the map to draw the zone boundary, then press Finish & Save.");
}
function zoneClickCb(e) {
  zoneDraftPts.push([e.latlng.lat, e.latlng.lng]);
  zoneDraft.setLatLngs([zoneDraftPts]);
}
function finishZoneDraw() {
  if (!zoneDraft) { alert("Draw a zone first"); return; }
  if (zoneDraftPts.length < 3) { alert("Need at least 3 points"); return; }
  const name = prompt("Zone name (e.g. RS Puram Work Zone):") || "";
  if (!name) { cancelZoneDraw(); return; }
  const crew = prompt("Assigned crew / agency (optional):") || "";
  api("/api/zones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, coords: zoneDraftPts, crew }) })
    .then(r => { cancelZoneDraw(); setZoneHint(""); loadZones(); alert("Zone saved."); })
    .catch(e => alert(e.message));
}
function cancelZoneDraw() {
  if (zoneDraft) { state.map.removeLayer(zoneDraft); zoneDraft = null; }
  zoneDraftPts = [];
  state.map.off("click", zoneClickCb);
  setZoneHint("");
}
function zoneDelete(id, name) {
  if (!confirm(`Delete zone "${name}"?`)) return;
  api(`/api/zones/${id}`, { method: "DELETE" }).then(() => loadZones()).catch(e => alert(e.message));
}
function setZoneHint(t) {
  const el = $("zones-list");
  if (el && t) el.innerHTML = `<div class="empty" style="color:var(--accent)"><b>✏️ ${t}</b></div>`;
}

// ---------- re-inspection schedules ----------
async function loadSchedules() {
  const el = $("sched-body");
  if (!el) return;
  el.innerHTML = `<div class="empty"><span class="spin"></span></div>`;
  try {
    const r = await api("/api/schedules");
    el.innerHTML = r.rows.length ? r.rows.map(s => `
      <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
        <div style="flex:1;min-width:0"><b>${s.area}</b> · every <b>${s.interval_days}d</b><br>
          <small style="color:var(--muted)">next due ${s.next_due}</small></div>
        <span class="pill ${s.active ? "safe" : "open"}">${s.active ? "active" : "paused"}</span>
        <button class="btn danger" style="padding:4px 8px;font-size:11px" onclick="delSchedule(${s.id})"><i class="fa-solid fa-trash"></i></button>
      </div>`).join("") : `<div class="empty">No re-inspection schedules. Add one to auto-remind crews.</div>`;
  } catch (e) { el.innerHTML = `<div class="empty" style="color:var(--danger)">${e.message}</div>`; }
}
async function addSchedule() {
  const area = $("sched-area").value, days = parseInt($("sched-days").value || "0", 10);
  if (!area || !days) { alert("Pick an area and interval (days)"); return; }
  try {
    await api("/api/schedules", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ area, interval_days: days }) });
    $("sched-days").value = "30"; loadSchedules();
  } catch (e) { alert(e.message); }
}
async function delSchedule(id) {
  if (!confirm("Remove this schedule?")) return;
  try { await api(`/api/schedules/${id}`, { method: "DELETE" }); loadSchedules(); } catch (e) { alert(e.message); }
}

// ---------- disputes ----------
async function loadDisputes() {
  const el = $("disp-body");
  if (!el) return;
  el.innerHTML = `<div class="empty"><span class="spin"></span></div>`;
  try {
    const r = await api("/api/disputes");
    el.innerHTML = r.rows.length ? r.rows.map(d => `
      <div style="display:flex;gap:8px;padding:7px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
        <div style="flex:1;min-width:0">
          <b>#${d.inspection_id}</b> ${d.area || ""} <span class="pill ${String(d.severity || "").toLowerCase()}">${d.severity || ""}</span>
          <span class="pill ${d.status === "open" ? "progress" : d.status === "resolved" ? "safe" : "critical"}">${d.status}</span><br>
          <small style="color:var(--muted)">${d.ts} · ${d.phone || "no phone"}${d.resolved_by ? ` · by ${d.resolved_by}` : ""}</small><br>
          <span>${d.reason}</span>${d.note ? `<br><small style="color:var(--accent)">note: ${d.note}</small>` : ""}
        </div>
        ${d.status === "open" ? `
        <div style="display:flex;flex-direction:column;gap:4px">
          <button class="btn primary" style="padding:4px 8px;font-size:11px" onclick="resolveDispute(${d.id}, 'resolved')">Resolve</button>
          <button class="btn danger" style="padding:4px 8px;font-size:11px" onclick="resolveDispute(${d.id}, 'rejected')">Reject</button>
        </div>` : ""}
      </div>`).join("") : `<div class="empty">No disputes filed. Citizens can dispute a report from its public page.</div>`;
  } catch (e) { el.innerHTML = `<div class="empty" style="color:var(--danger)">${e.message}</div>`; }
}
async function resolveDispute(id, status) {
  const note = prompt(`Note for ${status} dispute (optional):`) || "";
  try { await api(`/api/disputes/${id}/resolve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, note }) }); loadDisputes(); }
  catch (e) { alert(e.message); }
}

// ---------- embed theme designer ----------
async function loadEmbedTheme() {
  const el = $("theme-body");
  if (!el) return;
  try {
    const r = await api("/api/embed/theme");
    const t = r.theme || {};
    el.innerHTML = `
      <div class="grid2" style="gap:8px">
        <input class="inp" id="th-bg" placeholder="header gradient" value="${(t.header_bg || "").replace(/"/g, "&quot;")}">
        <input class="inp" id="th-accent" placeholder="#accent" value="${t.accent || "#0e7c5b"}">
      </div>
      <div class="grid2" style="gap:8px;margin-top:6px">
        <input class="inp" id="th-title" placeholder="#title color" value="${t.title_color || "#ffffff"}">
        <input class="inp" id="th-sub" placeholder="#subtitle color" value="${t.sub_color || "#d4eee3"}">
      </div>
      <div class="cam-controls" style="margin-top:8px">
        <button class="btn accent" onclick="saveEmbedTheme()"><i class="fa-solid fa-palette"></i> Save Theme</button>
        <a class="btn secondary" href="${r.preview_url}" target="_blank">Preview embed</a>
      </div>
      <p id="theme-msg" style="font-size:12px;margin-top:6px;color:var(--muted)">Theme applies to the public live-map embed (/public/embed).</p>`;
  } catch (e) { el.innerHTML = `<div class="empty">${e.message}</div>`; }
}
async function saveEmbedTheme() {
  const body = JSON.stringify({ header_bg: $("th-bg").value, accent: $("th-accent").value, title_color: $("th-title").value, sub_color: $("th-sub").value });
  try {
    const r = await api("/api/embed/theme", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    $("theme-msg").textContent = "✅ Theme saved. Open the preview in a new tab to check it.";
  } catch (e) { $("theme-msg").textContent = e.message; }
}

// ---------- WhatsApp inbound ----------
async function loadWaInbound() {
  const el = $("wa-body");
  if (!el) return;
  try {
    const r = await api("/api/wa/status");
    el.innerHTML = `
      <label style="font-size:13px;display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <input type="checkbox" id="wa-on" ${r.enabled ? "checked" : ""} onchange="saveWaInbound()"> Enable WhatsApp photo reporting
      </label>
      <div style="font-size:12px;color:var(--muted)">Webhook URL for your WhatsApp gateway (Twilio-style):<br><code id="wa-url">${r.webhook_url}</code></div>
      <div style="font-size:12px;color:var(--muted);margin-top:6px">Citizens send a damage photo + area name; the AI analyzes it and files a report automatically.</div>`;
  } catch (e) { el.innerHTML = `<div class="empty">${e.message}</div>`; }
}
async function saveWaInbound() {
  try {
    await api("/api/settings/wa_inbound", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: $("wa-on").checked }) });
    loadWaInbound();
  } catch (e) { alert(e.message); }
}

// ---------- night-vision enhance ----------
function enhanceShot() {
  $("enhance-input").click();
  $("enhance-input").onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    const out = $("enhance-out");
    out.innerHTML = `<div class="empty"><span class="spin"></span> Enhancing low-light frame...</div>`;
    const fd = new FormData();
    fd.append("image", f);
    try {
      const r = await fetch("/api/enhance", { method: "POST", body: fd });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || "enhance failed"); }
      const b = await r.blob();
      out.innerHTML = `<div class="k" style="font-size:13px"><i class="fa-solid fa-moon"></i> Enhanced frame</div>
        <img src="${URL.createObjectURL(b)}" style="width:100%;border-radius:10px;margin-top:6px">`;
    } catch (err) { out.innerHTML = `<span style="color:var(--danger);font-size:12.5px">${err.message}</span>`; }
    e.target.value = "";
  };
}

// ---------- map to PDF ----------
async function mapPdf() {
  if (!state.map) { alert("Map not ready"); return; }
  const c = state.map.getCenter();
  const z = state.map.getZoom();
  const a = document.createElement("a");
  a.href = `/api/map_pdf?lat=${c.lat}&lon=${c.lng}&zoom=${z}`;
  a.download = "roadsafe_map.pdf";
  document.body.appendChild(a); a.click(); a.remove();
}

window.genGeo = genGeo; window.loadGallery = loadGallery;
window.selectGal = selectGal; window.galUpdateUpload = galUpdateUpload; window.galDelete = galDelete;
window.loadIpcam = loadIpcam; window.saveIpcam = saveIpcam; window.connectIp = connectIp;
window.loadDistricts = loadDistricts; window.flyToDistrict = flyToDistrict;
window.loadExtraDash = loadExtraDash; window.trackByPhone = trackByPhone;
window.demoSeed = demoSeed; window.demoWipe = demoWipe; window.emailBackup = emailBackup;
window.loadRouteOptions = loadRouteOptions; window.planRoute = planRoute; window.clearRoute = clearRoute;
window.loadZones = loadZones; window.startZoneDraw = startZoneDraw; window.finishZoneDraw = finishZoneDraw;
window.cancelZoneDraw = cancelZoneDraw; window.zoneDelete = zoneDelete;
window.loadSchedules = loadSchedules; window.addSchedule = addSchedule; window.delSchedule = delSchedule;
window.loadDisputes = loadDisputes; window.resolveDispute = resolveDispute;
window.loadEmbedTheme = loadEmbedTheme; window.saveEmbedTheme = saveEmbedTheme;
window.loadWaInbound = loadWaInbound; window.saveWaInbound = saveWaInbound;
window.enhanceShot = enhanceShot; window.mapPdf = mapPdf;

// =============== Live Demo Mode ===============
let demoModeTimer = null;
let demoModeFrame = 0;
async function startDemoMode() {
  const msg = $("demo-mode-msg");
  msg.innerHTML = `<span class="spin"></span> Seeding demo data & starting animation…`;
  try {
    await api("/api/demo/seed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ count: 40 }) });
    msg.innerHTML = `✅ Seeded 40 demo inspections. Starting animation…`;
    demoModeFrame = 0;
    demoModeTimer = setInterval(async () => {
      try {
        const r = await api("/api/demo/animate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame: demoModeFrame, step: 3 }) });
        demoModeFrame = r.next_frame;
        if (state.map && r.frames) {
          r.frames.forEach(f => {
            const color = f.severity === "Critical" ? "#c92a2a" : f.severity === "High" ? "#e8590c" : f.severity === "Medium" ? "#f59f00" : "#2b8a3e";
            const m = L.circleMarker([f.lat, f.lon], { radius: 10, color, fillColor: color, fillOpacity: .9, weight: 2 })
              .bindPopup(`<b>${f.area}</b><br>${f.damage_type} · ${f.severity} (${f.score}%)`);
            m.addTo(state.map);
            setTimeout(() => {
              if (state.map.hasLayer(m)) state.map.removeLayer(m);
            }, 8000);
            state.map.panTo([f.lat, f.lon], { animate: true, duration: 1.2 });
          });
        }
      } catch (e) { console.error("demo animate", e); }
    }, 4000);
    msg.innerHTML = `▶️ Demo running — new synthetic inspections appear on map every 4s. <button class="btn secondary" onclick="stopDemoMode()" style="font-size:11px;padding:4px 8px;margin-left:8px">Stop Demo</button>`;
  } catch (e) { msg.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
function stopDemoMode() {
  if (demoModeTimer) { clearInterval(demoModeTimer); demoModeTimer = null; }
  const msg = $("demo-mode-msg");
  msg.innerHTML = `⏹️ Demo stopped.`;
}

window.startDemoMode = startDemoMode; window.stopDemoMode = stopDemoMode;