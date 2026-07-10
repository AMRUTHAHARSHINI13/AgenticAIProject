import os
import io
import re
from flask import Flask, request, jsonify, render_template
from dotenv import load_dotenv
from ibm_watsonx_ai import APIClient, Credentials
from ibm_watsonx_ai.foundation_models import ModelInference
from ibm_watsonx_ai.metanames import GenTextParamsMetaNames as GenParams

# PDF / DOCX parsing
try:
    import PyPDF2
except ImportError:
    PyPDF2 = None

try:
    from docx import Document as DocxDocument
except ImportError:
    DocxDocument = None

# ── Load config ──────────────────────────────────────────────────────────────
load_dotenv("config.env")

IBM_API_KEY    = os.getenv("IBM_API_KEY")
IBM_PROJECT_ID = os.getenv("IBM_PROJECT_ID")
IBM_ENDPOINT   = os.getenv("IBM_ENDPOINT", "https://us-south.ml.cloud.ibm.com")
IBM_MODEL_ID   = os.getenv("IBM_MODEL_ID",  "ibm/granite-8b-code-instruct")

# ── Flask app ─────────────────────────────────────────────────────────────────
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024   # 5 MB upload limit


# ── watsonx.ai client (lazy singleton) ───────────────────────────────────────
_model = None

def get_model() -> ModelInference:
    global _model
    if _model is None:
        credentials = Credentials(
            url=IBM_ENDPOINT,
            api_key=IBM_API_KEY,
        )
        client = APIClient(credentials)
        _model = ModelInference(
            model_id=IBM_MODEL_ID,
            credentials=credentials,
            project_id=IBM_PROJECT_ID,
            params={
                GenParams.MAX_NEW_TOKENS: 1500,
                GenParams.TEMPERATURE:    0.4,
                GenParams.TOP_P:          0.9,
                GenParams.REPETITION_PENALTY: 1.1,
            },
        )
    return _model


# ── Text extraction helpers ───────────────────────────────────────────────────
def extract_text_from_pdf(file_bytes: bytes) -> str:
    if PyPDF2 is None:
        raise RuntimeError("PyPDF2 is not installed.")
    reader = PyPDF2.PdfReader(io.BytesIO(file_bytes))
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n".join(pages).strip()


def extract_text_from_docx(file_bytes: bytes) -> str:
    if DocxDocument is None:
        raise RuntimeError("python-docx is not installed.")
    doc = DocxDocument(io.BytesIO(file_bytes))
    return "\n".join(p.text for p in doc.paragraphs).strip()


def extract_resume_text(file) -> str:
    filename = file.filename.lower()
    data = file.read()
    if filename.endswith(".pdf"):
        return extract_text_from_pdf(data)
    elif filename.endswith(".docx"):
        return extract_text_from_docx(data)
    elif filename.endswith(".txt"):
        return data.decode("utf-8", errors="ignore").strip()
    else:
        raise ValueError("Unsupported file type. Upload PDF, DOCX, or TXT.")


# ── Prompt builder ────────────────────────────────────────────────────────────
SYSTEM_PROMPT = """You are an expert HR recruiter and career coach with 15+ years of experience reviewing resumes across all industries. 
Analyse the provided resume and return a structured, actionable review."""

def build_prompt(resume_text: str, job_role: str = "") -> str:
    role_context = f"The candidate is targeting the role: **{job_role}**." if job_role.strip() else ""
    return f"""{SYSTEM_PROMPT}

{role_context}

=== RESUME TEXT ===
{resume_text[:4000]}
===================

Provide a comprehensive resume review in the following exact format:

## Overall Score
Rate the resume out of 10 and justify the score in 1-2 sentences.

## Strengths
List 3-5 specific strengths found in this resume as bullet points.

## Areas for Improvement
List 4-6 specific, actionable improvement suggestions as bullet points.

## Missing Sections
Identify any important sections that are missing or underdeveloped (e.g., Summary, Skills, Certifications, Projects).

## ATS Optimisation Tips
Provide 3-4 tips to improve the resume's compatibility with Applicant Tracking Systems.

## Rewritten Summary
Write an improved professional summary (3-4 sentences) based on the candidate's experience.

## Top Action Items
List the 3 most impactful changes the candidate should make immediately, numbered 1-3.

Be specific, constructive, and professional. Reference actual content from the resume where possible.
"""


# ── Routes ────────────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/analyse", methods=["POST"])
def analyse():
    # ── 1. Parse input ────────────────────────────────────────────────────────
    resume_text = ""
    job_role    = request.form.get("job_role", "").strip()

    if "resume_file" in request.files and request.files["resume_file"].filename:
        try:
            resume_text = extract_resume_text(request.files["resume_file"])
        except Exception as exc:
            return jsonify({"error": str(exc)}), 400

    if not resume_text:
        resume_text = request.form.get("resume_text", "").strip()

    if len(resume_text) < 50:
        return jsonify({"error": "Resume content is too short. Please provide a complete resume."}), 400

    # ── 2. Call watsonx.ai ────────────────────────────────────────────────────
    try:
        model  = get_model()
        prompt = build_prompt(resume_text, job_role)
        result = model.generate_text(prompt=prompt)
    except Exception as exc:
        return jsonify({"error": f"IBM watsonx.ai error: {str(exc)}"}), 500

    # ── 3. Extract score for the response ─────────────────────────────────────
    score = None
    score_match = re.search(r"\b([0-9](?:\.\d)?|10)\s*/\s*10\b", result)
    if score_match:
        try:
            score = float(score_match.group(1))
        except ValueError:
            pass

    return jsonify({
        "review":   result,
        "score":    score,
        "job_role": job_role,
    })


@app.route("/health")
def health():
    return jsonify({"status": "ok", "model": IBM_MODEL_ID})


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
