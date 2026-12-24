let predChart = null;

async function loadPrediction() {
  const area = $("pred-area").value;
  if (!area) return;
  const card = $("pred-verdict");
  card.innerHTML = `<span class="spin"></span> Running AI model...`;
  try {
    const r = await api(`/api/predict?area=${encodeURIComponent(area)}`);
    const p = r.prediction;
    if (!p) {
      card.innerHTML = "Not enough historical data for this area. Run more inspections first.";
      return;
    }
    const months = p.months_to_critical;
    $("pred-today").textContent = p.today_score + "%";
    $("pred-months").textContent = months ? `${months} months` : "> 6 months";
    $("pred-6m").textContent = p.future[180] + "%";
    $("pred-urgency").textContent = months && months <= 2 ? "🔴 CRITICAL - act now" :
      months && months <= 4 ? "🟠 HIGH - schedule repair" :
      months ? "🟡 MEDIUM - monitor" : "🟢 LOW - routine watch";

    const labels = [0, 30, 60, 90, 120, 150, 180];
    const values = [p.today_score, p.future[30], p.future[60], p.future[90], p.future[120], p.future[150], p.future[180]];
    if (predChart) predChart.destroy();
    const ctx = $("pred-chart");
    predChart = new Chart(ctx, { type: "line", data: { labels: ["Now", "+1m", "+2m", "+3m", "+4m", "+5m", "+6m"],
      datasets: [{ label: `${area} - predicted damage score`, data: values,
        borderColor: "#e8590c", backgroundColor: "rgba(232,89,12,.15)", fill: true, tension: .4,
        pointRadius: 5, pointBackgroundColor: "#e8590c" }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { y: { min: 0, max: 100, grid: { color: "rgba(128,128,128,.15)" } }, x: { grid: { display: false } } } } });

    const critLine = values.findIndex(v => v >= 80);
    card.innerHTML = `
      🤖 <b>AI Forecast for ${area}</b><br>
      The model fits a logistic growth curve (k=${p.k}, inflection ${p.t0} days) to ${r.points.length} historical inspections.<br><br>
      ${months ? `⚠️ Without intervention, <b>${area}</b> reaches <b>CRITICAL condition (score ≥ 80%) in about ${months} months</b>.` : "✅ This road is expected to stay below critical level for the next 6 months."}<br><br>
      💡 <b>Recommendation:</b> ${months && months <= 2 ? "Emergency maintenance required. Prioritize patching and sealing within 2 weeks." : months ? "Preventive maintenance within 8 weeks will extend road life by 2-3 years and cut repair cost by ~60%." : "Routine inspection every 90 days is sufficient."}`;
  } catch { card.innerHTML = "Prediction failed. Try another area."; }
}

window.loadPrediction = loadPrediction;
