let areaMarkers = [];
let districtMarkers = [];
let heatCircles = [];
let heatOn = true;
let heatFilter = ["Safe", "Moderate", "Severe", "Critical"];

function markerColor(score) {
  return score < 40 ? "#2b8a3e" : score < 60 ? "#f59f00" : score < 80 ? "#e8590c" : "#c92a2a";
}
function cbeIcon(score) {
  return L.divIcon({ html: `<div style="width:26px;height:26px;border-radius:50%;background:${markerColor(score)};border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.4);display:grid;place-items:center;font-size:11px;font-weight:800;color:#fff">${score}</div>`,
    className: "", iconSize: [26, 26], iconAnchor: [13, 13] });
}
function distIcon(score) {
  return L.divIcon({ html: `<div style="width:18px;height:18px;border-radius:50%;background:${markerColor(score)};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);opacity:.85"></div>`,
    className: "", iconSize: [18, 18], iconAnchor: [9, 9] });
}

async function initMap() {
  if (state.map) { state.map.invalidateSize(); return; }
  state.map = L.map("map", { zoomControl: true }).setView([11.0168, 76.9558], 11);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(state.map);
  state.map.on("click", () => { $("suggest-list").classList.add("hidden"); });
  try {
    const data = await api("/api/map_data");
    areaMarkers = data.coimbatore.map(a => {
      const m = L.marker([a.lat, a.lon], { icon: cbeIcon(a.avg_score) })
        .bindPopup(popupHtml(a));
      m.on("click", () => showAreaDetail(a));
      return m;
    });
    districtMarkers = data.districts.map(d => {
      const m = L.marker([d.lat, d.lon], { icon: distIcon(d.avg_score) })
        .bindPopup(`<b>🏛️ ${d.name} District</b><br>Avg score: <b>${d.avg_score}%</b><br>Scans: ${d.count}<br><small>Tamil Nadu</small>`);
      return m;
    });
    areaMarkers.forEach(m => m.addTo(state.map));
    districtMarkers.forEach(m => m.addTo(state.map));
    drawHeatmap(data.coimbatore, heatFilter);
    renderHeatChips();
    L.circle([11.0168, 76.9558], { radius: 25000, color: "#0e7c5b", fillColor: "#12b886", fillOpacity: .06, weight: 1, dashArray: "6 6" }).addTo(state.map).bindPopup("<b>Coimbatore Drone Zone</b><br>25 km survey radius");
    addMapControl();
  } catch { }
}

// interactive overlay: heat bubbles toggle + "reports near me"
function addMapControl() {
  const ctrl = L.control({ position: "topright" });
  ctrl.onAdd = () => {
    const el = L.DomUtil.create("div", "leaflet-control leaflet-bar");
    el.innerHTML = `<a href="#" title="Toggle heat layer" style="font-size:15px;line-height:30px;width:30px;text-align:center" onclick="toggleHeat();return false;">🔥</a>`;
    return el;
  };
  ctrl.addTo(state.map);
  if (state.user && state.user.role === "public") {
    const c2 = L.control({ position: "topright" });
    c2.onAdd = () => {
      const el = L.DomUtil.create("div", "leaflet-control leaflet-bar");
      el.innerHTML = `<a href="#" title="Reports near me (GPS)" style="font-size:15px;line-height:30px;width:30px;text-align:center" onclick="nearMe();return false;">📍</a>`;
      return el;
    };
    c2.addTo(state.map);
  }
}

function toggleHeat() {
  heatOn = !heatOn;
  heatCircles.forEach(c => c.setStyle({ opacity: heatOn ? c.options._o : 0, fillOpacity: heatOn ? c.options._fo : 0 }));
}

const sevOf = s => s < 40 ? "Safe" : s < 60 ? "Moderate" : s < 80 ? "Severe" : "Critical";

function setHeatFilter(sev) {
  const i = heatFilter.indexOf(sev);
  const was = heatFilter.slice();
  if (sev === "All") heatFilter = ["Safe", "Moderate", "Severe", "Critical"];
  else {
    if (i >= 0) heatFilter.splice(i, 1);
    else heatFilter.push(sev);
  }
  if (heatFilter.length === 4 && (was.length !== 4 || sev === "All")) heatFilter = ["Safe", "Moderate", "Severe", "Critical"];
  api("/api/map_data").then(d => {
    heatCircles.forEach(c => c.remove());
    heatCircles = [];
    drawHeatmap(d.coimbatore, heatFilter);
  });
  renderHeatChips();
}

function renderHeatChips() {
  const host = $("heat-chips");
  if (!host) return;
  host.innerHTML = ["All", "Safe", "Moderate", "Severe", "Critical"].map(s => {
    const on = s === "All" ? heatFilter.length === 4 : heatFilter.includes(s);
    return `<button onclick="setHeatFilter('${s}')" style="padding:5px 12px;border-radius:20px;border:1px solid var(--border);font-size:12px;cursor:pointer;background:${on ? "#0e7c5b" : "var(--card-2)"};color:${on ? "#fff" : "var(--muted)"}">${s}</button>`;
  }).join("");
}

function updateHeatLabels() {
  heatCircles.forEach(c => c.setStyle({ opacity: c.options._o, fillOpacity: c.options._fo }));
}

// severity heat layer: soft glow circles sized by damage score
function drawHeatmap(list, sevs) {
  const maxScore = Math.max(1, ...list.map(a => a.avg_score));
  list.forEach(a => {
    if (a.avg_score < 5) return;
    if (sevs && !sevs.includes(sevOf(a.avg_score))) return;
    const t = a.avg_score / maxScore;
    const c = L.circle([a.lat, a.lon], {
      radius: 900 + t * 4200,
      color: markerColor(a.avg_score),
      fillColor: markerColor(a.avg_score),
      fillOpacity: .10 + t * .22,
      weight: 1, interactive: false
    });
    c.options._o = 1; c.options._fo = .10 + t * .22;
    c.addTo(state.map);
    heatCircles.push(c);
  });
}

function popupHtml(a) {
  const color = markerColor(a.avg_score);
  const lbl = a.avg_score < 40 ? "Safe" : a.avg_score < 60 ? "Moderate" : a.avg_score < 80 ? "Severe" : "Critical";
  return `<div style="font-family:Segoe UI,sans-serif;min-width:170px">
    <b>📍 ${a.name}</b> <span class="pill ${lbl.toLowerCase()}">${lbl}</span><br>
    <small>Type: ${a.type} · Scans: ${a.count}</small><br>
    <small>Avg condition: <b>${a.avg_score}%</b></small><br>
    <small>Lat: ${a.lat.toFixed(4)}, Lon: ${a.lon.toFixed(4)}</small><br>
    <small style="color:${color}">● ${a.critical} critical issues</small>
    <div style="height:7px;border-radius:4px;background:#e9ecef;margin-top:5px"><div style="height:100%;width:${a.avg_score}%;border-radius:4px;background:${color}"></div></div>
    <button class="btn primary" style="margin-top:8px;padding:6px 12px;font-size:12px;width:100%;justify-content:center" onclick="flyToName('${a.name}', ${a.lat}, ${a.lon})">Open Report ▸</button></div>`;
}

function showAreaDetail(a) {
  api(`/api/inspections?area=${encodeURIComponent(a.name)}`).then(r => {
    const rows = r.rows.slice(0, 6);
    $("area-detail").innerHTML = `
      <div class="section-t" style="margin-top:0"><i class="fa-solid fa-location-dot" style="color:var(--danger)"></i> ${a.name} <span style="font-weight:400;font-size:13px;color:var(--muted)">${a.type} · ${a.lat.toFixed(4)}, ${a.lon.toFixed(4)}</span>
        <span style="margin-left:auto"><button class="btn accent" style="padding:7px 12px;font-size:12px" onclick="genReport('pdf','${a.name}')"><i class="fa-solid fa-file-pdf"></i> Report</button></span></div>
      <div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Severity</th><th>Score</th><th>Status</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${r.date}</td><td>${r.damage_type}</td><td>${pill(r.severity)}</td><td style="width:110px">${scoreBar(r.score)}</td><td>${pill(r.status)}</td></tr>`).join("")}
        ${rows.length ? "" : `<tr><td colspan="5" class="empty">No inspections yet - run Live Detection or Drone scan here</td></tr>`}
      </tbody></table></div>
      <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap">
        <button class="btn primary" onclick="go('camera');setTimeout(()=>{$('cam-area').value='${a.name}'},300)"><i class="fa-solid fa-video"></i> Scan this area</button>
        <button class="btn secondary" onclick="go('drone');setTimeout(()=>{$('drone-area').value='${a.name}'},300)"><i class="fa-solid fa-helicopter"></i> Drone survey</button>
      </div>`;
  });
}

function flyToName(name, lat, lon) {
  $("map-search").value = name;
  $("suggest-list").classList.add("hidden");
  if (!state.map) return;
  state.map.flyTo([lat, lon], 15, { duration: 1.2 });
  api(`/api/map_data`).then(d => {
    const a = d.coimbatore.find(x => x.name === name) || { name, lat, lon, type: "Search result", avg_score: 0, count: 0, critical: 0 };
    L.popup().setLatLng([lat, lon]).setContent(popupHtml(a)).openOn(state.map);
    showAreaDetail(a);
  });
}
function locateMe() {
  if (!navigator.geolocation) { alert("Geolocation not available"); return; }
  navigator.geolocation.getCurrentPosition(p => {
    state.userLat = p.coords.latitude;
    state.userLon = p.coords.longitude;
    state.map.flyTo([p.coords.latitude, p.coords.longitude], 16);
    L.popup().setLatLng([p.coords.latitude, p.coords.longitude])
      .setContent("📌 <b>You are here</b><br>GPS: " + p.coords.latitude.toFixed(5) + ", " + p.coords.longitude.toFixed(5)).openOn(state.map);
  }, () => alert("Location permission denied"));
}
function flyCoimbatore() {
  state.map.flyTo([11.0168, 76.9558], 12, { duration: 1 });
}
function flyTo(lat, lon, zoom) {
  if (!state.map) { initMap(); setTimeout(() => flyTo(lat, lon, zoom), 350); return; }
  state.map.flyTo([lat, lon], zoom || 15, { duration: 1 });
}

function nearMe() {
  if (!navigator.geolocation) { alert("Geolocation not available"); return; }
  navigator.geolocation.getCurrentPosition(async p => {
    state.map.flyTo([p.coords.latitude, p.coords.longitude], 15);
    const res = await api(`/api/nearby?lat=${p.coords.latitude}&lon=${p.coords.longitude}`);
    const rows = res.rows || [];
    const color = s => s === "Critical" ? "#c92a2a" : s === "Severe" ? "#e8590c" : s === "Moderate" ? "#f59f00" : "#2b8a3e";
    rows.forEach(r => {
      L.circleMarker([r.latitude, r.longitude], { radius: 7, color: "#fff", weight: 2, fillColor: color(r.severity), fillOpacity: .9 })
        .addTo(state.map)
        .bindPopup(`<b>#${r.id} · ${r.area}</b><br>${r.damage_type} (${r.severity}, ${r.score}%)<br>~${r.km} km from you<br><small>${r.status}</small>`);
    });
    L.popup().setLatLng([p.coords.latitude, p.coords.longitude])
      .setContent(`📌 <b>You are here</b> · ${rows.length} reports near you`).openOn(state.map);
  }, () => alert("Location permission denied"));
}

window.flyToName = flyToName; window.locateMe = locateMe; window.flyCoimbatore = flyCoimbatore;
window.showAreaDetail = showAreaDetail; window.toggleHeat = toggleHeat; window.nearMe = nearMe;
window.flyTo = flyTo; window.setHeatFilter = setHeatFilter; window.renderHeatChips = renderHeatChips;
