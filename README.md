# AI Resume Reviewer — IBM watsonx.ai

A full-stack web application that analyses resumes using IBM watsonx.ai's Granite 3.3-8b-instruct LLM and provides structured, actionable feedback through a responsive modern UI.

---

## Features

- **File Upload** — drag-and-drop or browse for PDF, DOCX, or TXT resumes (up to 5 MB)
- **Paste Mode** — paste resume text directly into the textarea
- **Target Role** — optionally specify a job role for tailored feedback
- **AI Analysis** via IBM Granite 3.3-8b-instruct covering:
  - Overall Score (out of 10) with animated ring gauge
  - Strengths
  - Areas for Improvement
  - Missing Sections
  - ATS Optimisation Tips
  - Rewritten Professional Summary
  - Top 3 Action Items
- **Responsive UI** — works on desktop, tablet, and mobile

---

## Quick Start

### 1. Install dependencies

```bash
pip install -r requirements.txt
```

### 2. Configure credentials

Edit `config.env` (already created) with your IBM credentials:

```env
IBM_API_KEY=<your-api-key>
IBM_PROJECT_ID=<your-project-id>
IBM_ENDPOINT=https://us-south.ml.cloud.ibm.com
IBM_MODEL_ID=ibm/granite-8b-code-instruct
```

### 3. Run the app

```bash
python app.py
```

Open your browser at **http://localhost:5000**

---

## Project Structure

```
├── app.py                  # Flask backend + watsonx.ai integration
├── config.env              # IBM credentials
├── requirements.txt        # Python dependencies
├── templates/
│   └── index.html          # Main HTML page
└── static/
    ├── css/style.css        # All styles (responsive)
    └── js/app.js            # Frontend logic (drag-drop, fetch, render)
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Main application UI |
| POST | `/analyse` | Analyse resume (multipart form) |
| GET | `/health` | Health check |

### POST `/analyse` Parameters

| Field | Type | Description |
|-------|------|-------------|
| `resume_file` | file | PDF, DOCX, or TXT resume file |
| `resume_text` | string | Resume text (if no file) |
| `job_role` | string | Target job role (optional) |

---

## Tech Stack

- **Backend**: Python 3.10+, Flask 3.0
- **AI**: IBM watsonx.ai, `ibm-watsonx-ai` SDK, Granite 3.3-8b-instruct
- **PDF parsing**: PyPDF2
- **DOCX parsing**: python-docx
- **Frontend**: Vanilla HTML5, CSS3, JavaScript (no frameworks)
