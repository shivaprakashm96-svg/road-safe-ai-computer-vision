const WCODES = { 0: ["☀️", "Clear"], 1: ["🌤️", "Mainly clear"], 2: ["⛅", "Partly cloudy"],
  3: ["☁️", "Overcast"], 45: ["🌫️", "Fog"], 48: ["🌫️", "Rime fog"], 51: ["🌦️", "Light drizzle"],
  53: ["🌦️", "Drizzle"], 55: ["🌧️", "Dense drizzle"], 61: ["🌧️", "Light rain"], 63: ["🌧️", "Rain"],
  65: ["🌧️", "Heavy rain"], 71: ["🌨️", "Light snow"], 80: ["🌦️", "Showers"], 81: ["🌧️", "Showers"],
  82: ["⛈️", "Violent showers"], 95: ["⛈️", "Thunderstorm"], 96: ["⛈️", "Storm + hail"] };

function wcode(code) { return WCODES[code] || ["🌡️", `Code ${code}`]; }

// shared: compute road risk from live weather (used by dashboard card)
function roadRiskFromWeather(w) {
  const c = w.current, d = w.daily;
  const rain = d.precipitation_probability_max[0];
  const wind = c.wind_speed_10m;
  const temp = c.temperature_2m;
  let risk = 0;
  const notes = [];
  if (rain >= 60) { risk += 40; notes.push("High rain - potholes expand, asphalt weakens, low visibility"); }
  else if (rain >= 30) { risk += 20; notes.push("Moderate rain - slippery surfaces, markings fade"); }
  if (wind >= 30) { risk += 25; notes.push("Strong wind - fallen branches/objects on road"); }
  if (temp >= 38) { risk += 15; notes.push("Extreme heat - bitumen softening, rutting risk"); }
  if (c.weather_code >= 95) { risk += 20; notes.push("Thunderstorm - flooding possible in low-lying roads"); }
  if (temp <= 15) { risk += 10; notes.push("Cold damp - morning fog reduces visibility"); }
  risk = Math.min(100, risk);
  const level = risk < 25 ? "Low" : risk < 50 ? "Moderate" : risk < 75 ? "High" : "Extreme";
  const color = risk < 25 ? "#2b8a3e" : risk < 50 ? "#f59f00" : risk < 75 ? "#e8590c" : "#c92a2a";
  return { risk, level, color, notes,
    rain, wind, temp, humidity: c.relative_humidity_2m, code: c.weather_code,
    tmax: d.temperature_2m_max[0], tmin: d.temperature_2m_min[0], days: d.time };
}
