// ================= FULL PAGE Tamil translator =================
// Dictionary: English phrase -> Tamil. autoTranslate walks all text nodes
// (static + JS-rendered), keeps original text in data-en for switching back.

const TA_PHRASES = {
  // ----- dashboard -----
  "Total Roads Scanned": "மொத்தம் ஸ்கேன் செய்யப்பட்ட சாலைகள்",
  "Coimbatore areas tracked": "கோவை பகுதிகள் கண்காணிக்கப்படுகின்றன",
  "Total Damages": "மொத்த சேதங்கள்",
  "Potholes Detected": "கண்டறியப்பட்ட குழிகள்",
  "Critical Damage": "மிக முக்கியமான சேதம்",
  "needs urgent attention": "அவசர கவனம் தேவை",
  "Safe Road %": "பாதுகாப்பான சாலை %",
  "Safe + Moderate share": "பாதுகாப்பான + மிதமான பங்கு",
  "Damage Types": "சேத வகைகள்",
  "Severity Distribution": "தீவிரத்தன்மை பகிர்வு",
  "Weekly Scans (last 12 weeks)": "வாராந்திர ஸ்கேன்கள் (கடந்த 12 வாரங்கள்)",
  "Live Weather": "நேரடி வானிலை",
  "Road Maintenance Status": "சாலை பராமரிப்பு நிலை",
  "System Alerts": "கணினி எச்சரிக்கைகள்",
  "Critical Damage - Priority List": "முக்கிய சேதம் - முன்னுரிமை பட்டியல்",
  "Admin Security - Owner Only": "நிர்வாக பாதுகாப்பு - உரிமையாளர் மட்டும்",
  "Only you can access admin control": "நிர்வாக கட்டுப்பாட்டை உங்களால் மட்டுமே அணுக முடியும்",
  "Change Password": "கடவுச்சொல்லை மாற்றவும்",
  "Change Access Key": "அணுகல் விசையை மாற்றவும்",
  "Current password": "தற்போதைய கடவுச்சொல்",
  "Current access key": "தற்போதைய அணுகல் விசை",
  "New admin password (min 6)": "புதிய நிர்வாக கடவுச்சொல் (குறைந்தது 6)",
  "New access key (min 6)": "புதிய அணுகல் விசை (குறைந்தது 6)",
  "Password changed": "கடவுச்சொல் மாற்றப்பட்டது",
  "Access key changed - remember it": "அணுகல் விசை மாற்றப்பட்டது - நினைவில் வைத்திருங்கள்",
  "Password": "கடவுச்சொல்",
  "Username": "பயனர்பெயர்",
  "Forgot password?": "கடவுச்சொல்லை மறந்துவிட்டீர்களா?",

  // ----- weather -----
  "Live Weather & Road Risk": "நேரடி வானிலை & சாலை ஆபத்து",
  "Coimbatore zone · Open-Meteo live data": "கோவை மண்டலம் · Open-Meteo நேரடி தரவு",
  "Road Risk Index": "சாலை ஆபத்து குறியீடு",
  "7-Day Forecast": "7 நாள் முன்னறிவிப்பு",
  "Weather Alerts": "வானிலை எச்சரிக்கைகள்",
  "(auto-generated from live data)": "(நேரடி தரவிலிருந்து தானாக உருவாக்கப்பட்டது)",
  "Rain expands potholes & weakens asphalt": "மழை குழிகளை பெரிதாக்கி, நிலக்கீலை பலவீனப்படுத்துகிறது",
  "Check the Prediction page for areas most at risk during monsoon": "பருவமழை காலத்தில் மிகவும் ஆபத்தான பகுதிகளுக்கு முன்னறிவிப்பு பக்கத்தைப் பார்க்கவும்",
  "Humidity": "ஈரப்பதம்",
  "Wind": "காற்று",
  "Rain today": "இன்று மழை",
  "Today range": "இன்றைய வெப்பநிலை வரம்பு",
  "ROAD RISK": "சாலை ஆபத்து",
  "Today": "இன்று",
  "Cached": "சேமித்த தரவு",
  "Conditions favourable for road monitoring & repair work": "சாலை கண்காணிப்பு & பழுது பணிகளுக்கு சாதகமான நிலைமைகள்",
  "Conditions favourable for repairs": "பழுது பணிகளுக்கு சாதகமான நிலைமை",

  // ----- severity / status / risk -----
  "Safe": "பாதுகாப்பானது",
  "Moderate": "மிதமானது",
  "Severe": "கடுமையானது",
  "Critical": "மிக மோசமானது",
  "Open": "திறந்தது",
  "In Progress": "நடந்து கொண்டிருக்கிறது",
  "Repaired": "சரிசெய்யப்பட்டது",
  "Low": "குறைவு",
  "High": "அதிகம்",
  "Extreme": "மிக அதிகம்",

  // ----- map -----
  "Search street / area in Tamil Nadu": "தமிழ்நாட்டில் தெரு/பகுதியைத் தேடுங்கள்",
  "District": "மாவட்டம்",
  "Click a marker for details": "விவரங்களுக்கு மார்க்கரை கிளிக் செய்யவும்",
  "Avg score": "சராசரி மதிப்பெண்",
  "Scans": "ஸ்கேன்கள்",

  // ----- camera / detection -----
  "Start Camera": "கேமரா தொடங்கு",
  "Capture & Detect": "படம் எடுத்து கண்டறி",
  "Upload Image": "படத்தை பதிவேற்று",
  "Area / Street": "பகுதி / தெரு",
  "Notes (optional)": "குறிப்புகள் (விருப்பம்)",
  "Before / After": "முன் / பின்",
  "Before / After Comparison": "முன் / பின் ஒப்பீடு",
  "Original (Before)": "அசல் (முன்)",
  "AI Overlay (After - damage highlighted)": "AI மேலடுக்கு (பின் - சேதம் சிறப்பிக்கப்பட்டது)",
  "QR Code - scan to view this report": "QR குறியீடு - இந்த அறிக்கையை பார்க்க ஸ்கேன் செய்யவும்",
  "Scan with any phone camera → opens this report publicly": "எந்த போன் கேமராவிலும் ஸ்கேன் செய்யவும் → இந்த அறிக்கை பொதுவாக திறக்கும்",
  "Open Public QR Card": "பொது QR அட்டையை திற",
  "Damage & Confidence": "சேதம் & நம்பிக்கை",
  "Damage Score": "சேத மதிப்பெண்",
  "AI Confidence": "AI நம்பிக்கை",
  "Back": "பின்",
  "Detected Damage Details": "கண்டறியப்பட்ட சேத விவரங்கள்",
  "Estimated Size": "மதிப்பிடப்பட்ட அளவு",
  "Detail": "விவரம்",
  "Type": "வகை",
  "Crack": "விரிசல்",
  "Pothole": "குழி",
  "Alligator cracking": "அலிகேட்டர் விரிசல்",
  "cm diameter": "செ.மீ விட்டம்",
  "cm long": "செ.மீ நீளம்",
  "cm network": "செ.மீ வலையமைப்பு",
  "network of interconnected cracks": "இணைந்த விரிசல்களின் வலையமைப்பு",
  "Blurry / low-quality image": "மங்கலான / குறைந்த தர படம்",
  "Take a sharper photo for accurate analysis": "துல்லியமான பகுப்பாய்வுக்கு தெளிவான புகைப்படம் எடுக்கவும்",
  "Road looks clean": "சாலை சுத்தமாக உள்ளது",
  "DETECTED": "கண்டறியப்பட்டது",
  "Found": "கண்டுபிடிக்கப்பட்டது",
  "AI Repair Recommendation": "AI பழுது பரிந்துரை",
  "Open Report": "அறிக்கையை திற",
  "Open Full Report": "முழு அறிக்கையை திற",
  "Download PDF": "PDF பதிவிறக்கு",
  "No damage found": "சேதம் இல்லை",
  "Confidence": "நம்பிக்கை",
  "No image": "படம் இல்லை",
  "Camera access denied": "கேமரா அணுகல் மறுக்கப்பட்டது",
  "Use 'Upload Image' instead": "அதற்கு பதிலாக 'படத்தை பதிவேற்று' பயன்படுத்தவும்",
  "Start the camera first": "முதலில் கேமராவை தொடங்கவும்",
  "no action needed": "எந்த நடவடிக்கையும் தேவையில்லை",
  "Estimated cost": "மதிப்பிடப்பட்ட செலவு",
  "Recommended": "பரிந்துரைக்கப்படுகிறது",
  "repair within": "நாட்களுக்குள் பழுது",
  "schedule repair within": "நாட்களுக்குள் பழுது திட்டமிடு",
  "monitor": "கண்காணிக்கவும்",
  "URGENT:": "அவசரம்:",

  // ----- drone -----
  "Coimbatore Drone Survey": "கோவை ட்ரோன் ஆய்வு",
  "Zone / Street": "மண்டலம் / தெரு",
  "Scan pattern": "ஸ்கேன் முறை",
  "Grid scan (block by block)": "கட்ட ஸ்கேன் (தொகுதி வாரியாக)",
  "Corridor scan (main roads)": "தாழ்வார ஸ்கேன் (முக்கிய சாலைகள்)",
  "Hotspot scan (critical areas)": "ஹாட்ஸ்பாட் ஸ்கேன் (முக்கிய பகுதிகள்)",
  "Start Drone Scan": "ட்ரோன் ஸ்கேன் தொடங்கு",
  "Land": "தரையிறக்கு",
  "Altitude": "உயரம்",
  "Ready": "தயார்",
  "Taking off...": "புறப்படுகிறது...",
  "Drone landed - survey complete": "ட்ரோன் தரையிறங்கியது - ஆய்வு முடிந்தது",
  "Scanning": "ஸ்கேன் செய்கிறது",
  "View": "பார்க்க",

  // ----- history -----
  "Inspection History": "ஆய்வு வரலாறு",
  "No inspections found": "ஆய்வுகள் எதுவும் காணப்படவில்லை",
  "Failed to load": "ஏற்ற முடியவில்லை",
  "Inspection #": "ஆய்வு #",
  "Date": "தேதி",
  "Area": "பகுதி",
  "GPS": "GPS",
  "Weather": "வானிலை",
  "Source": "மூலம்",
  "Notes": "குறிப்புகள்",
  "Status": "நிலை",
  "Severity": "தீவிரத்தன்மை",
  "Confidence %": "நம்பிக்கை %",
  "Actions": "செயல்கள்",

  // ----- reports -----
  "No data yet": "இன்னும் தரவு இல்லை",
  "All Areas": "அனைத்து பகுதிகள்",
  "Every inspection has its own QR code": "ஒவ்வொரு ஆய்வுக்கும் அதன் சொந்த QR குறியீடு உள்ளது",
  "Reports are automated with date, image, result, location, status & confidence": "அறிக்கைகள் தேதி, படம், முடிவு, இடம், நிலை & நம்பிக்கையுடன் தானாக உருவாக்கப்படுகின்றன",

  // ----- predict -----
  "AI Deterioration Prediction": "AI சீரழிவு முன்னறிவிப்பு",
  "Running AI model...": "AI மாதிரி இயங்குகிறது...",
  "Not enough historical data for this area": "இந்த பகுதிக்கு போதுமான வரலாற்று தரவு இல்லை",
  "Run more inspections first": "முதலில் மேலும் ஆய்வுகளை இயக்கவும்",
  "months": "மாதங்கள்",
  "CRITICAL - act now": "மிக மோசமானது - இப்போதே செயல்படுங்கள்",
  "HIGH - schedule repair": "அதிகம் - பழுது திட்டமிடுங்கள்",
  "MEDIUM - monitor": "நடுத்தரம் - கண்காணிக்கவும்",
  "LOW - routine watch": "குறைவு - வழக்கமான கண்காணிப்பு",
  "AI Forecast for": "AI முன்னறிவிப்பு",
  "predicted damage score": "முன்னறிவிக்கப்பட்ட சேத மதிப்பெண்",
  "Now": "இப்போது",
  "Recommendation:": "பரிந்துரை:",
  "Prediction failed": "முன்னறிவிப்பு தோல்வியடைந்தது",
  "Try another area": "வேறு பகுதியை முயற்சிக்கவும்",
  "Without intervention": "தலையீடு இல்லாமல்",
  "about": "சுமார்",
  "This road is expected to stay below critical level": "இந்த சாலை மிக மோசமான நிலைக்கு கீழே இருக்கும் என எதிர்பார்க்கப்படுகிறது",
  "for the next 6 months": "அடுத்த 6 மாதங்களுக்கு",

  // ----- topbar / misc -----
  "Dashboard": "டாஷ்போர்டு",
  "Tamil Nadu Map": "தமிழ்நாடு வரைபடம்",
  "Weather & Road Risk": "வானிலை & சாலை ஆபத்து",
  "Live Camera Detection": "நேரடி கேமரா கண்டறிதல்",
  "Drone Survey - Coimbatore": "ட்ரோன் ஆய்வு - கோவை",
  "Reports": "அறிக்கைகள்",
  "Inspection Report": "ஆய்வு அறிக்கை",
  "Voice commands": "குரல் கட்டளைகள்",
  "Logout": "வெளியேறு",
  "Theme": "தீம்",
  "Listening...": "கேட்கிறேன்...",
  "Admin Access Key (admin only)": "நிர்வாக அணுகல் விசை (நிர்வாகி மட்டும்)",
  "Tamil Nadu Road Damage Detection": "தமிழ்நாடு சாலை சேத கண்டறிதல்",
  "Invalid username or password": "தவறான பயனர்பெயர் அல்லது கடவுச்சொல்",
  "Admin access key required or incorrect": "நிர்வாக அணுகல் விசை தேவை அல்லது தவறானது",
  "Assigned": "ஒப்படைக்கப்பட்டது",
  "Assigned To": "யாருக்கு ஒப்படைக்கப்பட்டது",
  "Assign…": "ஒப்படை…",
  "Notifications": "அறிவிப்புகள்",
  "unread": "படிக்காதவை",
  "Export": "ஏற்றுமதி",
  "CSV (Excel)": "CSV (எக்செல்)",
  "Monthly PDF": "மாதாந்திர PDF",
  "SLA & Repair Performance": "SLA & பழுது செயல்திறன்",
  "Auto-Refresh": "தானியங்கி புதுப்பிப்பு",
  "Audit Trail (last 300 actions)": "தணிக்கை பாதை (கடைசி 300 செயல்கள்)",
  "Data Backup & Restore": "தரவு காப்பு & மீட்டெடுப்பு",
  "Email Alerts (SMTP)": "மின்னஞ்சல் எச்சரிக்கைகள் (SMTP)",
  "SMS Alerts (optional)": "SMS எச்சரிக்கைகள் (விருப்பம்)",
  "Report Branding": "அறிக்கை பிராண்டிங்",
  "Download Backup": "காப்பு பதிவிறக்கு",
  "Restore Backup": "காப்பு மீட்டெடு",
  "Save": "சேமி",
  "Save & Send Test": "சேமித்து சோதனை அனுப்பு",
  "Save & Send Test SMS": "சேமித்து சோதனை SMS அனுப்பு",
  "Enable SMS alerts (critical only)": "SMS எச்சரிக்கைகளை இயக்கு (மிக மோசமானவை மட்டும்)",
  "Phone number with country code (e.g. +91...)": "நாட்டின் குறியீட்டுடன் தொலைபேசி எண் (எ.கா. +91...)",
  "Gateway URL (default textbelt)": "கேட்வே URL (இயல்புநிலை textbelt)",
  "Gateway API key": "கேட்வே API விசை",
  "Share on WhatsApp": "WhatsApp இல் பகிர்",
  "Video": "வீடியோ",
  "Analyzing Video...": "வீடியோ பகுப்பாய்வு...",
};

const HI_PHRASES = {
  // ----- dashboard -----
  "Total Roads Scanned": "कुल स्कैन की गई सड़कें",
  "Coimbatore areas tracked": "कोयंबटूर क्षेत्र ट्रैक किए गए",
  "Total Damages": "कुल क्षति",
  "Potholes Detected": "गड्ढे पाए गए",
  "Critical Damage": "गंभीर क्षति",
  "needs urgent attention": "तुरंत ध्यान देने की आवश्यकता",
  "Safe Road %": "सुरक्षित सड़क %",
  "Safe + Moderate share": "सुरक्षित + मध्यम हिस्सा",
  "Damage Types": "क्षति के प्रकार",
  "Severity Distribution": "गंभीरता वितरण",
  "Weekly Scans (last 12 weeks)": "साप्ताहिक स्कैन (पिछले 12 सप्ताह)",
  "Live Weather": "लाइव मौसम",
  "Road Maintenance Status": "सड़क रखरखाव स्थिति",
  "System Alerts": "सिस्टम अलर्ट",
  "Critical Damage - Priority List": "गंभीर क्षति - प्राथमिकता सूची",
  "Admin Security - Owner Only": "एडमिन सुरक्षा - केवल स्वामी",
  "Only you can access admin control": "केवल आप ही एडमिन नियंत्रण का उपयोग कर सकते हैं",
  "Change Password": "पासवर्ड बदलें",
  "Change Access Key": "एक्सेस कुंजी बदलें",
  "Current password": "वर्तमान पासवर्ड",
  "Current access key": "वर्तमान एक्सेस कुंजी",
  "New admin password (min 6)": "नया एडमिन पासवर्ड (न्यूनतम 6)",
  "New access key (min 6)": "नई एक्सेस कुंजी (न्यूनतम 6)",
  "Password changed": "पासवर्ड बदल दिया गया",
  "Access key changed - remember it": "एक्सेस कुंजी बदल दी गई - इसे याद रखें",
  "Password": "पासवर्ड",
  "Username": "उपयोगकर्ता नाम",

  // ----- weather -----
  "Live Weather & Road Risk": "लाइव मौसम और सड़क जोखिम",
  "Coimbatore zone · Open-Meteo live data": "कोयंबटूर क्षेत्र · Open-Meteo लाइव डेटा",
  "Road Risk Index": "सड़क जोखिम सूचकांक",
  "7-Day Forecast": "7 दिन का पूर्वानुमान",
  "Weather Alerts": "मौसम अलर्ट",
  "(auto-generated from live data)": "(लाइव डेटा से स्वतः बनाया गया)",
  "Rain expands potholes & weakens asphalt": "बारिश गड्ढे बढ़ाती है और सड़क की सतह कमजोर करती है",
  "Check the Prediction page for areas most at risk during monsoon": "मानसून के दौरान सबसे जोखिम वाले क्षेत्रों के लिए पूर्वानुमान पृष्ठ देखें",
  "Humidity": "नमी",
  "Wind": "हवा",
  "Rain today": "आज बारिश",
  "Today range": "आज का तापमान दायरा",
  "ROAD RISK": "सड़क जोखिम",
  "Today": "आज",
  "Cached": "कैश्ड",
  "Conditions favourable for road monitoring & repair work": "सड़क निगरानी और मरम्मत के लिए अनुकूल परिस्थितियाँ",
  "Conditions favourable for repairs": "मरम्मत के लिए अनुकूल परिस्थितियाँ",

  // ----- severity / status / risk -----
  "Safe": "सुरक्षित",
  "Moderate": "मध्यम",
  "Severe": "गंभीर",
  "Critical": "गंभीरतम",
  "Open": "खुला",
  "In Progress": "प्रगति में",
  "Repaired": "मरम्मत हो गई",
  "Assigned": "सौंपा गया",
  "Low": "कम",
  "High": "उच्च",
  "Extreme": "अत्यधिक",

  // ----- map -----
  "Search street / area in Tamil Nadu": "तमिलनाडु में सड़क/क्षेत्र खोजें",
  "District": "जिला",
  "Click a marker for details": "विवरण के लिए मार्कर पर क्लिक करें",
  "Avg score": "औसत स्कोर",
  "Scans": "स्कैन",

  // ----- camera / detection -----
  "Start Camera": "कैमरा शुरू करें",
  "Capture & Detect": "फोटो लें और जांचें",
  "Upload Image": "फोटो अपलोड करें",
  "Area / Street": "क्षेत्र / सड़क",
  "Notes (optional)": "नोट (वैकल्पिक)",
  "Before / After": "पहले / बाद में",
  "Before / After Comparison": "पहले / बाद में तुलना",
  "Original (Before)": "मूल (पहले)",
  "AI Overlay (After - damage highlighted)": "AI ओवरले (बाद - क्षति हाइलाइट की गई)",
  "QR Code - scan to view this report": "QR कोड - यह रिपोर्ट देखने के लिए स्कैन करें",
  "Scan with any phone camera → opens this report publicly": "किसी भी फोन कैमरे से स्कैन करें → यह रिपोर्ट सार्वजनिक रूप से खुलती है",
  "Open Public QR Card": "सार्वजनिक QR कार्ड खोलें",
  "Damage & Confidence": "क्षति और विश्वास",
  "Damage Score": "क्षति स्कोर",
  "AI Confidence": "AI विश्वास",
  "Back": "वापस",
  "Detected Damage Details": "पाई गई क्षति का विवरण",
  "Estimated Size": "अनुमानित आकार",
  "Detail": "विवरण",
  "Type": "प्रकार",
  "Crack": "दरार",
  "Pothole": "गड्ढा",
  "Alligator cracking": "मगरमच्छ दरार",
  "cm diameter": "से.मी. व्यास",
  "cm long": "से.मी. लंबा",
  "cm network": "से.मी. नेटवर्क",
  "network of interconnected cracks": "आपस में जुड़ी दरारों का नेटवर्क",
  "Blurry / low-quality image": "धुंधली / कम गुणवत्ता वाली फोटो",
  "Take a sharper photo for accurate analysis": "सटीक विश्लेषण के लिए साफ फोटो लें",
  "Road looks clean": "सड़क साफ दिख रही है",
  "DETECTED": "पाया गया",
  "Found": "पाया गया",
  "AI Repair Recommendation": "AI मरम्मत सिफारिश",
  "Open Report": "रिपोर्ट खोलें",
  "Open Full Report": "पूरी रिपोर्ट खोलें",
  "Download PDF": "PDF डाउनलोड करें",
  "No damage found": "कोई क्षति नहीं मिली",
  "Confidence": "विश्वास",
  "No image": "कोई फोटो नहीं",
  "Camera access denied": "कैमरा एक्सेस अस्वीकृत",
  "Use 'Upload Image' instead": "इसके बजाय 'फोटो अपलोड करें' का उपयोग करें",
  "Start the camera first": "पहले कैमरा शुरू करें",
  "no action needed": "कोई कार्रवाई आवश्यक नहीं",
  "Estimated cost": "अनुमानित लागत",
  "Recommended": "अनुशंसित",
  "repair within": "दिनों के भीतर मरम्मत",
  "schedule repair within": "दिनों के भीतर मरम्मत निर्धारित करें",
  "monitor": "निगरानी",
  "URGENT:": "अति आवश्यक:",
  "Video": "वीडियो",
  "Analyzing Video...": "वीडियो का विश्लेषण हो रहा है...",

  // ----- drone -----
  "Coimbatore Drone Survey": "कोयंबटूर ड्रोन सर्वेक्षण",
  "Zone / Street": "क्षेत्र / सड़क",
  "Scan pattern": "स्कैन पैटर्न",
  "Grid scan (block by block)": "ग्रिड स्कैन (ब्लॉक दर ब्लॉक)",
  "Corridor scan (main roads)": "कॉरिडोर स्कैन (मुख्य सड़कें)",
  "Hotspot scan (critical areas)": "हॉटस्पॉट स्कैन (गंभीर क्षेत्र)",
  "Start Drone Scan": "ड्रोन स्कैन शुरू करें",
  "Land": "उतारो",
  "Altitude": "ऊंचाई",
  "Ready": "तैयार",
  "Taking off...": "उड़ान भर रहा है...",
  "Drone landed - survey complete": "ड्रोन उतरा - सर्वेक्षण पूरा",
  "Scanning": "स्कैन हो रहा है",
  "View": "देखें",

  // ----- history -----
  "Inspection History": "निरीक्षण इतिहास",
  "No inspections found": "कोई निरीक्षण नहीं मिला",
  "Failed to load": "लोड नहीं हो सका",
  "Inspection #": "निरीक्षण #",
  "Date": "दिनांक",
  "Area": "क्षेत्र",
  "GPS": "GPS",
  "Weather": "मौसम",
  "Source": "स्रोत",
  "Notes": "नोट",
  "Status": "स्थिति",
  "Severity": "गंभीरता",
  "Confidence %": "विश्वास %",
  "Actions": "कार्रवाइयाँ",
  "Assigned To": "किसे सौंपा गया",
  "Assign…": "सौंपें…",

  // ----- reports -----
  "No data yet": "अभी तक कोई डेटा नहीं",
  "All Areas": "सभी क्षेत्र",
  "Every inspection has its own QR code": "हर निरीक्षण का अपना QR कोड होता है",
  "Reports are automated with date, image, result, location, status & confidence": "रिपोर्ट दिनांक, फोटो, परिणाम, स्थान, स्थिति और विश्वास के साथ स्वतः बनती हैं",

  // ----- predict -----
  "AI Deterioration Prediction": "AI क्षति पूर्वानुमान",
  "Running AI model...": "AI मॉडल चल रहा है...",
  "Not enough historical data for this area": "इस क्षेत्र के लिए पर्याप्त ऐतिहासिक डेटा नहीं",
  "Run more inspections first": "पहले और निरीक्षण करें",
  "months": "महीने",
  "CRITICAL - act now": "गंभीरतम - अभी कार्रवाई करें",
  "HIGH - schedule repair": "उच्च - मरम्मत निर्धारित करें",
  "MEDIUM - monitor": "मध्यम - निगरानी करें",
  "LOW - routine watch": "कम - नियमित देखभाल",
  "AI Forecast for": "AI पूर्वानुमान",
  "predicted damage score": "अनुमानित क्षति स्कोर",
  "Now": "अभी",
  "Recommendation:": "सिफारिश:",
  "Prediction failed": "पूर्वानुमान विफल",
  "Try another area": "दूसरा क्षेत्र आज़माएं",
  "Without intervention": "बिना हस्तक्षेप के",
  "about": "लगभग",
  "This road is expected to stay below critical level": "यह सड़क गंभीर स्तर से नीचे रहने की उम्मीद है",
  "for the next 6 months": "अगले 6 महीनों के लिए",

  // ----- topbar / misc -----
  "Dashboard": "डैशबोर्ड",
  "Tamil Nadu Map": "तमिलनाडु नक्शा",
  "Weather & Road Risk": "मौसम और सड़क जोखिम",
  "Live Camera Detection": "लाइव कैमरा जांच",
  "Drone Survey - Coimbatore": "ड्रोन सर्वेक्षण - कोयंबटूर",
  "Reports": "रिपोर्ट",
  "Inspection Report": "निरीक्षण रिपोर्ट",
  "Voice commands": "आवाज़ आदेश",
  "Logout": "लॉगआउट",
  "Theme": "थीम",
  "Listening...": "सुन रहा हूँ...",
  "Admin Access Key (admin only)": "एडमिन एक्सेस कुंजी (केवल एडमिन)",
  "Tamil Nadu Road Damage Detection": "तमिलनाडु सड़क क्षति पहचान",
  "Invalid username or password": "गलत उपयोगकर्ता नाम या पासवर्ड",
  "Admin access key required or incorrect": "एडमिन एक्सेस कुंजी आवश्यक या गलत",
  "Notifications": "सूचनाएँ",
  "unread": "अपठित",
  "Export": "निर्यात",
  "CSV (Excel)": "CSV (एक्सेल)",
  "Monthly PDF": "मासिक PDF",
  "SLA & Repair Performance": "SLA और मरम्मत प्रदर्शन",
  "Auto-Refresh": "ऑटो-रिफ्रेश",
  "Audit Trail (last 300 actions)": "ऑडिट ट्रेल (पिछली 300 क्रियाएँ)",
  "Data Backup & Restore": "डेटा बैकअप और रिस्टोर",
  "Email Alerts (SMTP)": "ईमेल अलर्ट (SMTP)",
  "SMS Alerts (optional)": "SMS अलर्ट (वैकल्पिक)",
  "Report Branding": "रिपोर्ट ब्रांडिंग",
  "Download Backup": "बैकअप डाउनलोड करें",
  "Restore Backup": "बैकअप रिस्टोर करें",
  "Save": "सेव करें",
  "Save & Send Test": "सेव करें और परीक्षण भेजें",
  "Save & Send Test SMS": "सेव करें और परीक्षण SMS भेजें",
  "Enable SMS alerts (critical only)": "SMS अलर्ट सक्षम करें (केवल गंभीर)",
  "Phone number with country code (e.g. +91...)": "देश कोड के साथ फोन नंबर (जैसे +91...)",
  "Gateway URL (default textbelt)": "गेटवे URL (डिफ़ॉल्ट textbelt)",
  "Gateway API key": "गेटवे API कुंजी",
  "Share on WhatsApp": "WhatsApp पर साझा करें",
  "Open Public QR Card": "सार्वजनिक QR कार्ड खोलें",
};

const HI_PLACEHOLDERS = {
  "🔍 Search street / area in Tamil Nadu, e.g. Avinashi Road, RS Puram...": "🔍 तमिलनाडु में सड़क/क्षेत्र खोजें, जैसे अविनाशी रोड, RS पुरम...",
  "e.g. Near bus stop, heavy traffic": "जैसे बस स्टॉप के पास, भारी यातायात",
};

const HI_TITLES = { "Voice commands": "आवाज़ आदेश", "Theme": "थीम", "Logout": "लॉगआउट" };

const TA_PLACEHOLDERS = {
  "🔍 Search street / area in Tamil Nadu, e.g. Avinashi Road, RS Puram...": "🔍 தமிழ்நாட்டில் தெரு/பகுதியைத் தேடுங்கள், எ.கா. அவிநாசி சாலை, ஆர்.எஸ். புரம்...",
  "e.g. Near bus stop, heavy traffic": "எ.கா. பேருந்து நிறுத்தம் அருகில், அதிக போக்குவரத்து",
};

const TA_TITLES = { "Voice commands": "குரல் கட்டளைகள்", "Theme": "தீம்", "Logout": "வெளியேறு" };

const _DICTS = {
  ta: { phrases: TA_PHRASES, placeholders: TA_PLACEHOLDERS, titles: TA_TITLES },
  hi: { phrases: HI_PHRASES, placeholders: HI_PLACEHOLDERS, titles: HI_TITLES },
};

const _reCache = {};
function langRegex(lang) {
  if (_reCache[lang]) return _reCache[lang];
  const keys = Object.keys(_DICTS[lang].phrases).sort((a, b) => b.length - a.length)
    .map(k => {
      const esc = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const trail = /[\w]$/.test(k) ? "(?![\\w])" : "";
      return "(?<![\\w])" + esc + trail;
    });
  _reCache[lang] = new RegExp("(" + keys.join("|") + ")", "gi");
  return _reCache[lang];
}
const _maps = {};
for (const L in _DICTS) {
  _maps[L] = Object.fromEntries(Object.entries(_DICTS[L].phrases).map(([k, v]) => [k.toLowerCase(), v]));
}
const langText = (s, lang) => {
  const d = _DICTS[lang];
  if (!d) return s;
  return s.replace(langRegex(lang), m => _maps[lang][m.toLowerCase()] || m);
};

// text nodes have no attributes -> store originals in a WeakMap
const _orig = new WeakMap();

function autoTranslate(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const p = n.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (["SCRIPT", "STYLE", "TEXTAREA"].includes(p.tagName)) return NodeFilter.FILTER_REJECT;
      if (p.tagName === "INPUT") return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(n => {
    const s = n.nodeValue;
    if (!s || !s.trim()) return;
    const lang = state && state.lang;
    if (_DICTS[lang]) {
      if (!_orig.has(n)) _orig.set(n, s);
      const tr = langText(_orig.get(n), lang);
      if (tr !== n.nodeValue) n.nodeValue = tr;
    } else if (_orig.has(n)) {
      n.nodeValue = _orig.get(n);
    }
  });
  root.querySelectorAll("[placeholder]").forEach(el => {
    const ph = el.getAttribute("placeholder");
    if (!ph) return;
    if (_DICTS[state.lang]) {
      if (!el.hasAttribute("data-en-ph")) el.setAttribute("data-en-ph", ph);
      const en = el.getAttribute("data-en-ph");
      const dict = _DICTS[state.lang];
      el.setAttribute("placeholder", dict.placeholders[en] || langText(en, state.lang));
    } else if (el.hasAttribute("data-en-ph")) el.setAttribute("placeholder", el.getAttribute("data-en-ph"));
  });
  root.querySelectorAll("[title]").forEach(el => {
    const ti = el.getAttribute("title");
    if (!ti) return;
    if (_DICTS[state.lang]) {
      if (!el.hasAttribute("data-en-t")) el.setAttribute("data-en-t", ti);
      const dict = _DICTS[state.lang];
      el.setAttribute("title", dict.titles[el.getAttribute("data-en-t")] || el.getAttribute("data-en-t"));
    } else if (el.hasAttribute("data-en-t")) el.setAttribute("title", el.getAttribute("data-en-t"));
  });
}

// auto-translate dynamic content (history rows, drone cards, chat replies...)
if (typeof MutationObserver !== "undefined" && typeof window !== "undefined") {
  new MutationObserver(muts => {
    try {
      const st = window.state;
      if (!st || !_DICTS[st.lang]) return;
      muts.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) autoTranslate(n); }));
    } catch (e) { console.error("auto-translate:", e); }
  }).observe(document.body, { childList: true, subtree: true });
}
