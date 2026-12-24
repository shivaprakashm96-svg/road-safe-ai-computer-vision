import re
import random
import datetime as dt

INTENTS = [
    (r"pothole|குழி|bump hole", "pothole", "I found information on potholes in your area. Use the Map page to see locations, or run Live Detection to scan a road now."),
    (r"crack|விரிசல்|cracks", "crack", "Crack reports are highlighted on the Map page. Major cracks flagged 'Critical' also trigger alerts."),
    (r"weather|வானிலை|rain|மழை", "weather", "Open the Dashboard - weather for the selected area is shown in the weather card (live from Open-Meteo)."),
    (r"repair|பழுது|fix|maintenance|பராமரிப்பு", "repair", "AI Repair Recommendation: For cracks - bituminous sealant + overlay; for potholes - cut & patch with hot mix asphalt; for alligator cracks - full depth replacement. Check the Maintenance card for current work."),
    (r"report|அறிக்கை|pdf|excel|csv", "report", "You can generate PDF / CSV / Excel reports on the Reports page. Pick an area, choose format, and download. Every report has a QR code."),
    (r"drone|ட்ரோன்", "drone", "Drone mode surveys Coimbatore roads from above. Open the Drone section to start a simulated aerial scan of the Coimbatore zone."),
    (r"prediction|முன்னறிவிப்பு|future|எதிர்கால", "predict", "AI deterioration prediction estimates when a road will reach critical condition. See the Prediction panel on the Dashboard."),
    (r"safe|பாதுகாப்பு|percentage|சதவீதம்", "safe", "Safe road percentage is computed from inspections: Safe+Moderate share of all scans. Latest: check Dashboard stats."),
    (r"history|வரலாறு|past", "history", "All inspections are stored in History with date, image, result, location, status and confidence gauge."),
    (r"scan|scan|camera|கேமரா|webcam", "camera", "Use Live Detection with your webcam or mobile camera. Point at the road - results appear instantly with confidence gauge."),
    (r"login|log in|admin|engineer|user|role", "login", "Login with admin/engineer/public accounts. Admins manage everything, engineers add inspections & reports, public users can view and report."),
    (r"compare|before|after|முன்|பின்", "compare", "Before/After comparison is available on the History page - select any inspection to see the original vs AI overlay."),
    (r"alert|எச்சரிக்கை", "alert", "Alerts notify critical damage and weather risks. They appear in the top bar and on the Dashboard."),
    (r"voice|குரல்|speech", "voice", "Click the mic icon to use voice commands in Tamil (ta-IN) or English (en-IN). Try: 'Show potholes' or 'குழிகளை காட்டு'."),
    (r"qr", "qr", "Every inspection report has a QR code - scan it with your phone to open the report instantly."),
    (r"coimbatore|கோவை|ஊர்", "coimbatore", "Coimbatore zone is fully covered - all streets like Avinashi Road, Sathy Road, RS Puram, Gandhipuram and 60+ areas are on the Map with live conditions."),
    (r"tamil|தமிழ்|translate", "tamil", "இந்த இணையதளம் தமிழ் மற்றும் ஆங்கிலம் இரண்டிலும் உள்ளது. மேல் பட்டியில் மொழி தேர்வு செய்யவும். (This site supports Tamil and English - use the language switcher above.)"),
    (r"hi|hello|வணக்கம்|hey", "greet", "வணக்கம்! Welcome! I can help with road damage info, repairs, reports, drone surveys and predictions. Ask me anything about road safety."),
    (r"thank|நன்றி", "thanks", "You're welcome! Drive safe on Tamil Nadu roads. 😊"),
]

DEF_TA = "தொடர்புடைய தகவலைப் பெற என்னை இன்னும் குறிப்பாகக் கேளுங்கள் (எ.கா. 'குழிகள்', 'அறிக்கை')."
DEF_EN = "Please ask me more specifically - e.g. 'potholes', 'repair', 'report', 'drone', 'prediction'."

def ask(question, lang="en"):
    q = (question or "").lower()
    if re.search(r"[அ-ஹ]", q):
        lang = "ta"
    for pattern, key, answer in INTENTS:
        if re.search(pattern, q):
            return _suffix(answer, lang)
    return DEF_TA if lang == "ta" else DEF_EN

def _suffix(answer, lang):
    if lang == "ta":
        return answer + " (AI உதவியாளர்)"
    return answer + " (AI Assistant)"
