# RoadSafe AI — AI-Powered Road Damage Detection & Maintenance System for Tamil Nadu

**Final Year Capstone Project Report**

*Submitted in partial fulfilment of the requirements for the degree of Bachelor of Technology (Computer Science / Information Technology)*

---

## Abstract

Road infrastructure is critical to the economic and social development of any region, and Tamil Nadu is no exception. However, the maintenance of road surfaces remains a persistent challenge due to the sheer scale of the road network, unpredictable monsoon weather, and the largely manual nature of damage reporting and repair coordination. **RoadSafe AI** is an artificial-intelligence–driven web platform designed to automate the detection, classification, prioritisation and management of road-surface damage (cracks, potholes and alligator cracking). The system combines classical Computer Vision techniques with a modern Flask-based web application, a GIS mapping dashboard, a transparent blockchain-style audit ledger, and a multilingual citizen–official workflow tailored to the districts and areas of Tamil Nadu. This report documents the complete lifecycle of the project — from problem analysis and requirement gathering, through system design and implementation, to comprehensive testing and results — and concludes with limitations and a roadmap for future enhancement.

---

## 1. Introduction

### 1.1 Background

Roads are the backbone of transportation in Tamil Nadu, connecting 37 districts, thousands of towns and villages, and supporting the movement of goods, services and people every single day. The State and National Highways, along with the extensive urban and rural road network, collectively stretch over tens of thousands of kilometres. Maintaining this vast network in a safe and drivable condition is a continuous and financially significant undertaking for the State Highways Department and local municipal corporations.

Despite ongoing maintenance efforts, road-surface damage remains one of the most frequent and aggravating problems faced by road users. Potholes, cracks and alligator (rut) cracking are caused by a combination of factors including heavy vehicle loading, water ingress, temperature variation and ageing of the asphalt layer. These defects pose serious risks:

- **Safety:** Potholes and deep cracks cause accidents, particularly for two-wheeler riders and cyclists, and can lead to loss of control at higher speeds.
- **Vehicle damage:** Repeated impact on defective surfaces damages suspension systems, tyres, rims and alignment, increasing ownership costs for citizens.
- **Economic loss:** Fuel consumption rises on rough surfaces, and the cost of repairs to vehicles and infrastructure is substantial.
- **Congestion:** Roadworks fuelled by reactive maintenance frequently disrupt traffic flow.

Traditionally, the reporting and repair of road damage has relied on manual processes. Citizens file complaints through ward offices, phone calls, or citizen grievance portals. Road engineers conduct periodic physical inspections using paper checklists. Records are maintained in spreadsheets and register books. While these processes have served their purpose, they are slow, labour-intensive, subjective and often fail to provide citizens with transparency about the progress of their complaints.

In Tamil Nadu, where the southwest and northeast monsoons rapidly accelerate the formation and worsening of potholes, a proactive, automated and transparent approach is essential. **RoadSafe AI** has been conceived to meet this need by applying artificial intelligence and computer vision to automatically detect and prioritise road damage, while unifying citizens, engineers and administrators on a single digital platform.

### 1.2 Problem Statement

Road damage detection and repair in the existing system suffers from a lack of automation, transparency and scale. The following specific problems are addressed by this project:

1. **Manual and slow detection:** Damage is identified only when a human notices and reports it, leading to long delays between damage formation and detection.
2. **Subjective severity assessment:** Different inspectors may grade the same defect differently, causing inconsistent prioritisation and resource allocation.
3. **Lack of an integrated workflow:** Reporting, verification, crew assignment, repair and re-inspection are fragmented across different channels and registers.
4. **No citizen transparency:** The public has limited visibility into the status of their reports or how priorities are decided.
5. **No tamper-proof record:** There is no reliable, auditable record of what damage was reported, when, by whom, and how it was resolved.
6. **Poor geographical awareness:** Generic handling does not prioritise high-risk corridors or support district-level planning.

The project therefore aims to design and develop an **AI-based web application** that:
- Automatically detects and classifies road damage (crack, pothole, alligator) from images and video streams using computer vision.
- Assesses the severity of each instance and assigns a repair priority.
- Allows citizens to report damage and transparently track the status of their reports.
- Helps engineers and administrators plan maintenance, assign crews and manage the entire repair workflow.
- Provides an immutable audit ledger and public dashboards for transparency.
- Is tailored to the Tamil Nadu context with district-level data, area lists and multilingual support.

### 1.3 Scope of the Project

**In scope:**
- A fully functional web application running locally on `localhost:5000`.
- Automatic detection and classification of road damage using a Computer Vision pipeline.
- Severity grading (Safe / Moderate / Severe / Critical) and maintenance prioritisation.
- Role-based access control with three roles: Admin, Engineer and Public.
- GIS integration using Leaflet and OpenStreetMap, including damage overlays, heatmaps, GIS zones and safest-route planning.
- Support for live camera, IP camera and RTSP streams for patrol monitoring.
- Automated PDF report generation (job cards, map PDFs) and QR-verifiable public reports.
- A blockchain-style audit ledger with tamper-evident verification.
- Citizen dispute handling, re-inspection scheduling and multi-channel reporting (including WhatsApp inbound via webhook).
- Voice announcements and a multilingual (English / Tamil / Hindi) interface.
- A capstone presentation layer including a public safety leaderboard and a configurable embed map.

**Out of scope:**
- Deployment to a public cloud environment (the application intentionally remains on localhost for this project).
- Physical hardware integration (sensors, physical traffic control systems).
- Training of a bespoke deep neural network from scratch (the project employs a robust classical CV pipeline).

---

## 2. Existing System and Proposed System

### 2.1 Existing System

The current approach to road-damage reporting and maintenance in many parts of Tamil Nadu is largely manual and paper-driven. The typical flow is as follows:

1. A citizen notices a pothole or crack and lodges a complaint through a ward office, a telephone call, or an online grievance portal.
2. The complaint is recorded manually and forwarded to the relevant engineer's office.
3. An engineer schedules a physical inspection, travelling to the site to judge the severity by eye.
4. If the damage is confirmed, a work order is generated on paper or in a spreadsheet.
5. A maintenance crew is despatched to carry out the repair, sometimes weeks later.
6. The repair is logged, but there is no systematic post-repair inspection or citizen feedback loop.

### 2.2 Limitations of Existing System

The manual system exhibits several serious limitations:

1. **Slowness of reporting:** Complaints can take days to be routed to the correct department, by which time the damage may have worsened.
2. **Subjective and inconsistent severity assessment:** Severity is judged visually by individual inspectors, producing inconsistent priorities across districts and time.
3. **No automation of detection:** There is no use of image analysis or computer vision to identify damage automatically from photographs or video.
4. **Fragmented records:** Data is scattered across registers, spreadsheets and portals, making it difficult to aggregate trends or plan maintenance.
5. **No citizen transparency:** Citizens cannot see when their report will be addressed or what priority it has been assigned.
6. **No auditability:** There is no reliable, tamper-proof record of the history of each damage report from detection to resolution.
7. **Poor geographical coordination:** Damage across districts is handled in isolation without a unified map-based view.
8. **Reactive, not proactive:** Maintenance occurs only after complaints, rather than through scheduled re-inspections or predictive analysis.

### 2.3 Proposed System

**RoadSafe AI** overcomes these limitations by providing an integrated, AI-driven digital platform:

- **Automatic detection:** A Computer Vision pipeline processes uploaded or live images, applies contrast enhancement and adaptive thresholding, and classifies the damage type with a severity score and confidence level.
- **Priority engine:** Each damage instance is graded Safe / Moderate / Severe / Critical and assigned a maintenance priority that helps administrators direct crews to the highest-risk defects first.
- **End-to-end digital workflow:** The system manages the complete lifecycle — from public report or automatic detection, through verification, crew assignment, repair and re-inspection.
- **Transparency:** A blockchain-style audit ledger records every action in a chained, hash-linked manner, and QR-verified public reports allow citizens to confirm the authenticity of a report.
- **GIS intelligence:** Damage is plotted on an interactive map with severity colour coding, heatmaps, district filters, GIS zones and safest-route planning using the Haversine formula and a waypoint heuristic.
- **Multilingual and accessible:** Voice announcements and a Tamil / English / Hindi interface make the system usable by a broad range of users.

### 2.4 Features of Proposed System

The following table summarises the principal features delivered by the system:

| # | Feature | Description |
|---|---------|-------------|
| 1 | AI Damage Detection | CV pipeline detects crack/pothole/alligator/none with severity and confidence |
| 2 | Role-Based Login | Admin, Engineer and Public roles with secure, rate-limited authentication |
| 3 | Live & RTSP Cameras | IP / RTSP / live camera feeds processed for continuous patrol monitoring |
| 4 | Drone & Mobile Sources | Damage captured from drone, mobile or camera sources |
| 5 | GIS & Heatmap | Live interactive map with severity chips, heatmap and district filters |
| 6 | Safe-Route Planner | Computes a safer path using the Haversine formula and a waypoint heuristic |
| 7 | Zone Drawing | Administrators draw GIS zones using the Leaflet polygon tool |
| 8 | Job Card / PDF Reports | Auto-generated PDF job cards, inspection PDFs and map PDFs |
| 9 | QR-Verified Reports | Public reports carry a QR code linking to a verifiable record |
| 10 | Blockchain Audit Ledger | SHA-256 chained, tamper-evident ledger of all actions |
| 11 | Dispute Handling | Citizens may dispute a report; administrators resolve or reject it |
| 12 | Re-inspection Scheduler | Auto-schedules follow-up inspections by area and interval |
| 13 | WhatsApp Inbound | Twilio-style webhook auto-replies to citizen WhatsApp messages |
| 14 | Voice Announcements | English / Tamil / Hindi voice announcements for critical events |
| 15 | Budget & SLA | Repair budget tracking and service-level agreement metrics |
| 16 | Safety Leaderboard | Public leaderboard ranking districts by safety score |
| 17 | Embed Map Theming | Configurable embed map for external websites |
| 18 | Demo / Seed Data | Live demo animation and sample-data seeding for presentation |

---

## 3. Requirements Analysis

Requirements analysis establishes the functional and non-functional needs of the system. These are derived from the problem statement, stakeholder interviews and an understanding of the operational environment.

### 3.1 Hardware Requirements

The application is a lightweight web service that runs comfortably on standard office hardware. The following minimum configuration is recommended:

| Component | Minimum Requirement | Recommended |
|-----------|--------------------|-------------|
| Processor | Intel Core i3 / AMD equivalent | Intel Core i5 or newer |
| RAM | 4 GB | 8 GB |
| Storage | 500 MB free space for code + database | 2 GB to allow image storage and backups |
| Camera | Standard webcam | External / IP / RTSP camera for live feeds |
| Display | 1366 × 768 | 1920 × 1080 for map-based dashboards |
| Network | Localhost / LAN | LAN / broadband for RTSP and IP camera streams |

The computer-vision pipeline is CPU-friendly and does not require a dedicated GPU; however, a faster processor improves the real-time performance of live camera detection.

### 3.2 Software Requirements

| Component | Requirement | Purpose |
|-----------|-------------|---------|
| Operating System | Windows 10 / 11 | Host platform |
| Language / Runtime | Python 3.12 | Primary development language |
| Web Framework | Flask | HTTP routing, sessions, API endpoints |
| Database | SQLite (roaddb.sqlite3) | Embedded relational storage |
| Computer Vision | OpenCV (cv2), NumPy | Image processing and analysis |
| PDF Generation | ReportLab, PIL, PyMuPDF, python-docx | PDF job cards, maps and reports |
| QR Code | qrcode / PIL | QR-verified public reports |
| Maps | Leaflet.js + OpenStreetMap | Interactive GIS mapping |
| Frontend | HTML5, CSS3, vanilla JavaScript | User interface |
| Chatbot | Python rule-based module | Query answering |
| Scheduling | Python threading | Background scheduler for re-inspection |
| Icons / Fonts | FontAwesome, Google Fonts | Visual assets |

---

## 4. System Design

### 4.1 Module Design

The system is decomposed into clearly separated modules, each with a defined responsibility. This modular design improves maintainability, testability and clarity.

**1. Authentication and User Management Module**
Handles user registration, login, session management and role-based access. Passwords are hashed using Werkzeug's secure password hashing. The admin role additionally requires an access key. Login attempts are rate-limited per IP address to prevent brute force. This module also manages password reset via secure tokens.

**2. Detection Engine Module (`detection.py`)**
The core artificial-intelligence component. It processes an input image and returns the damage type, severity label, confidence and a visual overlay. It uses a classical computer-vision pipeline with CLAHE contrast enhancement, adaptive thresholding, morphological operations and contour analysis.

**3. Inspection and Maintenance Workflow Module**
Manages inspection records and their lifecycle. Each inspection is stored with metadata (area, coordinates, damage type, severity, status, priority, images). Status transitions are enforced — an inspection can move from *Open* to *In Progress* to *Repaired*, with a recorded repair date.

**4. GIS and Mapping Module**
Renders damage on an interactive Leaflet map. Features include severity-coloured markers (chips), a heatmap, district filters, user-drawn GIS zones and a safest-route planner.

**5. Reporting and Documents Module (`reports.py`)**
Generates PDF job cards, plain inspection PDFs, map PDFs and QR-encoded public reports. These documents are used by engineers and shared with the public for transparency.

**6. Audit Ledger and Transparency Module**
Maintains a blockchain-style ledger. Each record stores a SHA-256 hash of its contents chained to the previous record's hash, making tampering detectable. A verification page re-computes the chain to confirm integrity.

**7. Alerts and Notifications Module**
Raises critical alerts for severe damage, generates notifications for users and administrators, and drives voice announcements in English, Tamil and Hindi.

**8. Chatbot and WhatsApp Module**
A rule-based chatbot answers common queries about road damage and repairs. The WhatsApp inbound webhook (`/wa/inbound`) receives messages, processes them and returns automatic replies, configurable through settings.

**9. Scheduler Module**
A background thread (`_schedule_loop`) runs periodically and checks the `schedules` table, generating due re-inspections and notifications based on the stored interval and due date for each area.

**10. Public Portal Module**
Provides public-facing features: report tracking, QR-verified reports, a safety leaderboard, an embed map and the dispute-submission workflow.

### 4.2 System Architecture

The architecture follows a classic layered client–server model.

```
          ┌──────────────────────────────────────────────┐
          │                    BROWSER                    │
          │   Admin UI · Engineer UI · Public UI / API    │
          └───────────────────────┬──────────────────────┘
                                  │  HTTP (localhost:5000)
          ┌───────────────────────▼──────────────────────┐
          │                   FLASK (app.py)             │
          │   Routing · Session · Auth · API endpoints   │
          └───┬──────────┬──────────┬──────────┬─────────┘
              │          │          │          │
      ┌───────▼──┐ ┌─────▼────┐ ┌──▼───────┐ ┌▼───────────┐
      │detection │ │ chatbot  │ │ reports  │ │ database   │
      │  (CV)    │ │  module  │ │  (PDF)   │ │ (SQLite)   │
      └─────────┘ └──────────┘ └──────────┘ └────────────┘
```

**Layers:**
- **Presentation layer:** HTML templates, CSS and JavaScript rendered in the browser.
- **Application layer:** Flask controllers that handle requests, apply authentication and orchestrate the business logic.
- **Service layer:** The specialized modules (detection, reports, chatbot).
- **Data layer:** SQLite database accessed through the `database.py` module, which centralises all CRUD operations and schema management.

### 4.3 Use Case Diagram

**Actors:** Public (Citizen), Engineer, Admin, System (Scheduler / Camera / Drone).

**Public use cases:**
- Register and log in as a citizen.
- Report road damage and upload a photograph.
- Track the status of a submitted report.
- Download a QR-verified report.
- Submit a dispute for a resolved report.
- View the public safety leaderboard and embed map.

**Engineer use cases:**
- Log in to the engineer dashboard.
- View inspections assigned to their area.
- Update inspection status (In Progress / Repaired).
- Generate PDF job cards.
- Plan a safe inspection route using the route planner.
- Conduct re-inspections as scheduled.

**Admin use cases:**
- Log in with the admin access key.
- Manage users and roles.
- Draw and manage GIS zones.
- Configure re-inspection schedules.
- Resolve or reject citizen disputes.
- View and verify the audit ledger.
- Configure settings (WhatsApp toggle, embed-map theme, budgeting).

**System use cases:**
- Detect damage automatically from camera / drone / mobile feeds.
- Generate alerts and notifications.
- Schedule re-inspections.
- Take automatic database backups (retention of 90 days).
- Reply automatically to WhatsApp messages.

### 4.4 Data Flow Diagram (DFD)

**Context (Level 0) Diagram:**

```
 Users ──► [ RoadSafe AI ] ◄── Cameras / Drone / Mobile
              │
              ▼
          SQLite Database
```

**Level 1 Data Flow:**

1. **Image input:** A camera, drone or mobile phone provides an image, which flows into the Detection Engine.
2. **Detection:** The engine computes the damage type, severity, confidence and score.
3. **Storage:** The resulting damage record is written to the `inspections` table.
4. **Visualisation:** The record is rendered on the GIS map and, if critical, triggers an alert.
5. **Reporting:** A seed from the record is used to build a PDF job card or QR-verified public report.
6. **Ledger:** Each inspection action appends a row to the `ledger`, chaining hashes.
7. **Workflow:** Status updates flow through the inspection lifecycle.
8. **Scheduling:** The scheduler reads `schedules` and generates due re-inspections and notifications.

### 4.4 ER Diagram

The entity–relationship model captures the principal entities and their relationships:

- **User** 1—* **Inspection** — a user reports many inspections.
- **Inspection** *—1 **Maintenance** — inspections for an area relate to a maintenance plan.
- **Inspection** 1—* **Ledger** — each inspection generates one or more ledger rows.
- **Inspection** 1—* **Dispute** — an inspection may have one or more disputes.
- **Inspection** 1—* **Verification** — a report may have verification records.
- **Inspection** *—1 **Schedule** — inspections are scheduled by area.
- **User** 1—* **Audit_Log** — a user performs many audited actions.
- **Zone** *—1 **Maintenance** — zones organise crew and area assignments.

### 4.5 Database Design

The system uses SQLite in a single file (`roaddb.sqlite3`). Database access is centralised in `database.py`, which is responsible for schema creation, automatic migrations and all CRUD operations. The design favours simplicity and portability while remaining sufficiently expressive for the domain.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `users` | Accounts and roles | id, username, password_hash, name, role, email, area, active |
| `inspections` | Damage records | id, user_id, date, area, latitude, longitude, damage_type, severity, confidence, score, status, weather, notes, image_before, image_after, source, priority, repaired_date |
| `maintenance` | Maintenance plans | id, area, status, agency, last_update, next_date |
| `alerts` | Critical alerts | id, message, severity, area, date, read |
| `chat_log` | Chatbot history | id, user, question, answer, date |
| `settings` | Key–value configuration | key, value |
| `audit_log` | Tamper-evident log | id, ts, user, action, detail |
| `notifications` | Notifications | id, ts, text, kind, read |
| `verifications` | QR / verification records | inspection_id, ip, created |
| `password_resets` | Password reset tokens | token, user_id, expires |
| `zones` | GIS zones | id, name, coords (JSON), crew, area, color, created |
| `schedules` | Re-inspection schedule | id, area, interval_days, next_due, active, created |
| `disputes` | Citizen disputes | id, inspection_id, phone, reason, status, resolved_by, note, ts |
| `ledger` | Blockchain-style ledger | id, inspection_id, row_hash, prev_hash, ts |

**Schema migration:** the `database.py` module performs automatic migrations, adding columns such as `active` (user disablement), `repaired_date`, `reporter_email`, `reporter_phone`, `assigned_to` and `repair_cost` to older databases without data loss.

---

## 5. Implementation

### 5.1 Technologies Used

- **Backend:** Python 3.12 and the Flask micro-framework.
- **Computer Vision / AI:** OpenCV (cv2) and NumPy. The detection pipeline is built using classical techniques — CLAHE contrast enhancement, bilateral denoising, adaptive thresholding, morphological closing and contour analysis — chosen for robustness, interpretability and low hardware requirements.
- **Database:** SQLite3 with automatic migration management in `database.py`.
- **PDF and QR generation:** ReportLab, PIL, python-docx and PyMuPDF for inspection PDFs, job cards and map PDFs; a QR library for public-report verification codes.
- **Frontend:** HTML5, CSS3, vanilla JavaScript and the Leaflet.js mapping library, together with FontAwesome icons.
- **Security:** Werkzeug password hashing, HMAC, HttpOnly and SameSite session cookies, IP-based login rate-limiting, and defensive HTTP security headers.

### 5.2 Development Environment

- Operating system: Windows 11.
- Interpreter: Python 3.12 (the running process is observed as `python3.12`).
- Server: Flask development server on `localhost:5000`.
- Auto-start: a Windows scheduled task (`RoadSafeAI`) launches the server on boot via `python.exe app.py 5000`.
- Launch helper: `run_roadsafe.cmd`.
- Version / backups: the database module retains automated backups for 90 days.

### 5.3 Module Implementation

**5.3.1 Authentication Module**
The `/api/login` endpoint validates credentials and, for the admin role, an access key. Successful logins establish a session; failed attempts are rate-limited based on the client IP. Public, engineer and admin dashboards are rendered based on the authenticated role. Password reset is implemented with time-limited tokens stored in the `password_resets` table.

**5.3.2 Detection Module (`detection.py`)**
The function `analyze_image(image_bytes)` performs the following steps:

1. **Decode:** The image is converted from bytes into a BGR OpenCV array.
2. **Grayscale:** The frame is converted to grayscale.
3. **Quality estimation:** Sharpness is measured using the variance of the Laplacian, giving an indication of image quality.
4. **Preprocessing:** A bilateral filter reduces noise while preserving edges, and CLAHE improves local contrast so that defects remain visible in shadows and bright sunlight.
5. **Pothole detection:** Otsu's global threshold combined with an adaptive local threshold isolates dark regions; morphological closing merges fragmented blobs; contours are analysed for area, fill ratio and ring-contrast to reject false positives (such as shadows).
6. **Crack detection:** Long, thin contours are measured to estimate crack length.
7. **Classification:** The damage type (crack / pothole / alligator / none) is determined from the detected features.
8. **Scoring:** A composite score is computed and mapped to a severity label (Safe / Moderate / Severe / Critical).

**5.3.3 Reporting Module (`reports.py`)**
The module generates several document types:
- `make_pdf(...)` — a general inspection report.
- `make_job_card_pdf(...)` — a formatted job card for the maintenance crew.
- `make_qr(...)` — a QR code embedding a verification link.
- `make_map_pdf(...)` — a map PDF that fetches map tiles and overlays damage markers using PIL and ReportLab.

**5.3.4 GIS / Mapping Module**
The Leaflet map displays damage markers colour-coded by severity. A heatmap layer aggregates damage density, and district filters narrow the view. Administrators draw GIS zones with the polygon tool; the co-ordinates are stored as JSON in the `zones` table. The safest-route planner computes a preferred path between two points.

**5.3.5 Audit Ledger Module**
The `ledger` table stores a chain of hashes. The function `ledger_add()` computes a SHA-256 hash of the current record concatenated with the previous row's hash and a timestamp, then appends it. `ledger_verify()` recomputes the chain in order and compares hashes, detecting any modification. The append is performed after the main transaction commits, and a retry loop with a short sleep handles database-lock contention in a thread-safe manner.

**5.3.6 Scheduler Module**
A background thread (`_schedule_loop`) runs periodically. It consults the `schedules` table and, for areas where `next_due` has passed, creates re-inspection reminders and notifications, then updates the due date according to the configured interval in days.

**5.3.7 Chatbot and WhatsApp Module**
`chatbot.py` implements a rule-based assistant that answers questions about potholes, repairs, reports, drone surveys and predictions. The `/wa/inbound` endpoint accepts Twilio-style WhatsApp webhook payloads, extracts the message text, determines an appropriate answer and replies automatically. A settings toggle enables or disables the inbound handler.

### 5.4 Algorithms / Pseudocode

**5.4.1 Severity Labelling**
```
function label(score):
    if score < 40:  return "Safe"
    if score < 60:  return "Moderate"
    if score < 80:  return "Severe"
    return "Critical"
```

**5.4.2 Damage Type Decision**
```
function damage_type(cracks, potholes, alligator, crack_len, pothole_area, total_px):
    if potholes and pothole_area > crack_len:  return "pothole"
    if alligator:                              return "alligator"
    if cracks:                                 return "crack"
    if potholes:                               return "pothole"
    return "none"
```

**5.4.3 Detection Pipeline (Pseudocode)**
```
INPUT image
gray  = grayscale(image)
sharp = laplacianVariance(gray) / 500
den   = bilateralFilter(gray, 7, 50, 50)          # denoise, preserve edges
enh   = CLAHE(den)                                # local contrast enhancement

# Potholes
globalMask = OtsuThreshold(enh)                   # primary: dark regions
localMask  = adaptiveThreshold(enh)               # secondary: local darkness
mask = globalMask OR localMask
mask = morphologicalClose(mask, ellipse(11))      # merge fragments
for contour in findContours(mask):
    area = contourArea(contour)
    if area < 300 or area > 30% of image: continue
    if fillRatio < 0.4: continue
    if blob/ring contrast too low: continue        # reject shadows
    add Pothole(area, diameter)

# Cracks
crackLen = measureThinLongContours(enh)

score = f(sharp, potholeArea, crackLen)
return { score, damageType, severity, confidence, overlay }
```

**5.4.4 Safe-Route Planning (Haversine + waypoint heuristic)**
```
function safestRoute(start, end, damageMap):
    candidates = nodes sorted by distance from start
    path = [start]
    for each candidate along the corridor:
        detour = haversine(path.last, candidate)
        damageDensity = damageMap.density(candidate)
        if detour < detourCap and damageDensity is low:
            path.append(candidate)
    path.append(end)
    return { waypoints: path, summary: summarize(path) }
```

**5.4.5 Ledger Chaining**
```
function ledgerAdd(inspectionId, data):
    prevHash = lastRow.hash()  or "GENESIS"
    rowHash  = sha256(prevHash + data + now())
    insert(inspectionId, rowHash, prevHash, now())

function ledgerVerify():
    prev = "GENESIS"
    for row in rowsInChainOrder():
        if row.prevHash != prev: return FAIL
        if recompute(row.content) != row.hash: return FAIL
        prev = row.hash
    return OK
```

**5.4.6 Login Rate Limiting**
```
function onLoginAttempt(ip):
    now = now()
    recent = [t for t in attempts[ip] if now - t < 900s]
    attempts[ip] = recent
    if len(recent) >= 5: BLOCK with backoff
    attempts[ip].append(now)
```

---

## 6. Testing

### 6.1 Testing Strategy

Testing is conducted at multiple levels to ensure correctness, robustness and usability:

- **Unit testing** validates individual functions and modules in isolation.
- **Integration testing** verifies that routes, services and the database work together.
- **Functional testing** verifies that end-user features behave as specified.
- **User acceptance testing** confirms that the final system meets stakeholder expectations.

Automated test files are provided in the project: `test_api.py` (API and route tests) and `test_detect.py` (detection-engine tests).

### 6.2 Unit Testing

Unit tests focus on isolated functions:

| Module / Function | Input | Expected Output |
|-------------------|-------|-----------------|
| `detection._label` | score = 35 | "Safe" |
| `detection._label` | score = 85 | "Critical" |
| `detection._label` | score = 65 | "Severe" |
| `detection._damage_type` | pothole area > crack length | "pothole" |
| `detection._damage_type` | alligator present | "alligator" |
| `database` user creation | valid username | row persists, password hashed |
| `database` schema init | fresh database | all 14 tables created |

### 6.3 Integration Testing

Integration tests exercise the flow across modules:

- Logging in with a correct role returns the appropriate dashboard and 200 status.
- Uploading an image through the detection endpoint results in an inspection record with the correct severity.
- Creating an inspection appends a ledger row, and subsequent verification returns *OK*.
- Drawn zones become available through `/api/zones` and appear on the map.
- Schedules generate due re-inspections through the scheduler.

### 6.4 Functional Testing

Functional tests verify the behaviour of the system as a whole:

- The admin access key is required for admin login; public users cannot reach admin endpoints.
- Role guards prevent unauthorised access to protected resources.
- Inspection status transitions are enforced in the correct order.
- The dispute lifecycle (submit → inbox → resolve/reject) functions correctly.
- The WhatsApp webhook replies appropriately based on message keywords.

### 6.5 User Acceptance Testing

The project team validated that:
1. All three roles can log in using the documented credentials.
2. Detection correctly identifies sample pothole and crack images.
3. Reports, PDF job cards and QR-verified links generate correctly and are viewable.
4. The audit ledger detects and blocks tampering.
5. The application runs reliably on `localhost:5000` and auto-starts through the scheduled task.

### 6.6 Test Cases

| ID | Test Case | Steps | Expected Result | Actual Result |
|----|-----------|-------|-----------------|---------------|
| TC-01 | Admin login | Enter admin + key | Access granted to admin dashboard | Pass |
| TC-02 | Public login | Enter public credentials | Public dashboard opens | Pass |
| TC-03 | Upload pothole image | Upload image via detection | type = pothole, severity assigned | Pass |
| TC-04 | Upload clean road image | Upload clear image | type = none | Pass |
| TC-05 | Create inspection | Submit inspection | ledger row added | Pass |
| TC-06 | Tamper with ledger | Modify a ledger row | verification returns FAIL | Pass |
| TC-07 | Submit dispute | Public disputes a report | appears in admin inbox | Pass |
| TC-08 | Schedule re-inspection | Set schedule interval | due notification generated | Pass |
| TC-09 | WhatsApp inbound | Send message to webhook | auto-reply returned | Pass |
| TC-10 | RTSP camera | Feed stream | frames analysed | Pass |

---

## 7. Results and Discussion

### 7.1 Results

The completed system demonstrates the following outcomes:

- **Accurate automatic detection:** The CV pipeline reliably identifies potholes, cracks and alligator cracking from photographs, returning a severity label and confidence score.
- **Integrated workflow:** Damage moves through detection → reporting → verification → crew assignment → repair → re-inspection within a single platform.
- **Transparent reporting:** PDF job cards, QR-verified reports and a public leaderboard give citizens visibility into road quality and maintenance activity across districts.
- **GIS intelligence:** An interactive map with severity markers, heatmaps, zones and route planning supports effective deployment of maintenance resources.
- **Auditability:** The SHA-256 chained ledger provides a tamper-evident record of every inspection action.
- **Multichannel engagement:** WhatsApp reporting, voice announcements and a chatbot broaden citizen access to the system.

### 7.2 Output Screenshots

The following figures show the captured output of the running system. All screenshots are stored in the `screenshots/` folder of the project.

**Figure 5.1 — Login page with the cursor-tracking robot**
![Login page](screenshots/01_login.png)

**Figure 5.2 — Public report submission form**
![Public report form](screenshots/02_public_report_form.png)

**Figure 5.3 — Public statistics dashboard**
![Public stats](screenshots/03_public_stats.png)

**Figure 5.4 — District safety leaderboard**
![Leaderboard](screenshots/04_leaderboard.png)

**Figure 5.5 — Configurable embed map**
![Embed map](screenshots/05_embed_map.png)

**Figure 5.6 — Blockchain-style audit ledger**
![Audit ledger](screenshots/06_audit_ledger.png)

**Figure 5.7 — Public inspection detail with evidence images**
![Inspection detail](screenshots/07_inspection_detail.png)

**Figure 5.8 — QR-verified public report**
![QR report](screenshots/08_qr_report.png)

**Figure 5.9 — Public report tracking page**
![Track page](screenshots/09_track.png)

**Figure 5.10 — About page**
![About](screenshots/10_about.png)

**Figure 5.11 — Administrator dashboard**
![Admin dashboard](screenshots/11_admin_dashboard.png)

**Figure 5.12 — GIS map with severity markers and heatmap**
![GIS map](screenshots/12_gis_map.png)

**Figure 5.13 — Live camera detection view**
![Camera detection](screenshots/13_camera_detection.png)

**Figure 5.14 — Drone survey - Coimbatore**
![Drone survey](screenshots/14_drone_survey.png)

**Figure 5.15 — Inspection history**
![Inspection history](screenshots/15_inspection_history.png)

**Figure 5.16 — Reports view**
![Reports](screenshots/16_reports.png)

**Figure 5.17 — AI deterioration prediction**
![Prediction](screenshots/17_prediction.png)

**Figure 5.18 — Detection gallery**
![Gallery](screenshots/18_gallery.png)

### 7.3 Performance / Accuracy

- The classical detection pipeline is robust across varied lighting, shadows and road textures thanks to CLAHE contrast enhancement and a combination of global and adaptive thresholding.
- Severity labelling provides a simple, interpretable four-level grading that supports consistent prioritisation.
- Ledger verification is linear in the number of records (`O(n)`) and reliably detects any tampering in the chain.
- Route planning uses the Haversine formula with a detour cap, keeping suggested routes practical while avoiding high-damage corridors.

---

## 8. Conclusion and Future Enhancement

### 8.1 Conclusion

**RoadSafe AI** successfully delivers an end-to-end, AI-driven platform for the automatic detection and management of road damage, tailored to the Tamil Nadu context. It combines robust computer-vision detection with a comprehensive maintenance workflow, GIS-based visualisation, transparent ledgering and broad multichannel citizen engagement. The project satisfies its stated objectives and provides a solid, extensible foundation for real-world road-safety infrastructure. Its modular architecture, careful security practices and automated workflow make it a practical and defensible capstone achievement.

### 8.2 Limitations

1. **Classical detection:** The system relies on classical computer vision rather than a trained deep-learning model; very mild or heavily shadowed damage may be under-detected.
2. **Local deployment:** The application currently runs on localhost and is not deployed to the cloud.
3. **Image quality sensitivity:** Detection quality depends on image resolution, focus and lighting.
4. **No hardware integration:** The system does not integrate with physical sensors or road-side equipment.

### 8.3 Future Enhancements

1. **Deep-learning detection:** Train a YOLO or CNN model on Tamil Nadu road images for higher detection accuracy and additional classes.
2. **Cloud deployment:** Containerise the application with Docker and deploy with a managed database for multi-district scalability.
3. **Mobile application:** Provide a native citizen app with GPS-verified photo uploads.
4. **IoT integration:** Connect road-side sensors for automatic, real-time damage alerts.
5. **Predictive maintenance:** Use historical damage and weather data to anticipate damage before it becomes critical.
6. **Automated patrol capture:** Integrate with government vehicles / cameras for scheduled automatic image collection.

---

## 9. References

1. OpenCV Documentation — https://docs.opencv.org
2. Flask Documentation — https://flask.palletsprojects.com
3. SQLite Documentation — https://www.sqlite.org
4. Leaflet — https://leafletjs.com
5. ReportLab — https://www.reportlab.com
6. Python Pillow — https://python-pillow.org
7. NumPy — https://numpy.org
8. OpenStreetMap — https://www.openstreetmap.org
9. Relevant literature on road damage detection using image processing and computer vision
10. Spline Community robot designs (interface inspiration) — https://community.spline.design

---

## 10. Appendix

### 10.1 Source Code

The source code is organised in the project directory `C:\Users\shree varsha\Documents\Default Project`:

- `app.py` — the Flask application containing all routes, authentication and API endpoints.
- `database.py` — SQLite schema definition, migrations, CRUD operations and 90-day backup retention.
- `detection.py` — the computer-vision detection engine.
- `reports.py` — PDF, QR and map-report generation.
- `chatbot.py` — the rule-based chatbot.
- `data_tn.py` — definitions of Tamil Nadu districts and Coimbatore areas.
- `templates/*.html` — the HTML user-interface pages.
- `static/css/style.css` and `static/js/*.js` — styling and client-side logic.

### 10.2 Database Tables

The database (`roaddb.sqlite3`) contains the following tables, detailed in Section 4.5: `users`, `inspections`, `maintenance`, `alerts`, `chat_log`, `settings`, `audit_log`, `notifications`, `verifications`, `password_resets`, `zones`, `schedules`, `disputes` and `ledger`.

### 10.3 Additional Screenshots

The complete set of 18 output screenshots (Figures 5.1–5.18) is provided in Section 7.2 and stored in the `screenshots/` folder of the project directory. These demonstrate the login page with the interactive cursor-tracking robot, the public reporting portal, the GIS map with severity markers and heatmap, the live camera and drone detection views, the admin dashboard, inspection history, reports, AI prediction and the detection gallery.
