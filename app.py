import os
import io
import json
import base64
import hmac
import secrets
import datetime as dt
import random
import urllib.request
import urllib.parse
import functools
import time

from flask import (Flask, render_template, request, session, jsonify, send_file,
                   redirect, url_for, Response)
from werkzeug.security import generate_password_hash, check_password_hash

import database
import detection
import reports
import chatbot
from data_tn import all_locations, TN_DISTRICTS, COIMBATORE_AREAS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__)
app.secret_key = "roadsafe-ai-coimbatore-secret-2026"
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["PERMANENT_SESSION_LIFETIME"] = dt.timedelta(hours=8)

_WEATHER_CACHE = {}
_LOGIN_FAILS = {}   # ip -> [timestamps]
_BACKUP_RUNNING = False

@app.after_request
def security_headers(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("Permissions-Policy", "camera=(), geolocation=(self), microphone=(self)")
    if not resp.headers.get("Cache-Control"):
        resp.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return resp

def _rate_limited(ip, limit=5, window=900):
    """Simple in-memory login throttling: max 5 failures per 15 min per IP."""
    now = dt.datetime.now().timestamp()
    fails = [t for t in _LOGIN_FAILS.get(ip, []) if now - t < window]
    if len(fails) >= limit:
        return True
    return False

database.init_db()
database.auto_backup()

# daily auto-backup thread (checks every 6h, runs once per day)
import threading
def _backup_loop():
    global _BACKUP_RUNNING
    if _BACKUP_RUNNING:
        return
    _BACKUP_RUNNING = True
    while True:
        try:
            database.auto_backup()
        except Exception:
            pass
        time.sleep(6 * 3600)
threading.Thread(target=_backup_loop, daemon=True).start()

# 2FA OTP store: pending_id -> (user dict, code, expires_ts)
_OTP = {}

def _otp_loop():
    while True:
        now = time.time()
        for k in [k for k, v in _OTP.items() if v[2] < now]:
            _OTP.pop(k, None)
        time.sleep(120)
threading.Thread(target=_otp_loop, daemon=True).start()

def _sla_breaches(conn):
    """Open/Assigned/In Progress rows older than 30 days."""
    rows = conn.execute(
        """SELECT id, area, damage_type, severity, score, date, status, assigned_to
           FROM inspections WHERE status IN ('Open','Assigned','In Progress')
           AND julianday('now') - julianday(date) > 30 ORDER BY date""").fetchall()
    return [dict(r) for r in rows]

def _sla_loop():
    sent_for = set()
    while True:
        try:
            today = dt.date.today().isoformat()
            if today not in sent_for:
                conn = database.get_db()
                breaches = _sla_breaches(conn)
                conn.close()
                if breaches:
                    for to in alert_recipients():
                        send_email(to, "SLA Breach Alert - repairs overdue 30+ days",
                                   f"{len(breaches)} inspection(s) breached the 30-day SLA:\n\n"
                                   + "\n".join(f"#{r['id']} {r['area']} {r['damage_type']} "
                                               f"({r['status']}, {r['date'][:10]})" for r in breaches[:25])
                                   + "\n\nLog in to the dashboard to reassign or update.")
                    database.add_audit("system", "SLA_ALERT", f"{len(breaches)} breaches emailed")
                sent_for.add(today)
        except Exception:
            pass
        time.sleep(3600)
threading.Thread(target=_sla_loop, daemon=True).start()

def _weekly_digest():
    while True:
        try:
            now = dt.datetime.now()
            # Monday 08:00 local
            next_run = now.replace(hour=8, minute=0, second=0, microsecond=0) + dt.timedelta(days=(0 - now.weekday()) % 7)
            if next_run <= now:
                next_run += dt.timedelta(days=7)
            time.sleep(max(1, (next_run - now).total_seconds()))
            conn = database.get_db()
            week_ago = (dt.date.today() - dt.timedelta(days=7)).isoformat()
            rep = conn.execute("SELECT COUNT(*) c FROM inspections WHERE date>=?", (week_ago,)).fetchone()["c"]
            fixed = conn.execute("SELECT COUNT(*) c FROM inspections WHERE status='Repaired' AND date>=?", (week_ago,)).fetchone()["c"]
            crit = conn.execute("SELECT COUNT(*) c FROM inspections WHERE severity='Critical' AND date>=?", (week_ago,)).fetchone()["c"]
            cost = conn.execute("SELECT COALESCE(SUM(repair_cost),0) c FROM inspections WHERE status='Repaired' AND date>=?", (week_ago,)).fetchone()["c"]
            breaches = len(_sla_breaches(conn))
            conn.close()
            for to in alert_recipients():
                send_email(to, "RoadSafe AI - Weekly Digest",
                           f"Your weekly report for {now.strftime('%d %b %Y')}:\n\n"
                           f"- New reports: {rep}\n- Repaired: {fixed}\n"
                           f"- Critical: {crit}\n- Repair spend: Rs.{cost:,.0f}\n"
                           f"- Overdue (30d+): {breaches}\n\nLog in for details.")
            database.add_audit("system", "WEEKLY_DIGEST", "sent")
        except Exception:
            time.sleep(3600)
threading.Thread(target=_weekly_digest, daemon=True).start()

def _monthly_digest():
    """1st of every month 08:00 - area-wise monthly summary to alert recipients."""
    while True:
        try:
            now = dt.datetime.now()
            nxt = now.replace(day=1, hour=8, minute=0, second=0, microsecond=0) + dt.timedelta(days=32)
            nxt = nxt.replace(day=1)
            time.sleep(max(1, (nxt - now).total_seconds()))
            month = (now + dt.timedelta(days=32)).strftime("%Y-%m")
            sent_marker = database.get_setting("last_monthly_digest", "")
            if sent_marker == month:
                continue
            conn = database.get_db()
            m_ago = month + "-01"
            rep = conn.execute("SELECT COUNT(*) c FROM inspections WHERE date>=?", (m_ago,)).fetchone()["c"]
            fixed = conn.execute("SELECT COUNT(*) c FROM inspections WHERE status='Repaired' AND repaired_date>=?",
                                 (m_ago,)).fetchone()["c"]
            crit = conn.execute("SELECT COUNT(*) c FROM inspections WHERE severity='Critical' AND date>=?",
                                (m_ago,)).fetchone()["c"]
            cost = conn.execute("SELECT COALESCE(SUM(repair_cost),0) c FROM inspections WHERE status='Repaired' AND date>=?",
                                (m_ago,)).fetchone()["c"]
            by_area = conn.execute("""SELECT area, COUNT(*) c FROM inspections
                                      WHERE date>=? GROUP BY area ORDER BY c DESC LIMIT 8""", (m_ago,)).fetchall()
            open_crit = conn.execute("""SELECT COUNT(*) c FROM inspections
                                        WHERE severity='Critical' AND status NOT IN ('Repaired','Closed')""").fetchone()["c"]
            breaches = len(_sla_breaches(conn))
            conn.close()
            lines = [f"- New reports: {rep}", f"- Repaired: {fixed}", f"- Critical: {crit}",
                     f"- Repair spend: Rs.{cost:,.0f}", f"- Open criticals right now: {open_crit}",
                     f"- Overdue (30d+): {breaches}", "", "Top areas this month:"]
            lines += [f"  {r['area']}: {r['c']}" for r in by_area] or ["  (none)"]
            for to in alert_recipients():
                send_email(to, f"RoadSafe AI - Monthly Digest ({month})",
                           "\n".join(lines) + "\n\nLog in for full details.")
            database.set_setting("last_monthly_digest", month)
            database.add_audit("system", "MONTHLY_DIGEST", "sent for " + month)
        except Exception:
            time.sleep(3600)
threading.Thread(target=_monthly_digest, daemon=True).start()

# ---------------- helpers ----------------

def now_str():
    return dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

def login_required(role=None):
    def deco(fn):
        @functools.wraps(fn)
        def wrap(*a, **k):
            user = session.get("user")
            if not user:
                return jsonify({"error": "login_required"}), 401
            if role and user.get("role") != role and user.get("role") != "admin":
                return jsonify({"error": "forbidden"}), 403
            return fn(*a, **k)
        return wrap
    return deco

def loc_of(area):
    for d in TN_DISTRICTS:
        if d["name"].lower() == area.lower():
            return d["lat"], d["lon"]
    for n, la, lo, t in COIMBATORE_AREAS:
        if n.lower() == area.lower():
            return la, lo
    return 11.0168, 76.9558

# ---------------- auth ----------------

@app.route("/")
def index():
    return render_template("index.html",
                           google_client_id=database.get_setting("google_client_id", ""))

@app.post("/api/login")
def api_login():
    ip = request.remote_addr or "?"
    if _rate_limited(ip):
        return jsonify({"error": "Too many failed attempts - try again in 15 minutes"}), 429
    d = request.get_json(force=True)
    conn = database.get_db()
    u = conn.execute("SELECT * FROM users WHERE username=?", (d.get("username", "").strip(),)).fetchone()
    conn.close()
    if not u or not check_password_hash(u["password_hash"], d.get("password", "")):
        database.add_audit(d.get("username", "?"), "LOGIN_FAILED", "invalid credentials")
        _LOGIN_FAILS.setdefault(ip, []).append(time.time())
        return jsonify({"error": "Invalid username or password"}), 401
    if u["active"] != 1:
        database.add_audit(d.get("username", "?"), "LOGIN_FAILED", "account disabled")
        return jsonify({"error": "Account disabled - contact administrator"}), 403
    if u["role"] == "admin":
        key = database.get_setting("admin_access_key", "")
        supplied = d.get("access_key", "")
        if not key:
            key = secrets.token_hex(8)
            database.set_setting("admin_access_key", key)
        if not supplied or not hmac.compare_digest(supplied.strip(), key):
            database.add_audit(d.get("username", "?"), "LOGIN_FAILED", "admin access key missing/wrong")
            _LOGIN_FAILS.setdefault(ip, []).append(time.time())
            return jsonify({"error": "Admin access key required or incorrect"}), 403
    session.permanent = True
    if u["role"] == "admin" and database.get_setting("otp_enabled", "") == "1":
        code = str(secrets.randbelow(900000) + 100000)
        _OTP[u["id"]] = ({"id": u["id"], "username": u["username"], "name": u["name"],
                          "role": u["role"], "area": u["area"]}, code, time.time() + 600)
        session["pending_otp"] = {"id": u["id"], "username": u["username"], "name": u["name"],
                                  "role": u["role"], "area": u["area"], "email": u["email"] or ""}
        admin_email = (u["email"] or "").strip() or database.get_setting("smtp_to", "")
        if admin_email:
            send_email(admin_email, "RoadSafe AI - your 2FA code",
                       f"Your login code is {code}. It expires in 10 minutes.\n\n"
                       f"If you did not attempt to log in, please change your password.")
        database.add_audit(u["username"], "OTP_SENT", "2FA code emailed")
        return jsonify({"need_otp": True, "uid": u["id"]})
    session["user"] = {"id": u["id"], "username": u["username"], "name": u["name"],
                       "role": u["role"], "area": u["area"]}
    _LOGIN_FAILS.pop(ip, None)
    database.add_audit(u["username"], "LOGIN", f"role={u['role']}")
    return jsonify({"user": session["user"]})

@app.post("/api/login/verify-otp")
def api_verify_otp():
    d = request.get_json(force=True)
    uid = d.get("uid")
    entry = _OTP.get(uid)
    if not entry:
        return jsonify({"error": "Code expired - log in again"}), 410
    if entry[1] != (d.get("code") or "").strip():
        return jsonify({"error": "Incorrect code"}), 401
    _OTP.pop(uid, None)
    session["user"] = entry[0]
    database.add_audit(entry[0]["username"], "LOGIN", "2FA verified")
    return jsonify({"user": session["user"]})

@app.post("/api/login/resend-otp")
def api_resend_otp():
    d = request.get_json(force=True) or {}
    uid = d.get("uid")
    entry = _OTP.get(uid)
    pending = session.get("pending_otp") or {}
    if entry:
        target = entry[0]
        target = {**target, "email": pending.get("email") or ""}
    elif pending and str(pending.get("id")) == str(uid):
        target = {"id": pending["id"], "username": pending["username"], "name": pending["name"],
                  "role": pending["role"], "area": pending["area"], "email": pending.get("email") or ""}
    else:
        return jsonify({"error": "Session expired - log in again"}), 410
    code = str(secrets.randbelow(900000) + 100000)
    _OTP[target["id"]] = ({"id": target["id"], "username": target["username"], "name": target["name"],
                           "role": target["role"], "area": target["area"]}, code, time.time() + 600)
    admin_email = (target.get("email") or "").strip() or database.get_setting("smtp_to", "")
    if admin_email:
        send_email(admin_email, "RoadSafe AI - your new 2FA code",
                   f"Your new login code is {code}. It expires in 10 minutes.\n\n"
                   f"If you did not attempt to log in, please change your password.")
    database.add_audit(target["username"], "OTP_RESENT", "2FA code re-emailed")
    return jsonify({"ok": True, "uid": target["id"]})

@app.post("/api/security/access-key")
@login_required("admin")
def api_set_access_key():
    d = request.get_json(force=True)
    current = database.get_setting("admin_access_key", "")
    if not hmac.compare_digest(d.get("current_key", "").strip(), current):
        return jsonify({"error": "Current access key is wrong"}), 403
    new = (d.get("new_key") or "").strip()
    if len(new) < 6:
        return jsonify({"error": "New key must be at least 6 characters"}), 400
    database.set_setting("admin_access_key", new)
    return jsonify({"ok": True})

@app.post("/api/security/password")
@login_required("admin")
def api_change_password():
    d = request.get_json(force=True)
    conn = database.get_db()
    u = conn.execute("SELECT * FROM users WHERE id=?", (session["user"]["id"],)).fetchone()
    if not u or not check_password_hash(u["password_hash"], d.get("old_password", "")):
        conn.close()
        return jsonify({"error": "Current password is wrong"}), 403
    new = (d.get("new_password") or "")
    if len(new) < 6:
        conn.close()
        return jsonify({"error": "New password must be at least 6 characters"}), 400
    conn.execute("UPDATE users SET password_hash=? WHERE id=?", (generate_password_hash(new), u["id"]))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})

@app.post("/api/register")
def api_register():
    d = request.get_json(force=True)
    uname = d.get("username", "").strip()
    if not uname or not d.get("password") or not d.get("name"):
        return jsonify({"error": "All fields required"}), 400
    conn = database.get_db()
    if conn.execute("SELECT id FROM users WHERE username=?", (uname,)).fetchone():
        conn.close()
        return jsonify({"error": "Username already exists"}), 409
    conn.execute("INSERT INTO users (username,password_hash,name,role,email,area) VALUES (?,?,?,?,?,?)",
                 (uname, generate_password_hash(d["password"]), d["name"], "public",
                  d.get("email", ""), d.get("area", "Coimbatore")))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})

@app.post("/api/logout")
def api_logout():
    session.clear()
    return jsonify({"ok": True})

@app.get("/api/me")
def api_me():
    return jsonify({"user": session.get("user"), "roles": database.ROLES})

# ---------------- dashboard / data ----------------

@app.get("/api/stats")
def api_stats():
    conn = database.get_db()
    cols = "id,user_id,date,area,latitude,longitude,damage_type,severity,confidence,score,status,weather,notes,source,priority"
    rows = conn.execute(f"SELECT {cols} FROM inspections").fetchall()
    total = len(rows)
    damage = sum(1 for r in rows if r["damage_type"] != "none")
    potholes = sum(1 for r in rows if r["damage_type"] == "pothole")
    critical = sum(1 for r in rows if r["severity"] == "Critical")
    safe = sum(1 for r in rows if r["severity"] in ("Safe", "Moderate"))
    safe_pct = round(safe / total * 100, 1) if total else 0
    repaired = sum(1 for r in rows if r["status"] == "Repaired")
    areas = sum(1 for a in all_locations() if a["type"] != "District")

    by_type = {"crack": 0, "pothole": 0, "alligator": 0, "none": 0}
    for r in rows:
        by_type[r["damage_type"]] = by_type.get(r["damage_type"], 0) + 1
    by_sev = {"Safe": 0, "Moderate": 0, "Severe": 0, "Critical": 0}
    for r in rows:
        by_sev[r["severity"]] = by_sev.get(r["severity"], 0) + 1

    # weekly trend (last 12 weeks)
    trend = []
    today = dt.date.today()
    for w in range(11, -1, -1):
        start = today - dt.timedelta(days=(w + 1) * 7)
        end = today - dt.timedelta(days=w * 7)
        n = sum(1 for r in rows if start <= dt.date.fromisoformat(r["date"][:10]) < end)
        trend.append(n)

    alerts = conn.execute("SELECT * FROM alerts ORDER BY date DESC LIMIT 8").fetchall()
    maint = conn.execute("SELECT * FROM maintenance ORDER BY area").fetchall()

    # recent 10 critical
    crit_rows = [dict(r) for r in conn.execute(
        f"SELECT {cols} FROM inspections WHERE severity='Critical' ORDER BY date DESC LIMIT 8").fetchall()]
    conn.close()
    return jsonify({
        "total": total, "damage": damage, "potholes": potholes, "critical": critical,
        "safe_pct": safe_pct, "repaired": repaired, "areas": areas,
        "by_type": by_type, "by_sev": by_sev, "trend": trend,
        "alerts": [dict(a) for a in alerts],
        "maintenance": [dict(m) for m in maint],
        "critical_rows": crit_rows,
        "coimbatore_areas": len(COIMBATORE_AREAS),
    })

@app.get("/api/locations")
def api_locations():
    return jsonify(all_locations())

@app.get("/api/map_data")
def api_map_data():
    conn = database.get_db()
    rows = conn.execute("SELECT area, damage_type, severity, score, date, latitude, longitude FROM inspections").fetchall()
    agg = {}
    for r in rows:
        a = agg.setdefault(r["area"], {"score": [], "critical": 0, "count": 0, "lat": r["latitude"], "lon": r["longitude"]})
        a["score"].append(r["score"])
        a["count"] += 1
        if r["severity"] == "Critical":
            a["critical"] += 1
    out = []
    for name, la, lo, t in COIMBATORE_AREAS:
        a = agg.get(name, {})
        avg = int(sum(a["score"]) / len(a["score"])) if a.get("score") else random.randint(15, 45)
        out.append({
            "name": name, "lat": la, "lon": lo, "type": t, "avg_score": avg,
            "count": a.get("count", 0), "critical": a.get("critical", 0),
        })
    districts = []
    for d in TN_DISTRICTS:
        a = agg.get(d["name"], {})
        avg = int(sum(a["score"]) / len(a["score"])) if a.get("score") else random.randint(10, 35)
        districts.append({"name": d["name"], "lat": d["lat"], "lon": d["lon"],
                          "avg_score": avg, "count": a.get("count", 0)})
    conn.close()
    return jsonify({"coimbatore": out, "districts": districts})

@app.get("/api/search")
def api_search():
    q = request.args.get("q", "").strip().lower()
    if not q:
        return jsonify({"results": []})
    local = [l for l in all_locations()
             if q in l["name"].lower() or q in l["type"].lower()][:8]
    return jsonify({"results": local})

@app.get("/api/weather")
def api_weather():
    lat = request.args.get("lat", "11.0168")
    lon = request.args.get("lon", "76.9558")
    cache_key = f"{lat},{lon}"
    cached = _WEATHER_CACHE.get(cache_key)
    if cached and (dt.datetime.now() - cached["ts"]).total_seconds() < 300:
        return jsonify({**cached["data"], "cached": True, "cached_min": int((dt.datetime.now() - cached["ts"]).total_seconds() // 60)})
    try:
        url = (f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
               f"&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,precipitation,"
               f"cloud_cover,apparent_temperature,is_day&hourly=precipitation_probability&forecast_days=1"
               f"&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,"
               f"sunrise,sunset,uv_index_max&timezone=Asia%2FKolkata")
        with urllib.request.urlopen(url, timeout=12) as r:
            data = json.loads(r.read())
            data["updated_at"] = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            _WEATHER_CACHE[cache_key] = {"ts": dt.datetime.now(), "data": data}
            return jsonify(data)
    except Exception as e:
        if cached:
            return jsonify({**cached["data"], "cached": True, "cached_min": int((dt.datetime.now() - cached["ts"]).total_seconds() // 60),
                            "notice": "live update failed, showing cached data"})
        try:
            with open(os.path.join(BASE_DIR, "weather_error.log"), "a") as f:
                f.write(f"{dt.datetime.now()} lat={lat} lon={lon} error={e}\n")
        except Exception:
            pass
        return jsonify({"error": str(e), "fallback": True})

# ---------------- detection ----------------

def synthetic_drone_frame(area_seed):
    img = np_zeros = None
    import numpy as np
    import cv2
    rnd = random.Random(area_seed)
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    cv2.rectangle(img, (0, 0), (640, 480), (45, 45, 45), -1)  # asphalt tone
    cv2.rectangle(img, (60, 40), (580, 80), (110, 110, 110), -1)  # road band
    for i in range(rnd.randint(4, 9)):  # lane cracks
        x = rnd.randint(80, 560)
        cv2.line(img, (x, 50), (x + rnd.randint(-30, 30), 75), (20, 20, 20), 2)
    for i in range(rnd.randint(1, 5)):  # potholes
        cx, cy = rnd.randint(120, 520), rnd.randint(110, 420)
        cv2.circle(img, (cx, cy), rnd.randint(12, 30), (15, 15, 15), -1)
        cv2.circle(img, (cx, cy), rnd.randint(12, 30), (120, 120, 120), 2)
    ok, buf = cv2.imencode(".jpg", img)
    return buf.tobytes()

# ---------------- email alerts (SMTP) ----------------

def send_email(to, subject, body, attachments=None):
    """Best-effort SMTP send using saved settings; never raises.
    attachments = [(filename, bytes, mimetype), ...]"""
    host = database.get_setting("smtp_host", "")
    port = int(database.get_setting("smtp_port", "587") or 587)
    user = database.get_setting("smtp_user", "")
    pw = database.get_setting("smtp_pass", "")
    if not host or not user or not pw or not to:
        return False
    import smtplib
    from email.mime.text import MIMEText
    from email.mime.multipart import MIMEMultipart
    from email.mime.base import MIMEBase
    from email import encoders
    try:
        msg = MIMEMultipart("mixed" if attachments else "alternative")
        msg["Subject"] = subject
        msg["From"] = user
        msg["To"] = to
        msg.attach(MIMEText(body, "plain", "utf-8"))
        for fname, data, mime in (attachments or []):
            mtype, subtype = (mime.split("/", 1) + [""])[:2]
            part = MIMEBase(mtype or "application", subtype or "octet-stream")
            part.set_payload(data)
            encoders.encode_base64(part)
            part.add_header("Content-Disposition", "attachment", filename=fname)
            msg.attach(part)
        with smtplib.SMTP(host, port, timeout=15) as s:
            s.starttls()
            s.login(user, pw)
            s.send_message(msg)
        return True
    except Exception as e:
        database.add_audit("system", "EMAIL_FAILED", str(e))
        return False

def alert_recipients():
    v = database.get_setting("alert_email", "shivaprakashm96@gmail.com")
    return [x.strip() for x in v.replace(";", ",").split(",") if x.strip()]

def send_sms(text, to=None):
    """Best-effort SMS via configurable HTTP gateway (Textbelt-compatible); never raises."""
    if database.get_setting("sms_enabled", "") != "1":
        database.add_audit("system", "SMS_SKIPPED", "sms disabled in settings")
        return False
    to = to or database.get_setting("sms_to", "")
    url = database.get_setting("sms_url", "https://textbelt.com/text")
    key = database.get_setting("sms_key", "")
    if not to:
        database.add_audit("system", "SMS_SKIPPED", "no sms_to number configured")
        return False
    if "textbelt.com" in url and not url.rstrip("/").endswith("/text"):
        url = "https://textbelt.com/text"
    try:
        data = urllib.parse.urlencode({"phone": to, "message": text[:320], "key": key}).encode()
        with urllib.request.urlopen(url, data=data, timeout=15) as r:
            ok = json.loads(r.read()).get("success", False)
        if not ok:
            database.add_audit("system", "SMS_FAILED", f"gateway returned success=false (to {to})")
        return ok
    except Exception as e:
        database.add_audit("system", "SMS_FAILED", str(e))
        return False

def send_whatsapp(text, to=None):
    """Best-effort WhatsApp via CallMeBot gateway; never raises. Alerts go to the owner's number."""
    to = (to or database.get_setting("whatsapp_phone", "919043608737")).strip()
    key = database.get_setting("whatsapp_key", "")
    if database.get_setting("whatsapp_enabled", "") != "1":
        database.add_audit("system", "WA_SKIPPED", "whatsapp disabled in settings")
        return False
    if not key:
        database.add_audit("system", "WA_SKIPPED", "no whatsapp_key configured")
        return False
    if not to:
        database.add_audit("system", "WA_SKIPPED", "no whatsapp_phone configured")
        return False
    url = f"https://api.callmebot.com/whatsapp.php?phone={to}&text={urllib.parse.quote(text[:350])}&apikey={urllib.parse.quote(key)}"
    try:
        with urllib.request.urlopen(url, timeout=15) as r:
            body = r.read().decode("utf-8", "replace")
        ok = "Message Sent" in body or "success" in body.lower()
        if not ok:
            database.add_audit("system", "WA_FAILED", f"gateway: {body[:120]}")
        return ok
    except Exception as e:
        database.add_audit("system", "WA_FAILED", str(e))
        return False

def notify_critical(area, damage_type, score, iid, public=False):
    """Bell + email + SMS for critical damage."""
    who = "A citizen reported" if public else "Detected"
    database.add_notification(f"{who} critical {damage_type} at {area} (score {score}%)", "critical")
    for rcpt in alert_recipients():
        if public:
            send_email(rcpt, f"CRITICAL road damage reported - {area}",
                       f"A citizen reported critical {damage_type} at {area}\n"
                       f"Score: {score}% | Report: {request.host_url.rstrip('/')}/inspection/{iid}")
        else:
            send_email(rcpt, f"CRITICAL road damage - {area} (Critical)",
                       f"RoadSafe AI alert\n\nCritical {damage_type} detected at {area}\n"
                       f"Score: {score}% | Detection time: {now_str()}\n"
                       f"Report: {request.host_url.rstrip('/')}/inspection/{iid}")
    send_sms(f"RoadSafe AI: Critical {damage_type} at {area} ({score}%) - {request.host_url.rstrip('/')}/inspection/{iid}")
    send_whatsapp(f"🚨 CRITICAL road damage at {area}: {damage_type} ({score}%) - "
                  f"{request.host_url.rstrip('/')}/inspection/{iid}")

# ---------------- shared detection-save (camera portal + API + IP cameras) ----------------

def _save_detection(uid, img_bytes, area, lat, lon, notes, weather, source, evidence_file=None):
    """Run the CV pipeline, insert into DB, fire alerts. Returns (iid, result) or (None, error)."""
    try:
        res = detection.analyze_image(img_bytes)
    except ValueError as e:
        return None, str(e)
    conn = database.get_db()
    if evidence_file:
        cur = conn.execute(
            """INSERT INTO inspections (user_id,date,area,latitude,longitude,damage_type,severity,
               confidence,score,status,weather,notes,image_before,image_after,source,evidence_file)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (uid, now_str(), area, lat, lon, res["damage_type"], res["severity"],
             res["confidence"], res["score"], "Open", weather, notes,
             img_bytes, res["overlay"], source, evidence_file))
    else:
        cur = conn.execute(
            """INSERT INTO inspections (user_id,date,area,latitude,longitude,damage_type,severity,
               confidence,score,status,weather,notes,image_before,image_after,source)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (uid, now_str(), area, lat, lon, res["damage_type"], res["severity"],
             res["confidence"], res["score"], "Open", weather, notes,
             img_bytes, res["overlay"], source))
    iid = cur.lastrowid
    dup = _duplicate_of(conn, lat, lon, res["damage_type"], iid)
    if dup:
        conn.execute("UPDATE inspections SET duplicate_of=? WHERE id=?", (dup, iid))
    try:
        if res["severity"] == "Critical":
            conn.execute("INSERT INTO alerts (message,severity,area,date) VALUES (?,?,?,?)",
                         (f"Critical {res['damage_type']} detected at {area} (score {res['score']}%)",
                          "critical", area, now_str()))
            conn.commit()
            notify_critical(area, res["damage_type"], res["score"], iid, public=(uid is None))
        else:
            conn.commit()
        if dup:
            database.add_notification(
                f"Report #{iid} flagged as duplicate of open report #{dup} (within ~100 m)", "info")
    finally:
        conn.close()
    row_for_ledger = {"id": iid, "date": now_str(), "area": area, "latitude": lat, "longitude": lon,
                      "damage_type": res["damage_type"], "severity": res["severity"],
                      "score": res["score"], "confidence": res["confidence"], "status": "Open",
                      "weather": weather, "notes": notes, "source": source, "repair_cost": None}
    database.ledger_add(iid, row_for_ledger)
    return iid, res

def _duplicate_of(conn, lat, lon, damage_type, skip_iid=None):
    """Return id of an existing nearby inspection (no lat/lon handling: coords must be present)."""
    if lat is None or lon is None:
        return None
    rows = conn.execute(
        """SELECT id, latitude, longitude FROM inspections
           WHERE latitude IS NOT NULL AND longitude IS NOT NULL AND id != ?
             AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?""",
        (skip_iid or 0, lat - 0.001, lat + 0.001, lon - 0.001, lon + 0.001)).fetchall()
    return rows[0]["id"] if rows else None

@app.post("/api/detect")
@login_required()
def api_detect():
    d = request.form
    area = d.get("area", "Gandhipuram") or "Gandhipuram"
    source = d.get("source", "camera")
    lat, lon = loc_of(area)
    try:
        lat, lon = float(d.get("lat", lat)), float(d.get("lon", lon))
    except (TypeError, ValueError):
        pass

    if source == "drone":
        img_bytes = synthetic_drone_frame(hash(area) % 1000)
    else:
        f = request.files.get("image")
        if not f:
            return jsonify({"error": "No image uploaded"}), 400
        img_bytes = f.read()
        if d.get("lat") in (None, "", "0") and d.get("lon") in (None, "", "0"):
            g = exif_gps(img_bytes)
            if g:
                lat, lon = g
                source_gps = "exif"
            else:
                source_gps = None
        else:
            source_gps = None

    iid, res = _save_detection(session["user"]["id"], img_bytes, area, lat, lon,
                               d.get("notes", ""), d.get("weather", "Unknown"), source)
    if res is None:
        return jsonify({"error": iid}), 400
    database.add_audit(session["user"]["username"], "DETECTION",
                       f"id={iid} area={area} type={res['damage_type']} sev={res['severity']}")
    if session["user"].get("role") == "public":
        base_url = request.host_url.rstrip("/")
        send_whatsapp(f"📢 Public user {session['user'].get('name', session['user']['username'])} reported "
                      f"road damage at {area}: {res['damage_type']} ({res['severity']}, {res['score']}%) - "
                      f"{base_url}/track/{iid}")
    return jsonify({"id": iid,
                    "result": {k: v for k, v in res.items() if k != "overlay"},
                    "overlay_b64": base64.b64encode(res["overlay"]).decode(),
                    "area": area, "lat": lat, "lon": lon})

@app.get("/api/inspections")
@login_required()
def api_inspections():
    area = request.args.get("area", "")
    status = request.args.get("status", "")
    q = "SELECT * FROM inspections WHERE 1=1"
    args = []
    if area:
        q += " AND area LIKE ?"; args.append(f"%{area}%")
    if status:
        q += " AND status=?"; args.append(status)
    q += " ORDER BY date DESC, id DESC LIMIT 500"
    conn = database.get_db()
    rows = [dict(r) for r in conn.execute(q, args).fetchall()]
    vm = database.verification_map()
    conn.close()
    for r in rows:
        r["has_image"] = bool(r.pop("image_before"))
        r.pop("image_after", None)
        r["verified"] = vm.get(r["id"], 0)
    return jsonify({"rows": rows})

@app.get("/api/public-reports")
@login_required("admin")
def api_public_reports():
    q = """SELECT id, date, area, severity, score, status, notes, damage_type,
           reporter_email, reporter_phone
           FROM inspections WHERE source='public' OR reporter_email IS NOT NULL OR reporter_phone IS NOT NULL
           ORDER BY date DESC, id DESC LIMIT 60"""
    conn = database.get_db()
    rows = [dict(r) for r in conn.execute(q).fetchall()]
    conn.close()
    return jsonify({"rows": rows})

@app.post("/api/public-reports/<int:iid>/notify")
@login_required("admin")
def api_public_report_notify(iid):
    d = request.get_json(force=True)
    msg = (d.get("message") or "").strip()
    channel = d.get("channel", "both")
    if not msg:
        return jsonify({"error": "message required"}), 400
    if channel not in ("email", "sms", "both"):
        return jsonify({"error": "channel must be email, sms or both"}), 400
    conn = database.get_db()
    r = conn.execute("SELECT reporter_email, reporter_phone, area, damage_type FROM inspections WHERE id=?",
                     (iid,)).fetchone()
    conn.close()
    if not r:
        return jsonify({"error": "not found"}), 404
    subject = f"Update on your road damage report at {r['area']} (RoadSafe AI #{iid})"
    body = f"Report #{iid}: {r['damage_type'] or 'road damage'} at {r['area']}\n\n{msg}\n\n-RoadSafe AI"
    sent_email = sent_sms = False
    if channel in ("email", "both"):
        if r["reporter_email"]:
            sent_email = send_email(r["reporter_email"], subject, body)
        for rcpt in alert_recipients():
            if send_email(rcpt, subject, body):
                sent_email = True
    if channel in ("sms", "both"):
        sms_txt = f"RoadSafe AI report #{iid} ({r['area']}): {msg[:250]}"
        if r["reporter_phone"]:
            sent_sms = send_sms(sms_txt, to=r["reporter_phone"])
        if not sent_sms:
            sent_sms = send_sms(sms_txt)
    database.add_audit(session["user"]["username"], "NOTIFY_REPORTER",
                       f"id={iid} channel={channel} email={sent_email} sms={sent_sms}")
    if sent_email or sent_sms:
        database.add_notification(f"Update sent for report #{iid} at {r['area']} ({channel})", "info")
    issues = []
    if not sent_email:
        if not database.get_setting("smtp_host", "") or not database.get_setting("smtp_user", ""):
            issues.append("email: no SMTP host/user set (Admin Tools -> Email Alerts)")
        elif len(database.get_setting("smtp_pass", "")) != 16:
            issues.append("email: SMTP password must be a 16-character Gmail app password (current one is wrong)")
        else:
            issues.append("email: SMTP login rejected (check app password / account access)")
    if not sent_sms:
        if database.get_setting("sms_enabled", "") != "1":
            issues.append("SMS: disabled - enable 'SMS Alerts' in Admin Tools and add a real Textbelt key")
        else:
            issues.append("SMS: gateway failed (check key / number)")
    return jsonify({"ok": True, "email": sent_email, "sms": sent_sms,
                    "hint": "; ".join(issues)})

@app.get("/api/inspections/<int:iid>")
@login_required()
def api_inspection_detail(iid):
    conn = database.get_db()
    r = conn.execute("SELECT * FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    row = dict(r)
    row["image_before"] = base64.b64encode(row["image_before"]).decode() if row["image_before"] else None
    row["image_after"] = base64.b64encode(row["image_after"]).decode() if row["image_after"] else None
    row["verified"] = database.verification_count(iid)
    qr_url = f"{request.host_url.rstrip('/')}/inspection/{iid}"
    conn.close()
    return jsonify({"row": row, "qr_url": qr_url, "role": session["user"]["role"]})

@app.delete("/api/inspections/<int:iid>")
@login_required("admin")
def api_delete_inspection(iid):
    conn = database.get_db()
    r = conn.execute("SELECT area FROM inspections WHERE id=?", (iid,)).fetchone()
    conn.execute("DELETE FROM inspections WHERE id=?", (iid,))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "DELETE_INSPECTION",
                       f"id={iid} area={r['area'] if r else '?'}")
    return jsonify({"ok": True})

@app.patch("/api/inspections/<int:iid>/status")
@login_required()
def api_update_status(iid):
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    d = request.get_json(force=True)
    st = d.get("status")
    if st not in ("Open", "Assigned", "In Progress", "Repaired"):
        return jsonify({"error": "bad status"}), 400
    conn = database.get_db()
    r = conn.execute("SELECT status FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    rdate = now_str()[:10] if st == "Repaired" else None
    cost = None
    if st == "Repaired":
        try:
            cost = float(d.get("repair_cost") or 0)
        except (TypeError, ValueError):
            cost = None
        if cost is not None and cost > 0:
            conn.execute("UPDATE inspections SET repair_cost=? WHERE id=?", (cost, iid))
    conn.execute("UPDATE inspections SET status=?, repaired_date=COALESCE(?, repaired_date) WHERE id=?",
                 (st, rdate, iid))
    reporter_email = None
    reporter_phone = None
    area_name = None
    if st == "Repaired":
        rr = conn.execute("SELECT reporter_email, reporter_phone, area FROM inspections WHERE id=?", (iid,)).fetchone()
        if rr:
            reporter_email = rr["reporter_email"]
            reporter_phone = rr["reporter_phone"]
            area_name = rr["area"]
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "UPDATE_STATUS",
                       f"inspection {iid}: {r['status']} -> {st}" + (f" cost={cost}" if cost else ""))
    if st == "Repaired":
        database.add_notification(f"Inspection #{iid} marked as repaired", "info")
        if reporter_email:
            send_email(reporter_email, f"Your road damage report at {area_name} is fixed",
                       f"Good news! The road damage you reported at {area_name} "
                       f"(inspection #{iid}) has been repaired.\n\n"
                       f"Thank you for helping keep our roads safe.\n"
                       f"{database.get_setting('org_name', 'Coimbatore City Road Safety Mission')}")
        if reporter_phone:
            send_sms(f"RoadSafe AI: Your report at {area_name} (id {iid}) is REPAIRED. Thank you!")
    return jsonify({"ok": True})

@app.post("/api/inspections/<int:iid>/assign")
@login_required()
def api_assign_inspection(iid):
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    d = request.get_json(force=True)
    assignee = (d.get("assignee") or "").strip()
    if not assignee:
        return jsonify({"error": "assignee required"}), 400
    conn = database.get_db()
    r = conn.execute("SELECT status FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    conn.execute("UPDATE inspections SET assigned_to=?, status='Assigned' WHERE id=?", (assignee, iid))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "ASSIGN", f"inspection {iid} -> {assignee}")
    database.add_notification(f"Inspection #{iid} assigned to {assignee}", "info")
    return jsonify({"ok": True})

@app.post("/api/inspections/<int:iid>/verify")
def api_verify_inspection(iid):
    """Citizen verification: confirms the reported damage actually exists (public, no login)."""
    ip = request.remote_addr or "0.0.0.0"
    conn = database.get_db()
    r = conn.execute("SELECT area FROM inspections WHERE id=?", (iid,)).fetchone()
    conn.close()
    if not r:
        return jsonify({"error": "not found"}), 404
    if not database.can_verify(ip):
        return jsonify({"error": "Too many verifications from your device - try again later"}), 429
    count = database.add_verification(iid, ip)
    database.add_audit("public", "VERIFY", f"inspection {iid} verified (total {count})")
    return jsonify({"ok": True, "count": count})

@app.post("/api/track/<int:iid>/subscribe")
def api_track_subscribe(iid):
    """Citizen subscribes by email to get automatic updates on one report."""
    d = request.get_json(force=True) or {}
    email = (d.get("email") or "").strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        return jsonify({"error": "Please enter a valid email address"}), 400
    conn = database.get_db()
    r = conn.execute("SELECT reporter_email, area, damage_type FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    if not r["reporter_email"]:
        conn.execute("UPDATE inspections SET reporter_email=? WHERE id=?", (email, iid))
        conn.commit()
    conn.close()
    send_email(email, f"RoadSafe AI - you are tracking report #{iid}",
               f"You'll automatically receive updates for the road damage at {r['area']} "
               f"(report #{iid}, {r['damage_type']}).\n\n"
               f"Track it anytime here: {request.host_url.rstrip('/')}/track/{iid}\n\nRoadSafe AI")
    database.add_audit("public", "SUBSCRIBE", f"id={iid} email={email}")
    return jsonify({"ok": True})

# ---------------- prediction ----------------

@app.get("/api/sla")
@login_required()
def api_sla():
    conn = database.get_db()
    rows = conn.execute("SELECT area, date, repaired_date FROM inspections WHERE status='Repaired' AND repaired_date IS NOT NULL").fetchall()
    days_map = {}
    for r in rows:
        try:
            d0 = dt.date.fromisoformat(r["date"][:10])
            d1 = dt.date.fromisoformat(r["repaired_date"][:10])
            days = (d1 - d0).days
        except ValueError:
            continue
        if days < 0:
            days = 0
        days_map.setdefault(r["area"], []).append(days)
    sla = []
    for area, dl in sorted(days_map.items()):
        avg = sum(dl) / len(dl)
        within = sum(1 for d in dl if d <= 30) / len(dl) * 100
        sla.append({"area": area, "avg_days": round(avg, 1), "within30_pct": round(within, 1), "count": len(dl)})
    totals = conn.execute("SELECT COUNT(*) n, AVG(days) a FROM (SELECT (julianday(repaired_date) - julianday(date)) AS days "
                          "FROM inspections WHERE status='Repaired' AND repaired_date IS NOT NULL)").fetchone()
    spend_row = conn.execute("SELECT SUM(repair_cost) s, COUNT(*) n FROM inspections WHERE repair_cost IS NOT NULL").fetchone()
    spend = float(spend_row["s"]) if spend_row["s"] else 0
    costs = {r["area"]: float(r["s"]) for r in conn.execute(
        "SELECT area, SUM(repair_cost) s FROM inspections WHERE repair_cost IS NOT NULL GROUP BY area")}
    conn.close()
    for s in sla:
        s["spend"] = round(costs.get(s["area"], 0))
    return jsonify({
        "rows": sla,
        "overall_avg_days": round(totals["a"], 1) if totals["a"] else 0,
        "repaired_total": totals["n"],
        "repaired": sum(x["count"] for x in sla),
        "open_critical": None,
        "total_spend": round(spend),
        "cost_records": spend_row["n"] or 0,
    })

@app.get("/api/trend")
@login_required()
def api_trend():
    area = request.args.get("area", "Avinashi Road")
    conn = database.get_db()
    rows = conn.execute("SELECT date, score FROM inspections WHERE area=? AND score IS NOT NULL ORDER BY date",
                        (area,)).fetchall()
    conn.close()
    hist = []
    for r in rows:
        try:
            d = dt.date.fromisoformat(r["date"][:10])
        except ValueError:
            continue
        hist.append({"date": r["date"][:10], "score": r["score"]})
    points = []
    today = dt.date.today()
    for r in rows:
        try:
            d = dt.date.fromisoformat(r["date"][:10])
        except ValueError:
            continue
        days_ago = (today - d).days
        if 0 <= days_ago <= 730:
            points.append((days_ago, r["score"]))
    pred = detection.predict_deterioration(points)
    future = []
    if pred:
        for m in (30, 60, 90, 120, 150, 180):
            future.append({"day": m, "score": pred["future"][m]})
    return jsonify({"area": area, "history": hist, "future": future})

@app.get("/api/atrisk")
@login_required()
def api_atrisk():
    """Rank areas by predicted 6-month deterioration + open critical damage."""
    conn = database.get_db()
    areas = [r["area"] for r in conn.execute(
        "SELECT DISTINCT area FROM inspections WHERE area IS NOT NULL AND area!=''").fetchall()]
    today = dt.date.today()
    out = []
    for area in areas:
        rows = conn.execute(
            "SELECT date, score FROM inspections WHERE area=? AND score IS NOT NULL "
            "ORDER BY date DESC LIMIT 40", (area,)).fetchall()
        points = []
        for rr in rows:
            try:
                d = dt.date.fromisoformat(rr["date"][:10])
            except ValueError:
                continue
            days_ago = (today - d).days
            if 0 <= days_ago <= 730:
                points.append((days_ago, rr["score"]))
        risk = 0.0
        if points:
            pred = detection.predict_deterioration(points)
            if pred:
                risk = float(pred.get("future", {}).get(180, 0) or pred.get("rate", 0) or 0)
        open_crit = conn.execute(
            "SELECT COUNT(*) n FROM inspections WHERE area=? AND status!='Repaired' AND severity='Critical'",
            (area,)).fetchone()["n"]
        open_any = conn.execute(
            "SELECT COUNT(*) n FROM inspections WHERE area=? AND status!='Repaired'", (area,)).fetchone()["n"]
        out.append({"area": area, "risk": round(risk, 1), "open_critical": open_crit,
                    "open": open_any, "recent": len(points)})
    conn.close()
    out.sort(key=lambda a: (a["open_critical"], a["risk"], a["open"]), reverse=True)
    return jsonify({"rows": out[:12]})

@app.get("/api/audit")
@login_required("admin")
def api_audit():
    return jsonify({"rows": database.list_audit(300)})

@app.get("/api/audit/export")
@login_required("admin")
def api_audit_export():
    rows = database.list_audit(2000)
    import csv as _csv
    buf = io.StringIO()
    w = _csv.writer(buf)
    w.writerow(["id", "ts", "user", "action", "detail"])
    for r in rows:
        w.writerow([r["id"], r["ts"], r["user"], r["action"], r["detail"]])
    database.add_audit(session["user"]["username"], "AUDIT_EXPORT", "audit log exported to CSV")
    return Response(buf.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment; filename=audit_log.csv"})

@app.get("/api/backup")
@login_required("admin")
def api_backup():
    fname = request.args.get("file", "")
    if fname:
        import os as _os
        p = _os.path.join(database.BACKUP_DIR, _os.path.basename(fname))
        if _os.path.isfile(p):
            database.add_audit(session["user"]["username"], "BACKUP", f"downloaded snapshot {fname}")
            return send_file(p, mimetype="application/octet-stream", as_attachment=True, download_name=fname)
        return jsonify({"error": "backup not found"}), 404
    database.add_audit(session["user"]["username"], "BACKUP", "database downloaded")
    return send_file(database.DB_PATH, mimetype="application/octet-stream",
                     as_attachment=True, download_name=f"roadsafe_backup_{now_str()[:10]}.sqlite3")

@app.post("/api/backup/now")
@login_required("admin")
def api_backup_now():
    p = database.auto_backup(force=True)
    if p:
        database.add_audit(session["user"]["username"], "BACKUP", f"snapshot created {p.split(os.sep)[-1]}")
        return jsonify({"ok": True, "file": p.split(os.sep)[-1]})
    return jsonify({"error": "backup failed"}), 500

@app.post("/api/backup/restore")
@login_required("admin")
def api_backup_restore():
    f = request.files.get("file")
    if not f or not f.filename.endswith(".sqlite3"):
        return jsonify({"error": "Upload a .sqlite3 backup file"}), 400
    data = f.read()
    if b"sqlite" not in data[:100].lower():
        return jsonify({"error": "Not a valid SQLite backup"}), 400
    backup_path = f"{database.DB_PATH}.pre_restore"
    with open(backup_path, "wb") as bf:
        bf.write(open(database.DB_PATH, "rb").read())
    with open(database.DB_PATH, "wb") as bf:
        bf.write(data)
    database.init_db()
    database.add_audit(session["user"]["username"], "RESTORE", "database restored from backup")
    return jsonify({"ok": True})

@app.post("/api/settings/email")
@login_required("admin")
def api_save_email():
    d = request.get_json(force=True)
    for k in ("smtp_host", "smtp_port", "smtp_user", "smtp_pass", "alert_email"):
        if k in d:
            database.set_setting(k, str(d[k]).strip())
    database.add_audit(session["user"]["username"], "EMAIL_SETTINGS", "SMTP config updated")
    return jsonify({"ok": True})

@app.post("/api/settings/email/test")
@login_required("admin")
def api_test_email():
    d = request.get_json(force=True)
    if d.get("save"):
        for k in ("smtp_host", "smtp_port", "smtp_user", "smtp_pass", "alert_email"):
            if k in d:
                database.set_setting(k, str(d[k]).strip())
    to = (d.get("alert_email") or database.get_setting("alert_email", "shivaprakashm96@gmail.com"))
    ok = send_email(to, "RoadSafe AI - test email", "This is a test email from RoadSafe AI. Email alerts are working.")
    return jsonify({"ok": ok, "to": to})

@app.get("/api/settings/email")
@login_required("admin")
def api_get_email():
    return jsonify({
        "smtp_host": database.get_setting("smtp_host", ""),
        "smtp_port": database.get_setting("smtp_port", "587"),
        "smtp_user": database.get_setting("smtp_user", ""),
        "smtp_pass": database.get_setting("smtp_pass", ""),
        "alert_email": database.get_setting("alert_email", "shivaprakashm96@gmail.com"),
    })

# ---------------- SMS alerts ----------------

@app.post("/api/settings/sms")
@login_required("admin")
def api_save_sms():
    d = request.get_json(force=True)
    for k in ("sms_enabled", "sms_to", "sms_url", "sms_key"):
        if k in d:
            database.set_setting(k, str(d[k]).strip())
    database.add_audit(session["user"]["username"], "SMS_SETTINGS", "SMS gateway config updated")
    return jsonify({"ok": True})

@app.post("/api/settings/sms/test")
@login_required("admin")
def api_test_sms():
    d = request.get_json(force=True)
    if d.get("save"):
        for k in ("sms_enabled", "sms_to", "sms_url", "sms_key"):
            if k in d:
                database.set_setting(k, str(d[k]).strip())
    ok = send_sms("RoadSafe AI test SMS - alerts are working.")
    reason = ""
    if not ok:
        last = database.list_audit(3)
        for a in last:
            if a["action"] in ("SMS_FAILED", "SMS_SKIPPED"):
                reason = f"{a['action']}: {a['detail']}"
                break
        if not reason:
            reason = "unknown failure"
    return jsonify({"ok": ok, "reason": reason})

@app.get("/api/settings/sms")
@login_required("admin")
def api_get_sms():
    return jsonify({
        "sms_enabled": database.get_setting("sms_enabled", ""),
        "sms_to": database.get_setting("sms_to", ""),
        "sms_url": database.get_setting("sms_url", "https://textbelt.com/text"),
        "sms_key": database.get_setting("sms_key", ""),
    })

# ---------------- WhatsApp alerts (CallMeBot) ----------------

@app.post("/api/settings/whatsapp")
@login_required("admin")
def api_save_whatsapp():
    d = request.get_json(force=True)
    for k in ("whatsapp_enabled", "whatsapp_phone", "whatsapp_key"):
        if k in d:
            database.set_setting(k, str(d[k]).strip())
    database.add_audit(session["user"]["username"], "WA_SETTINGS", "WhatsApp gateway config updated")
    return jsonify({"ok": True})

@app.post("/api/settings/whatsapp/test")
@login_required("admin")
def api_test_whatsapp():
    try:
        d = request.get_json(force=True) or {}
    except Exception:
        d = {}
    if d.get("save"):
        for k in ("whatsapp_enabled", "whatsapp_phone", "whatsapp_key"):
            if k in d:
                database.set_setting(k, str(d[k]).strip())
    ok = send_whatsapp("RoadSafe AI test message - WhatsApp alerts are working.")
    reason = ""
    if not ok:
        for a in database.list_audit(3):
            if a["action"] in ("WA_FAILED", "WA_SKIPPED"):
                reason = f"{a['action']}: {a['detail']}"
                break
        if not reason:
            reason = "unknown failure"
    return jsonify({"ok": ok, "reason": reason})

@app.get("/api/settings/whatsapp")
@login_required("admin")
def api_get_whatsapp():
    return jsonify({
        "whatsapp_enabled": database.get_setting("whatsapp_enabled", ""),
        "whatsapp_phone": database.get_setting("whatsapp_phone", "919043608737"),
        "whatsapp_key": database.get_setting("whatsapp_key", ""),
    })

# ---------------- notifications (bell) ----------------

@app.get("/api/notifications")
@login_required()
def api_notifications():
    conn = database.get_db()
    rows = conn.execute("SELECT * FROM notifications ORDER BY id DESC LIMIT 50").fetchall()
    unread = conn.execute("SELECT COUNT(*) n FROM notifications WHERE read=0").fetchone()["n"]
    conn.close()
    return jsonify({"rows": [dict(r) for r in rows], "unread": unread})

@app.post("/api/notifications/read")
@login_required()
def api_notifications_read():
    conn = database.get_db()
    conn.execute("UPDATE notifications SET read=1")
    conn.commit()
    conn.close()
    return jsonify({"ok": True})

# ---------------- user management (admin) ----------------

@app.get("/api/users")
@login_required("admin")
def api_users_list():
    conn = database.get_db()
    rows = conn.execute("SELECT id, username, name, role, email, area, active FROM users ORDER BY id").fetchall()
    conn.close()
    return jsonify({"rows": [dict(r) for r in rows]})

@app.post("/api/users")
@login_required("admin")
def api_users_create():
    d = request.get_json(force=True)
    uname = (d.get("username") or "").strip()
    name = (d.get("name") or "").strip()
    pw = d.get("password") or ""
    role = d.get("role") or "engineer"
    if not uname or not name or len(pw) < 4:
        return jsonify({"error": "name, username and password (min 4) required"}), 400
    if role not in ("admin", "engineer", "public"):
        return jsonify({"error": "bad role"}), 400
    conn = database.get_db()
    if conn.execute("SELECT id FROM users WHERE username=?", (uname,)).fetchone():
        conn.close()
        return jsonify({"error": "Username already exists"}), 409
    conn.execute("INSERT INTO users (username,password_hash,name,role,email,area,active) VALUES (?,?,?,?,?,?,1)",
                 (uname, generate_password_hash(pw), name, role, d.get("email", ""), d.get("area", "Coimbatore")))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "USER_CREATE", f"{uname} ({role})")
    return jsonify({"ok": True})

@app.post("/api/users/<int:uid>/reset-password")
@login_required("admin")
def api_users_reset_pw(uid):
    pw = (request.get_json(force=True).get("password") or "")
    if len(pw) < 4:
        return jsonify({"error": "Password must be at least 4 characters"}), 400
    conn = database.get_db()
    r = conn.execute("SELECT username FROM users WHERE id=?", (uid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    conn.execute("UPDATE users SET password_hash=? WHERE id=?", (generate_password_hash(pw), uid))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "USER_RESET_PW", r["username"])
    return jsonify({"ok": True})

@app.patch("/api/users/<int:uid>")
@login_required("admin")
def api_users_update(uid):
    d = request.get_json(force=True)
    if uid == session["user"]["id"] and d.get("active") != 1:
        return jsonify({"error": "You cannot disable your own account"}), 400
    conn = database.get_db()
    r = conn.execute("SELECT username, role FROM users WHERE id=?", (uid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    if r["role"] == "admin" and uid != session["user"]["id"] and d.get("role") not in (None, "admin"):
        conn.close()
        return jsonify({"error": "Cannot demote another admin"}), 400
    if d.get("role") in ("admin", "engineer", "public"):
        conn.execute("UPDATE users SET role=? WHERE id=?", (d["role"], uid))
    if d.get("area") is not None:
        conn.execute("UPDATE users SET area=? WHERE id=?", (d["area"], uid))
    if d.get("active") is not None:
        conn.execute("UPDATE users SET active=? WHERE id=?", (1 if d["active"] else 0, uid))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "USER_UPDATE", f"id={uid} {r['username']}")
    return jsonify({"ok": True})

@app.delete("/api/users/<int:uid>")
@login_required("admin")
def api_users_delete(uid):
    if uid == session["user"]["id"]:
        return jsonify({"error": "You cannot delete yourself"}), 400
    conn = database.get_db()
    r = conn.execute("SELECT username, role FROM users WHERE id=?", (uid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    admins = conn.execute("SELECT COUNT(*) n FROM users WHERE role='admin' AND active=1").fetchone()["n"]
    if r["role"] == "admin" and admins <= 1:
        conn.close()
        return jsonify({"error": "Cannot delete the last admin"}), 400
    conn.execute("DELETE FROM users WHERE id=?", (uid,))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "USER_DELETE", r["username"])
    return jsonify({"ok": True})

# ---------------- status timeline ----------------

@app.get("/api/inspections/<int:iid>/timeline")
@login_required()
def api_inspection_timeline(iid):
    conn = database.get_db()
    r = conn.execute("SELECT date, status, assigned_to, repaired_date FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    audit = conn.execute(f"""SELECT ts, user, action, detail FROM audit_log
                            WHERE (action='UPDATE_STATUS' AND detail LIKE 'inspection {iid}: %')
                               OR (action='ASSIGN' AND detail LIKE 'inspection {iid} -> %')
                               OR (action IN ('DETECTION','VIDEO_DETECT') AND detail LIKE 'id={iid}%')
                               OR (action='PUBLIC_REPORT' AND detail LIKE 'id={iid}%')
                            ORDER BY id""").fetchall()
    conn.close()
    timeline = [{"ts": r["date"], "event": "Report created", "by": "System"}]
    for a in audit:
        ev = a["action"] if isinstance(a["action"], str) else ""
        if ev == "UPDATE_STATUS":
            detail = str(a["detail"])
            if "->" in detail:
                old, new = detail.split("->", 1)
                timeline.append({"ts": a["ts"], "event": f"Status: {old.strip()} → {new.strip()}", "by": a["user"]})
            else:
                timeline.append({"ts": a["ts"], "event": "Status updated", "by": a["user"]})
        elif ev == "ASSIGN":
            timeline.append({"ts": a["ts"], "event": f"Assigned to {str(a['detail']).split('->',1)[1].strip()}", "by": a["user"]})
        elif ev in ("DETECTION", "VIDEO_DETECT"):
            pass
        elif ev == "PUBLIC_REPORT":
            timeline.append({"ts": a["ts"], "event": "Citizen report submitted", "by": "Public"})
    return jsonify({"timeline": timeline})

# ---------------- auto backups ----------------

@app.get("/api/backups")
@login_required("admin")
def api_backups_list():
    return jsonify({"rows": database.list_backups(), "dir": database.BACKUP_DIR})

# ---------------- health / uptime ----------------

@app.get("/api/health")
def api_health():
    try:
        conn = database.get_db()
        conn.execute("SELECT 1").fetchone()
        conn.close()
        db = "ok"
    except Exception as e:
        db = str(e)
    return jsonify({"status": "ok" if db == "ok" else "degraded",
                    "db": db, "time": now_str(),
                    "uptime_url": request.host_url.rstrip("/") + "/api/health"})

@app.post("/api/settings/org")
@login_required("admin")
def api_save_org():
    d = request.get_json(force=True)
    database.set_setting("org_name", (d.get("org_name") or "").strip())
    database.set_setting("org_footer", (d.get("org_footer") or "").strip())
    database.add_audit(session["user"]["username"], "ORG_SETTINGS", "report branding updated")
    return jsonify({"ok": True})

@app.get("/api/settings/org")
@login_required()
def api_get_org():
    return jsonify({
        "org_name": database.get_setting("org_name", "Coimbatore City Road Safety Mission"),
        "org_footer": database.get_setting("org_footer", "RoadSafe AI · Automated inspection & repair tracking"),
    })

# ---------------- public damage report (no login) ----------------

@app.get("/report/new")
def public_report_form():
    return render_template("public_report.html")

@app.post("/report/submit")
def public_report_submit():
    area = request.form.get("area", "Gandhipuram") or "Gandhipuram"
    f = request.files.get("image")
    if not f:
        return render_template("public_report.html", error="Please upload a road photo")
    img_bytes = f.read()
    try:
        res = detection.analyze_image(img_bytes)
    except ValueError as e:
        return render_template("public_report.html", error=str(e))
    lat, lon = loc_of(area)
    g = exif_gps(img_bytes)
    if g:
        lat, lon = g
    reporter_email = (request.form.get("email") or "").strip()
    reporter_phone = (request.form.get("phone") or "").strip()
    conn = database.get_db()
    dup_id_geo = _duplicate_of(conn, lat, lon, res["damage_type"])
    dup = None
    if not dup_id_geo:
        dup = conn.execute("""SELECT id, area, damage_type FROM inspections
                              WHERE area=? AND status IN ('Open','Assigned','In Progress')
                              AND source='public' ORDER BY id DESC LIMIT 1""", (area,)).fetchone()
    dup_id = dup_id_geo or (dup["id"] if dup else None)
    notes_txt = request.form.get("notes", "Reported via public form")
    if dup_id:
        notes_txt = f"{notes_txt} [POSSIBLE DUPLICATE of report #{dup_id}]"
    cur = conn.execute(
        """INSERT INTO inspections (user_id,date,area,latitude,longitude,damage_type,severity,
           confidence,score,status,weather,notes,image_before,image_after,source,reporter_email,reporter_phone,duplicate_of)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (None, now_str(), area, lat, lon, res["damage_type"], res["severity"],
         res["confidence"], res["score"], "Open", "Unknown",
         notes_txt, img_bytes, res["overlay"], "public",
         reporter_email, reporter_phone, dup_id))
    iid = cur.lastrowid
    try:
        if res["severity"] == "Critical":
            conn.execute("INSERT INTO alerts (message,severity,area,date) VALUES (?,?,?,?)",
                         (f"Public report: Critical {res['damage_type']} at {area} (score {res['score']}%)",
                          "critical", area, now_str()))
            conn.commit()
            conn.close()
            notify_critical(area, res["damage_type"], res["score"], iid, public=True)
        else:
            conn.commit()
            conn.close()
    except Exception:
        conn.close()
        raise
    database.ledger_add(iid, {"id": iid, "date": now_str(), "area": area, "latitude": lat, "longitude": lon,
                              "damage_type": res["damage_type"], "severity": res["severity"],
                              "score": res["score"], "confidence": res["confidence"], "status": "Open",
                              "weather": "Unknown", "notes": notes_txt, "source": "public", "repair_cost": None})
    database.add_notification(f"New public report: {res['damage_type']} ({res['severity']}) at {area}", "public")
    database.add_audit("public", "PUBLIC_REPORT", f"id={iid} area={area} type={res['damage_type']}")
    base_url = request.host_url.rstrip("/")
    send_whatsapp(f"📢 New public report #{iid} at {area}: {res['damage_type']} ({res['severity']}, {res['score']}%) "
                  f"- {base_url}/inspection/{iid}" +
                  (f" [possible duplicate of #{dup_id}]" if dup_id else ""))
    if reporter_email:
        send_email(reporter_email, f"Your road damage report received - #{iid} ({area})",
                   f"Thank you! We received your report of {res['damage_type']} at {area}.\n\n"
                   f"Track status anytime: {base_url}/track/{iid}\n"
                   f"Report ID: {iid}\n\n- {database.get_setting('org_name', 'Coimbatore City Road Safety Mission')}")
    if reporter_phone:
        send_sms(f"RoadSafe AI: report #{iid} at {area} received. Track: {base_url}/track/{iid}", to=reporter_phone)
        send_whatsapp(f"RoadSafe AI: report #{iid} at {area} received. Track: {base_url}/track/{iid}", to=reporter_phone.replace("+", ""))
    return render_template("public_report.html", done=True, iid=iid, area=area,
                           severity=res["severity"], score=res["score"],
                           report_url=f"{request.host_url.rstrip('/')}/track/{iid}")

@app.get("/api/predict")
def api_predict():
    area = request.args.get("area", "Avinashi Road")
    conn = database.get_db()
    rows = conn.execute(
        "SELECT date, score FROM inspections WHERE area=? AND score IS NOT NULL ORDER BY date", (area,)).fetchall()
    conn.close()
    points = []
    today = dt.date.today()
    for r in rows:
        try:
            d = dt.date.fromisoformat(r["date"][:10])
        except ValueError:
            continue
        days_ago = (today - d).days
        if 0 <= days_ago <= 730:
            points.append((days_ago, r["score"]))
    pred = detection.predict_deterioration(points)
    return jsonify({"area": area, "points": points, "prediction": pred})

# ---------------- reports ----------------

# ---------------- public inspection page (opens via QR scan, no login) ----------------

def _inspection_row(iid):
    conn = database.get_db()
    r = conn.execute("SELECT * FROM inspections WHERE id=?", (iid,)).fetchone()
    conn.close()
    return dict(r) if r else None

@app.get("/inspection/<int:iid>")
def inspection_public(iid):
    row = _inspection_row(iid)
    if not row:
        return "Inspection not found", 404
    before_b64 = base64.b64encode(row["image_before"]).decode() if row.get("image_before") else None
    after_b64 = base64.b64encode(row["image_after"]).decode() if row.get("image_after") else None
    qr = reports.make_qr(f"{request.host_url.rstrip('/')}/inspection/{iid}")
    qr_b64 = base64.b64encode(qr).decode()
    verified = database.verification_count(iid)
    og_img = f"{request.host_url.rstrip('/')}/api/og/{iid}" if row.get("image_before") else ""
    og_desc = (f"{row['damage_type'].title()} ({row['severity']}) in {row['area']} - "
               f"reported {str(row['date'])[:10]}, status: {row['status']}.")
    return render_template("inspection_public.html", row=row, before_b64=before_b64,
                           after_b64=after_b64, qr_b64=qr_b64, verified=verified,
                           pdf_url=f"{request.host_url.rstrip('/')}/inspection/{iid}/pdf",
                           og_img=og_img, og_desc=og_desc,
                           sitename=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))

@app.get("/api/og/<int:iid>")
def api_og_image(iid):
    row = _inspection_row(iid)
    if not row or not row.get("image_before"):
        return "not found", 404
    img = row["image_before"]
    try:
        thumb = detection.thumbnail_b64(img, max_w=640)
        import base64 as _b64
        img = _b64.b64decode(thumb)
    except Exception:
        pass
    return Response(img, mimetype="image/jpeg",
                    headers={"Cache-Control": "public, max-age=86400"})

@app.get("/inspection/<int:iid>/pdf")
def inspection_public_pdf(iid):
    row = _inspection_row(iid)
    if not row:
        return "Inspection not found", 404
    data = reports.make_pdf([row], row["area"])
    return send_file(io.BytesIO(data), mimetype="application/pdf",
                     as_attachment=True, download_name=f"Inspection_{iid}.pdf")

@app.get("/qr/<int:iid>")
def public_qr_page(iid):
    row = _inspection_row(iid)
    if not row:
        return "Inspection not found", 404
    qr = reports.make_qr(f"{request.host_url.rstrip('/')}/inspection/{iid}")
    qr_b64 = base64.b64encode(qr).decode()
    return render_template("qr_public.html", row=row, qr_b64=qr_b64,
                           report_url=f"{request.host_url.rstrip('/')}/inspection/{iid}")

@app.get("/api/inspections/<int:iid>/qr")
def api_qr(iid):
    payload = f"{request.host_url.rstrip('/')}/inspection/{iid}"
    png = reports.make_qr(payload)
    return send_file(io.BytesIO(png), mimetype="image/png")

@app.get("/api/qr/embed")
def api_qr_embed():
    text = request.args.get("text", "")
    if not text.startswith("http"):
        return jsonify({"error": "invalid text"}), 400
    png = reports.make_qr(text)
    return send_file(io.BytesIO(png), mimetype="image/png")

@app.get("/api/report/<fmt>")
@login_required()
def api_report(fmt):
    area = request.args.get("area", "All Areas")
    conn = database.get_db()
    if area in ("", "All Areas"):
        rows = [dict(r) for r in conn.execute("SELECT * FROM inspections ORDER BY date DESC").fetchall()]
        label = "All Areas"
    else:
        rows = [dict(r) for r in conn.execute(
            "SELECT * FROM inspections WHERE area=? ORDER BY date DESC", (area,)).fetchall()]
        label = area
    conn.close()
    fname = f"RoadSafe_{label.replace(' ', '_')}"
    if fmt == "pdf":
        data = reports.make_pdf(rows, label)
        return send_file(io.BytesIO(data), mimetype="application/pdf",
                         as_attachment=True, download_name=f"{fname}.pdf")
    if fmt == "csv":
        data = reports.make_csv(rows, label)
        return Response(data, mimetype="text/csv",
                        headers={"Content-Disposition": f"attachment; filename={fname}.csv"})
    if fmt == "excel":
        data = reports.make_excel(rows, label)
        return send_file(io.BytesIO(data), mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                         as_attachment=True, download_name=f"{fname}.xlsx")
    if fmt == "geojson":
        feats = []
        for r in rows:
            if not r.get("latitude") or not r.get("longitude"):
                continue
            feats.append({
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [r["longitude"], r["latitude"]]},
                "properties": {"id": r["id"], "area": r["area"], "damage_type": r["damage_type"],
                               "severity": r["severity"], "score": r["score"], "status": r["status"],
                               "date": r["date"], "repair_cost": r.get("repair_cost")},
            })
        data = json.dumps({"type": "FeatureCollection", "name": label, "features": feats}).encode("utf-8")
        database.add_audit(session["user"]["username"], "EXPORT_GEOJSON", label)
        return send_file(io.BytesIO(data), mimetype="application/geo+json",
                         as_attachment=True, download_name=f"{fname}.geojson")
    if fmt == "kml":
        pts = []
        for r in rows:
            if not r.get("latitude") or not r.get("longitude"):
                continue
            sev_colors = {"Safe": "ff2b8a3e", "Moderate": "fff59f00",
                          "Severe": "ffe8590c", "Critical": "ffc92a2a"}
            color = sev_colors.get(r["severity"], "ffcccccc")
            pts.append(
                f"""      <Placemark>
        <name>#{r['id']} {r['damage_type']} ({r['severity']})</name>
        <description>Area: {r['area']} - Status: {r['status']} - Score: {r['score'] or 0} - Date: {r['date'][:10]}</description>
        <Style><IconStyle><color>{color}</color><scale>0.9</scale></IconStyle></Style>
        <Point><coordinates>{r['longitude']},{r['latitude']},0</coordinates></Point>
      </Placemark>""")
        kml = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<kml xmlns="http://www.opengis.net/kml/2.2">\n'
            f"  <Document><name>{label}</name>\n" + "\n".join(pts) + "\n  </Document>\n</kml>\n")
        database.add_audit(session["user"]["username"], "EXPORT_KML", label)
        return Response(kml, mimetype="application/vnd.google-earth.kml+xml",
                        headers={"Content-Disposition": f"attachment; filename={fname}.kml"})
    return jsonify({"error": "bad format"}), 400

@app.post("/api/reports/email")
@login_required()
def api_reports_email():
    """Generate a report (pdf/csv/excel) and email it with an attachment."""
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    d = request.get_json(force=True) or {}
    fmt = d.get("fmt", "pdf")
    if fmt not in ("pdf", "csv", "excel"):
        return jsonify({"error": "bad format"}), 400
    area = (d.get("area") or "").strip() or "All Areas"
    to = (d.get("to") or "").strip()
    if "@" not in to or "." not in to.split("@")[-1]:
        return jsonify({"error": "a valid recipient email is required"}), 400
    conn = database.get_db()
    if area == "All Areas":
        rows = [dict(r) for r in conn.execute("SELECT * FROM inspections ORDER BY date DESC").fetchall()]
        label = "All Areas"
    else:
        rows = [dict(r) for r in conn.execute(
            "SELECT * FROM inspections WHERE area=? ORDER BY date DESC", (area,)).fetchall()]
        label = area
    conn.close()
    fname = f"RoadSafe_{label.replace(' ', '_')}"
    if fmt == "pdf":
        data, mime, ext = reports.make_pdf(rows, label), "application/pdf", "pdf"
    elif fmt == "csv":
        data, mime, ext = (reports.make_csv(rows, label) or ""), "text/csv", "csv"
    else:
        data, mime, ext = reports.make_excel(rows, label), \
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"
    payload = data.encode("utf-8") if isinstance(data, str) else (data or b"")
    ok = send_email(to, f"RoadSafe AI report - {label} ({fmt.upper()})",
                    f"Please find attached the {fmt.upper()} report for {label}.\n\n"
                    f"{len(rows)} inspections included.\n\nRoadSafe AI",
                    attachments=[(f"{fname}.{ext}", payload, mime)])
    database.add_audit(session["user"]["username"], "EMAIL_REPORT",
                       f"fmt={fmt} area={label} to={to} ok={ok}")
    if not ok:
        return jsonify({"error": "Email failed - check SMTP settings in Admin Tools"}), 502
    database.add_notification(f"Report ({fmt.upper()}, {label}) emailed to {to}", "info")
    return jsonify({"ok": True})

@app.get("/api/reports/monthly")
@login_required()
def api_monthly_report():
    month = request.args.get("month", "")
    if not month or len(month) != 7:
        return jsonify({"error": "month required as YYYY-MM"}), 400
    conn = database.get_db()
    rows = [dict(r) for r in conn.execute(
        "SELECT * FROM inspections WHERE substr(date,1,7)=? ORDER BY date DESC", (month,)).fetchall()]
    if not rows:
        conn.close()
        return jsonify({"error": f"No inspections in {month}"}), 404
    by_sev = {}
    for r in rows:
        by_sev[r["severity"]] = by_sev.get(r["severity"], 0) + 1
    repaired = sum(1 for r in rows if r["status"] == "Repaired")
    open_n = sum(1 for r in rows if r["status"] in ("Open", "Assigned", "In Progress"))
    spend = float(conn.execute("SELECT COALESCE(SUM(repair_cost),0) s FROM inspections WHERE substr(date,1,7)=?",
                               (month,)).fetchone()["s"])
    avg = conn.execute("""SELECT COALESCE(AVG(days),0) a FROM (SELECT (julianday(repaired_date)-julianday(date)) AS days
                          FROM inspections WHERE substr(date,1,7)=? AND status='Repaired' AND repaired_date IS NOT NULL)""",
                       (month,)).fetchone()["a"]
    conn.close()
    y, m = month.split("-")
    try:
        label = dt.datetime.strptime(month, "%Y-%m").strftime("%B %Y")
    except ValueError:
        label = month
    data = reports.make_monthly_pdf(rows, label, {
        "total": len(rows), "critical": by_sev.get("Critical", 0), "repaired": repaired,
        "open": open_n, "avg_days": round(avg, 1), "total_spend": round(spend), "by_sev": by_sev})
    return send_file(io.BytesIO(data), mimetype="application/pdf",
                     as_attachment=True, download_name=f"Monthly_Report_{month}.pdf")

@app.get("/api/inspections/<int:iid>/report")
@login_required()
def api_single_report(iid):
    conn = database.get_db()
    r = conn.execute("SELECT * FROM inspections WHERE id=?", (iid,)).fetchone()
    conn.close()
    if not r:
        return jsonify({"error": "not found"}), 404
    data = reports.make_pdf([dict(r)], dict(r)["area"])
    return send_file(io.BytesIO(data), mimetype="application/pdf",
                     as_attachment=True, download_name=f"Inspection_{iid}.pdf")

@app.get("/api/inspections/<int:iid>/jobcard")
@login_required()
def api_job_card(iid):
    conn = database.get_db()
    r = conn.execute("SELECT * FROM inspections WHERE id=?", (iid,)).fetchone()
    conn.close()
    if not r:
        return jsonify({"error": "not found"}), 404
    row = dict(r)
    qr = reports.make_qr(f"{request.host_url.rstrip('/')}/inspection/{iid}")
    data = reports.make_job_card(row, qr)
    database.add_audit(session["user"]["username"], "JOBCARD", f"inspection {iid}")
    return send_file(io.BytesIO(data), mimetype="application/pdf",
                     as_attachment=True, download_name=f"JobCard_{iid}.pdf")

# ---------------- EXIF GPS auto-geotag ----------------

def exif_gps(img_bytes):
    """Extract GPS from image EXIF; returns (lat, lon) or None."""
    try:
        from PIL import Image, ExifTags
        import io as _io
        img = Image.open(_io.BytesIO(img_bytes))
        exif = img._getexif()
        if not exif:
            return None
        tags = {ExifTags.TAGS.get(k, k): v for k, v in exif.items()}
        gps = tags.get("GPSInfo")
        if not gps:
            return None
        gt = {ExifTags.GPSTAGS.get(k, k): v for k, v in gps.items()}

        def dms(v):
            if isinstance(v, tuple) and len(v) == 3:
                return float(v[0]) + float(v[1]) / 60 + float(v[2]) / 3600
            try:
                return float(v)
            except (TypeError, ValueError):
                return None
        lat = dms(gt.get("GPSLatitude"))
        lon = dms(gt.get("GPSLongitude"))
        if lat is None or lon is None:
            return None
        if str(gt.get("GPSLatitudeRef", "N")).upper() == "S":
            lat = -lat
        if str(gt.get("GPSLongitudeRef", "E")).upper() == "W":
            lon = -lon
        if -90 <= lat <= 90 and -180 <= lon <= 180 and (lat or lon):
            return round(lat, 6), round(lon, 6)
    except Exception:
        pass
    return None

# ---------------- video detection ----------------

@app.post("/api/detect/video")
@login_required()
def api_detect_video():
    import cv2
    import numpy as np
    d = request.form
    area = d.get("area", "Gandhipuram") or "Gandhipuram"
    f = request.files.get("video")
    if not f:
        return jsonify({"error": "No video uploaded"}), 400
    data = f.read()
    if len(data) > 40 * 1024 * 1024:
        return jsonify({"error": "Video too large (max 40MB)"}), 400
    tmp = os.path.join(BASE_DIR, "tmp_video.mp4")
    with open(tmp, "wb") as vf:
        vf.write(data)
    cap = cv2.VideoCapture(tmp)
    if not cap.isOpened():
        return jsonify({"error": "Cannot read video (use MP4/AVI)"}), 400
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    sample_n = min(24, max(4, total)) if total else 12
    frames = []
    for i in range(sample_n):
        idx = int(i * (total - 1) / sample_n) if total else i
        cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
        ok, frame = cap.read()
        if ok:
            frames.append((i + 1, frame))
    cap.release()
    try:
        os.remove(tmp)
    except OSError:
        pass
    if not frames:
        return jsonify({"error": "No frames could be read from the video"}), 400

    per_frame = []
    worst = None
    total_cracks = total_potholes = 0
    alligator = False
    max_score = 0
    contact_cells = []
    for idx, frame in frames:
        ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
        if not ok:
            continue
        try:
            res = detection.analyze_image(buf.tobytes())
        except ValueError:
            continue
        total_cracks += res["stats"]["cracks"]
        total_potholes += res["stats"]["potholes"]
        alligator = alligator or res["stats"]["alligator"]
        max_score = max(max_score, res["score"])
        if res["severity"] != "Safe" and res["damage_type"] != "none":
            sev_rank = {"Moderate": 1, "Severe": 2, "Critical": 3}
            if worst is None or sev_rank.get(res["severity"], 0) > sev_rank.get(worst[0], 0):
                worst = (res["severity"], res["damage_type"], res["score"], res["confidence"])
        per_frame.append({"frame": idx, "severity": res["severity"], "type": res["damage_type"],
                          "score": res["score"], "cracks": res["stats"]["cracks"],
                          "potholes": res["stats"]["potholes"]})
        contact_cells.append((frame, res))

    # contact sheet: 6 per row grid
    cols = 6
    rows_n = (len(contact_cells) + cols - 1) // cols
    cell_w, cell_h = 320, 240
    sheet = np.zeros((rows_n * cell_h, cols * cell_w, 3), dtype=np.uint8)
    sheet[:] = (240, 240, 240)
    for i, (fr, res) in enumerate(contact_cells):
        r, c = divmod(i, cols)
        thumb = cv2.resize(fr, (cell_w, cell_h))
        if res["damage_type"] != "none":
            color = {"Moderate": (0, 200, 255), "Severe": (0, 140, 255), "Critical": (0, 0, 255)}.get(
                res["severity"], (0, 200, 255))
            cv2.rectangle(thumb, (4, 4), (cell_w - 4, cell_h - 4), color, 5)
        sheet[r * cell_h:(r + 1) * cell_h, c * cell_w:(c + 1) * cell_w] = thumb
        cv2.putText(sheet, f"#{i + 1} {res['damage_type']} {res['score']}", (c * cell_w + 8, r * cell_h + 22),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 0, 0), 2)
    ok, sheet_buf = cv2.imencode(".jpg", sheet, [cv2.IMWRITE_JPEG_QUALITY, 85])
    if not ok:
        sheet_buf = cv2.imencode(".jpg", contact_cells[0][0])[1]

    if worst:
        severity, dtype, score, conf = worst
    elif max_score:
        severity = "Critical" if max_score >= 80 else "Severe" if max_score >= 60 else "Moderate" if max_score >= 40 else "Safe"
        dtype = "pothole" if total_potholes else "crack" if total_cracks else "alligator" if alligator else "none"
        score, conf = max_score, 0.6
    else:
        severity, dtype, score, conf = "Safe", "none", 0, 0.9

    damage_frames = sum(1 for p in per_frame if p["type"] != "none")
    notes = (f"Video analysis: {len(per_frame)} frames sampled, {damage_frames} with damage. "
             f"Cracks: {total_cracks}, Potholes: {total_potholes}{', Alligator cracking' if alligator else ''}")
    lat, lon = loc_of(area)
    conn = database.get_db()
    cur = conn.execute(
        """INSERT INTO inspections (user_id,date,area,latitude,longitude,damage_type,severity,
           confidence,score,status,weather,notes,image_before,image_after,source)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (session["user"]["id"], now_str(), area, lat, lon, dtype, severity, conf, int(score), "Open", "Unknown",
         notes, sheet_buf.tobytes(), None, "video"))
    iid = cur.lastrowid
    if severity == "Critical":
        conn.execute("INSERT INTO alerts (message,severity,area,date) VALUES (?,?,?,?)",
                     (f"Video survey: Critical {dtype} at {area} (score {score}%)", "critical", area, now_str()))
        conn.commit()
        conn.close()
        notify_critical(area, dtype, int(score), iid)
    else:
        conn.commit()
        conn.close()
    database.add_audit(session["user"]["username"], "VIDEO_DETECT",
                       f"id={iid} area={area} frames={len(per_frame)} damage_frames={damage_frames} sev={severity}")
    return jsonify({"id": iid, "area": area, "severity": severity, "damage_type": dtype,
                    "score": int(score), "confidence": conf, "frames": per_frame,
                    "total_cracks": total_cracks, "total_potholes": total_potholes,
                    "alligator": alligator, "damage_frames": damage_frames,
                    "sheet_b64": base64.b64encode(sheet_buf.tobytes()).decode()})

# ---------------- maintenance / alerts ----------------

@app.get("/api/maintenance")
def api_maintenance():
    conn = database.get_db()
    rows = [dict(r) for r in conn.execute("SELECT * FROM maintenance ORDER BY area").fetchall()]
    conn.close()
    return jsonify({"rows": rows})

@app.post("/api/maintenance")
@login_required("admin")
def api_maintenance_update():
    d = request.get_json(force=True)
    conn = database.get_db()
    conn.execute("""INSERT INTO maintenance (area,status,agency,last_update,next_date) VALUES (?,?,?,?,?)
                    ON CONFLICT(area) DO UPDATE SET status=excluded.status, agency=excluded.agency,
                    last_update=excluded.last_update, next_date=excluded.next_date""",
                 (d["area"], d["status"], d.get("agency", "Coimbatore City Corp"), now_str(), d.get("next_date", "")))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})

@app.post("/api/alerts/read")
@login_required()
def api_alerts_read():
    conn = database.get_db()
    conn.execute("UPDATE alerts SET read=1")
    conn.commit()
    conn.close()
    return jsonify({"ok": True})

# ---------------- public open-data + legal pages ----------------

@app.get("/public/stats")
def public_stats():
    conn = database.get_db()
    rows = conn.execute("SELECT area, damage_type, severity, score, date, status FROM inspections").fetchall()
    conn.close()
    total = len(rows)
    if total:
        by_sev = {}
        by_type = {}
        area_agg = {}
        for r in rows:
            by_sev[r["severity"]] = by_sev.get(r["severity"], 0) + 1
            by_type[r["damage_type"]] = by_type.get(r["damage_type"], 0) + 1
            a = area_agg.setdefault(r["area"], {"count": 0, "critical": 0, "score": []})
            a["count"] += 1
            a["score"].append(r["score"] or 0)
            if r["severity"] == "Critical":
                a["critical"] += 1
        top_areas = sorted(area_agg.items(), key=lambda kv: kv[1]["critical"], reverse=True)[:10]
        top_areas = [{"area": k, **v, "avg": int(sum(v["score"]) / len(v["score"]))} for k, v in top_areas]
    else:
        by_sev = by_type = {}
        top_areas = []
    conn2 = database.get_db()
    recent = [dict(r) for r in conn2.execute(
        "SELECT id, area, damage_type, severity, score, date, status FROM inspections ORDER BY date DESC LIMIT 10").fetchall()]
    conn2.close()
    return render_template("public_stats.html", total=total, by_sev=by_sev, by_type=by_type,
                           top_areas=top_areas, recent=recent,
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))

@app.get("/terms")
def page_terms():
    return render_template("legal.html", page="terms",
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))

@app.get("/privacy")
def page_privacy():
    return render_template("legal.html", page="privacy",
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))

@app.get("/about")
def page_about():
    version = "2.5.0"
    features = [
        "AI road damage detection (image + video)", "Live map & weather-aware analytics",
        "Citizen public reporting with WhatsApp/SMS/email alerts", "Public complaint tracker",
        "Citizen repair feedback & ratings", "Engineer work queue", "SLA breach alerts",
        "Repair evidence photos", "Weekly email digest", "Auto daily backups",
        "Reports: PDF / CSV / Excel / Job Card / JSON export", "2FA (OTP) admin login", "Dark mode",
    ]
    return render_template("legal.html", page="about", version=version, features=features,
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))

# ---------------- chatbot ----------------

# ---------------- public complaint tracker + feedback ----------------

@app.get("/track/<int:iid>")
def public_tracker(iid):
    row = _inspection_row(iid)
    if not row:
        return render_template("track.html", not_found=True, iid=iid,
                               org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))
    timeline = database.inspection_timeline(iid)
    verified = database.verification_count(iid)
    return render_template("track.html", row=row, timeline=timeline, verified=verified,
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"),
                           host_url=request.host_url.rstrip("/"))

@app.get("/track")
def public_tracker_form():
    q = (request.args.get("id") or "").strip()
    if q.isdigit():
        return redirect(f"/track/{int(q)}")
    return render_template("track.html",
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))

@app.post("/track/<int:iid>/reopen")
def public_reopen(iid):
    """'Still not fixed?' - citizen raises priority on a repaired report."""
    conn = database.get_db()
    r = conn.execute("SELECT status, area, damage_type, reporter_email, reporter_phone FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return render_template("public_report.html", done=False,
                               feedback_error="Report not found"), 404
    if r["status"] != "Repaired":
        conn.close()
        return render_template("public_report.html", done=False,
                               feedback_error="This report is not yet marked repaired")
    conn.execute("UPDATE inspections SET status='Open' WHERE id=?", (iid,))
    conn.execute("UPDATE inspections SET reopen_count = COALESCE(reopen_count,0) + 1 WHERE id=?", (iid,))
    conn.commit()
    conn.close()
    database.add_audit("public", "REOPEN", f"inspection {iid} reopened by citizen")
    database.add_notification(f"Citizen reopened inspection #{iid} - 'still not fixed' at {r['area']}", "public")
    base_url = request.host_url.rstrip("/")
    send_whatsapp(f"⚠️ Citizen REOPENED report #{iid} ({r['area']}, {r['damage_type']}) - still not fixed. {base_url}/track/{iid}")
    if r["reporter_email"]:
        send_email(r["reporter_email"], f"Your report #{iid} has been reopened",
                   f"Thanks for letting us know. We've re-queued repair at {r['area']}.\n\n"
                   f"Track: {base_url}/track/{iid}\n- {database.get_setting('org_name', 'Coimbatore City Road Safety Mission')}")
    if r["reporter_phone"]:
        send_sms(f"RoadSafe AI: report #{iid} at {r['area']} reopened for a repair re-visit. Track with ID {iid}",
                 to=r["reporter_phone"])
    return render_template("public_report.html", done=False, reopened_ok=True, iid=iid)

@app.post("/report/voice/<int:iid>")
def public_voice(iid):
    f = request.files.get("audio")
    if not f or not f.filename:
        return jsonify({"error": "audio required"}), 400
    data = f.read()
    if not data or len(data) > 3 * 1024 * 1024:
        return jsonify({"error": "audio too large"}), 400
    conn = database.get_db()
    r = conn.execute("SELECT area FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    conn.execute("UPDATE inspections SET voice_note=? WHERE id=?", (data, iid))
    conn.commit()
    conn.close()
    database.add_audit("public", "VOICE_NOTE", f"inspection {iid}")
    send_whatsapp(f"🎙️ Voice note attached to report #{iid} ({r['area']}) - {request.host_url.rstrip('/')}/track/{iid}")
    return jsonify({"ok": True})

@app.get("/api/nearby")
def api_nearby():
    lat, lon = request.args.get("lat", ""), request.args.get("lon", "")
    try:
        lat, lon = float(lat), float(lon)
    except (TypeError, ValueError):
        return jsonify({"error": "lat/lon required"}), 400
    conn = database.get_db()
    rows = conn.execute("""SELECT id, area, damage_type, severity, score, status, latitude, longitude
                           FROM inspections
                           WHERE latitude IS NOT NULL AND longitude IS NOT NULL
                             AND status NOT IN ('Repaired','Closed')
                           ORDER BY date DESC LIMIT 400""").fetchall()
    conn.close()
    def hav(a_lat, a_lon):
        import math as _m
        R = 6371.0
        p1, p2 = _m.radians(lat), _m.radians(a_lat)
        dp = _m.radians(a_lat - lat)
        dl = _m.radians(a_lon - lon)
        h = _m.sin(dp / 2) ** 2 + _m.cos(p1) * _m.cos(p2) * _m.sin(dl / 2) ** 2
        return 2 * R * _m.asin(_m.sqrt(h))
    out = []
    for r in rows:
        d = dict(r)
        d["km"] = round(hav(d["latitude"], d["longitude"]), 2)
        out.append(d)
    out.sort(key=lambda x: x["km"])
    return jsonify({"rows": out[:15]})

@app.get("/api/areas/leaderboard")
def api_leaderboard():
    conn = database.get_db()
    rows = conn.execute("""SELECT area,
                           COUNT(*) total,
                           SUM(CASE WHEN status='Repaired' THEN 1 ELSE 0 END) repaired,
                           SUM(CASE WHEN severity='Critical' THEN 1 ELSE 0 END) critical
                           FROM inspections GROUP BY area""").fetchall()
    conn.close()
    board = []
    for r in rows:
        total = r["total"] or 1
        score = int(round(100 - (r["critical"] or 0) * 12 - (total - (r["repaired"] or 0)) * 3))
        score = max(0, min(100, score))
        board.append({"area": r["area"], "score": score, "total": r["total"],
                      "repaired": r["repaired"] or 0, "critical": r["critical"] or 0})
    board.sort(key=lambda x: -x["score"])
    for i, b in enumerate(board):
        b["rank"] = i + 1
    return jsonify({"board": board})

@app.get("/leaderboard")
def public_leaderboard():
    conn = database.get_db()
    rows = conn.execute("""SELECT area,
                           COUNT(*) total,
                           SUM(CASE WHEN status='Repaired' THEN 1 ELSE 0 END) repaired,
                           SUM(CASE WHEN severity='Critical' THEN 1 ELSE 0 END) critical,
                           AVG(score) avg_score
                           FROM inspections GROUP BY area""").fetchall()
    conn.close()
    board = []
    for r in rows:
        total = r["total"] or 1
        score = int(round(100 - (r["critical"] or 0) * 15 - (total - (r["repaired"] or 0)) * 5))
        score = max(0, min(100, score))
        board.append({"area": r["area"], "score": score, "total": r["total"],
                      "repaired": r["repaired"] or 0, "critical": r["critical"] or 0,
                      "avg_score": round(r["avg_score"] or 0)})
    board.sort(key=lambda x: -x["score"])
    for i, b in enumerate(board):
        b["rank"] = i + 1
    top5 = board[:5]
    return render_template("leaderboard_public.html", top5=top5, all_wards=board,
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))

@app.get("/public/embed")
def public_embed():
    conn = database.get_db()
    rows = [dict(r) for r in conn.execute(
        "SELECT id, area, damage_type, severity, status, score, latitude, longitude FROM inspections "
        "WHERE latitude IS NOT NULL AND longitude IS NOT NULL ORDER BY id DESC LIMIT 200").fetchall()]
    conn.close()
    import json as _j
    raw = database.get_setting("embed_theme", "")
    try:
        theme = _j.loads(raw) if raw else None
    except ValueError:
        theme = None
    return render_template("embed_map.html", rows=rows, json_rows=json.dumps(rows),
                           org=database.get_setting("org_name", "RoadSafe AI"), theme=theme)

@app.get("/api/embed/theme")
@login_required("admin")
def api_embed_theme_get():
    import json as _j
    raw = database.get_setting("embed_theme", "")
    try:
        theme = _j.loads(raw) if raw else {}
    except ValueError:
        theme = {}
    return jsonify({"theme": theme, "preview_url": request.host_url.rstrip("/") + "/public/embed"})

@app.post("/api/embed/theme")
@login_required("admin")
def api_embed_theme_save():
    import json as _j
    d = request.get_json(force=True) or {}
    def _hex(v, fallback):
        v = (v or "").strip()
        return v if (isinstance(v, str) and len(v) in (4, 7) and v.startswith("#")) else fallback
    theme = {
        "header_bg": _hex(d.get("header_bg"), "linear-gradient(135deg,#0e7c5b,#12b886)"),
        "accent": _hex(d.get("accent"), "#0e7c5b"),
        "title_color": _hex(d.get("title_color"), "#ffffff"),
        "sub_color": _hex(d.get("sub_color"), "#d4eee3"),
    }
    database.set_setting("embed_theme", _j.dumps(theme))
    database.add_audit(session["user"]["username"], "EMBED_THEME", "updated")
    return jsonify({"ok": True, "preview_url": request.host_url.rstrip("/") + "/public/embed"})

@app.post("/feedback/<int:iid>")
def public_feedback(iid):
    conn = database.get_db()
    r = conn.execute("SELECT status, area FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return render_template("public_report.html", done=False, feedback_error="Report not found"), 404
    rating = request.form.get("rating")
    note = (request.form.get("note") or "").strip()
    try:
        rating = int(rating)
    except (TypeError, ValueError):
        rating = None
    if rating is None or not 1 <= rating <= 5:
        conn.close()
        return render_template("public_report.html", done=False,
                               feedback_error="Please choose a 1-5 star rating")
    if r["status"] != "Repaired":
        conn.close()
        return render_template("public_report.html", done=False,
                               feedback_error="Feedback is available once the repair is marked complete")
    conn.execute("UPDATE inspections SET feedback_rating=?, feedback_note=? WHERE id=?",
                 (rating, note, iid))
    conn.commit()
    conn.close()
    database.add_audit("public", "FEEDBACK", f"id={iid} rating={rating}")
    database.add_notification(f"Citizen rated repair #{iid}: {rating}/5" + (f" - {note}" if note else ""), "public")
    send_whatsapp(f"⭐ Citizen rated repair #{iid} at {r['area']}: {rating}/5"
                  + (f" ({note})" if note else ""))
    return render_template("public_report.html", done=False, feedback_ok=True, iid=iid)

# ---------------- new ops features ----------------

@app.get("/api/sla/breaches")
@login_required()
def api_sla_breaches():
    conn = database.get_db()
    rows = _sla_breaches(conn)
    conn.close()
    return jsonify({"breaches": rows})

@app.get("/api/my-work")
@login_required()
def api_my_work():
    me = session["user"]
    if me["role"] not in ("admin", "engineer"):
        return jsonify({"error": "forbidden"}), 403
    conn = database.get_db()
    assigned_to = me["name"] if me["role"] == "engineer" else None
    if assigned_to:
        rows = conn.execute("""SELECT id, area, damage_type, severity, score, status, date, assigned_to, notes
                               FROM inspections WHERE assigned_to=?
                               AND status NOT IN ('Repaired','Closed') ORDER BY date DESC""",
                            (assigned_to,)).fetchall()
    else:
        rows = conn.execute("""SELECT id, area, damage_type, severity, score, status, date, assigned_to, notes
                               FROM inspections WHERE status NOT IN ('Repaired','Closed') ORDER BY date DESC""").fetchall()
    conn.close()
    return jsonify({"rows": [dict(r) for r in rows], "me": me})

@app.get("/api/charts")
@login_required()
def api_charts():
    conn = database.get_db()
    months = conn.execute("""SELECT substr(date,1,7) m, COUNT(*) c FROM inspections
                             WHERE date >= date('now','-11 months','start of month')
                             GROUP BY m ORDER BY m""").fetchall()
    sev = conn.execute("SELECT severity, COUNT(*) c FROM inspections GROUP BY severity").fetchall()
    cost = conn.execute("""SELECT area, COALESCE(SUM(repair_cost),0) c, COUNT(*) n FROM inspections
                           WHERE status='Repaired' AND repair_cost IS NOT NULL
                           GROUP BY area ORDER BY c DESC LIMIT 8""").fetchall()
    status = conn.execute("SELECT status, COUNT(*) c FROM inspections GROUP BY status").fetchall()
    conn.close()
    return jsonify({
        "monthly": [{"m": r["m"], "c": r["c"]} for r in months],
        "severity": [{"severity": r["severity"], "c": r["c"]} for r in sev],
        "cost": [{"area": r["area"], "c": r["c"], "n": r["n"]} for r in cost],
        "status": [{"status": r["status"], "c": r["c"]} for r in status],
    })

@app.get("/api/export/json")
@login_required("admin")
def api_export_json():
    conn = database.get_db()
    inspections = [dict(r) for r in conn.execute("SELECT * FROM inspections").fetchall()]
    alerts = [dict(r) for r in conn.execute("SELECT * FROM alerts").fetchall()]
    audit = [dict(r) for r in conn.execute("SELECT * FROM audit_log ORDER BY id DESC LIMIT 500").fetchall()]
    users = [dict(r) for r in conn.execute(
        "SELECT id, username, name, role, area, email, active FROM users").fetchall()]
    conn.close()
    for r in inspections:
        for k in ("image_before", "image_after"):
            if r.get(k):
                r[k] = len(r[k])
    payload = {"org": database.get_setting("org_name", ""), "exported_at": now_str(),
               "inspections": inspections, "alerts": alerts, "audit": audit, "users": users}
    data = json.dumps(payload, default=str, indent=2).encode("utf-8")
    database.add_audit(session["user"]["username"], "EXPORT_JSON", "full data export")
    return send_file(io.BytesIO(data), mimetype="application/json",
                     as_attachment=True, download_name="roadsafe_export.json")

@app.post("/api/inspections/<int:iid>/evidence")
@login_required()
def api_upload_evidence(iid):
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    conn = database.get_db()
    r = conn.execute("SELECT image_after, status FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    f = request.files.get("photo")
    if not f or not f.filename:
        conn.close()
        return jsonify({"error": "photo required"}), 400
    data = f.read()
    if not data or len(data) > 6 * 1024 * 1024:
        conn.close()
        return jsonify({"error": "photo too large"}), 400
    conn.execute("UPDATE inspections SET image_after=? WHERE id=?", (data, iid))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "EVIDENCE_UPLOAD", f"inspection {iid}")
    database.add_notification(f"Repair evidence photo added to inspection #{iid}", "info")
    return jsonify({"ok": True})

# ---------------- Batch-2: gallery, IP cam, video replay, budget, districts ----------------

@app.get("/api/gallery")
@login_required()
def api_gallery():
    sev = request.args.get("severity", "")
    area = (request.args.get("area", "") or "").strip()
    query = "SELECT id, area, damage_type, severity, score, date, image_before FROM inspections"
    conds, params = [], []
    if sev in ("Safe", "Moderate", "Severe", "Critical"):
        conds.append("severity=?")
        params.append(sev)
    if area:
        conds.append("area=?")
        params.append(area)
    if conds:
        query += " WHERE " + " AND ".join(conds)
    query += " ORDER BY date DESC LIMIT 150"
    conn = database.get_db()
    rows = conn.execute(query, params).fetchall()
    conn.close()
    items = []
    for r in rows:
        try:
            thumb = detection.thumbnail_b64(r["image_before"] or b"") if r["image_before"] else None
        except Exception:
            thumb = None
        if not thumb:
            continue
        items.append({"id": r["id"], "area": r["area"], "damage_type": r["damage_type"],
                      "severity": r["severity"], "score": round(r["score"] or 0, 1),
                      "date": r["date"][:10], "thumb": thumb})
    return jsonify({"items": items, "total": len(items)})

@app.post("/api/gallery/update/<int:iid>")
@login_required()
def api_gallery_update(iid):
    """Replace the AI 'before' photo of an inspection from the gallery."""
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    conn = database.get_db()
    r = conn.execute("SELECT id, area FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    f = request.files.get("photo")
    if not f or not f.filename:
        conn.close()
        return jsonify({"error": "photo required"}), 400
    data = f.read()
    if not data or len(data) > 6 * 1024 * 1024:
        conn.close()
        return jsonify({"error": "photo too large"}), 400
    conn.execute("UPDATE inspections SET image_before=? WHERE id=?", (data, iid))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "GALLERY_UPDATE", f"photo replaced for inspection {iid} ({r['area']})")
    database.add_notification(f"Photo updated for inspection #{iid}", "info")
    return jsonify({"ok": True})

@app.post("/api/inspections/<int:iid>/evidence/video")
@login_required()
def api_upload_evidence_video(iid):
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    conn = database.get_db()
    r = conn.execute("SELECT id FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return jsonify({"error": "not found"}), 404
    f = request.files.get("video")
    if not f or not f.filename:
        conn.close()
        return jsonify({"error": "video required"}), 400
    data = f.read()
    if not data or len(data) > 40 * 1024 * 1024:
        conn.close()
        return jsonify({"error": "video too large (max 40MB)"}), 400
    ev_dir = os.path.join(BASE_DIR, "evidence")
    os.makedirs(ev_dir, exist_ok=True)
    ext = os.path.splitext(f.filename)[1].lower() or ".mp4"
    if ext not in (".mp4", ".webm", ".mov", ".avi", ".mkv"):
        ext = ".mp4"
    fname = f"ev_{iid}_{int(time.time())}{ext}"
    with open(os.path.join(ev_dir, fname), "wb") as vf:
        vf.write(data)
    conn.execute("UPDATE inspections SET evidence_file=? WHERE id=?", (fname, iid))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "VIDEO_EVIDENCE", f"inspection {iid} -> {fname}")
    database.add_notification(f"Video evidence added to inspection #{iid}", "info")
    return jsonify({"ok": True, "file": fname})

@app.get("/api/evidence/file/<path:fname>")
@login_required()
def api_evidence_file(fname):
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    p = os.path.join(BASE_DIR, "evidence", os.path.basename(fname))
    if not os.path.isfile(p):
        return jsonify({"error": "not found"}), 404
    return send_file(p)

# ---- IP / RTSP camera support ----
_IPCAM_FRAME = None          # latest grabbed JPEG
_IPCAM_LOCK = threading.Lock()
_IPCAM_LAST = 0.0

@app.get("/api/settings/ipcam")
@login_required()
def api_get_ipcam():
    return jsonify({
        "url": database.get_setting("ip_cam_url", ""),
        "active": database.get_setting("ip_cam_active", "") == "1",
        "name": database.get_setting("ip_cam_name", "IP Camera"),
    })

@app.post("/api/ipcam/connect")
@login_required()
def api_ipcam_connect():
    d = request.get_json(force=True)
    url = (d.get("url") or "").strip()
    if not url:
        return jsonify({"error": "Camera URL required"}), 400
    database.set_setting("ip_cam_url", url)
    database.set_setting("ip_cam_active", "1")
    database.set_setting("ip_cam_name", "Live Camera")
    database.add_audit(session["user"]["username"], "IPCAM_SETTINGS", "connected via IP box")
    return jsonify({"ok": True, "url": url})

@app.post("/api/settings/ipcam")
@login_required("admin")
def api_save_ipcam():
    d = request.get_json(force=True)
    url = (d.get("url") or "").strip()
    active = "1" if d.get("active") else ""
    database.set_setting("ip_cam_url", url)
    database.set_setting("ip_cam_active", active)
    database.set_setting("ip_cam_name", (d.get("name") or "IP Camera").strip()[:60])
    database.add_audit(session["user"]["username"], "IPCAM_SETTINGS",
                       "enabled" if active else "disabled")
    return jsonify({"ok": True})

def _ipcam_grab():
    """Grab one frame from the configured RTSP/HTTP cam into _IPCAM_FRAME."""
    global _IPCAM_FRAME, _IPCAM_LAST
    url = database.get_setting("ip_cam_url", "")
    if not url:
        return
    import cv2
    cap = cv2.VideoCapture(url)
    try:
        cap.set(cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 3000)
        cap.set(cv2.CAP_PROP_READ_TIMEOUT_MSEC, 3000)
        ok, frame = cap.read()
    except Exception:
        ok = False
    finally:
        cap.release()
    if not ok:
        return
    ok2, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 65])
    if ok2:
        with _IPCAM_LOCK:
            _IPCAM_FRAME = buf.tobytes()
            _IPCAM_LAST = time.time()

def _ipcam_loop():
    while True:
        try:
            if database.get_setting("ip_cam_active", "") == "1":
                _ipcam_grab()
        except Exception:
            pass
        time.sleep(2)
threading.Thread(target=_ipcam_loop, daemon=True).start()

@app.get("/api/ipcam/frame")
@login_required()
def api_ipcam_frame():
    with _IPCAM_LOCK:
        frame = _IPCAM_FRAME
    if not frame:
        return jsonify({"error": "no frame yet - is the camera configured and active?"}), 503
    return Response(frame, mimetype="image/jpeg")

@app.get("/api/ipcam/mjpeg")
@login_required()
def api_ipcam_mjpeg():
    def gen():
        while True:
            with _IPCAM_LOCK:
                frame = _IPCAM_FRAME
            if frame:
                yield b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + frame + b"\r\n"
            time.sleep(2)
    return Response(gen(), mimetype="multipart/x-mixed-replace; boundary=frame")

# ---- repair cost projection ----
@app.get("/api/budget")
@login_required()
def api_budget():
    conn = database.get_db()
    rows = conn.execute("SELECT area, repair_cost, status, date FROM inspections WHERE repair_cost IS NOT NULL").fetchall()
    open_rows = conn.execute("SELECT COUNT(*) n FROM inspections WHERE status IN ('Open','In Progress')").fetchone()["n"]
    conn.close()
    by_month = {}
    for r in rows:
        m = r["date"][:7]
        by_month.setdefault(m, [0.0, 0])
        by_month[m][0] += float(r["repair_cost"] or 0)
        by_month[m][1] += 1
    months = sorted(by_month)
    series = [{"month": m, "cost": round(by_month[m][0]), "count": by_month[m][1]} for m in months[-8:]]
    recent = [by_month[m][0] for m in months[-6:]]
    avg_monthly = sum(recent) / len(recent) if recent else 0
    projected = avg_monthly * 1.0
    if len(recent) >= 3 and recent[-1] > recent[0]:
        slope = (recent[-1] - recent[0]) / len(recent)
        projected = avg_monthly + slope * 2
    recent_cost = sum(by_month[mm][0] for mm in months[-6:])
    recent_count = sum(by_month[mm][1] for mm in months[-6:])
    avg_repair_cost = recent_cost / max(1, recent_count)
    return jsonify({
        "series": series,
        "avg_monthly": round(avg_monthly),
        "projected_next": round(max(projected, 0)),
        "open_jobs": open_rows,
        "backlog_cost": round(open_rows * avg_repair_cost),
        "avg_repair_cost": round(avg_repair_cost),
        "repaired_count": recent_count,
    })

# ---- agency SLA + district oversight ----
@app.get("/api/sla/agencies")
@login_required()
def api_sla_agencies():
    conn = database.get_db()
    maint = conn.execute("SELECT area, agency, status, last_update, next_date FROM maintenance WHERE agency IS NOT NULL").fetchall()
    rows = conn.execute(
        "SELECT area, date, repaired_date FROM inspections WHERE status='Repaired' AND repaired_date IS NOT NULL").fetchall()
    open_rows = conn.execute(
        """SELECT area, id, date, severity, status FROM inspections
           WHERE status IN ('Open','Assigned','In Progress')""").fetchall()
    today = dt.date.today().isoformat()
    ag = {}
    for m in maint:
        flag = m["status"] != "Completed" and (m["next_date"] or "") < today
        ag.setdefault(m["area"], {"agency": m["agency"], "maint_status": m["status"],
                                  "done": 0, "days": [], "open": 0, "critical_open": 0,
                                  "overdue_maint": flag})
        for r in rows:
            if r["area"] != m["area"]:
                continue
            try:
                d0 = dt.date.fromisoformat(r["date"][:10])
                d1 = dt.date.fromisoformat(r["repaired_date"][:10])
                ag[m["area"]]["days"].append(max(0, (d1 - d0).days))
            except ValueError:
                continue
        for r in open_rows:
            if r["area"] == m["area"]:
                ag[m["area"]]["open"] += 1
                if r["severity"] == "Critical":
                    ag[m["area"]]["critical_open"] += 1
    out = []
    for area, a in ag.items():
        dl = a["days"]
        a["repaired"] = len(dl)
        a["avg_days"] = round(sum(dl) / len(dl), 1) if dl else None
        a["within30"] = round(sum(1 for d in dl if d <= 30) / len(dl) * 100, 1) if dl else None
        a["area"] = area
        out.append(a)
    out.sort(key=lambda x: (-(x["critical_open"] or 0), -(x["open"] or 0)))
    conn.close()
    return jsonify({"rows": out, "generated": now_str()})

@app.get("/api/districts")
@login_required()
def api_districts():
    conn = database.get_db()
    rows = conn.execute(
        "SELECT area, severity, status, score, repair_cost, date FROM inspections").fetchall()
    conn.close()
    dmap = {d["name"]: d for d in TN_DISTRICTS}
    stats = {}
    for r in rows:
        area = r["area"]
        dist = area if area in dmap else "Coimbatore"
        s = stats.setdefault(dist, {"total": 0, "open": 0, "critical": 0, "severe": 0,
                                    "scores": [], "repaired": 0, "cost": 0.0})
        s["total"] += 1
        if r["status"] in ("Open", "Assigned", "In Progress"):
            s["open"] += 1
            if r["severity"] == "Critical":
                s["critical"] += 1
            elif r["severity"] == "Severe":
                s["severe"] += 1
        if r["status"] == "Repaired":
            s["repaired"] += 1
        if r["repair_cost"]:
            s["cost"] += float(r["repair_cost"])
        if r["score"]:
            s["scores"].append(r["score"])
    out = []
    for name, s in stats.items():
        loc = dmap.get(name)
        out.append({"name": name, "lat": loc["lat"] if loc else 11.0168, "lon": loc["lon"] if loc else 76.9558,
                    "total": s["total"], "open": s["open"], "critical": s["critical"],
                    "severe": s["severe"], "repaired": s["repaired"],
                    "avg_score": round(sum(s["scores"]) / len(s["scores"]), 1) if s["scores"] else 0,
                    "cost": round(s["cost"]),
                    "repair_rate": round(s["repaired"] / s["total"] * 100, 1) if s["total"] else 0,
                    "at_risk": s["critical"] + s["severe"]})
    out.sort(key=lambda x: -x["at_risk"])
    return jsonify({"rows": out, "generated": now_str()})

# ---- track by citizen phone number ----
@app.get("/api/track/phone")
@login_required()
def api_track_phone():
    phone = "".join(ch for ch in (request.args.get("phone") or "") if ch.isdigit())
    if len(phone) < 10:
        return jsonify({"error": "Enter a valid 10-digit mobile number"}), 400
    conn = database.get_db()
    rows = conn.execute(
        """SELECT id, area, damage_type, severity, status, score, date, notes, reporter_phone
           FROM inspections WHERE reporter_phone IS NOT NULL
           AND replace(replace(replace(reporter_phone,' ',''),'-',''),'+91','') LIKE ?""",
        ("%" + phone[-10:] + "%",)).fetchall()
    conn.close()
    items = []
    for r in rows:
        items.append({"id": r["id"], "area": r["area"], "damage_type": r["damage_type"],
                      "severity": r["severity"], "status": r["status"],
                      "score": round(r["score"] or 0, 1) if r["score"] else None,
                      "date": r["date"][:10], "notes": r["notes"]})
    return jsonify({"items": items, "found": len(items)})

# ---- demo data control ----
@app.post("/api/demo/seed")
@login_required("admin")
def api_demo_seed():
    import numpy as np
    import cv2 as _cv2
    n = min(int(request.get_json(force=True).get("count") or 25), 60)
    areas = [a["name"] for a in all_locations() if a["type"] == "District"]
    conn = database.get_db()
    made = 0
    for i in range(n):
        area = random.choice(areas)
        lat = next((l["lat"] for l in all_locations() if l["name"] == area), 11.0)
        lon = next((l["lon"] for l in all_locations() if l["name"] == area), 76.9)
        severity = random.choices(["Safe", "Moderate", "Severe", "Critical"], weights=[20, 40, 28, 12])[0]
        dtype = random.choices(["crack", "pothole", "alligator", "none"], weights=[35, 45, 15, 5])[0]
        img = synthetic_drone_frame(area + str(i))
        status = random.choices(["Open", "In Progress", "Repaired"], weights=[55, 25, 20])[0]
        d = (dt.date.today() - dt.timedelta(days=random.randint(0, 45))).isoformat() + " " + random.choice(["06:12", "11:47", "16:03", "19:25"])
        cost = random.randint(900, 4200) if status == "Repaired" else None
        conn.execute(
            """INSERT INTO inspections (user_id, date, area, latitude, longitude, damage_type, severity,
               confidence, score, status, weather, notes, image_before, source, repair_cost,
               repaired_date, assigned_to)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (1, d, area, round(lat + random.uniform(-0.05, 0.05), 5), round(lon + random.uniform(-0.05, 0.05), 5),
             dtype, severity, round(random.uniform(0.6, 0.98), 2),
             round(random.uniform(20, 95), 1), status, random.choice(["Rainy", "Clear", "Humid"]),
             random.choice(["Auto-detected", "Citizen reported", "Routine survey", "Drone sweep"]),
             img, "seeded", cost,
             d[:10] if status == "Repaired" else None,
             random.choice([None, "N. Kumar (crew A)", "S. Rajesh (crew B)", "M. Priya (crew C)"])))
        made += 1
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "DEMO_SEED", f"{made} rows generated")
    return jsonify({"ok": True, "created": made})

@app.post("/api/demo/wipe")
@login_required("admin")
def api_demo_wipe():
    d = request.get_json(force=True) or {}
    if d.get("confirm") != "WIPE":
        return jsonify({"error": "confirm with \"WIPE\""}), 400
    conn = database.get_db()
    n = conn.execute("DELETE FROM inspections").rowcount
    conn.execute("DELETE FROM maintenance")
    conn.execute("DELETE FROM alerts")
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "DEMO_WIPE", f"removed {n} inspections")
    database.add_notification("All demo data cleared", "info")
    return jsonify({"ok": True, "deleted": n})

# ---- backup by email ----
@app.post("/api/backup/email")
@login_required("admin")
def api_backup_email():
    to = database.get_setting("alert_email", "")
    if "@" not in to:
        return jsonify({"error": "Set an alert email in Settings > Alerts first"}), 400
    import glob as _glob
    snaps = sorted(_glob.glob(os.path.join(database.BACKUP_DIR, "roadsafe_*.sqlite3")))
    if not snaps:
        database.auto_backup(force=True)
        snaps = sorted(_glob.glob(os.path.join(database.BACKUP_DIR, "roadsafe_*.sqlite3")))
    if not snaps:
        return jsonify({"error": "no backup file available"}), 500
    latest = snaps[-1]
    fname = os.path.basename(latest)
    with open(latest, "rb") as bf:
        data = bf.read()
    ok = send_email(to, f"RoadSafe AI - database backup {fname}",
                    f"Latest database snapshot attached ({len(data) // 1024} KB). "
                    "Keep this file safe - it can be restored from Admin > Backups.",
                    attachments=[(fname, data, "application/octet-stream")])
    if not ok:
        return jsonify({"error": "email not sent - check SMTP settings"}), 502
    database.add_audit(session["user"]["username"], "BACKUP_EMAIL", f"sent {fname} to {to}")
    return jsonify({"ok": True, "file": fname, "to": to})

@app.post("/api/demo/animate")
@login_required("admin")
def api_demo_animate():
    """Return synthetic inspection frames for animated map playback."""
    d = request.get_json(force=True) or {}
    frame = int(d.get("frame") or 0)
    step = int(d.get("step") or 5)
    areas = [a for a in all_locations() if a["type"] == "District"]
    frames = []
    for i in range(step):
        idx = (frame + i) % len(areas)
        a = areas[idx]
        damage_type = random.choice(["crack", "pothole", "alligator"])
        severity = random.choice(["Low", "Medium", "High", "Critical"])
        score = {"Low": random.randint(5, 35), "Medium": random.randint(36, 60),
                 "High": random.randint(61, 80), "Critical": random.randint(81, 95)}[severity]
        frames.append({"area": a["name"], "lat": a["lat"], "lon": a["lon"],
                       "damage_type": damage_type, "severity": severity, "score": score})
    return jsonify({"frames": frames, "next_frame": frame + step})

# ---------------- batch-3: WhatsApp webhook, safest route, zones, ledger, schedules, disputes, enhance, map pdf ----------------

@app.get("/api/wa/status")
def api_wa_status():
    return jsonify({
        "enabled": database.get_setting("wa_inbound", "") == "1",
        "webhook_url": request.host_url.rstrip("/") + "/wa/inbound",
        "help": "Point your WhatsApp gateway (Twilio-style: From, Body, MediaUrl0) at the webhook URL. "
                "Auto-replies with a ticket link after AI analysis.",
    })

@app.post("/wa/inbound")
def api_wa_inbound():
    if database.get_setting("wa_inbound", "") != "1":
        return jsonify({"error": "inbound disabled"}), 403
    f = request.form
    sender = (f.get("From") or f.get("from") or "").replace("whatsapp:", "")
    media_url = f.get("MediaUrl0") or f.get("MediaUrl") or ""
    body = f.get("Body") or f.get("body") or ""
    if not media_url:
        base = request.host_url.rstrip("/")
        return Response(f'<Response><Message>Send a photo of the damaged road. Reply like: "RS Puram pothole"</Message></Response>',
                        mimetype="application/xml") if request.content_type and "xml" in request.content_type \
            else jsonify({"reply": "Send a road photo to file a damage report."})
    try:
        req = urllib.request.Request(media_url, headers={"User-Agent": "RoadSafe-AI/1.0"})
        img = urllib.request.urlopen(req, timeout=20).read()
    except Exception:
        return jsonify({"reply": "Could not download the image from the gateway."})
    if len(img) > 8 * 1024 * 1024:
        return jsonify({"reply": "Image too large (max 8MB)."})
    area = "Gandhipuram"
    for l in all_locations():
        if l["name"].lower() in body.lower():
            area = l["name"]
            break
    try:
        iid, res = _save_detection(None, img, area, None, None,
                                   f"Reported via WhatsApp by {sender or 'citizen'}", "Unknown", "public")
    except ValueError as e:
        return jsonify({"reply": f"Could not analyze the photo: {e}"})
    if iid is None:
        return jsonify({"reply": "Photo could not be analyzed - try a clearer daytime shot."})
    link = f"{request.host_url.rstrip('/')}/inspection/{iid}"
    database.add_audit("whatsapp", "WA_INBOUND", f"#{iid} from {sender or '?'}")
    if sender:
        send_whatsapp(f"✅ Your report is filed - #{iid} ({res['damage_type']}, {res['severity']}) at {area}. Track: {link}",
                      to=sender.replace("+", ""))
    return jsonify({"ok": True, "iid": iid, "reply": f"Filed #{iid} - {link}"})

@app.post("/api/settings/wa_inbound")
@login_required("admin")
def api_save_wa_inbound():
    d = request.get_json(force=True)
    database.set_setting("wa_inbound", "1" if d.get("enabled") else "")
    database.add_audit(session["user"]["username"], "WA_INBOUND",
                       "enabled" if d.get("enabled") else "disabled")
    return jsonify({"ok": True})

# ---- safest route planner ----
@app.get("/api/safest_route")
def api_safest_route():
    try:
        fx, fy = float(request.args.get("from_lat")), float(request.args.get("from_lon"))
        tx, ty = float(request.args.get("to_lat")), float(request.args.get("to_lon"))
    except (TypeError, ValueError):
        return jsonify({"error": "from_lat/from_lon/to_lat/to_lon required"}), 400
    conn = database.get_db()
    rows = conn.execute("SELECT area, score FROM inspections WHERE score IS NOT NULL").fetchall()
    conn.close()
    agg = {}
    for r in rows:
        agg.setdefault(r["area"], []).append(r["score"])
    locs = {l["name"]: (l["lat"], l["lon"]) for l in all_locations()}
    nodes = {}
    for name, (la, lo) in locs.items():
        s = agg.get(name, [])
        avg = sum(s) / len(s) if s else 25.0
        nodes[name] = {"name": name, "lat": la, "lon": lo, "score": avg}
    def hav(a, b):
        import math as _m
        R = 6371.0
        p1, p2 = _m.radians(a[0]), _m.radians(b[0])
        dp, dl = _m.radians(b[0] - a[0]), _m.radians(b[1] - a[1])
        h = _m.sin(dp / 2) ** 2 + _m.cos(p1) * _m.cos(p2) * _m.sin(dl / 2) ** 2
        return 2 * R * _m.asin(_m.sqrt(h))
    ranked = sorted(nodes.values(), key=lambda n: n["score"])[:14]
    direct = hav((fx, fy), (tx, ty))
    # score every location; accept it only if it does not force a big detour
    cap = max(direct * 3.0, 15.0)
    cands = []
    for name, n in nodes.items():
        d_f = hav((fx, fy), (n["lat"], n["lon"]))
        d_t = hav((n["lat"], n["lon"]), (tx, ty))
        if d_f + d_t > cap:
            continue
        cands.append({"name": name, "lat": n["lat"], "lon": n["lon"],
                      "score": round(n["score"], 1), "km_from": round(d_f, 1), "km_to": round(d_t, 1)})
    cands.sort(key=lambda n: (n["km_from"] + n["km_to"]) * (0.5 + n["score"] / 100.0))
    route = cands[:5]
    route.sort(key=lambda n: n["km_from"])
    via = sum(hav((route[i]["lat"], route[i]["lon"]), (route[i + 1]["lat"], route[i + 1]["lon"])) for i in range(len(route) - 1))
    total = hav((fx, fy), (route[0]["lat"], route[0]["lon"])) + via + hav((route[-1]["lat"], route[-1]["lon"]), (tx, ty)) if route else direct
    worst = max((n["score"] for n in route), default=25)
    return jsonify({"waypoints": route, "direct_km": round(direct, 1), "route_km": round(total, 1),
                    "worst_score": worst, "verdict": "SAFE" if worst < 50 else "CAUTION" if worst < 75 else "AVOID"})

# ---- GIS zones ----
@app.get("/api/zones")
@login_required()
def api_zones():
    conn = database.get_db()
    rows = [dict(r) for r in conn.execute("SELECT * FROM zones ORDER BY id DESC").fetchall()]
    conn.close()
    return jsonify({"rows": rows})

@app.post("/api/zones")
@login_required("admin")
def api_zone_create():
    d = request.get_json(force=True)
    name = (d.get("name") or "").strip()
    coords = d.get("coords")
    if not name or not coords or not isinstance(coords, list) or len(coords) < 3:
        return jsonify({"error": "name + polygon (3+ points) required"}), 400
    conn = database.get_db()
    cur = conn.execute(
        "INSERT INTO zones (name, coords, crew, area, color, created) VALUES (?,?,?,?,?,?)",
        (name, json.dumps(coords), d.get("crew") or "", d.get("area") or "", d.get("color") or "#0e7c5b", now_str()))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "ZONE_CREATE", name)
    return jsonify({"ok": True, "id": cur.lastrowid})

@app.delete("/api/zones/<int:zid>")
@login_required("admin")
def api_zone_delete(zid):
    conn = database.get_db()
    conn.execute("DELETE FROM zones WHERE id=?", (zid,))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "ZONE_DELETE", f"zone {zid}")
    return jsonify({"ok": True})

@app.patch("/api/zones/<int:zid>")
@login_required("admin")
def api_zone_update(zid):
    d = request.get_json(force=True)
    conn = database.get_db()
    if "crew" in d:
        conn.execute("UPDATE zones SET crew=? WHERE id=?", (d["crew"], zid))
    if "color" in d:
        conn.execute("UPDATE zones SET color=? WHERE id=?", (d["color"], zid))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "ZONE_UPDATE", f"zone {zid}")
    return jsonify({"ok": True})

# ---- blockchain audit ledger ----
@app.get("/api/ledger")
@login_required()
def api_ledger():
    return jsonify(database.ledger_verify())

@app.get("/ledger")
def ledger_page():
    data = database.ledger_verify()
    return render_template("ledger.html", data=data,
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"))

# ---- road re-inspection scheduler ----
def _schedule_loop():
    while True:
        try:
            today = dt.date.today().isoformat()
            conn = database.get_db()
            due = conn.execute("SELECT * FROM schedules WHERE active=1 AND next_due<=?", (today,)).fetchall()
            for s in due:
                database.add_notification(f"Re-inspection due today: {s['area']} (every {s['interval_days']} days)", "info")
                from datetime import timedelta as _td
                nxt = (dt.date.fromisoformat(today) + _td(days=s["interval_days"])).isoformat()
                conn.execute("UPDATE schedules SET next_due=? WHERE id=?", (nxt, s["id"]))
                conn.execute("INSERT INTO alerts (message,severity,area,date) VALUES (?,?,?,?)",
                             (f"Re-inspection scheduled today for {s['area']}", "info", s["area"], now_str()))
            conn.commit()
            conn.close()
        except Exception:
            pass
        time.sleep(6 * 3600)
threading.Thread(target=_schedule_loop, daemon=True).start()

@app.get("/api/schedules")
@login_required()
def api_schedules():
    conn = database.get_db()
    rows = [dict(r) for r in conn.execute("SELECT * FROM schedules ORDER BY next_due").fetchall()]
    conn.close()
    return jsonify({"rows": rows})

@app.post("/api/schedules")
@login_required("admin")
def api_schedule_create():
    d = request.get_json(force=True)
    area = (d.get("area") or "").strip()
    try:
        interval = int(d.get("interval_days") or 0)
    except (TypeError, ValueError):
        interval = 0
    if not area or interval < 1 or interval > 365:
        return jsonify({"error": "area + interval_days (1-365) required"}), 400
    conn = database.get_db()
    cur = conn.execute(
        "INSERT INTO schedules (area, interval_days, next_due, active, created) VALUES (?,?,?,1,?)",
        (area, interval, dt.date.today().isoformat(), now_str()))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "SCHEDULE_CREATE", f"{area} every {interval}d")
    return jsonify({"ok": True, "id": cur.lastrowid})

@app.delete("/api/schedules/<int:sid>")
@login_required("admin")
def api_schedule_delete(sid):
    conn = database.get_db()
    conn.execute("DELETE FROM schedules WHERE id=?", (sid,))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "SCHEDULE_DELETE", f"schedule {sid}")
    return jsonify({"ok": True})

# ---- night-vision enhance ----
@app.post("/api/enhance")
@login_required()
def api_enhance():
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    f = request.files.get("image")
    if not f:
        return jsonify({"error": "image required"}), 400
    data = f.read()
    import cv2
    arr = detection.np.frombuffer(data, detection.np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return jsonify({"error": "not a valid image"}), 400
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)
    img = cv2.cvtColor(enhanced, cv2.COLOR_GRAY2BGR)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])
    if not ok:
        return jsonify({"error": "encode failed"}), 500
    return Response(buf.tobytes(), mimetype="image/jpeg")

# ---- disputes ----
@app.post("/api/disputes")
def api_dispute_create():
    d = request.get_json(force=True) or {}
    try:
        iid = int(d.get("inspection_id") or 0)
    except (TypeError, ValueError):
        iid = 0
    reason = (d.get("reason") or "").strip()
    phone = (d.get("phone") or "").strip()
    if not iid or len(reason) < 10:
        return jsonify({"error": "inspection_id + reason (10+ chars) required"}), 400
    if _rate_limited(request.remote_addr, limit=3, window=600):
        return jsonify({"error": "too many disputes - try later"}), 429
    conn = database.get_db()
    if not conn.execute("SELECT id FROM inspections WHERE id=?", (iid,)).fetchone():
        conn.close()
        return jsonify({"error": "inspection not found"}), 404
    conn.execute("INSERT INTO disputes (inspection_id, phone, reason, status, ts) VALUES (?,?,?,?,?)",
                 (iid, phone, reason, "open", now_str()))
    conn.commit()
    conn.close()
    _LOGIN_FAILS.setdefault(request.remote_addr, []).append(time.time())
    database.add_notification(f"Dispute filed against report #{iid}", "info")
    return jsonify({"ok": True})

@app.get("/api/disputes")
@login_required()
def api_disputes_list():
    if session["user"]["role"] == "public":
        return jsonify({"rows": []})
    conn = database.get_db()
    rows = [dict(r) for r in conn.execute(
        "SELECT d.*, i.area, i.severity FROM disputes d LEFT JOIN inspections i ON i.id=d.inspection_id "
        "ORDER BY (d.status='open') DESC, d.id DESC LIMIT 100").fetchall()]
    conn.close()
    return jsonify({"rows": rows})

@app.post("/api/disputes/<int:did>/resolve")
@login_required()
def api_dispute_resolve(did):
    if session["user"]["role"] == "public":
        return jsonify({"error": "forbidden"}), 403
    d = request.get_json(force=True) or {}
    status = d.get("status")
    if status not in ("resolved", "rejected"):
        return jsonify({"error": "status must be resolved|rejected"}), 400
    conn = database.get_db()
    conn.execute("UPDATE disputes SET status=?, resolved_by=?, note=? WHERE id=?",
                 (status, session["user"]["username"], (d.get("note") or "")[:500], did))
    conn.commit()
    conn.close()
    database.add_audit(session["user"]["username"], "DISPUTE_RESOLVE", f"dispute {did} -> {status}")
    return jsonify({"ok": True})

# ---- map to PDF ----
@app.get("/api/map_pdf")
@login_required()
def api_map_pdf():
    import math as _m
    try:
        lat = float(request.args.get("lat"))
        lon = float(request.args.get("lon"))
        zoom = int(request.args.get("zoom") or 13)
    except (TypeError, ValueError):
        return jsonify({"error": "lat/lon required"}), 400
    zoom = max(8, min(17, zoom))
    area_f = request.args.get("area", "")
    conn = database.get_db()
    rows = conn.execute(
        "SELECT id, area, latitude, longitude, severity, score, status FROM inspections "
        "WHERE latitude IS NOT NULL AND longitude IS NOT NULL").fetchall()
    conn.close()
    pts = []
    for r in rows:
        if r["latitude"] and r["longitude"]:
            d = _m.hypot(r["latitude"] - lat, r["longitude"] - lon)
            if d < 0.4:
                pts.append(dict(r))
    try:
        data = reports.make_map_pdf(pts, lat, lon, zoom, area_f)
        database.add_audit(session["user"]["username"], "MAP_PDF", f"{len(pts)} markers, zoom {zoom}")
        return send_file(io.BytesIO(data), mimetype="application/pdf", as_attachment=True,
                         download_name="roadsafe_map.pdf")
    except Exception:
        return jsonify({"error": "map generation failed"}), 500

# ---------------- 2FA / OTP settings ----------------

@app.post("/api/settings/otp")
@login_required("admin")
def api_save_otp():
    d = request.get_json(force=True)
    database.set_setting("otp_enabled", "1" if d.get("otp_enabled") else "")
    database.add_audit(session["user"]["username"], "OTP_SETTINGS",
                       "2FA " + ("enabled" if d.get("otp_enabled") else "disabled"))
    return jsonify({"ok": True})

@app.get("/api/settings/otp")
@login_required("admin")
def api_get_otp():
    return jsonify({"otp_enabled": database.get_setting("otp_enabled", "") == "1"})

@app.post("/api/chat")
def api_chat():
    d = request.get_json(force=True)
    q = d.get("question", "")
    lang = d.get("lang", "en")
    answer = chatbot.ask(q, lang)
    conn = database.get_db()
    conn.execute("INSERT INTO chat_log (user,question,answer,date) VALUES (?,?,?,?)",
                 (session.get("user", {}).get("username", "guest"), q, answer, now_str()))
    conn.commit()
    conn.close()
    return jsonify({"answer": answer})

@app.get("/print/<int:iid>")
def print_report(iid):
    """Clean, print-friendly repair report page."""
    row = _inspection_row(iid)
    if not row:
        return "Inspection not found", 404
    before_b64 = base64.b64encode(row["image_before"]).decode() if row.get("image_before") else None
    after_b64 = base64.b64encode(row["image_after"]).decode() if row.get("image_after") else None
    timeline = database.inspection_timeline(iid)
    verified = database.verification_count(iid)
    return render_template("print_report.html", row=row, before_b64=before_b64, after_b64=after_b64,
                           timeline=timeline, verified=verified, generated=now_str(),
                           org=database.get_setting("org_name", "Coimbatore City Road Safety Mission"),
                           org_footer=database.get_setting("org_footer", "RoadSafe AI - Computer Vision Road Damage Detection"),
                           host_url=request.host_url.rstrip("/"))

@app.post("/api/forgot")
def api_forgot():
    """Self-service password reset: emails a one-time link. Never leaks whether the email exists."""
    d = request.get_json(force=True) or {}
    email = (d.get("email") or "").strip()
    if "@" not in email:
        return jsonify({"error": "Enter a valid email address"}), 400
    user = database.get_user_by_email(email)
    if user and user.get("active", 1) == 1:
        token = database.create_password_reset(user["id"])
        base_url = request.host_url.rstrip("/")
        send_email(email, "RoadSafe AI - Reset your password",
                   f"Hello {user['name']},\n\nReset your RoadSafe AI password here (valid 2 hours):\n"
                   f"{base_url}/reset?token={token}\n\n"
                   f"If you did not request this, ignore this email.\n\n- {database.get_setting('org_name', 'RoadSafe AI')}")
        database.add_audit(user["username"], "PASSWORD_RESET_REQUEST", "email link sent")
    return jsonify({"ok": True})

@app.get("/reset")
def reset_page():
    token = request.args.get("token", "")
    return render_template("reset.html", token=token,
                           org=database.get_setting("org_name", "RoadSafe AI"))

@app.post("/api/reset")
def api_reset():
    d = request.get_json(force=True) or {}
    token = (d.get("token") or "").strip()
    pw = d.get("password") or ""
    if len(pw) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    uid = database.consume_password_reset(token)
    if not uid:
        return jsonify({"error": "Reset link is invalid or expired - request a new one"}), 410
    conn = database.get_db()
    u = conn.execute("SELECT username, name FROM users WHERE id=?", (uid,)).fetchone()
    if not u:
        conn.close()
        return jsonify({"error": "Account not found"}), 404
    conn.execute("UPDATE users SET password_hash=? WHERE id=?",
                 (generate_password_hash(pw), uid))
    conn.commit()
    conn.close()
    database.add_audit(u["username"], "PASSWORD_RESET", "completed via email link")
    return jsonify({"ok": True, "username": u["username"]})

@app.post("/api/login/google")
def api_login_google():
    """Verify a Google ID token and log in (auto-provisions a public account on first sign-in)."""
    d = request.get_json(force=True) or {}
    id_token = (d.get("id_token") or "").strip()
    if not id_token:
        return jsonify({"error": "Missing Google token"}), 400
    try:
        url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + urllib.parse.quote(id_token)
        with urllib.request.urlopen(url, timeout=10) as r:
            info = json.loads(r.read().decode())
    except Exception:
        return jsonify({"error": "Google verification failed - try again"}), 401
    email = (info.get("email") or "").strip()
    client_id = database.get_setting("google_client_id", "")
    if client_id and info.get("aud") != client_id:
        return jsonify({"error": "Token not issued for this app"}), 401
    if not email or not info.get("email_verified"):
        return jsonify({"error": "Google account email not verified"}), 401
    user = database.get_user_by_email(email)
    conn = database.get_db()
    if not user:
        username = email.split("@")[0]
        base = username
        i = 1
        while conn.execute("SELECT 1 FROM users WHERE username=?", (base,)).fetchone():
            i += 1
            base = f"{username}{i}"
        cur = conn.execute("INSERT INTO users (username,password_hash,name,role,email,area) VALUES (?,?,?,?,?,?)",
                           (base, generate_password_hash(secrets.token_hex(12)),
                            info.get("name") or email.split("@")[0], "public", email,
                            database.get_setting("default_area", "Coimbatore")))
        conn.commit()
        user = {"id": cur.lastrowid, "username": base, "name": info.get("name") or base,
                "role": "public", "area": database.get_setting("default_area", "Coimbatore"), "active": 1}
        database.add_audit(user["username"], "GOOGLE_SIGNUP", "auto-provisioned public account")
    else:
        conn.close()
        conn = database.get_db()
    if user.get("active", 1) != 1:
        conn.close()
        return jsonify({"error": "Account disabled - contact administrator"}), 403
    conn.close()
    session.permanent = True
    session["user"] = {"id": user["id"], "username": user["username"], "name": user["name"],
                       "role": user["role"], "area": user.get("area")}
    database.add_audit(user["username"], "GOOGLE_LOGIN", "signed in with Google")
    return jsonify({"user": session["user"]})

# ---------------- Google sign-in settings (admin) ----------------

@app.post("/api/settings/google")
@login_required("admin")
def api_save_google():
    d = request.get_json(force=True)
    database.set_setting("google_client_id", (d.get("client_id") or "").strip())
    database.add_audit(session["user"]["username"], "GOOGLE_SETTINGS",
                       "client id " + ("set" if d.get("client_id") else "cleared"))
    return jsonify({"ok": True})

@app.get("/api/settings/google")
@login_required("admin")
def api_get_google():
    return jsonify({"client_id": database.get_setting("google_client_id", "")})

if __name__ == "__main__":
    print("RoadSafe AI running -> http://127.0.0.1:5000")
    app.run(debug=False, port=5000, host="0.0.0.0")
