// ---------- dashboard ----------
async function loadStats() {
  const el = $("view-dashboard");
  el.innerHTML = `<div class="empty"><span class="spin"></span> Loading dashboard...</div>`;
  try {
    const s = await api("/api/stats");
    el.innerHTML = `
    <div class="cards">
      <div class="card"><div class="ico g" style="float:right"><i class="fa-solid fa-road"></i></div>
        <div class="k">Total Roads Scanned</div><div class="v">${s.total}</div><div class="s">${s.areas} Coimbatore areas tracked</div></div>
      <div class="card"><div class="ico b" style="float:right"><i class="fa-solid fa-circle-exclamation"></i></div>
        <div class="k">Total Damages</div><div class="v">${s.damage}</div><div class="s">${s.by_type.crack} cracks · ${s.by_type.alligator} alligator</div></div>
      <div class="card"><div class="ico o" style="float:right"><i class="fa-solid fa-hill-rockslide"></i></div>
        <div class="k">Potholes Detected</div><div class="v">${s.potholes}</div><div class="s">${s.repaired} repaired</div></div>
      <div class="card"><div class="ico r" style="float:right"><i class="fa-solid fa-triangle-exclamation"></i></div>
        <div class="k">Critical Damage</div><div class="v">${s.critical}</div><div class="s">needs urgent attention</div></div>
      <div class="card"><div class="ico v" style="float:right"><i class="fa-solid fa-shield-halved"></i></div>
        <div class="k">Safe Road %</div><div class="v">${s.safe_pct}%</div><div class="s">Safe + Moderate share</div></div>
    </div>

    <div class="cards2">
      <div class="card">
        <div class="k">Damage Types</div>
        <div class="chart-box"><canvas id="ch-type"></canvas></div>
      </div>
      <div class="card">
        <div class="k">Severity Distribution</div>
        <div class="chart-box"><canvas id="ch-sev"></canvas></div>
      </div>
    </div>

    <div class="cards2">
      <div class="card">
        <div class="k">Weekly Scans (last 12 weeks)</div>
        <div class="chart-box"><canvas id="ch-trend"></canvas></div>
      </div>
      <div class="card">
        <div class="k">Live Weather</div>
        <div class="weather-card" id="weather-card"><span class="spin"></span></div>
        <div class="section-t" style="font-size:14px;margin-top:14px"><i class="fa-solid fa-helmet-safety"></i> Road Maintenance Status</div>
        <div id="maint-list" style="max-height:180px;overflow:auto"></div>
      </div>
    </div>

    <div class="cards2">
      <div class="card">
        <div class="k"><i class="fa-solid fa-bell"></i> System Alerts</div>
        <div id="alerts-list" style="margin-top:10px;max-height:260px;overflow:auto"></div>
      </div>
      <div class="card">
        <div class="k">Critical Damage - Priority List</div>
        <div id="crit-list" style="margin-top:10px;max-height:260px;overflow:auto"></div>
      </div>
    </div>
    <div class="cards2">
      <div class="card">
        <div class="k"><i class="fa-solid fa-trophy"></i> Area Road-Health Leaderboard</div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <button class="btn primary" style="padding:7px 12px" onclick="loadLeaderboard()"><i class="fa-solid fa-rotate"></i> Refresh</button>
          <small style="color:var(--muted)">Scores weighted by critical + open damage</small>
        </div>
        <div id="leader-body" style="max-height:280px;overflow:auto"><span class="spin"></span></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-location-dot"></i> Reports Near Me</div>
        <div style="font-size:12.5px;color:var(--muted);margin:0 0 8px">Uses your phone GPS - shows nearby open damage so you can avoid it or verify it.</div>
        <button class="btn accent" style="padding:8px 12px" onclick="dashboardNearby()"><i class="fa-solid fa-location-crosshairs"></i> Find Nearby Reports</button>
        <div id="nearby-body" style="max-height:240px;overflow:auto;margin-top:10px"><div class="empty">Click "Find Nearby Reports" to see damage close to you.</div></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-globe"></i> Share a Live Public Map</div>
        <div style="font-size:12.5px;color:var(--muted);margin:0 0 10px">Embed this live map on any website, or share the link:</div>
        <input class="inp" id="embed-url" readonly value="${location.origin}/public/embed" onclick="this.select()">
        <div class="cam-controls" style="margin-top:8px">
          <button class="btn primary" onclick="window.open('/public/embed','_blank')"><i class="fa-solid fa-arrow-up-right-from-square"></i> Open Map</button>
          <button class="btn secondary" onclick="copyEmbed()"><i class="fa-solid fa-copy"></i> Copy</button>
          <button class="btn secondary" onclick="embedQr()"><i class="fa-solid fa-qrcode"></i> QR</button>
        </div>
        <textarea class="inp" id="embed-code" rows="2" style="margin-top:8px;font-family:monospace;font-size:11.5px" readonly><iframe src="${location.origin}/public/embed" width="100%" height="480" style="border:0" loading="lazy"></iframe></textarea>
        <div id="embed-msg" style="font-size:12px;margin-top:6px"></div>
      </div>
    </div>

    ${state.user && state.user.role === "admin" ? `
    <div class="cards2">
      <div class="card" style="border:1px dashed var(--accent)">
        <div class="k"><i class="fa-solid fa-user-shield"></i> Admin Security - Owner Only</div>
        <div style="font-size:12.5px;color:var(--muted);margin:6px 0 10px">Only you can access admin control. Change the admin password and/or the secret Access Key (needed for every admin login).</div>
        <div class="grid2" style="gap:8px">
          <input class="inp" id="sec-new-pw" type="password" placeholder="New admin password (min 6)">
          <input class="inp" id="sec-old-pw" type="password" placeholder="Current password">
          <button class="btn primary" onclick="changeAdminPassword()"><i class="fa-solid fa-key"></i> Change Password</button>
        </div>
        <div class="grid2" style="gap:8px;margin-top:8px">
          <input class="inp" id="sec-new-key" type="password" placeholder="New access key (min 6)">
          <input class="inp" id="sec-old-key" type="password" placeholder="Current access key">
          <button class="btn accent" onclick="changeAccessKey()"><i class="fa-solid fa-shield-halved"></i> Change Access Key</button>
        </div>
        <p id="sec-msg" style="font-size:12.5px;margin-top:8px"></p>
      </div>
    </div>
    <div class="cards2">
      <div class="card">
        <div class="k"><i class="fa-solid fa-users-gear"></i> User Management</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Add engineers, reset passwords, enable/disable accounts. Disabled users cannot log in.</div>
        <div class="grid2" style="gap:6px;margin-bottom:10px">
          <input class="inp" id="um-name" placeholder="Full name">
          <input class="inp" id="um-username" placeholder="Username">
          <input class="inp" id="um-pw" type="password" placeholder="Password (min 4)">
          <select class="sel" id="um-role">
            <option value="engineer">Engineer</option>
            <option value="admin">Admin</option>
            <option value="public">Public</option>
          </select>
          <input class="inp" id="um-area" placeholder="Area (e.g. RS Puram)">
          <button class="btn primary" onclick="addUser()"><i class="fa-solid fa-user-plus"></i> Add User</button>
        </div>
        <div id="users-body" style="max-height:280px;overflow:auto"><span class="spin"></span></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-clock-rotate-left"></i> Auto Backups</div>
        <div style="font-size:13px;color:var(--muted);line-height:1.7;margin-top:6px">Automatic snapshot every 6 hours, keeping the last 90 days.<br><br>
        <button class="btn secondary" onclick="backupNow()"><i class="fa-solid fa-camera"></i> Back Up Now</button></div>
        <div id="backups-body" style="max-height:200px;overflow:auto;margin-top:10px"><span class="spin"></span></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-bullhorn"></i> Public Reports & Citizen Updates</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Reports submitted by citizens - see the details and send them an SMS / email update (e.g. "crew assigned", "we'll inspect within 48 hrs").</div>
        <div id="pr-body" style="max-height:260px;overflow:auto"><span class="spin"></span></div>
        <div id="pr-notify" style="display:none;margin-top:10px;border-top:1px dashed var(--border);padding-top:10px">
          <div id="pr-target" style="font-size:12.5px;margin-bottom:6px"></div>
          <textarea class="inp" id="pr-msg" rows="2" placeholder="Update message..."></textarea>
          <div class="cam-controls" style="margin-top:6px">
            <select class="sel" id="pr-ch" style="flex:1">
              <option value="both">Email + SMS</option>
              <option value="email">Email only</option>
              <option value="sms">SMS only</option>
            </select>
            <button class="btn primary" onclick="sendReporterUpdate()"><i class="fa-solid fa-paper-plane"></i> Send</button>
            <button class="btn secondary" onclick="closeNotify()">Cancel</button>
          </div>
          <p id="pr-msg-out" style="font-size:12px;margin-top:6px"></p>
        </div>
      </div>
    </div>` : ""}
    ${state.user && state.user.role !== "public" ? `
    <div class="cards2">
      <div class="card">
        <div class="k"><i class="fa-solid fa-stopwatch"></i> SLA & Repair Performance</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Average days to repair per area · target: within 30 days</div>
        <div id="sla-body" style="max-height:280px;overflow:auto"><span class="spin"></span></div>
        <div class="section-t" style="margin:14px 0 6px"><i class="fa-solid fa-download"></i> Export</div>
        <div class="cam-controls">
          <button class="btn secondary" onclick="exportCsv()"><i class="fa-solid fa-file-csv"></i> CSV (Excel)</button>
          <input class="inp" id="month-input" type="month" value="${new Date().toISOString().slice(0, 7)}" style="width:140px">
          <button class="btn primary" onclick="monthlyPdf()"><i class="fa-solid fa-calendar-days"></i> Monthly PDF</button>
        </div>
        <div class="cam-controls" style="margin-top:8px">
          <button class="btn accent" onclick="emailReport()"><i class="fa-solid fa-envelope-open-text"></i> Email Report</button>
          <small style="color:var(--muted)">PDF sent as attachment to any email (e.g. the crew)</small>
        </div>
        ${state.user.role === "admin" ? `
        <div class="cam-controls" style="margin-top:8px">
          <button class="btn accent" onclick="exportJson()"><i class="fa-solid fa-file-code"></i> Full JSON Export</button>
          <button class="btn secondary" onclick="toggleMyWork()"><i class="fa-solid fa-list-check"></i> My Work</button>
        </div>
        <div id="mywork-box" style="display:none;margin-top:10px;border-top:1px dashed var(--border);padding-top:10px">
          <div class="k" style="margin:0 0 6px">Open / Assigned Jobs (all crews)</div>
          <div id="mywork-body" style="max-height:300px;overflow:auto"><span class="spin"></span></div>
        </div>` : ""}
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-rotate"></i> Auto-Refresh</div>
        <div style="font-size:13px;color:var(--muted);line-height:1.7;margin-top:6px">Dashboard stats & weather refresh automatically every 60 seconds while you stay on this page.<br><br>
        <span class="pill safe">● LIVE</span> <span id="last-refresh" style="font-size:12px"></span></div>
      </div>
    </div>` : ""}
    ${state.user && state.user.role === "admin" ? `
    <div class="cards2">
      <div class="card">
        <div class="k"><i class="fa-solid fa-triangle-exclamation"></i> SLA Breaches (30+ days overdue)</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Open / Assigned / In-Progress jobs older than 30 days. Alert emails are sent to recipients once per day.</div>
        <div id="sla-breaches" style="max-height:260px;overflow:auto"><span class="spin"></span></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-tower-observation"></i> Risk & Trend Forecast</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Predicted deterioration in 6 months (AI) + weekly severity mix - shows which areas need crews first.</div>
        <div id="risk-box" style="max-height:300px;overflow:auto"><span class="spin"></span></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-chart-line"></i> Analytics: Trend · Severity · Cost</div>
        <div style="font-size:12.5px;color:var(--muted);margin:4px 0 10px">Monthly reports (12 months), severity split and repair spend per area.</div>
        <div id="charts-box"><span class="spin"></span></div>
      </div>
    </div>
    <div class="cards2">
      <div class="card">
        <div class="k"><i class="fa-solid fa-clipboard-list"></i> Audit Trail (last 300 actions)</div>
        <div class="cam-controls" style="margin-bottom:6px">
          <button class="btn secondary" style="padding:6px 10px;font-size:12px" onclick="window.open('/api/audit/export')"><i class="fa-solid fa-file-csv"></i> Export CSV</button>
          <small style="color:var(--muted)">Full history · 2000 latest actions</small>
        </div>
        <div id="audit-body" style="max-height:240px;overflow:auto"><span class="spin"></span></div>
      </div>
      <div class="card">
        <div class="k"><i class="fa-solid fa-database"></i> Data Backup & Restore</div>
        <div style="font-size:13px;color:var(--muted);line-height:1.7;margin-top:6px">Download the full database as a backup file, or restore from an earlier backup.<br>
        ⚠️ Restore replaces all current data.</div>
        <div class="cam-controls" style="margin-top:10px">
          <button class="btn primary" onclick="downloadBackup()"><i class="fa-solid fa-download"></i> Download Backup</button>
          <button class="btn secondary" onclick="document.getElementById('restore-file').click()"><i class="fa-solid fa-upload"></i> Restore Backup</button>
          <input type="file" id="restore-file" accept=".sqlite3" class="hidden" onchange="restoreBackup(this)">
        </div>
        <div class="section-t" style="margin:16px 0 6px"><i class="fa-solid fa-envelope"></i> Email Alerts (SMTP)</div>
        <div class="grid2" style="gap:6px">
          <input class="inp" id="em-host" placeholder="SMTP host (e.g. smtp.gmail.com)">
          <input class="inp" id="em-port" placeholder="Port (587)">
          <input class="inp" id="em-user" placeholder="Email user (full address)">
          <input class="inp" id="em-pass" type="password" placeholder="App password / password">
          <input class="inp" id="em-to" placeholder="Alert recipient email">
        </div>
        <div class="cam-controls" style="margin-top:8px">
          <button class="btn primary" onclick="saveEmailSettings(false)"><i class="fa-solid fa-floppy-disk"></i> Save</button>
          <button class="btn accent" onclick="saveEmailSettings(true)"><i class="fa-solid fa-paper-plane"></i> Save & Send Test</button>
        </div>
        <p id="em-msg" style="font-size:12.5px;margin-top:6px"></p>
        <div class="section-t" style="margin:16px 0 6px"><i class="fa-solid fa-message"></i> SMS Alerts (optional)</div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <label style="font-size:13px;display:flex;align-items:center;gap:6px"><input type="checkbox" id="sms-enabled"> Enable SMS alerts (critical only)</label>
        </div>
        <div class="grid2" style="gap:6px">
          <input class="inp" id="sms-to" placeholder="Phone number with country code (e.g. +91...)">
          <input class="inp" id="sms-url" placeholder="Gateway URL (default textbelt)">
          <input class="inp" id="sms-key" placeholder="Gateway API key">
        </div>
        <div class="cam-controls" style="margin-top:8px">
          <button class="btn primary" onclick="saveSmsSettings(false)"><i class="fa-solid fa-floppy-disk"></i> Save</button>
          <button class="btn accent" onclick="saveSmsSettings(true)"><i class="fa-solid fa-paper-plane"></i> Save & Send Test SMS</button>
        </div>
        <p id="sms-msg" style="font-size:12.5px;margin-top:6px"></p>
        <div class="section-t" style="margin:16px 0 6px"><i class="fa-brands fa-whatsapp"></i> WhatsApp Alerts (optional)</div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <label style="font-size:13px;display:flex;align-items:center;gap:6px"><input type="checkbox" id="wa-enabled"> Enable WhatsApp alerts (critical only)</label>
        </div>
        <div class="grid2" style="gap:6px">
          <input class="inp" id="wa-phone" placeholder="WhatsApp number with country code (e.g. 9190...)">
          <input class="inp" id="wa-key" placeholder="CallMeBot API key">
        </div>
        <div class="cam-controls" style="margin-top:8px">
          <button class="btn primary" onclick="saveWhatsAppSettings(false)"><i class="fa-solid fa-floppy-disk"></i> Save</button>
          <button class="btn accent" onclick="saveWhatsAppSettings(true)"><i class="fa-solid fa-paper-plane"></i> Save & Send Test</button>
        </div>
        <p id="wa-msg" style="font-size:12.5px;margin-top:6px"></p>
        <div class="section-t" style="margin:16px 0 6px"><i class="fa-solid fa-shield-halved"></i> Two-Factor Auth (admin login OTP)</div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <label style="font-size:13px;display:flex;align-items:center;gap:6px"><input type="checkbox" id="otp-enabled"> Require a 6-digit email code after admin login</label>
        </div>
        <button class="btn primary" onclick="saveOtpSettings()"><i class="fa-solid fa-floppy-disk"></i> Save 2FA Setting</button>
        <p id="otp-msg" style="font-size:12.5px;margin-top:6px"></p>
        <div class="section-t" style="margin:16px 0 6px"><i class="fa-solid fa-building-columns"></i> Report Branding</div>
        <input class="inp" id="org-name" placeholder="Organization name (appears on PDF reports)" style="margin-bottom:6px">
        <input class="inp" id="org-footer" placeholder="Footer text (PDF reports)">
        <button class="btn primary" onclick="saveOrgSettings()" style="margin-top:8px"><i class="fa-solid fa-floppy-disk"></i> Save Branding</button>
        <div class="section-t" style="margin:16px 0 6px"><i class="fa-brands fa-google"></i> Google Sign-In (public accounts)</div>
        <div style="font-size:12.5px;color:var(--muted);line-height:1.6;margin-bottom:6px">
          Paste your Google <b>OAuth client ID</b> (Web application) to show a "Sign in with Google" button on the login page. New Google users are auto-created as <b>public</b> accounts.<br>
          <small>Create one at console.cloud.google.com → APIs &amp; Services → Credentials → Create OAuth client ID (Authorized JS origin: your site URL).</small>
        </div>
        <input class="inp" id="google-cid" placeholder="Google OAuth client ID (e.g. xxxx.apps.googleusercontent.com)">
        <div class="cam-controls" style="margin-top:8px">
          <button class="btn primary" onclick="saveGoogleSettings()"><i class="fa-solid fa-floppy-disk"></i> Save</button>
          <button class="btn secondary" onclick="document.getElementById('google-cid').value='';saveGoogleSettings()"><i class="fa-solid fa-trash"></i> Disable</button>
        </div>
        <p id="google-msg" style="font-size:12.5px;margin-top:6px"></p>
      </div>
    </div>` : ""}`;

    charts(s);
    renderAlerts(s.alerts);
    renderCritical(s.critical_rows);
    renderMaint(s.maintenance);
    loadWeatherCard();
    refreshNotifications();
    if (state.user && state.user.role !== "public") loadSla();
    if (state.user && state.user.role === "admin") loadAdminTools();
    loadLeaderboard();
    loadExtraDash();
    const lr = $("last-refresh");
    if (lr) lr.textContent = "last refreshed " + new Date().toLocaleTimeString();
  } catch { el.innerHTML = `<div class="empty">Failed to load dashboard</div>`; }
}

// ---------- SLA & admin tools ----------
async function loadSla() {
  try {
    const d = await api("/api/sla");
    const el = $("sla-body"); if (!el) return;
    if (!d.rows.length) { el.innerHTML = `<div class="empty">No repaired inspections yet. Mark repairs in History to build SLA data.</div>`; return; }
    const top = [...d.rows].sort((a, b) => b.avg_days - a.avg_days).slice(0, 10);
    el.innerHTML = `<div style="font-size:13px;margin-bottom:8px">Overall avg repair time: <b>${d.overall_avg_days} days</b> (${d.repaired_total} repairs) · Total spend: <b>₹${(d.total_spend || 0).toLocaleString()}</b> (${d.cost_records || 0} records)</div>` +
      top.map(r => `
      <div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px dashed var(--border);font-size:13px">
        <div style="flex:1"><b>${r.area}</b><br><small style="color:var(--muted)">${r.count} repairs${r.spend ? ` · ₹${r.spend.toLocaleString()}` : ""}</small></div>
        <div style="width:90px;height:8px;background:var(--border);border-radius:5px;overflow:hidden">
          <div style="height:100%;width:${Math.min(100, r.avg_days / 30 * 100)}%;background:${r.avg_days <= 30 ? "#2b8a3e" : r.avg_days <= 45 ? "#f59f00" : "#c92a2a"}"></div>
        </div>
        <b style="width:70px;text-align:right;color:${r.avg_days <= 30 ? "#2b8a3e" : r.avg_days <= 45 ? "#f59f00" : "#c92a2a"}">${r.avg_days}d</b>
        <small style="width:80px;text-align:right;color:var(--muted)">${r.within30_pct}% on time</small>
      </div>`).join("");
  } catch (e) { }
}

async function loadUsers() {
  try {
    const r = await api("/api/users");
    const el = $("users-body"); if (!el) return;
    el.innerHTML = r.rows.length ? r.rows.map(u => `
      <div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--border);font-size:13px">
        <div style="flex:1;min-width:0">
          <b>${u.name}</b> <span class="pill ${u.role === "admin" ? "critical" : u.role === "engineer" ? "progress" : "safe"}" style="font-size:10.5px">${u.role}</span>
          ${u.active !== 1 ? `<span class="pill severe" style="font-size:10.5px">disabled</span>` : ""}<br>
          <small style="color:var(--muted)">@${u.username} · ${u.area || "—"}</small>
        </div>
        <button class="btn secondary" style="padding:5px 8px;font-size:11px" onclick="resetUserPw(${u.id})">Reset PW</button>
        <button class="btn ${u.active === 1 ? "danger" : "primary"}" style="padding:5px 8px;font-size:11px" onclick="toggleUserActive(${u.id}, ${u.active === 1 ? 0 : 1})">${u.active === 1 ? "Disable" : "Enable"}</button>
        ${u.username !== "kowshika" ? `<button class="btn danger" style="padding:5px 8px;font-size:11px" onclick="deleteUser(${u.id})"><i class="fa-solid fa-trash"></i></button>` : ""}
      </div>`).join("") : `<div class="empty">No users</div>`;
  } catch (e) { }
}

async function addUser() {
  const body = { name: $("um-name").value, username: $("um-username").value,
    password: $("um-pw").value, role: $("um-role").value, area: $("um-area").value };
  try {
    await api("/api/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    $("um-name").value = ""; $("um-username").value = ""; $("um-pw").value = ""; $("um-area").value = "";
    loadUsers();
  } catch (e) { alert(e.message); }
}
async function resetUserPw(uid) {
  const pw = prompt("New password (min 4 chars):"); if (!pw) return;
  try {
    await api(`/api/users/${uid}/reset-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    loadUsers();
  } catch (e) { alert(e.message); }
}
async function toggleUserActive(uid, active) {
  try {
    await api(`/api/users/${uid}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active }) });
    loadUsers();
  } catch (e) { alert(e.message); }
}
async function deleteUser(uid) {
  if (!confirm("Delete this user? Their inspections stay in the history.")) return;
  try {
    await api(`/api/users/${uid}`, { method: "DELETE" });
    loadUsers();
  } catch (e) { alert(e.message); }
}

async function loadBackups() {
  try {
    const r = await api("/api/backups");
    const el = $("backups-body"); if (!el) return;
    el.innerHTML = r.rows.length ? r.rows.slice(0, 14).map(b => `
      <div style="display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
        <div style="flex:1"><b>${b.name}</b><br><small style="color:var(--muted)">${b.ts} · ${(b.size / 1024).toFixed(0)} KB</small></div>
        <a class="btn secondary" style="padding:5px 9px;font-size:11px" href="/api/backup?file=${encodeURIComponent(b.name)}">Download</a>
      </div>`).join("") : `<div class="empty">No backups yet</div>`;
  } catch (e) { }
}
async function backupNow() {
  try {
    await api("/api/backup/now", { method: "POST" });
    loadBackups();
  } catch (e) { alert(e.message); }
}

async function loadPublicReports() {
  try {
    const r = await api("/api/public-reports");
    const el = $("pr-body"); if (!el) return;
    el.innerHTML = r.rows.length ? r.rows.slice(0, 15).map(x => `
      <div style="display:flex;gap:8px;align-items:flex-start;padding:7px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
        <div style="flex:1;min-width:0">
          <b>#${x.id} · ${x.area}</b> <span class="pill ${x.severity === "Critical" ? "critical" : x.severity === "Moderate" ? "progress" : "safe"}" style="font-size:10px">${x.severity}</span>
          <span class="pill" style="font-size:10px;background:var(--bg2);color:var(--muted)">${x.status}</span><br>
          <small style="color:var(--muted)">${x.damage_type || "road damage"} · ${x.date.slice(0, 16)} · ${x.score}%</small><br>
          <small style="color:var(--muted)">${x.reporter_email ? "✉ " + x.reporter_email + " " : ""}${x.reporter_phone ? "☎ " + x.reporter_phone : ""}${!x.reporter_email && !x.reporter_phone ? "no contact given" : ""}</small><br>
          ${x.notes ? `<small style="color:var(--muted)">"${x.notes.slice(0, 80)}"</small>` : ""}
        </div>
        <div style="display:flex;flex-direction:column;gap:4px">
          <button class="btn secondary" style="padding:4px 8px;font-size:11px" onclick="viewPublicReport(${x.id})">Details</button>
          <button class="btn primary" style="padding:4px 8px;font-size:11px" onclick="openNotify(${x.id}, '${String(x.reporter_email || "").replace(/'/g, "")}', '${String(x.reporter_phone || "").replace(/'/g, "")}')">Update</button>
        </div>
      </div>`).join("") : `<div class="empty">No public reports yet</div>`;
  } catch (e) { }
}

let _prId = null;
function openNotify(id, email, phone) {
  _prId = id;
  const target = $("pr-target");
  target.innerHTML = `<b>Report #${id}</b> - sending to ${[email, phone].filter(Boolean).join(" and ") || "alert recipients"}`;
  $("pr-msg").value = "";
  $("pr-msg-out").innerHTML = "";
  $("pr-notify").style.display = "block";
  $("pr-msg").focus();
}
function closeNotify() { $("pr-notify").style.display = "none"; _prId = null; }
async function sendReporterUpdate() {
  const msg = $("pr-msg").value.trim();
  if (!msg) { $("pr-msg-out").innerHTML = `<span style="color:var(--danger)">Type a message first</span>`; return; }
  const out = $("pr-msg-out");
  out.innerHTML = `<span class="spin"></span> Sending...`;
  try {
    const r = await api(`/api/public-reports/${_prId}/notify`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: msg, channel: $("pr-ch").value }) });
    out.innerHTML = `<span style="color:${r.email || r.sms ? "#2b8a3e" : "var(--danger)"}">${r.email || r.sms ? "✅ Sent - email " + (r.email ? "✓" : "✗") + " · SMS " + (r.sms ? "✓" : "✗") : "❌ " + (r.hint || "failed")}</span>`;
    if (r.email || r.sms) { $("pr-msg").value = ""; }
  } catch (e) { out.innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
async function viewPublicReport(id) {
  try {
    const d = await api(`/api/inspections/${id}`);
    const x = d.row;
    let html = `<div class="report-card"><div class="report-header">
      <b>#${x.id} · ${x.area}</b> <span class="pill ${x.severity === "Critical" ? "critical" : x.severity === "Moderate" ? "progress" : "safe"}">${x.severity}</span></div>`;
    if (x.image_before) html += `<img src="data:image/jpeg;base64,${x.image_before}" style="width:100%;border-radius:10px;margin:8px 0">`;
    html += `<div style="font-size:13px;line-height:1.8">`;
    const lbl = { damage_type: "Damage", severity: "Severity", confidence: "Confidence", score: "Score", status: "Status", date: "Date", area: "Area", notes: "Citizen notes", reporter_email: "Reporter email", reporter_phone: "Reporter phone" };
    for (const k of ["date", "status", "damage_type", "severity", "score", "area", "notes", "reporter_email", "reporter_phone"]) {
      if (x[k]) html += `<b>${lbl[k]}:</b> ${k === "notes" ? `"${x[k]}"` : x[k]}<br>`;
    }
    html += `</div><div class="cam-controls" style="margin-top:10px">
      <button class="btn secondary" onclick="window.open('/api/inspections/${x.id}/report')"><i class="fa-solid fa-file-pdf"></i> PDF</button>
      <button class="btn secondary" onclick="closePublicDetail()">Close</button></div></div>`;
    const el = $("pr-body");
    el.innerHTML = html;
    el.scrollTop = 0;
    window._prPrev = el.innerHTML;
  } catch (e) { alert(e.message); }
}
function closePublicDetail() {
  const el = $("pr-body");
  if (el) { loadPublicReports(); }
}
async function loadAdminTools() {
  try {
    const em = await api("/api/settings/email");
    if ($("em-host")) { $("em-host").value = em.smtp_host; $("em-port").value = em.smtp_port;
      $("em-user").value = em.smtp_user; $("em-pass").value = em.smtp_pass; $("em-to").value = em.alert_email; }
    const org = await api("/api/settings/org");
    if ($("org-name")) { $("org-name").value = org.org_name; $("org-footer").value = org.org_footer; }
    const sms = await api("/api/settings/sms");
    if ($("sms-enabled")) { $("sms-enabled").checked = sms.sms_enabled === "1";
      $("sms-to").value = sms.sms_to; $("sms-url").value = sms.sms_url; $("sms-key").value = sms.sms_key; }
    const wa = await api("/api/settings/whatsapp");
    if ($("wa-enabled")) { $("wa-enabled").checked = wa.whatsapp_enabled === "1";
      $("wa-phone").value = wa.whatsapp_phone; $("wa-key").value = wa.whatsapp_key; }
    const otp = await api("/api/settings/otp");
    if ($("otp-enabled")) $("otp-enabled").checked = otp.otp_enabled;
    const goog = await api("/api/settings/google");
    if ($("google-cid")) $("google-cid").value = goog.client_id || "";
    loadUsers();
    loadBackups();
    loadPublicReports();
    loadSlaBreaches();
    loadCharts();
    loadRiskBoard();
  } catch (e) { }
  try {
    const a = await api("/api/audit");
    const el = $("audit-body"); if (!el) return;
    el.innerHTML = a.rows.slice(0, 40).map(r => `
      <div style="display:flex;gap:8px;font-size:12.5px;padding:5px 0;border-bottom:1px dashed var(--border)">
        <small style="color:var(--muted);min-width:118px">${r.ts.slice(5)}</small>
        <b style="min-width:90px">${r.user}</b>
        <span>${r.action} <small style="color:var(--muted)">${r.detail || ""}</small></span>
      </div>`).join("") || `<div class="empty">No activity yet</div>`;
  } catch (e) { }
}

async function saveOtpSettings() {
  try {
    await api("/api/settings/otp", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ otp_enabled: $("otp-enabled").checked }) });
    $("otp-msg").innerHTML = `<span style="color:#2b8a3e">✅ Saved - ${$("otp-enabled").checked ? "2FA is now ON (you'll get a code on next admin login)" : "2FA is OFF"}</span>`;
  } catch (e) { $("otp-msg").innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

async function saveGoogleSettings() {
  try {
    await api("/api/settings/google", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: $("google-cid").value.trim() }) });
    $("google-msg").innerHTML = `<span style="color:#2b8a3e">✅ Saved - ${$("google-cid").value.trim() ? "the Sign in with Google button will appear on the login page (after refresh)" : "Google sign-in disabled"}</span>`;
  } catch (e) { $("google-msg").innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

async function loadSlaBreaches() {
  try {
    const r = await api("/api/sla/breaches");
    const el = $("sla-breaches"); if (!el) return;
    el.innerHTML = r.breaches.length ? r.breaches.map(b => `
      <div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
        <div style="flex:1;min-width:0"><b>#${b.id} · ${b.area}</b> ${b.assigned_to ? `→ ${b.assigned_to}` : ""}<br>
          <small style="color:var(--muted)">${b.damage_type} · ${b.status} · since ${b.date.slice(0, 10)}</small></div>
        <span class="pill critical" style="font-size:10px">${Math.max(0, Math.round((new Date() - new Date(b.date)) / 86400000)) - 30} days over</span>
      </div>`).join("") : `<div class="empty">No SLA breaches - all open jobs are within 30 days.</div>`;
  } catch (e) { }
}

async function loadCharts() {
  try {
    const r = await api("/api/charts");
    const el = $("charts-box"); if (!el) return;
    const maxM = Math.max(1, ...r.monthly.map(x => x.c));
    const maxC = Math.max(1, ...r.cost.map(x => x.c));
    const total = r.severity.reduce((s, x) => s + x.c, 0) || 1;
    el.innerHTML = `
      <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Reports per month (12 mo)</div>
      ${r.monthly.length ? r.monthly.map(m => `
        <div style="display:flex;align-items:center;gap:8px;font-size:11.5px;margin:2px 0">
          <small style="width:44px;color:var(--muted)">${m.m.slice(2)}</small>
          <div style="flex:1;height:10px;background:var(--bg2);border-radius:5px;overflow:hidden">
            <div style="height:100%;width:${Math.round(m.c / maxM * 100)}%;background:linear-gradient(90deg,#0e7c5b,#12b886)"></div>
          </div><b style="width:22px">${m.c}</b>
        </div>`).join("") : `<div class="empty">No data yet</div>`}
      <div style="font-size:12px;color:var(--muted);margin:12px 0 4px">Severity split</div>
      ${r.severity.map(s => `
        <div style="display:flex;align-items:center;gap:8px;font-size:11.5px;margin:2px 0">
          <small style="width:56px;color:var(--muted)">${s.severity}</small>
          <div style="flex:1;height:10px;background:var(--bg2);border-radius:5px;overflow:hidden">
            <div style="height:100%;width:${Math.round(s.c / total * 100)}%;background:${s.severity === "Critical" ? "#c92a2a" : s.severity === "Severe" ? "#d9480f" : s.severity === "Moderate" ? "#f59f00" : "#2b8a3e"}"></div>
          </div><small style="width:36px;color:var(--muted)">${Math.round(s.c / total * 100)}%</small>
        </div>`).join("")}
      <div style="font-size:12px;color:var(--muted);margin:12px 0 4px">Repair spend per area (top 8)</div>
      ${r.cost.length ? r.cost.map(c => `
        <div style="display:flex;align-items:center;gap:8px;font-size:11.5px;margin:2px 0">
          <small style="width:84px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${c.area}</small>
          <div style="flex:1;height:10px;background:var(--bg2);border-radius:5px;overflow:hidden">
            <div style="height:100%;width:${Math.round(c.c / maxC * 100)}%;background:#6741d9"></div>
          </div><small style="width:64px;text-align:right">₹${(c.c).toLocaleString("en-IN")}</small>
        </div>`).join("") : `<div class="empty">No repair cost data yet</div>`}
      ${r.status.map(s => `<span class="pill ${s.status === "Repaired" ? "safe" : s.status === "Open" ? "open" : "progress"}" style="font-size:10.5px;margin:2px">${s.status} ${s.c}</span>`).join("")}`;
  } catch (e) { }
}

let _myWorkOpen = false;
async function toggleMyWork() {
  _myWorkOpen = !_myWorkOpen;
  $("mywork-box").style.display = _myWorkOpen ? "block" : "none";
  if (_myWorkOpen) loadMyWork();
}
async function loadMyWork() {
  try {
    const r = await api("/api/my-work");
    const el = $("mywork-body"); if (!el) return;
    el.innerHTML = r.rows.length ? r.rows.map(x => `
      <div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
        <div style="flex:1;min-width:0"><b>#${x.id} · ${x.area}</b>
          <span class="pill ${x.severity === "Critical" ? "critical" : x.severity === "Severe" ? "severe" : x.severity === "Moderate" ? "progress" : "safe"}" style="font-size:10px">${x.severity}</span>
          <span class="pill ${x.status === "Open" ? "open" : "progress"}" style="font-size:10px">${x.status}</span><br>
          <small style="color:var(--muted)">${x.damage_type} · ${x.date.slice(0, 10)}${x.assigned_to ? " · " + x.assigned_to : ""}</small></div>
        <a class="btn secondary" style="padding:4px 8px;font-size:11px" href="/api/inspections/${x.id}/jobcard" target="_blank">Job Card</a>
        <button class="btn primary" style="padding:4px 8px;font-size:11px" onclick="window.go('history');loadHistory()">Work</button>
      </div>`).join("") : `<div class="empty">No open jobs.</div>`;
  } catch (e) { }
}

async function exportJson() {
  try {
    const blob = await (await fetch("/api/export/json")).blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "roadsafe_export.json";
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (e) { alert("Export failed: " + e.message); }
}

async function saveEmailSettings(test) {
  const body = { smtp_host: $("em-host").value, smtp_port: $("em-port").value,
    smtp_user: $("em-user").value, smtp_pass: $("em-pass").value, alert_email: $("em-to").value };
  try {
    const r = await api(test ? "/api/settings/email/test" : "/api/settings/email",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, save: test }) });
    $("em-msg").innerHTML = test
      ? `<span style="color:${r.ok ? "#2b8a3e" : "var(--danger)"}">${r.ok ? `✅ Test email sent to ${r.to} - check inbox` : "❌ SMTP failed - check settings"}</span>`
      : `<span style="color:#2b8a3e">✅ Email settings saved - critical detections will alert ${body.alert_email}</span>`;
  } catch (e) { $("em-msg").innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

async function saveSmsSettings(test) {
  const body = { sms_enabled: $("sms-enabled").checked ? "1" : "0", sms_to: $("sms-to").value,
    sms_url: $("sms-url").value, sms_key: $("sms-key").value };
  try {
    const r = await api(test ? "/api/settings/sms/test" : "/api/settings/sms",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, save: test }) });
    $("sms-msg").innerHTML = test
      ? `<span style="color:${r.ok ? "#2b8a3e" : "var(--danger)"}">${r.ok ? "✅ Test SMS sent to " + body.sms_to : "❌ SMS failed - " + (r.reason || "check number / key / gateway")}</span>`
      : `<span style="color:#2b8a3e">✅ SMS settings saved ${body.sms_enabled === "1" ? "- critical alerts will SMS " + body.sms_to : "(disabled)"}</span>`;
  } catch (e) { $("sms-msg").innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

async function saveWhatsAppSettings(test) {
  const body = { whatsapp_enabled: $("wa-enabled").checked ? "1" : "0",
    whatsapp_phone: $("wa-phone").value, whatsapp_key: $("wa-key").value };
  try {
    const r = await api(test ? "/api/settings/whatsapp/test" : "/api/settings/whatsapp",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, save: test }) });
    $("wa-msg").innerHTML = test
      ? `<span style="color:${r.ok ? "#2b8a3e" : "var(--danger)"}">${r.ok ? "✅ Test WhatsApp sent to " + body.whatsapp_phone : "❌ WhatsApp failed - " + (r.reason || "check key / number")}</span>`
      : `<span style="color:#2b8a3e">✅ WhatsApp settings saved ${body.whatsapp_enabled === "1" ? "- critical alerts will WhatsApp " + body.whatsapp_phone : "(disabled)"}</span>`;
  } catch (e) { $("wa-msg").innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}

async function emailReport() {
  const to = prompt("Email the PDF report to (recipient):", $("em-to") ? $("em-to").value : "");
  if (!to) return;
  const fmt = prompt("Format: pdf, csv or excel", "pdf");
  if (!fmt || !["pdf", "csv", "excel"].includes(fmt)) { alert("Choose pdf, csv or excel"); return; }
  const area = $("hist-area") && $("hist-area").value.trim() ? $("hist-area").value.trim() : "All Areas";
  try {
    const r = await api("/api/reports/email", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fmt, to, area }) });
    alert("✅ Report emailed to " + to);
  } catch (e) { alert(e.message); }
}

async function loadRiskBoard() {
  const el = $("risk-box"); if (!el) return;
  try {
    const [at, insp] = await Promise.all([
      api("/api/atrisk"),
      api("/api/inspections").catch(() => null)
    ]);
    const rows = at.rows || [];
    const weeks = [];
    if (insp && insp.rows) {
      const start = new Date(); start.setDate(start.getDate() - 56); start.setHours(0, 0, 0, 0);
      const buck = {};
      insp.rows.forEach(r => {
        const d = new Date(r.date);
        if (isNaN(d) || d < start) return;
        const k = d.toISOString().slice(0, 10);
        const wk = new Date(d); wk.setDate(d.getDate() - d.getDay());
        const key = wk.toISOString().slice(0, 10);
        buck[key] = buck[key] || { s: 0, m: 0, se: 0, c: 0 };
        const sev = r.severity || "";
        if (sev === "Safe") buck[key].s++;
        else if (sev === "Moderate") buck[key].m++;
        else if (sev === "Severe") buck[key].se++;
        else if (sev === "Critical") buck[key].c++;
      });
      Object.keys(buck).sort().slice(-8).forEach(k => weeks.push({ wk: k.slice(5), ...buck[k] }));
    }
    const riskList = rows.length
      ? rows.map(a => {
          const heat = a.risk >= 75 ? "#c92a2a" : a.risk >= 50 ? "#e8590c" : a.risk >= 30 ? "#f59f00" : "#2b8a3e";
          return `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px dashed var(--border);font-size:12.5px">
            <b style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${a.area}</b>
            <small style="color:var(--muted)">${a.open_critical} critical · ${a.open} open</small>
            <span class="pill" style="background:${heat}22;color:${heat};font-size:10px">risk ${Math.round(a.risk)}</span>
          </div>`;
        }).join("")
      : `<div class="empty">Not enough data yet</div>`;
    el.innerHTML = `
      ${weeks.length ? `<div style="margin-bottom:10px"><div class="k" style="margin:0 0 4px">Weekly severity mix (last 8 weeks)</div>
      <div style="display:flex;gap:4px;align-items:flex-end;height:70px">
        ${weeks.map(w => {
          const tot = Math.max(1, w.s + w.m + w.se + w.c);
          return `<div style="flex:1;text-align:center">
            <div style="font-size:9px;color:var(--muted)">${w.wk}</div>
            <div style="height:52px;display:flex;flex-direction:column-reverse;border-radius:4px;overflow:hidden;background:var(--bg2)">
              <div style="background:#2b8a3e;height:${w.s / tot * 100}%"></div>
              <div style="background:#f59f00;height:${w.m / tot * 100}%"></div>
              <div style="background:#e8590c;height:${w.se / tot * 100}%"></div>
              <div style="background:#c92a2a;height:${w.c / tot * 100}%"></div>
            </div>
            <div style="font-size:9px;color:var(--muted)">${tot}</div>
          </div>`;
        }).join("")}
      </div>
      <div style="display:flex;gap:10px;font-size:10px;color:var(--muted);margin-top:4px">
        <span><span style="display:inline-block;width:8px;height:8px;background:#2b8a3e;border-radius:2px"></span> Safe</span>
        <span><span style="display:inline-block;width:8px;height:8px;background:#f59f00;border-radius:2px"></span> Moderate</span>
        <span><span style="display:inline-block;width:8px;height:8px;background:#e8590c;border-radius:2px"></span> Severe</span>
        <span><span style="display:inline-block;width:8px;height:8px;background:#c92a2a;border-radius:2px"></span> Critical</span>
      </div></div>` : ""}
      <div class="k" style="margin:0 0 4px">At-risk areas (AI 6-month forecast)</div>
      ${riskList}`;
  } catch (e) { el.innerHTML = `<div class="empty">Risk forecast unavailable</div>`; }
}

async function exportCsv() { window.location = `/api/report/csv?area=${encodeURIComponent($("hist-area") ? $("hist-area").value.trim() || "All Areas" : "All Areas")}`; }

async function monthlyPdf() {
  const m = $("month-input").value;
  if (!m) { alert("Pick a month first"); return; }
  window.location = `/api/reports/monthly?month=${m}`;
}

async function saveOrgSettings() {
  try {
    await api("/api/settings/org", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ org_name: $("org-name").value, org_footer: $("org-footer").value }) });
    alert("Branding saved - new PDF reports will use it");
  } catch (e) { alert(e.message); }
}

function downloadBackup() { window.location = "/api/backup"; }

async function loadLeaderboard() {
  const el = $("leader-body"); if (!el) return;
  try {
    const d = await api("/api/areas/leaderboard");
    const top = d.board.slice(0, 12);
    el.innerHTML = top.map(b => {
      const col = b.score >= 75 ? "#2b8a3e" : b.score >= 50 ? "#f59f00" : "#c92a2a";
      return `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px dashed var(--border);font-size:13px">
        <b style="width:26px;color:${b.rank === 1 ? "#f59f00" : "var(--muted)"}">#${b.rank}</b>
        <div style="flex:1"><b>${b.area}</b><br><small style="color:var(--muted)">${b.total} reports · ${b.repaired} repaired · ${b.critical} critical</small></div>
        <div style="width:70px;height:8px;background:var(--border);border-radius:5px;overflow:hidden">
          <div style="height:100%;width:${b.score}%;background:${col}"></div>
        </div>
        <b style="width:38px;text-align:right;color:${col}">${b.score}</b>
      </div>`;
    }).join("");
  } catch (e) { el.innerHTML = `<div class="empty">Leaderboard unavailable</div>`; }
}

async function dashboardNearby() {
  const el = $("nearby-body"); if (!el) return;
  el.innerHTML = `<div class="empty"><span class="spin"></span> Locating you…</div>`;
  if (!navigator.geolocation) { el.innerHTML = `<div class="empty">Geolocation not supported</div>`; return; }
  navigator.geolocation.getCurrentPosition(async (p) => {
    try {
      const d = await api(`/api/nearby?lat=${p.coords.latitude}&lon=${p.coords.longitude}`);
      const list = d.rows || [];
      el.innerHTML = list.length ? list.map(r => `
        <div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px dashed var(--border);font-size:13px">
          <div style="flex:1"><b>#${r.id}</b> ${r.area}<br>
            <small style="color:var(--muted)">${r.damage_type} · <b>${r.km.toFixed(1)} km</b> away · ${pill(r.severity)} ${pill(r.status)}</small></div>
          <button class="btn secondary" style="padding:5px 8px;font-size:11px" onclick="window.go('map');flyTo(${r.latitude},${r.longitude},15)">Map</button>
        </div>`).join("") : `<div class="empty">No reported damage within 15 km. You're in a good zone!</div>`;
    } catch (e) { el.innerHTML = `<div class="empty">Failed to load nearby reports</div>`; }
  }, () => { el.innerHTML = `<div class="empty">Couldn't get your location - allow GPS and retry.</div>`; }, { timeout: 8000 });
}

function copyEmbed() {
  const box = $("embed-code");
  box.select();
  try { document.execCommand("copy"); $("embed-msg").innerHTML = "✅ Copied embed code to clipboard"; }
  catch (e) { $("embed-msg").innerHTML = "Select the code, Ctrl+C."; }
}

async function embedQr() {
  const url = $("embed-url").value;
  const w = window.open("", "_blank", "width=300,height=360");
  if (w) {
    w.document.write(`<html><head><title>Scan QR</title><style>body{font-family:system-ui;text-align:center;padding:20px}h3{margin:0 0 10px;color:#0e7c5b}</style></head>
      <body><h3>🌐 Public Map</h3>
      <img src="/api/qr/embed?text=${encodeURIComponent(url)}" style="width:220px;background:#fff;border-radius:12px;padding:8px;border:1px solid #cde5db">
      <p style="font-size:12px;color:#666">Scan with any phone camera to open the live map.</p></body></html>`);
    w.document.close();
  } else {
    const img = document.createElement("img");
    img.src = `/api/qr/embed?text=${encodeURIComponent(url)}`;
    img.style.cssText = "width:150px;background:#fff;border-radius:8px;padding:6px;border:1px solid var(--border)";
    const m = $("embed-msg");
    m.innerHTML = "";
    m.appendChild(img);
  }
}

async function restoreBackup(input) {
  const f = input.files[0]; if (!f) return;
  if (!confirm("Restore will REPLACE all current data with the backup. Continue?")) { input.value = ""; return; }
  const fd = new FormData(); fd.append("file", f);
  try {
    const r = await api("/api/backup/restore", { method: "POST", body: fd });
    alert("Restored. Reloading..."); location.reload();
  } catch (e) { alert(e.message); input.value = ""; }
}

window.loadSla = loadSla; window.loadAdminTools = loadAdminTools;
window.saveEmailSettings = saveEmailSettings; window.saveOrgSettings = saveOrgSettings;
window.saveWhatsAppSettings = saveWhatsAppSettings; window.emailReport = emailReport;
window.loadRiskBoard = loadRiskBoard;
window.downloadBackup = downloadBackup; window.restoreBackup = restoreBackup;
window.saveSmsSettings = saveSmsSettings; window.exportCsv = exportCsv; window.monthlyPdf = monthlyPdf;
window.loadUsers = loadUsers; window.addUser = addUser; window.resetUserPw = resetUserPw;
window.toggleUserActive = toggleUserActive; window.deleteUser = deleteUser;
window.loadBackups = loadBackups; window.backupNow = backupNow;
window.loadPublicReports = loadPublicReports; window.viewPublicReport = viewPublicReport;
window.openNotify = openNotify; window.closeNotify = closeNotify; window.sendReporterUpdate = sendReporterUpdate;

function charts(s) {
  const mk = (id, type, labels, data, colors, extra = {}) => {
    const ctx = $(id); if (!ctx) return;
    if (state.charts[id]) state.charts[id].destroy();
    state.charts[id] = new Chart(ctx, { type, data: { labels, datasets: [{
      data, backgroundColor: colors, borderColor: colors, borderWidth: 1, tension: .4, fill: true }] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: type !== "line", position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: type === "line" ? { y: { beginAtZero: true, grid: { color: "rgba(128,128,128,.15)" } }, x: { grid: { display: false } } } : {},
        ...extra } });
  };
  mk("ch-type", "doughnut", Object.keys(s.by_type), Object.values(s.by_type),
    ["#e03131", "#f59f00", "#12b886", "#ced4da"]);
  mk("ch-sev", "bar", Object.keys(s.by_sev), Object.values(s.by_sev),
    ["#2b8a3e", "#f59f00", "#e8590c", "#c92a2a"]);
  mk("ch-trend", "line", ["12w", "11w", "10w", "9w", "8w", "7w", "6w", "5w", "4w", "3w", "2w", "This w"],
    s.trend, "#12b886", { scales: { y: { beginAtZero: true, grid: { color: "rgba(128,128,128,.15)" } }, x: { grid: { display: false } } } });
}

function renderAlerts(alerts) {
  $("alerts-list").innerHTML = alerts.length ? alerts.map(a =>
    `<div class="alert-line ${a.severity === 'critical' ? 'critical' : a.severity === 'high' ? 'high' : 'info'}">
      <i class="fa-solid ${a.severity === 'critical' ? 'fa-triangle-exclamation' : 'fa-circle-info'}"></i>
      <div>${a.message}<br><small>${a.date}</small></div></div>`).join("")
    : `<div class="empty">No alerts</div>`;
}

function renderCritical(rows) {
  $("crit-list").innerHTML = rows.length ? rows.map(r =>
    `<div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
      <div class="pill critical">CRIT</div>
      <div style="flex:1;font-size:13px"><b>${r.area}</b><br><small style="color:var(--muted)">${r.damage_type} · ${r.date}</small></div>
      <div style="width:70px">${scoreBar(r.score)}</div>
      <button class="btn secondary" style="padding:6px 10px;font-size:12px" onclick="viewReport(${r.id})"><i class="fa-solid fa-eye"></i></button>
    </div>`).join("")
    : `<div class="empty">No critical damages</div>`;
}

function renderMaint(rows) {
  $("maint-list").innerHTML = rows.map(m =>
    `<div class="maintain"><div><b>${m.area}</b><br><small>${m.agency} · next ${m.next_date}</small></div>${pill(m.status, { Scheduled: "progress", Ongoing: "open", Completed: "repaired" }[m.status] || "safe")}</div>`).join("");
}

async function loadWeatherCard() {
  try {
    let lat = 11.0168, lon = 76.9558;
    if (navigator.geolocation) {
      await new Promise(res => navigator.geolocation.getCurrentPosition(p => {
        state.userLat = p.coords.latitude; state.userLon = p.coords.longitude;
        lat = p.coords.latitude; lon = p.coords.longitude; res();
      }, () => res(), { timeout: 6000, maximumAge: 300000 }));
    }
    const w = await api(`/api/weather?lat=${lat}&lon=${lon}`);
    const c = w.current;
    const [emoji, txt] = wcode(c.weather_code);
    const rk = roadRiskFromWeather(w);
    $("weather-card").innerHTML = `
      <div style="font-size:34px">${emoji}</div>
      <div class="big">${c.temperature_2m}°C</div>
      <div class="rows">
        <span>${txt} · ${w.updated_at ? w.updated_at.slice(11) : "live"}</span>
        <span>💧 ${c.relative_humidity_2m}% · 🌬️ ${c.wind_speed_10m} km/h · 🌧️ ${rk.rain}% (${c.precipitation ?? 0} mm)</span>
        <span style="color:var(--muted)">🌡️ Feels ${c.apparent_temperature}° · ☁️ ${c.cloud_cover}% · Max ${rk.tmax}° / Min ${rk.tmin}°</span>
      </div>
      <div style="display:flex;align-items:center;gap:10px;margin-top:12px;padding-top:10px;border-top:1px dashed var(--border)">
        <div style="position:relative;width:56px;height:56px">
          <svg viewBox="0 0 42 42" style="transform:rotate(-90deg)">
            <circle cx="21" cy="21" r="16" fill="none" stroke="var(--border)" stroke-width="6"/>
            <circle cx="21" cy="21" r="16" fill="none" stroke="${rk.color}" stroke-width="6"
              stroke-dasharray="${(rk.risk / 100) * 100.5} 100.5" stroke-linecap="round"/>
          </svg>
          <div style="position:absolute;inset:0;display:grid;place-items:center;font-size:12px;font-weight:800;color:${rk.color}">${rk.risk}</div>
        </div>
<div style="flex:1;font-size:13px">
          <b style="color:${rk.color}">${rk.level} ROAD RISK</b>
          <div style="color:var(--muted);font-size:12px;line-height:1.4">${rk.notes.slice(0, 2).join(" · ") || "Conditions favourable for repairs"}</div>
        </div>
      </div>`;
  } catch (e) { $("weather-card").innerHTML = `<span style="color:var(--muted)">Weather failed: ${(e && e.message) || "unknown"}</span>`; }
}

// ---------- admin security (owner only) ----------
async function changeAdminPassword() {
  const old_password = $("sec-old-pw").value, new_password = $("sec-new-pw").value;
  try {
    await api("/api/security/password", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ old_password, new_password }) });
    $("sec-msg").innerHTML = `<span style="color:#2b8a3e">Password changed</span>`;
    $("sec-old-pw").value = ""; $("sec-new-pw").value = "";
  } catch (e) { $("sec-msg").innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
async function changeAccessKey() {
  const current_key = $("sec-old-key").value, new_key = $("sec-new-key").value;
  try {
    await api("/api/security/access-key", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_key, new_key }) });
    $("sec-msg").innerHTML = `<span style="color:#2b8a3e">Access key changed - remember it, it is needed for every admin login</span>`;
    $("sec-old-key").value = ""; $("sec-new-key").value = "";
  } catch (e) { $("sec-msg").innerHTML = `<span style="color:var(--danger)">${e.message}</span>`; }
}
window.changeAdminPassword = changeAdminPassword; window.changeAccessKey = changeAccessKey;
window.saveOtpSettings = saveOtpSettings;
window.toggleMyWork = toggleMyWork; window.exportJson = exportJson;
window.loadLeaderboard = loadLeaderboard; window.dashboardNearby = dashboardNearby;
window.copyEmbed = copyEmbed; window.embedQr = embedQr;
