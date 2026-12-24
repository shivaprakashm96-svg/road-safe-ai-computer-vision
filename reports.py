import io
import csv
import qrcode
from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
                                Image as RLImage)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
import pandas as pd

import database

def _brand():
    """Organization branding from settings (falls back to defaults)."""
    return {
        "org": database.get_setting("org_name", "Coimbatore City Road Safety Mission"),
        "footer": database.get_setting("org_footer", "RoadSafe AI · Automated inspection & repair tracking"),
    }

def _on_pages(canvas, doc):
    b = _brand()
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#0e7c5b"))
    canvas.drawString(15 * mm, 12 * mm, b["org"])
    canvas.setFillColor(colors.HexColor("#888888"))
    canvas.drawRightString(A4[0] - 15 * mm, 12 * mm,
                           f"{b['footer']} · Page {doc.page} · {pd.Timestamp.now().strftime('%Y-%m-%d %H:%M')}")
    canvas.restoreState()

def make_pdf(rows, area_filter):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=15 * mm, leftMargin=15 * mm,
                            topMargin=15 * mm, bottomMargin=20 * mm)
    styles = getSampleStyleSheet()
    title = ParagraphStyle("T", parent=styles["Title"], fontSize=18, textColor=colors.HexColor("#0e7c5b"))
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=12)
    sm = ParagraphStyle("SM", parent=styles["BodyText"], fontSize=9)
    b = _brand()

    story = [Paragraph("RoadSafe AI - Road Condition Inspection Report", title),
             Paragraph(f"{b['org']} | Area: <b>{area_filter}</b> | Generated: {pd.Timestamp.now().strftime('%Y-%m-%d %H:%M')} | Tamil Nadu, India", sm),
             Spacer(1, 6 * mm)]
    if rows:
        data = [["ID", "Date", "Area", "Type", "Severity", "Score", "Confidence", "Status", "Source"]]
        for r in rows:
            data.append([r["id"], r["date"], r["area"], r["damage_type"], r["severity"],
                         f'{r["score"]}%', f'{round(r["confidence"] * 100, 1)}%', r["status"], r["source"]])
        t = Table(data, colWidths=[22, 55, 75, 45, 45, 35, 45, 45, 40])
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0e7c5b")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#eef7f3")]),
        ]))
        story.append(t)
    else:
        story.append(Paragraph("No inspections found for this area.", sm))
    summary = _summary(rows)
    story += [Spacer(1, 5 * mm), Paragraph("Summary", h2),
              Paragraph(summary, sm),
              Paragraph(f"Generated automatically by RoadSafe AI · {b['org']} · inspection #QR code on page 2", sm)]
    doc.build(story, onFirstPage=_on_pages, onLaterPages=_on_pages)
    buf.seek(0)
    return buf.getvalue()

def _summary(rows):
    n = len(rows)
    if n == 0:
        return "No records."
    sev = {}
    for r in rows:
        sev[r["severity"]] = sev.get(r["severity"], 0) + 1
    total = n
    crit = sev.get("Critical", 0)
    safe = sev.get("Safe", 0)
    pct = round(safe / total * 100, 1) if total else 0
    return (f"Total inspections: {total} | Critical: {crit} | Safe: {safe} | "
            f"Safe road percentage: {pct}% | Severity split: {sev}")

def make_csv(rows, area_filter):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["ID", "Date", "Area", "Latitude", "Longitude", "Damage Type", "Severity",
                "Score", "Confidence", "Status", "Assigned To", "Repair Cost", "Repaired Date",
                "Weather", "Notes", "Source"])
    for r in rows:
        w.writerow([r["id"], r["date"], r["area"], r["latitude"], r["longitude"],
                    r["damage_type"], r["severity"], r["score"], round(r["confidence"] * 100, 1),
                    r["status"], r.get("assigned_to") or "", r.get("repair_cost") or "",
                    r.get("repaired_date") or "", r["weather"], r["notes"], r["source"]])
    # UTF-8 BOM so Excel opens Tamil/emoji correctly
    return "\ufeff" + buf.getvalue()

def make_monthly_pdf(rows, month_label, extra=None):
    """Branded monthly summary report: totals, severity split, SLA, spend + records."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=15 * mm, leftMargin=15 * mm,
                            topMargin=15 * mm, bottomMargin=20 * mm)
    styles = getSampleStyleSheet()
    title = ParagraphStyle("T", parent=styles["Title"], fontSize=18, textColor=colors.HexColor("#0e7c5b"))
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=12)
    sm = ParagraphStyle("SM", parent=styles["BodyText"], fontSize=9)
    b = _brand()
    extra = extra or {}

    story = [Paragraph("RoadSafe AI - Monthly Summary Report", title),
             Paragraph(f"{b['org']} | Month: <b>{month_label}</b> | Generated: {pd.Timestamp.now().strftime('%Y-%m-%d %H:%M')} | Tamil Nadu, India", sm),
             Spacer(1, 6 * mm)]
    kpi = Paragraph(f"Total inspections: <b>{extra.get('total', len(rows))}</b> &nbsp;|&nbsp; "
                    f"Critical: <b>{extra.get('critical', 0)}</b> &nbsp;|&nbsp; "
                    f"Repaired: <b>{extra.get('repaired', 0)}</b> &nbsp;|&nbsp; "
                    f"Open: <b>{extra.get('open', 0)}</b> &nbsp;|&nbsp; "
                    f"Avg repair time: <b>{extra.get('avg_days', 0)} days</b> &nbsp;|&nbsp; "
                    f"Total spend: <b>₹{extra.get('total_spend', 0):,}</b>", sm)
    story.append(kpi)
    story.append(Spacer(1, 3 * mm))
    if extra.get("by_sev"):
        parts = " &nbsp;|&nbsp; ".join(f"{k}: {v}" for k, v in extra["by_sev"].items())
        story.append(Paragraph("Severity split: " + parts, sm))
        story.append(Spacer(1, 3 * mm))
    if rows:
        data = [["ID", "Date", "Area", "Type", "Severity", "Score", "Status", "Assigned", "Cost"]]
        for r in rows:
            cost = f'₹{r["repair_cost"]:,.0f}' if r.get("repair_cost") else "-"
            data.append([r["id"], r["date"], r["area"], r["damage_type"], r["severity"],
                         f'{r["score"]}%', r["status"], r.get("assigned_to") or "-", cost])
        t = Table(data, colWidths=[20, 55, 70, 40, 40, 32, 40, 60, 45])
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0e7c5b")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#eef7f3")]),
        ]))
        story.append(t)
    else:
        story.append(Paragraph("No inspections recorded in this month.", sm))
    story.append(Spacer(1, 5 * mm))
    story.append(Paragraph(f"Generated automatically by RoadSafe AI · {b['org']}", sm))
    doc.build(story, onFirstPage=_on_pages, onLaterPages=_on_pages)
    buf.seek(0)
    return buf.getvalue()

def make_excel(rows, area_filter):
    df = pd.DataFrame([{k: r[k] for k in ["id", "date", "area", "latitude", "longitude",
                                           "damage_type", "severity", "score", "confidence",
                                           "status", "weather", "notes", "source"]} for r in rows])
    df["confidence"] = (df["confidence"] * 100).round(1)
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="Inspections")
        ws = writer.sheets["Inspections"]
        ws.column_dimensions["A"].width = 8
        ws.column_dimensions["C"].width = 24
        ws.column_dimensions["D"].width = 12
        ws.column_dimensions["E"].width = 12
        ws.column_dimensions["G"].width = 12
    buf.seek(0)
    return buf.getvalue()

def make_job_card(row, qr_bytes=None):
    """Printable repair job card for field crews: org header, inspection info, QR."""
    import io as _io
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=15 * mm, leftMargin=15 * mm,
                            topMargin=15 * mm, bottomMargin=20 * mm)
    styles = getSampleStyleSheet()
    title = ParagraphStyle("T", parent=styles["Title"], fontSize=17, textColor=colors.HexColor("#0e7c5b"))
    h3 = ParagraphStyle("H3", parent=styles["Heading3"], fontSize=11)
    sm = ParagraphStyle("SM", parent=styles["BodyText"], fontSize=9)
    big = ParagraphStyle("BG", parent=styles["BodyText"], fontSize=13, spaceAfter=3)
    b = _brand()

    story = [Paragraph("REPAIR JOB CARD", title),
             Paragraph(f"{b['org']} | Generated: {pd.Timestamp.now().strftime('%Y-%m-%d %H:%M')}", sm),
             Spacer(1, 5 * mm)]
    sev_color = {"Safe": "#2b8a3e", "Moderate": "#f59f00", "Severe": "#e8590c", "Critical": "#c92a2a"}.get(row.get("severity"), "#333333")
    story.append(Paragraph(f"Job #<b>{row.get('id')}</b> · {row.get('area')} · <font color='{sev_color}'><b>{row.get('severity')}</b></font> · {row.get('damage_type')} · Score {row.get('score')}%", big))
    info = Table([
        ["Inspection date", row.get("date") or "-"],
        ["Damage type / severity", f"{row.get('damage_type')} / {row.get('severity')} (score {row.get('score')}%)"],
        ["GPS coordinates", f"{row.get('latitude')}, {row.get('longitude')}"],
        ["Status", row.get("status") or "-"],
        ["Assigned to", row.get("assigned_to") or "Unassigned"],
        ["Weather at detection", row.get("weather") or "-"],
        ["Notes", row.get("notes") or "-"],
    ], colWidths=[45 * mm, 130 * mm])
    info.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#eef7f3")),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(info)
    story.append(Spacer(1, 5 * mm))
    work = Table([
        ["Priority", "URGENT - repair within 7 days" if row.get("severity") == "Critical" else
         "Normal - repair within 30 days" if row.get("severity") == "Severe" else "Routine - within 60 days"],
        ["Recommended action", _job_action(row)],
        ["Estimated cost", _job_cost(row)],
        ["Safety", "Use traffic cones & signage. Fill after dry weather only."],
    ], colWidths=[45 * mm, 130 * mm])
    work.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#fff3bf")),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(work)
    if qr_bytes:
        try:
            qr_img = RLImage(_io.BytesIO(qr_bytes), width=45 * mm, height=45 * mm)
            qr_tbl = Table([[qr_img, Paragraph("Crew: scan this QR to open the public report<br/><br/>After repair: mark status "
                                               "<b>Repaired</b> in the app and record the cost.", sm)]],
                           colWidths=[50 * mm, 125 * mm])
            qr_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
            story.append(Spacer(1, 5 * mm))
            story.append(qr_tbl)
        except Exception:
            pass
    story.append(Spacer(1, 5 * mm))
    story.append(Paragraph(f"Job card issued by RoadSafe AI · {b['org']}", sm))
    doc.build(story, onFirstPage=_on_pages, onLaterPages=_on_pages)
    buf.seek(0)
    return buf.getvalue()

def _job_action(row):
    t = row.get("damage_type")
    if t == "crack":
        return "Crack sealing with bituminous emulsion + rubberized sealant, then micro-surfacing overlay."
    if t == "pothole":
        return "Cut & patch: square-cut damaged area, tack coat, compact hot-mix asphalt in layers, seal edges."
    if t == "alligator":
        return "Full-depth removal of distressed layer, geotextile stabilization, dense-graded asphalt overlay."
    return "No repair needed - routine monitoring only."

def _job_cost(row):
    t = row.get("damage_type")
    return {"crack": "₹800–₹1,500 / 100m", "pothole": "₹2,000–₹4,500 / pothole",
            "alligator": "₹8,000–₹15,000 / section"}.get(t, "—")

def make_qr(payload):
    q = qrcode.QRCode(box_size=6, border=2)
    q.add_data(payload)
    q.make(fit=True)
    img = q.make_image(fill_color="#0e7c5b", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf.getvalue()

def make_map_pdf(pts, lat, lon, zoom, area_filter=""):
    """Fetch a static map tile, draw severity markers, return as PDF bytes."""
    import urllib.request
    import math
    W, H = 900, 560
    size = 900
    url = (f"https://staticmap.openstreetmap.de/staticmap.php?center={lat:.5f},{lon:.5f}"
           f"&zoom={zoom}&size={size}x{size}&maptype=mapnik&markers=&format=png")
    req = urllib.request.Request(url, headers={"User-Agent": "RoadSafe-AI/1.0"})
    try:
        tile = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=25).read())).convert("RGB")
    except Exception:
        tile = Image.new("RGB", (W, H), (238, 244, 246))
    if tile.size != (W, H):
        tile = tile.resize((W, H), Image.LANCZOS)
    n = 2 ** zoom
    xs = (lon + 180.0) / 360.0 * n * 256
    latr = math.radians(lat)
    ys = (1.0 - math.asinh(math.tan(latr)) / math.pi) / 2.0 * n * 256
    draw = None
    for r in pts:
        px = (r["longitude"] + 180.0) / 360.0 * n * 256
        latr2 = math.radians(r["latitude"])
        py = (1.0 - math.asinh(math.tan(latr2)) / math.pi) / 2.0 * n * 256
        mx = int((px - xs) * (W / (n * 256)) + W / 2)
        my = int((py - ys) * (H / (n * 256)) + H / 2)
        if draw is None:
            from PIL import ImageDraw
            draw = ImageDraw.Draw(tile)
        col = {"Critical": (200, 30, 30), "High": (230, 120, 0),
               "Medium": (240, 200, 0), "Low": (40, 160, 90)}.get(r["severity"], (90, 90, 90))
        draw.ellipse([mx - 6, my - 6, mx + 6, my + 6], fill=col, outline=(255, 255, 255), width=2)
    leg = Image.new("RGB", (W, H), (255, 255, 255))
    leg.paste(tile, (0, 0))
    from PIL import ImageDraw as ID2
    dg = ID2.Draw(leg)
    dg.rectangle([12, 12, 210, 88], fill=(255, 255, 255), outline=(200, 200, 200))
    legend = [("Critical", (200, 30, 30)), ("High", (230, 120, 0)),
              ("Medium", (240, 200, 0)), ("Low", (40, 160, 90))]
    for i, (name, col) in enumerate(legend):
        yy = 18 + i * 18
        dg.ellipse([20, yy, 32, yy + 12], fill=col)
        dg.text((38, yy - 2), f"{name} damage", fill=(40, 40, 40))
    buf = io.BytesIO()
    leg.save(buf, format="PNG")
    png_bytes = buf.getvalue()
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=(W + 60, H + 140))
    styles = getSampleStyleSheet()
    title = ParagraphStyle("T", parent=styles["Title"], fontSize=16, textColor=colors.HexColor("#0e7c5b"))
    sm = ParagraphStyle("SM", parent=styles["BodyText"], fontSize=9)
    b = _brand()
    px = 0.845
    map_pixels = [f"{lat:.5f},{lon:.5f} zoom {zoom}",
                  f"{len(pts)} damage markers shown",
                  f"Static map © OpenStreetMap contributors"]
    story = [Paragraph("RoadSafe AI - Damage Map", title),
             Paragraph(f"{b['org']} | Center: {lat:.5f}, {lon:.5f} (zoom {zoom}) | {pd.Timestamp.now().strftime('%Y-%m-%d %H:%M')}", sm),
             RLImage(io.BytesIO(png_bytes), width=W * px, height=H * px),
             Spacer(1, 4 * mm),
             Paragraph("; ".join(map_pixels) + " | Legend: colored circles = damage severity around the chosen point.", sm)]
    doc.build(story)
    out.seek(0)
    return out.getvalue()
