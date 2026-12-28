# RoadSafe AI using Computer Vision

Second-year B.Sc. Data Science capstone project. RoadSafe AI is a local Flask web application that uses classical OpenCV image processing to flag potential potholes and other road-surface damage. A trained deep-learning detector is future work.

## Run locally

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000 in a browser. The app creates its local database when run.

See [RoadSafe_AI_Capstone.md](RoadSafe_AI_Capstone.md) and [RoadSafe_AI_Capstone_Report.docx](RoadSafe_AI_Capstone_Report.docx) for project details.
