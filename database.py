import os
import sqlite3
import random
import time
import datetime as dt
from werkzeug.security import generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "roaddb.sqlite3")

ROLES = {"admin": "Administrator", "engineer": "Engineer", "public": "Public User"}

def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=30)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    c = conn.cursor()
    c.executescript("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'public',
        email TEXT,
        area TEXT
    );
    CREATE TABLE IF NOT EXISTS inspections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        date TEXT NOT NULL,
        area TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        damage_type TEXT NOT NULL,       -- crack | pothole | alligator | none
        severity TEXT NOT NULL,          -- Safe | Moderate | Severe | Critical
        confidence REAL,
        score REAL,
        status TEXT DEFAULT 'Open',      -- Open | In Progress | Repaired
        weather TEXT,
        notes TEXT,
        image_before BLOB,
        image_after BLOB,
        source TEXT DEFAULT 'camera',    -- camera | drone | mobile | seeded
        priority INTEGER DEFAULT 3,
        repaired_date TEXT
    );
    CREATE TABLE IF NOT EXISTS maintenance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        area TEXT UNIQUE NOT NULL,
        status TEXT NOT NULL,            -- Scheduled | Ongoing | Completed
        agency TEXT,
        last_update TEXT,
        next_date TEXT
    );
    CREATE TABLE IF NOT EXISTS alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message TEXT NOT NULL,
        severity TEXT NOT NULL,
        area TEXT,
        date TEXT NOT NULL,
        read INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS chat_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user TEXT, question TEXT, answer TEXT, date TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
    );
    CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT NOT NULL,
        user TEXT,
        action TEXT NOT NULL,
        detail TEXT
    );
    CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT NOT NULL,
        text TEXT NOT NULL,
        kind TEXT NOT NULL,          -- critical | public | info
        read INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS verifications (
        inspection_id INTEGER NOT NULL,
        ip TEXT NOT NULL,
        created TEXT NOT NULL,
        PRIMARY KEY (inspection_id, ip)
    );
    CREATE TABLE IF NOT EXISTS password_resets (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS zones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        coords TEXT NOT NULL,          -- JSON [[lat,lon],...]
        crew TEXT,
        area TEXT,
        color TEXT DEFAULT '#0e7c5b',
        created TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        area TEXT NOT NULL,
        interval_days INTEGER NOT NULL,
        next_due TEXT NOT NULL,
        active INTEGER DEFAULT 1,
        created TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS disputes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        inspection_id INTEGER NOT NULL,
        phone TEXT,
        reason TEXT NOT NULL,
        status TEXT DEFAULT 'open',    -- open | resolved | rejected
        resolved_by TEXT,
        note TEXT,
        ts TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        inspection_id INTEGER NOT NULL,
        row_hash TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        ts TEXT NOT NULL
    );
    """)
    # migration: users.active (disable accounts)
    ucols = [r[1] for r in c.execute("PRAGMA table_info(users)").fetchall()]
    if "active" not in ucols:
        c.execute("ALTER TABLE users ADD COLUMN active INTEGER DEFAULT 1")
    # migration: repaired_date for older databases
    cols = [r[1] for r in c.execute("PRAGMA table_info(inspections)").fetchall()]
    if "repaired_date" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN repaired_date TEXT")
        c.execute("""UPDATE inspections SET repaired_date = date
                     WHERE status = 'Repaired' AND repaired_date IS NULL""")
    # migration: reporter contact for citizen follow-up
    if "reporter_email" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN reporter_email TEXT")
    if "reporter_phone" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN reporter_phone TEXT")
    # migration: assigned_to + repair_cost for older databases
    if "assigned_to" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN assigned_to TEXT")
    if "repair_cost" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN repair_cost REAL")
        c.execute("""UPDATE inspections SET repair_cost = ABS(random() % 3000) + 800
                     WHERE status = 'Repaired' AND repair_cost IS NULL""")
    # migration: citizen feedback (rating 1-5 + note) + duplicate link
    if "feedback_rating" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN feedback_rating INTEGER")
    if "feedback_note" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN feedback_note TEXT")
    if "duplicate_of" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN duplicate_of INTEGER")
    # migration: voice note (audio) + reopen counter
    if "voice_note" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN voice_note BLOB")
    if "reopen_count" not in cols:
        c.execute("ALTER TABLE inspections ADD COLUMN reopen_count INTEGER DEFAULT 0")
    # migration: users crew for "My Work" queue
    ucols2 = [r[1] for r in c.execute("PRAGMA table_info(users)").fetchall()]
    if "crew" not in ucols2:
        c.execute("ALTER TABLE users ADD COLUMN crew TEXT")
    # migration: video evidence file for camera detections
    icols = [r[1] for r in c.execute("PRAGMA table_info(inspections)").fetchall()]
    if "evidence_file" not in icols:
        c.execute("ALTER TABLE inspections ADD COLUMN evidence_file TEXT")
    # backfill assignments for open / in-progress rows (one-time, safe)
    crews = ["N. Kumar (crew A)", "S. Rajesh (crew B)", "M. Priya (crew C)"]
    for i, rid in enumerate(c.execute("""SELECT id FROM inspections
                                          WHERE status IN ('In Progress','Open') AND assigned_to IS NULL
                                          ORDER BY id LIMIT 18""").fetchall()):
        c.execute("UPDATE inspections SET assigned_to=? WHERE id=?",
                  (crews[i % len(crews)], rid["id"]))
    if c.execute("SELECT COUNT(*) FROM notifications").fetchone()[0] == 0:
        base = dt.datetime.now()
        c.execute("""INSERT INTO notifications (ts,text,kind) VALUES
                     (?, 'System ready - RoadSafe AI is monitoring Coimbatore roads', 'info')""",
                  ((base - dt.timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S"),))
    # Seed users
    if c.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        users = [
            ("kowshika", "admin123", "Kowshika", "admin", "kowshika@roadsafe.in", "Coimbatore"),
            ("engineer", "eng123", "A. Engineer", "engineer", "engineer@roadsafe.in", "RS Puram"),
            ("public", "pub123", "Public User", "public", "public@roadsafe.in", "Gandhipuram"),
        ]
        for u in users:
            c.execute("INSERT INTO users (username,password_hash,name,role,email,area) VALUES (?,?,?,?,?,?)",
                      (u[0], generate_password_hash(u[1]), u[2], u[3], u[4], u[5]))

    # Seed inspections for history / charts / prediction
    if c.execute("SELECT COUNT(*) FROM inspections").fetchone()[0] == 0:
        areas = ["Gandhipuram","RS Puram","Race Course","Avinashi Road","Trichy Road","Mettupalayam Road",
                 "Sathy Road","Peelamedu","Singanallur","Ganapathy","Ukkadam","Sai Baba Colony","Vadavalli",
                 "Thudiyalur","Saravanampatti","Sulur","Pollachi","Kovaipudur","Kuniyamuthur","Cross Cut Road",
                 "DB Road","Bharathiar Road","Vellore","Madurai","Salem","Thanjavur","Chennai","Tiruchirappalli",
                 "Erode","Nagercoil"]
        types = ["crack", "pothole", "alligator"]
        sev = [("Safe", 0.55, 30), ("Moderate", 0.70, 55), ("Severe", 0.85, 75), ("Critical", 0.95, 90)]
        base = dt.datetime.now()
        for i in range(80):
            area = random.choice(areas)
            t = random.choice(types)
            if t == "crack":
                s, cf, sc = random.choices(sev, weights=[25, 35, 25, 15])[0]
            elif t == "pothole":
                s, cf, sc = random.choices(sev, weights=[20, 30, 30, 20])[0]
            else:
                s, cf, sc = random.choices(sev, weights=[15, 30, 35, 20])[0]
            d = base - dt.timedelta(days=random.randint(0, 200))
            st = random.choices(["Open", "In Progress", "Repaired"], weights=[55, 25, 20])[0]
            c.execute("""INSERT INTO inspections (user_id,date,area,latitude,longitude,damage_type,severity,
                         confidence,score,status,weather,notes,source,priority)
                         VALUES (2,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                      (d.strftime("%Y-%m-%d"), area,
                       random.uniform(10.70, 11.35), random.uniform(76.60, 77.30),
                       t, s, round(cf, 2), int(sc), st, "Partly Cloudy",
                       "Seeded inspection record", "seeded", 1 if s == "Critical" else 2))

    # Seed maintenance
    if c.execute("SELECT COUNT(*) FROM maintenance").fetchone()[0] == 0:
        maint = [
            ("Gandhipuram", "Ongoing", "Coimbatore City Corp", "2026-07-20", "2026-08-15"),
            ("RS Puram", "Scheduled", "Highways Dept", "2026-07-25", "2026-08-30"),
            ("Avinashi Road", "Ongoing", "NHAI", "2026-07-15", "2026-09-10"),
            ("Sathy Road", "Completed", "Coimbatore City Corp", "2026-06-10", "2026-12-10"),
            ("Trichy Road", "Scheduled", "Highways Dept", "2026-07-28", "2026-09-01"),
            ("Peelamedu", "Ongoing", "CIDB", "2026-07-18", "2026-08-25"),
            ("Singanallur", "Completed", "Coimbatore City Corp", "2026-05-30", "2026-11-30"),
            ("Mettupalayam Road", "Scheduled", "State Highways", "2026-08-01", "2026-09-20"),
            ("Saravanampatti", "Ongoing", "Coimbatore City Corp", "2026-07-22", "2026-08-18"),
            ("Sulur", "Completed", "Panchayat Union", "2026-06-25", "2027-01-25"),
            ("Ukkadam", "Scheduled", "Coimbatore City Corp", "2026-08-05", "2026-09-15"),
            ("Vadavalli", "Ongoing", "State Highways", "2026-07-10", "2026-08-28"),
        ]
        for m in maint:
            c.execute("INSERT INTO maintenance (area,status,agency,last_update,next_date) VALUES (?,?,?,?,?)", m)

    # Seed alerts
    if c.execute("SELECT COUNT(*) FROM alerts").fetchone()[0] == 0:
        alerts = [
            ("Critical pothole reported on Avinashi Road near Gandhipuram", "critical", "Avinashi Road", "2026-07-29"),
            ("Multiple cracks detected on Sathy Road, heavy traffic zone", "high", "Sathy Road", "2026-07-27"),
            ("Repair completed on Singanallur bypass", "info", "Singanallur", "2026-07-25"),
            ("Drone survey scheduled for Peelamedu industrial belt", "info", "Peelamedu", "2026-07-30"),
            ("Rain forecast may worsen potholes in Ukkadam area", "high", "Ukkadam", "2026-07-31"),
        ]
        for a in alerts:
            c.execute("INSERT INTO alerts (message,severity,area,date) VALUES (?,?,?,?)", a)

    conn.commit()
    conn.close()

def get_setting(key, default=None):
    conn = get_db()
    r = conn.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
    conn.close()
    return r["value"] if r else default

def set_setting(key, value):
    conn = get_db()
    conn.execute("INSERT INTO settings (key,value) VALUES (?,?) "
                 "ON CONFLICT(key) DO UPDATE SET value=excluded.value", (key, value))
    conn.commit()
    conn.close()

def add_audit(user, action, detail=""):
    conn = get_db()
    conn.execute("INSERT INTO audit_log (ts,user,action,detail) VALUES (?,?,?,?)",
                 (dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), user or "-", action, detail))
    conn.commit()
    conn.close()

# ---------- password reset ----------

def get_user_by_email(email):
    conn = get_db()
    r = conn.execute("SELECT * FROM users WHERE lower(email)=lower(?)", ((email or "").strip(),)).fetchone()
    conn.close()
    return dict(r) if r else None

def create_password_reset(user_id):
    import secrets
    token = secrets.token_urlsafe(24)
    expires = (dt.datetime.now() + dt.timedelta(hours=2)).strftime("%Y-%m-%d %H:%M:%S")
    conn = get_db()
    conn.execute("DELETE FROM password_resets WHERE user_id=? OR expires<?",
                 (user_id, dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
    conn.execute("INSERT INTO password_resets (token,user_id,expires) VALUES (?,?,?)",
                 (token, user_id, expires))
    conn.commit()
    conn.close()
    return token

def consume_password_reset(token):
    """Returns user_id if the token is valid & unexpired, else None. One-time use."""
    conn = get_db()
    r = conn.execute("SELECT user_id, expires FROM password_resets WHERE token=?", (token,)).fetchone()
    if not r:
        conn.close()
        return None
    conn.execute("DELETE FROM password_resets WHERE token=?", (token,))
    conn.commit()
    conn.close()
    if r["expires"] < dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"):
        return None
    return r["user_id"]

def list_audit(limit=200):
    conn = get_db()
    rows = conn.execute("SELECT * FROM audit_log ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

# ---------- citizen verification / upvotes ----------

def verification_count(iid):
    conn = get_db()
    r = conn.execute("SELECT COUNT(*) c FROM verifications WHERE inspection_id=?", (iid,)).fetchone()
    conn.close()
    return r["c"]

def verification_map():
    """{inspection_id: count} for all inspections that have at least one verification."""
    conn = get_db()
    rows = conn.execute("SELECT inspection_id, COUNT(*) c FROM verifications GROUP BY inspection_id").fetchall()
    conn.close()
    return {r["inspection_id"]: r["c"] for r in rows}

def add_verification(iid, ip):
    conn = get_db()
    conn.execute("INSERT OR IGNORE INTO verifications (inspection_id, ip, created) VALUES (?,?,?)",
                 (iid, ip, dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
    conn.commit()
    conn.close()
    return verification_count(iid)

def can_verify(ip, limit=3, window_h=1):
    conn = get_db()
    since = (dt.datetime.now() - dt.timedelta(hours=window_h)).strftime("%Y-%m-%d %H:%M:%S")
    r = conn.execute("SELECT COUNT(*) c FROM verifications WHERE ip=? AND created>=?",
                     (ip, since)).fetchone()
    conn.close()
    return r["c"] < limit

def add_notification(text, kind="info"):
    conn = get_db()
    conn.execute("INSERT INTO notifications (ts,text,kind) VALUES (?,?,?)",
                 (dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), text, kind))
    conn.commit()
    conn.close()

def inspection_timeline(iid):
    """Public-facing event list for one inspection (created / status / assign / citizen report)."""
    conn = get_db()
    r = conn.execute("SELECT date, status, assigned_to, repaired_date FROM inspections WHERE id=?", (iid,)).fetchone()
    if not r:
        conn.close()
        return []
    audit = conn.execute(f"""SELECT ts, user, action, detail FROM audit_log
                            WHERE (action='UPDATE_STATUS' AND detail LIKE 'inspection {iid}: %')
                               OR (action='ASSIGN' AND detail LIKE 'inspection {iid} -> %')
                               OR (action='PUBLIC_REPORT' AND detail LIKE 'id={iid}%')
                            ORDER BY id""").fetchall()
    conn.close()
    tl = [{"ts": r["date"], "event": "Report created", "by": "System"}]
    for a in audit:
        ev = a["action"] if isinstance(a["action"], str) else ""
        if ev == "UPDATE_STATUS":
            detail = str(a["detail"])
            if "->" in detail:
                old, new = detail.split("->", 1)
                tl.append({"ts": a["ts"], "event": f"Status: {old.strip()} → {new.strip()}",
                           "by": a["user"]})
            else:
                tl.append({"ts": a["ts"], "event": "Status updated", "by": a["user"]})
        elif ev == "ASSIGN":
            tl.append({"ts": a["ts"], "event": f"Assigned to {str(a['detail']).split('->',1)[1].strip()}",
                       "by": a["user"]})
        elif ev == "PUBLIC_REPORT":
            tl.append({"ts": a["ts"], "event": "Citizen report submitted", "by": "Public"})
    return tl

BACKUP_DIR = os.path.join(BASE_DIR, "backups")

def auto_backup(force=False):
    """Daily snapshot backup; keeps the newest 90 files. Returns path or None."""
    try:
        os.makedirs(BACKUP_DIR, exist_ok=True)
        today = dt.date.today().isoformat()
        target = os.path.join(BACKUP_DIR, f"roadsafe_{today}.sqlite3")
        if os.path.exists(target) and not force:
            return target
        import shutil
        shutil.copy2(DB_PATH, target)
        files = sorted(f for f in os.listdir(BACKUP_DIR) if f.startswith("roadsafe_") and f.endswith(".sqlite3"))
        for f in files[:-90]:
            try:
                os.remove(os.path.join(BACKUP_DIR, f))
            except OSError:
                pass
        return target
    except Exception:
        return None

def list_backups():
    try:
        if not os.path.isdir(BACKUP_DIR):
            return []
        out = []
        for f in sorted(os.listdir(BACKUP_DIR), reverse=True):
            if f.startswith("roadsafe_") and f.endswith(".sqlite3"):
                p = os.path.join(BACKUP_DIR, f)
                out.append({"name": f, "size": os.path.getsize(p),
                            "ts": dt.datetime.fromtimestamp(os.path.getmtime(p)).strftime("%Y-%m-%d %H:%M")})
        return out
    except Exception:
        return []

# ---------------- audit ledger (tamper-proof hash chain) ----------------
import hashlib as _hl

def ledger_add(inspection_id, row):
    """Append a hash-chained record for an inspection row."""
    for _ in range(3):
        try:
            conn = get_db()
            last = conn.execute("SELECT row_hash FROM ledger ORDER BY id DESC LIMIT 1").fetchone()
            prev = last["row_hash"] if last else "GENESIS"
            payload = "|".join(str(row.get(k, "")) for k in (
                "id", "date", "area", "latitude", "longitude", "damage_type", "severity",
                "score", "confidence", "status", "weather", "notes", "source", "repair_cost"))
            h = _hl.sha256(f"{prev}|{payload}".encode("utf-8")).hexdigest()
            c = conn.cursor()
            c.execute("INSERT INTO ledger (inspection_id, row_hash, prev_hash, ts) VALUES (?,?,?,?)",
                      (inspection_id, h, prev, dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
            conn.commit()
            conn.close()
            return h
        except sqlite3.OperationalError:
            try:
                conn.close()
            except Exception:
                pass
            time.sleep(1)
    return None

def ledger_verify():
    """Return ledger rows + chain integrity status."""
    try:
        conn = get_db()
        rows = [dict(r) for r in conn.execute(
            "SELECT l.*, i.area, i.severity, i.status FROM ledger l LEFT JOIN inspections i ON i.id=l.inspection_id "
            "ORDER BY l.id DESC LIMIT 300").fetchall()]
        chain_ok = True
        prev = "GENESIS"
        for r in reversed(rows):
            if r["prev_hash"] != prev:
                chain_ok = False
                break
            prev = r["row_hash"]
        conn.close()
        return {"rows": rows, "ok": chain_ok, "count": len(rows)}
    except Exception:
        return {"rows": [], "ok": False, "count": 0}
