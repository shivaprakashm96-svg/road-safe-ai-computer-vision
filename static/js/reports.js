function genReport(fmt, area) {
  const a = area || $("rep-area").value.trim() || "All Areas";
  window.open(`/api/report/${fmt}?area=${encodeURIComponent(a)}`);
}

async function loadReportPreview() {
  const dl = $("rep-list");
  if (!dl.childElementCount && state.locations.length) {
    dl.innerHTML = `<option value="All Areas"></option>` +
      state.locations.filter(l => l.type !== "District").map(l => `<option value="${l.name}"></option>`).join("") +
      state.locations.filter(l => l.type === "District").map(l => `<option value="${l.name}"></option>`).join("");
  }
  try {
    const r = await api("/api/inspections");
    const agg = {};
    r.rows.forEach(x => {
      const a = agg[x.area] || (agg[x.area] = { total: 0, pothole: 0, crack: 0, critical: 0, safe: 0 });
      a.total++;
      if (x.damage_type === "pothole") a.pothole++;
      if (x.damage_type === "crack") a.crack++;
      if (x.severity === "Critical") a.critical++;
      if (x.severity === "Safe" || x.severity === "Moderate") a.safe++;
    });
    $("rep-body").innerHTML = Object.entries(agg).map(([area, a]) => `
      <tr>
        <td><b>${area}</b></td><td>${a.total}</td><td>${a.pothole}</td><td>${a.crack}</td>
        <td><span class="pill critical">${a.critical}</span></td>
        <td><b style="color:var(--primary-2)">${Math.round(a.safe / a.total * 100)}%</b></td>
      </tr>`).join("") || `<tr><td colspan="6" class="empty">No data yet</td></tr>`;
  } catch { }
}

window.genReport = genReport; window.loadReportPreview = loadReportPreview;
