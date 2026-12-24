import cv2, numpy as np, detection

def make_road():
    rnd = np.random.default_rng(7)
    h, w = 480, 640
    img = rnd.normal(82, 9, (h, w, 1))
    # coarse grain (realistic asphalt mottling)
    coarse = cv2.GaussianBlur(rnd.normal(0, 16, (h // 8, w // 8)), (0, 0), 2)
    coarse = np.repeat(np.repeat(coarse, 8, axis=0), 8, axis=1)[:h, :w]
    img = np.clip(img + coarse[..., None], 30, 160).astype(np.uint8)
    return cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    return img

def show(name, res):
    print(f"{name}: type={res['damage_type']} sev={res['severity']} score={res['score']} conf={res['confidence']} "
          f"cracks={res['stats']['cracks']} potholes={res['stats']['potholes']} alligator={res['stats']['alligator']} "
          f"sharp={res['stats']['sharpness']} blurry={res['blurry']}")
    for d in res["damages"][:8]:
        print("   ", d)

# 1. clean road (no damage)
clean = make_road()
ok, b = cv2.imencode(".jpg", clean)
show("CLEAN", detection.analyze_image(b.tobytes()))

# 2. one big pothole, darker than surroundings
pot = make_road()
cv2.circle(pot, (300, 260), 45, (20, 20, 20), -1)
cv2.circle(pot, (300, 260), 46, (30, 30, 30), 2)
ok, b = cv2.imencode(".jpg", pot)
show("POTHOLE", detection.analyze_image(b.tobytes()))

# 3. two long cracks
crk = make_road()
cv2.line(crk, (80, 120), (520, 118), (30, 30, 30), 3)
cv2.line(crk, (100, 200), (540, 205), (30, 30, 30), 3)
ok, b = cv2.imencode(".jpg", crk)
show("CRACKS", detection.analyze_image(b.tobytes()))

# 4. many cracks -> alligator
alg = make_road()
for i in range(14):
    x1 = int(80 + i * 35)
    cv2.line(alg, (x1, 90), (x1 + 40, 260), (30, 30, 30), 2)
    cv2.line(alg, (60, 90 + i * 12), (560, 90 + i * 12), (30, 30, 30), 2)
ok, b = cv2.imencode(".jpg", alg)
show("ALLIGATOR", detection.analyze_image(b.tobytes()))

# 5. blurry image (should warn low sharpness)
blur = cv2.GaussianBlur(pot, (15, 15), 0)
ok, b = cv2.imencode(".jpg", blur)
show("BLURRY", detection.analyze_image(b.tobytes()))
