import io
import math
import numpy as np
import cv2

SEVERITY_LEVELS = ["Safe", "Moderate", "Severe", "Critical"]

def _label(score):
    if score < 40: return "Safe"
    if score < 60: return "Moderate"
    if score < 80: return "Severe"
    return "Critical"

def _damage_type(cracks, potholes, alligator, crack_len, pothole_area, total_px):
    if potholes and pothole_area > crack_len:
        return "pothole"
    if alligator:
        return "alligator"
    if cracks:
        return "crack"
    if potholes:
        return "pothole"
    return "none"

def _approx_cm(px, img_w):
    # assume photo covers ~3.5 m road width
    cm_per_px = 350.0 / max(1, img_w)
    return px * cm_per_px

def analyze_image(image_bytes):
    """CV pipeline with contrast enhancement + adaptive thresholds.
    Returns score, damage_type, severity, confidence, per-damage list and overlay."""
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Invalid image")
    h, w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    total_px = h * w

    # ---- image quality: sharpness via Laplacian variance ----
    lap_var = cv2.Laplacian(gray, cv2.CV_64F).var()
    sharp = min(1.0, lap_var / 500.0)

    # ---- preprocessing: denoise FIRST (bilateral preserves edges), then CLAHE ----
    den = cv2.bilateralFilter(gray, 7, 50, 50)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enh = clahe.apply(den)

    # ---------------- POTHOLES ----------------
    # global Otsu darkness (primary) + gentle adaptive (secondary) - shadow/sunlight immune
    _, gdark = cv2.threshold(enh, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    pth_mask = gdark.copy()
    am = cv2.adaptiveThreshold(enh, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 51, 12)
    pth_mask = cv2.bitwise_or(pth_mask, am)
    pth_mask = cv2.morphologyEx(pth_mask, cv2.MORPH_CLOSE,
                                cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    pth_cnts, _ = cv2.findContours(pth_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    potholes = []
    pothole_area = 0.0
    max_allowed = total_px * 0.30
    for cnt in pth_cnts:
        area = cv2.contourArea(cnt)
        if area < 300 or area > max_allowed:
            continue
        x, y, bw, bh = cv2.boundingRect(cnt)
        fill = area / max(1.0, bw * bh)
        if fill < 0.4:
            continue
        region = gray[y:y + bh, x:x + bw]
        if region.size == 0:
            continue
        blob_mean = float(np.mean(region))
        pad = 18
        ring = gray[max(0, y - pad):y + bh + pad, max(0, x - pad):x + bw + pad]
        ring_mean = float(np.mean(ring))
        if ring_mean <= 1 or blob_mean / ring_mean > 0.78:
            continue
        diam_px = math.sqrt(area) * 1.13
        potholes.append({"x": x, "y": y, "w": bw, "h": bh, "area_px": area,
                         "diam_px": diam_px, "depth": 1 - blob_mean / ring_mean})
        pothole_area += area

    def _inside_pothole(cx, cy):
        for p in potholes:
            if p["x"] - 4 <= cx <= p["x"] + p["w"] + 4 and p["y"] - 4 <= cy <= p["y"] + p["h"] + 4:
                return True
        return False

    # ---------------- CRACKS (line black-hat, robust on textured asphalt) ----------------
    def _line_kernels(size=21):
        base = np.zeros((size, size), np.uint8)
        cv2.line(base, (0, size // 2), (size - 1, size // 2), 1, 2)
        for ang in (0, 45, 90, 135):
            m = cv2.getRotationMatrix2D((size / 2 - 0.5, size / 2 - 0.5), ang, 1.0)
            yield cv2.warpAffine(base, m, (size, size), flags=cv2.INTER_NEAREST)

    line_mask = np.zeros_like(enh)
    for k in _line_kernels():
        closed = cv2.morphologyEx(enh, cv2.MORPH_CLOSE, k)
        line_mask = cv2.bitwise_or(line_mask, cv2.subtract(closed, enh))
    _, lth = cv2.threshold(line_mask, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    _, lth_fixed = cv2.threshold(line_mask, 20, 255, cv2.THRESH_BINARY)
    line_coverage = cv2.countNonZero(lth_fixed) / total_px
    lth = cv2.morphologyEx(lth, cv2.MORPH_OPEN,
                           cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    crack_cnts, _ = cv2.findContours(lth, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    cracks = []
    crack_len = 0.0
    for cnt in crack_cnts:
        area = cv2.contourArea(cnt)
        if area < 80:
            continue
        x, y, bw, bh = cv2.boundingRect(cnt)
        if min(bw, bh) < 2:
            continue
        elong = max(bw, bh) / max(1.0, min(bw, bh))
        length = cv2.arcLength(cnt, False)
        if elong > 4.0 and length >= 20 and min(bw, bh) < 12:
            if _inside_pothole(x + bw / 2, y + bh / 2):
                continue
            cracks.append({"x": x, "y": y, "w": bw, "h": bh, "len_px": length, "elong": round(elong, 1)})
            crack_len += length

    # ---------------- ALLIGATOR (dense network of short interconnected cracks) ----------------
    avg_len = crack_len / len(cracks) if cracks else 0
    network = line_coverage > 0.12
    alligator = network or (len(cracks) >= 10 and avg_len < 70) or crack_len > (h + w) * 1.2

    # ---------------- SCORING ----------------
    frac_p = pothole_area / total_px
    crack_score_part = min(30.0, crack_len / (h + w) * 45.0)
    pothole_score_part = min(50.0, frac_p * 2600.0)
    alligator_part = min(60.0, line_coverage * 250.0 + 10.0) if alligator else 0.0
    score = int(min(99, max(3, 10 + pothole_score_part + crack_score_part + alligator_part)))

    dmg = _damage_type(len(cracks), len(potholes), alligator, crack_len, pothole_area, total_px)
    if dmg == "none":
        score = min(score, 18)

    # confidence: sharpness + feature evidence, honestly capped
    features = len(cracks) + len(potholes)
    conf = 0.45 + 0.06 * features + 0.35 * sharp
    conf = round(min(0.94, max(0.45, conf)), 2)

    # ---------------- overlay with labeled boxes ----------------
    colored = img.copy()
    for c in cracks:
        cv2.rectangle(colored, (c["x"], c["y"]), (c["x"] + c["w"], c["y"] + c["h"]), (0, 0, 255), 2)
        clen = _approx_cm(c["len_px"], w)
        cv2.putText(colored, f"Crack ~{int(clen)}cm", (c["x"], max(14, c["y"] - 5)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 0, 255), 1, cv2.LINE_AA)
    for p in potholes:
        cv2.rectangle(colored, (p["x"], p["y"]), (p["x"] + p["w"], p["y"] + p["h"]), (255, 165, 0), 2)
        dc = int(_approx_cm(p["diam_px"], w))
        cv2.putText(colored, f"Pothole ~{dc}cm", (p["x"], max(14, p["y"] - 5)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 165, 0), 1, cv2.LINE_AA)
    if alligator:
        cv2.putText(colored, "ALLIGATOR CRACKING", (12, 24),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 0, 255), 2, cv2.LINE_AA)
    ok, buf = cv2.imencode(".jpg", colored, [cv2.IMWRITE_JPEG_QUALITY, 82])
    overlay = buf.tobytes()

    damages = []
    for c in cracks:
        damages.append({"type": "crack", "size_cm": int(_approx_cm(c["len_px"], w)), "elong": c["elong"]})
    for p in potholes:
        damages.append({"type": "pothole", "size_cm": int(_approx_cm(p["diam_px"], w)),
                        "depth_ratio": round(p["depth"], 2)})
    if alligator:
        net_px = crack_len if crack_len else line_coverage * total_px
        damages.insert(0, {"type": "alligator",
                           "size_cm": min(2000, int(_approx_cm(net_px, w)))})

    stats = {
        "cracks": len(cracks), "potholes": len(potholes),
        "crack_length_px": int(crack_len), "pothole_area_px": int(pothole_area),
        "sharpness": round(float(sharp), 2), "alligator": alligator,
    }
    result = {
        "score": score,
        "damage_type": dmg,
        "severity": _label(score),
        "confidence": float(conf),
        "overlay": overlay,
        "stats": stats,
        "damages": damages,
        "blurry": bool(sharp < 0.18),
    }
    return _json_safe(result)

def _json_safe(o):
    if isinstance(o, dict):
        return {k: _json_safe(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_json_safe(v) for v in o]
    if isinstance(o, np.floating):
        return float(o)
    if isinstance(o, np.integer):
        return int(o)
    return o

def predict_deterioration(points, days=180):
    """points: list of (days_ago, score). Fit logistic growth curve,
    return future scores + estimated months to critical (score>=80)."""
    if not points:
        return None
    x = np.array([p[0] for p in points], dtype=float)
    y = np.array([p[1] for p in points], dtype=float)
    if len(points) < 2 or np.max(y) <= np.min(y):
        return None
    t = -x  # negative days -> past, 0 -> today
    L = 100.0
    k, t0 = 0.02, 20.0
    for _ in range(400):
        z = k * (t - t0)
        p = L / (1 + np.exp(-z))
        err = p - y
        dk = np.sum(err * p * (1 - p / L) * (t - t0))
        dt0 = np.sum(err * p * (1 - p / L) * (-k))
        k -= 0.00002 * dk
        t0 -= 0.00002 * dt0
        k = min(max(k, 0.0001), 0.2)
    future = {}
    for f in range(30, days + 1, 30):
        val = L / (1 + np.exp(-k * (f - t0)))
        future[f] = int(min(99, val))
    months = None
    for f in range(30, days + 1, 30):
        if future[f] >= 80:
            months = round(f / 30.0, 1)
            break
    today = L / (1 + np.exp(-k * (-t0)))
    return {
        "k": round(k, 4), "t0": round(t0, 1),
        "today_score": int(min(99, today)),
        "months_to_critical": months,
        "future": future,
    }

def thumbnail_b64(image_bytes, max_w=420):
    """Small JPEG thumbnail as base64 for gallery grids."""
    import base64
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return None
    h, w = img.shape[:2]
    if w > max_w:
        img = cv2.resize(img, (max_w, int(h * max_w / w)), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 70])
    if not ok:
        return None
    return base64.b64encode(buf.tobytes()).decode()
