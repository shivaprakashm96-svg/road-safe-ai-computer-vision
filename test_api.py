import io, json, urllib.request
import cv2, numpy as np

# build a synthetic damaged road image
img = np.zeros((480, 640, 3), np.uint8)
img[:] = (62, 62, 62)
cv2.rectangle(img, (60, 60), (580, 100), (110, 110, 110), -1)   # road band
cv2.line(img, (100, 120), (400, 122), (25, 25, 25), 4)           # crack
cv2.line(img, (90, 180), (300, 183), (25, 25, 25), 4)
cv2.line(img, (200, 60), (202, 98), (25, 25, 25), 3)
cv2.circle(img, (300, 260), 32, (15, 15, 15), -1)                # potholes
cv2.circle(img, (460, 340), 22, (15, 15, 15), -1)
cv2.circle(img, (140, 300), 18, (15, 15, 15), -1)
ok, buf = cv2.imencode(".jpg", img)
img_bytes = buf.tobytes()

# login
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor())
req = urllib.request.Request("http://127.0.0.1:5000/api/login",
    data=json.dumps({"username": "engineer", "password": "eng123"}).encode(),
    headers={"Content-Type": "application/json"})
print("login:", opener.open(req).status)

boundary = "----rsai"
parts = []
def field(name, value):
    parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode())
def filep(name, fname, data):
    parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"; filename=\"{fname}\"\r\nContent-Type: image/jpeg\r\n\r\n".encode() + data + b"\r\n")
field("area", "Avinashi Road"); field("source", "camera"); field("notes", "integration test")
filep("image", "road.jpg", img_bytes)
parts.append(f"--{boundary}--\r\n".encode())
body = b"".join(parts)

req = urllib.request.Request("http://127.0.0.1:5000/api/detect", data=body,
    headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
resp = opener.open(req)
d = json.loads(resp.read())
print("DETECT:", json.dumps({k: v for k, v in d["result"].items() if k != "overlay"}))
iid = d["id"]

r = opener.open(f"http://127.0.0.1:5000/api/inspections/{iid}/qr")
print("QR:", r.status, len(r.read()), "bytes")
r = opener.open(f"http://127.0.0.1:5000/api/inspections/{iid}")
detail = json.loads(r.read())
print("DETAIL: has_before=", bool(detail["row"]["image_before"]), "has_after=", bool(detail["row"]["image_after"]))

# drone detect
field2 = lambda n, v: parts.clear()
parts2 = []
fieldp = lambda n, v: parts2.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{n}\"\r\n\r\n{v}\r\n".encode())
fieldp("area", "Peelamedu"); fieldp("source", "drone")
parts2.append(f"--{boundary}--\r\n".encode())
req = urllib.request.Request("http://127.0.0.1:5000/api/detect", data=b"".join(parts2),
    headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
d2 = json.loads(opener.open(req).read())
print("DRONE DETECT:", d2["result"]["severity"], d2["result"]["score"], "potholes=", d2["result"]["stats"]["potholes"])

# report single + pdf + csv
r = opener.open(f"http://127.0.0.1:5000/api/inspections/{iid}/report")
print("SINGLE PDF:", r.status, len(r.read()))
r = opener.open("http://127.0.0.1:5000/api/inspections/1")
print("VIEW REPORT ID1 OK")
