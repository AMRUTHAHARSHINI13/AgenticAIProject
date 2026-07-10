/* ── DOM refs ────────────────────────────────────────────────────────────── */
const form         = document.getElementById("resumeForm");
const dropZone     = document.getElementById("dropZone");
const fileInput    = document.getElementById("resumeFile");
const fileChosen   = document.getElementById("fileChosen");
const resumeText   = document.getElementById("resumeText");
const submitBtn    = document.getElementById("submitBtn");
const btnText      = submitBtn.querySelector(".btn-text");
const btnSpinner   = submitBtn.querySelector(".btn-spinner");
const loader       = document.getElementById("loader");
const errorBanner  = document.getElementById("errorBanner");
const errorMsg     = document.getElementById("errorMsg");
const resultsSection = document.getElementById("resultsSection");
const reviewBody   = document.getElementById("reviewBody");
const scoreValue   = document.getElementById("scoreValue");
const ringBar      = document.getElementById("ringBar");

/* ── Drag & drop ─────────────────────────────────────────────────────────── */
dropZone.addEventListener("dragover", e => { e.preventDefault(); dropZone.classList.add("drag-over"); });
dropZone.addEventListener("dragleave", ()  => dropZone.classList.remove("drag-over"));
dropZone.addEventListener("drop", e => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const file = e.dataTransfer.files[0];
  if (file) setFile(file);
});
dropZone.addEventListener("click", e => {
  if (e.target !== fileInput && !e.target.classList.contains("btn-outline")) {
    fileInput.click();
  }
});
fileInput.addEventListener("change", () => {
  if (fileInput.files[0]) setFile(fileInput.files[0]);
});

function setFile(file) {
  const allowed = [".pdf", ".docx", ".txt"];
  const ext = "." + file.name.split(".").pop().toLowerCase();
  if (!allowed.includes(ext)) {
    showError("Unsupported file type. Please upload a PDF, DOCX, or TXT file.");
    return;
  }
  fileChosen.innerHTML = `
    <svg style="width:16px;height:16px;flex-shrink:0;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;" viewBox="0 0 24 24">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
    </svg>
    ${escapeHtml(file.name)} &nbsp;<span style="font-weight:400;color:var(--muted);">(${formatBytes(file.size)})</span>
    <button type="button" onclick="clearFile()" style="margin-left:auto;background:none;border:none;cursor:pointer;color:var(--muted);font-size:.9rem;">✕</button>
  `;
  fileChosen.classList.remove("hidden");
  resumeText.value = "";
  resumeText.placeholder = "File selected — text paste disabled";
  resumeText.disabled = true;
}

function clearFile() {
  fileInput.value = "";
  fileChosen.classList.add("hidden");
  fileChosen.innerHTML = "";
  resumeText.disabled = false;
  resumeText.placeholder = "Paste your resume content here...\n\nName, contact details, experience, skills, education, etc.";
}

/* ── Form submit ─────────────────────────────────────────────────────────── */
form.addEventListener("submit", async e => {
  e.preventDefault();
  dismissError();

  const hasFile = fileInput.files && fileInput.files[0];
  const hasText = resumeText.value.trim().length > 50;

  if (!hasFile && !hasText) {
    showError("Please upload a resume file or paste your resume text (at least 50 characters).");
    return;
  }

  // UI: loading state
  setLoading(true);

  const fd = new FormData(form);
  // If no file chosen, remove the file field to avoid empty-file confusion
  if (!hasFile) fd.delete("resume_file");

  try {
    const resp = await fetch("/analyse", { method: "POST", body: fd });
    const data = await resp.json();

    if (!resp.ok || data.error) {
      showError(data.error || "An unexpected error occurred.");
      setLoading(false);
      return;
    }

    renderResults(data);
  } catch (err) {
    showError("Network error: " + err.message);
  } finally {
    setLoading(false);
  }
});

/* ── Render results ─────────────────────────────────────────────────────── */
function renderResults(data) {
  // Score ring
  const score = data.score;
  if (score !== null && score !== undefined) {
    scoreValue.textContent = score % 1 === 0 ? score : score.toFixed(1);
    const circumference = 2 * Math.PI * 52;          // r=52 → 326.7
    const pct = Math.min(score / 10, 1);
    const offset = circumference * (1 - pct);
    ringBar.style.strokeDashoffset = offset;
    // colour coding
    if (score >= 8)      ringBar.style.stroke = "var(--green)";
    else if (score >= 6) ringBar.style.stroke = "var(--orange)";
    else                 ringBar.style.stroke = "var(--red)";
  } else {
    scoreValue.textContent = "N/A";
  }

  // Meta description
  const roleNote = data.job_role ? ` for the <strong>${escapeHtml(data.job_role)}</strong> role` : "";
  document.getElementById("metaDesc").innerHTML =
    `Resume analysed${roleNote} using IBM Granite 8b Code Instruct. Scroll down for your full personalised feedback.`;

  // Format markdown-style review into HTML
  reviewBody.innerHTML = formatReview(data.review);

  // Show results, scroll into view
  resultsSection.classList.remove("hidden");
  setTimeout(() => {
    resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 100);
}

/* ── Markdown → HTML formatter ──────────────────────────────────────────── */
const SECTION_CHIPS = {
  "overall score":           "chip-score",
  "strengths":               "chip-strength",
  "areas for improvement":   "chip-improve",
  "missing sections":        "chip-missing",
  "ats optimisation":        "chip-ats",
  "ats optimization":        "chip-ats",
  "rewritten summary":       "chip-summary",
  "top action items":        "chip-action",
};

const SECTION_ICONS = {
  "overall score":           "🏆",
  "strengths":               "✅",
  "areas for improvement":   "🔧",
  "missing sections":        "📋",
  "ats optimisation":        "🤖",
  "ats optimization":        "🤖",
  "rewritten summary":       "✍️",
  "top action items":        "🚀",
};

function formatReview(text) {
  if (!text) return "<p>No review content returned.</p>";

  const lines = text.split("\n");
  let html = "";
  let inUl = false;
  let inOl = false;

  const closeList = () => {
    if (inUl) { html += "</ul>"; inUl = false; }
    if (inOl) { html += "</ol>"; inOl = false; }
  };

  lines.forEach(raw => {
    const line = raw.trimEnd();

    // ## Heading
    if (/^##\s+/.test(line)) {
      closeList();
      const title = line.replace(/^##\s+/, "").replace(/\*\*/g, "");
      const key   = title.toLowerCase();
      let chipClass = "";
      let icon = "";
      for (const [k, v] of Object.entries(SECTION_CHIPS)) {
        if (key.includes(k)) { chipClass = v; break; }
      }
      for (const [k, v] of Object.entries(SECTION_ICONS)) {
        if (key.includes(k)) { icon = v + " "; break; }
      }
      html += `<h2>${icon}${escapeHtml(title)} ${chipClass ? `<span class="${chipClass}">${title.split(" ").slice(-2).join(" ")}</span>` : ""}</h2>`;
      return;
    }

    // # Heading
    if (/^#\s+/.test(line)) {
      closeList();
      html += `<h2>${escapeHtml(line.replace(/^#\s+/, ""))}</h2>`;
      return;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(line)) {
      if (!inUl) { if (inOl) { html += "</ol>"; inOl = false; } html += "<ul>"; inUl = true; }
      html += `<li>${inlineFormat(line.replace(/^[-*•]\s+/, ""))}</li>`;
      return;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      if (!inOl) { if (inUl) { html += "</ul>"; inUl = false; } html += "<ol>"; inOl = true; }
      html += `<li>${inlineFormat(line.replace(/^\d+\.\s+/, ""))}</li>`;
      return;
    }

    // Blank line
    if (line.trim() === "") {
      closeList();
      return;
    }

    // Paragraph
    closeList();
    html += `<p>${inlineFormat(line)}</p>`;
  });

  closeList();
  return html;
}

function inlineFormat(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g,     "<em>$1</em>")
    .replace(/`(.+?)`/g,       "<code>$1</code>");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ── Copy review ─────────────────────────────────────────────────────────── */
function copyReview() {
  const text = reviewBody.innerText;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.getElementById("copyBtn");
    const orig = btn.innerHTML;
    btn.innerHTML = "✓ Copied!";
    btn.style.color = "var(--green)";
    btn.style.borderColor = "var(--green)";
    setTimeout(() => { btn.innerHTML = orig; btn.style.color = ""; btn.style.borderColor = ""; }, 2000);
  });
}

/* ── New analysis ────────────────────────────────────────────────────────── */
function newAnalysis() {
  resultsSection.classList.add("hidden");
  reviewBody.innerHTML = "";
  scoreValue.textContent = "—";
  ringBar.style.strokeDashoffset = "326.7";
  ringBar.style.stroke = "var(--green)";
  clearFile();
  form.reset();
  resumeText.disabled = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ── Error helpers ───────────────────────────────────────────────────────── */
function showError(msg) {
  errorMsg.textContent = msg;
  errorBanner.classList.remove("hidden");
  errorBanner.scrollIntoView({ behavior: "smooth", block: "center" });
}
function dismissError() {
  errorBanner.classList.add("hidden");
}

/* ── Loading state ───────────────────────────────────────────────────────── */
function setLoading(on) {
  submitBtn.disabled = on;
  btnText.classList.toggle("hidden", on);
  btnSpinner.classList.toggle("hidden", !on);
  loader.classList.toggle("hidden", !on);
  if (on) {
    resultsSection.classList.add("hidden");
    loader.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

/* ── Utility ─────────────────────────────────────────────────────────────── */
function formatBytes(bytes) {
  if (bytes < 1024)        return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
