# SRS-Generator

## AI-Powered SRS Generator with SRS-Implementation Consistency Analysis

A requirements-engineering assistant that turns a Business Requirements Document (BRD) into a clean, numbered Software Requirements Specification (SRS), and then keeps that SRS up to date as decisions change in meetings and e-mails.

The system works in five stages:

- **Analyse** — the uploaded BRD is checked for vague, incomplete, conflicting and duplicate requirements, and for missing topics.
- **Clarify** — the user answers a short chat of at most six questions.
- **Review** — every requirement is approved, edited or rejected, and the approved set becomes SRS v1.0.
- **Track changes** — a Microsoft Teams transcript (`.vtt`) or an e-mail is read and change proposals are extracted.
- **Version** — a reviewer approves each change and the SRS version is raised automatically (for example v1.0 to v2.0).

The application shows not only the final document but also the reason behind every flag, the source sentence of every proposed change and the full version history.

> **Important:** This project is an academic mini-project prototype. The analysis is rule-based and supports the reviewer; it does not replace human judgement. Always have a person verify the SRS before it is used for development.

---

## About

In many projects the BRD is written in everyday language. It contains words such as "fast" or "user-friendly" without a measurable target, requirements that contradict each other, and the same requirement stated twice. After the SRS is approved, decisions taken in meetings and e-mails are often never written back into it, so the document and the real agreement drift apart.

This project addresses both problems:

1. It detects problem sentences in the BRD, asks the user focused questions and produces a numbered SRS (FR-001, FR-002, ...).
2. It reads later conversations, proposes changes to the SRS, asks a reviewer to approve them and records every approved change as a new version.

The analysis uses transparent rules instead of a black-box model, so every flag can be explained.

---

## Features

- Accepts **PDF** and **DOCX** BRD files.
- Extracts text with PyMuPDF and python-docx and splits it into individual requirement sentences.
- Detects four kinds of problems, each with a colour and a reason:
  - **Vague** — weak words such as *fast*, *easy*, *user-friendly*, *etc.*, *as soon as possible*.
  - **Incomplete** — a performance or capacity topic stated without any number.
  - **Conflict** — two requirements on the same topic with different numbers for the same unit.
  - **Duplicate** — two requirements with a Jaccard word similarity of 0.7 or more.
- Lists **missing topics** (for example security, backup, performance) using a checklist.
- Asks **at most six clarification questions** in a chat, ordered by severity.
- Lets the reviewer **approve, edit or reject** each requirement.
- Generates **SRS v1.0** with numbered requirements.
- Supports a **PM verification** step before change tracking begins.
- Reads **Teams transcripts (`.vtt`)** and **pasted e-mail text**.
- Finds sentences that contain change words and links each one to the matching requirement by shared words.
- Classifies every change as **add, remove, modify or wording**.
- Applies **semantic version rules**:
  - add or remove → **major** (1.0 → 2.0)
  - modify → **minor** (1.0 → 1.1)
  - wording only → **patch** (1.0.0 → 1.0.1)
  - when several changes are approved together, the highest level wins.
- Shows a **dashboard** with requirement counts, issue counts, quality score and the version timeline.
- Exports the SRS as a **DOCX** document.
- Saves everything in a local SQLite database, so work continues after a restart.
- Includes a manual test plan with 30 test cases.

---

## Technologies Used

- **Frontend:** React 19 and Vite 8 with plain CSS
- **Backend:** Python and FastAPI
- **Database:** SQLite through SQLAlchemy ORM
- **Document processing:** PyMuPDF (PDF) and python-docx (DOCX)
- **Analysis:** rule-based NLP with regular expressions and word-overlap scoring
- **API server:** Uvicorn
- **Version control:** Git and GitHub
- **Development environment:** Visual Studio Code

---

## Sample Input

The project was tested with a sample **Library Management System** BRD.

| Item | Value |
|---|---|
| Requirement sentences found | 12 |
| Ambiguous (vague) | 3 |
| Incomplete | 2 |
| Conflicting pair | 1 |
| Duplicate | 1 |
| Total flagged | 7 |
| Missing topics reported | 4 |

You can use any BRD in PDF or DOCX format. Files with many clearly written sentences give the best results.

---

## Requirements

### Operating system

- Windows 10 or Windows 11
- Ubuntu or another modern Linux distribution
- macOS

### Development tools

- Python 3.10 or later
- Node.js 20 or later (includes npm)
- Visual Studio Code
- Git
- GitHub account

### Backend packages

The backend needs packages such as:

- fastapi
- uvicorn
- sqlalchemy
- python-multipart
- pymupdf
- python-docx

Install the exact dependencies using:

```bash
python -m pip install -r requirements.txt
```

---

## System Architecture

<img width="1931" height="1244" alt="image" src="https://github.com/user-attachments/assets/00d27a28-6cdc-47ce-9139-f57517a8f9ce" />
<img width="1165" height="1000" alt="image" src="https://github.com/user-attachments/assets/5a8ad657-ec94-4f64-a76c-4f503db8cd43" />


### Processing stages

1. Upload a PDF or DOCX BRD.
2. Extract the text and split it into sentences.
3. Run the rule-based checks for vague, incomplete, conflicting and duplicate requirements.
4. Report missing topics.
5. Ask up to six clarification questions in the chat.
6. Review each requirement and approve, edit or reject it.
7. Create SRS v1.0 with numbered requirements.
8. Let the project manager verify the SRS.
9. Upload a Teams transcript (`.vtt`) or paste an e-mail.
10. Extract change proposals and match them to requirements.
11. Approve or reject each change.
12. Raise the version number using the semantic rules.
13. View the dashboard and download the DOCX.

---

## Project Structure

```text
SRS-Generator/
│
├── README.md
│
├── backend/
│   ├── main.py              # FastAPI app, CORS, router registration
│   ├── db.py                # SQLAlchemy engine and session
│   ├── models.py            # Database tables
│   ├── requirements.txt
│   │
│   ├── routes/
│   │   ├── brd.py           # BRD upload
│   │   ├── analysis.py      # Analysis results
│   │   ├── clarify.py       # Clarification chat
│   │   ├── srs.py           # SRS review, approval and export
│   │   ├── changes.py       # Change upload, approval and versioning
│   │   └── dashboard.py     # Dashboard figures
│   │
│   └── services/
│       ├── extract.py       # PDF and DOCX text extraction
│       ├── analyzer.py      # Rule-based requirement analysis
│       └── changes.py       # Change extraction and version bump
│
├── frontend/
│   ├── package.json
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx          # Stage control (1 to 5)
│       ├── Layout.jsx       # Sidebar and page shell
│       ├── api.js           # Calls to the backend
│       ├── Chat.jsx
│       ├── Srs.jsx
│       ├── Changes.jsx
│       ├── Dashboard.jsx
│       ├── RequirementCard.jsx
│       ├── App.css
│       └── index.css
│
└── docs/
    └── images/              # Screenshots used in this README
```

The exact filenames may differ slightly depending on the final project version.

---

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/Sandhiya2517/SRS-Generator.git
cd SRS-Generator
```

### 2. Create a virtual environment (backend)

#### Windows PowerShell

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

#### Windows Command Prompt

```bat
cd backend
python -m venv .venv
.venv\Scripts\activate
```

#### Linux or macOS

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Upgrade pip

```bash
python -m pip install --upgrade pip
```

### 4. Install backend dependencies

```bash
python -m pip install -r requirements.txt
```

### 5. Install frontend dependencies

Open a second terminal:

```bash
cd frontend
npm install
```

### 6. Start the backend (terminal 1)

```bash
cd backend
python -m uvicorn main:app --reload --port 8000
```

The API documentation is then available at:

```text
http://localhost:8000/docs
```

### 7. Start the frontend (terminal 2)

```bash
cd frontend
npm run dev
```

Open the following address in a browser:

```text
http://localhost:5173
```

> Use `localhost`, not `127.0.0.1`. The backend allows requests only from `http://localhost:5173`.

---

## How to Use

1. Start the backend and the frontend.
2. Open `http://localhost:5173`.
3. Click **New project** in the sidebar and give the project a name.
4. Upload a PDF or DOCX BRD.
5. Read the analysis: each flagged requirement shows its type and reason.
6. Open the **Clarification chat** and answer the questions (at most six).
7. Open **SRS review** and approve, edit or reject each requirement.
8. Create **SRS v1.0** and let the project manager verify it.
9. Open **Changes** and upload a Teams `.vtt` file or paste an e-mail.
10. Review the proposed changes and approve or reject each one.
11. Check the new version number on the **Dashboard** and in the timeline.
12. Download the SRS as a DOCX file if required.

---

## Output

### Output 1 — BRD analysis

The uploaded BRD is split into requirement sentences. Each problem is shown with a colour: vague (amber), incomplete (red), conflict (purple) and duplicate (blue).

<img width="1920" height="1875" alt="image" src="https://github.com/user-attachments/assets/d4c7710a-4356-4a6c-a9b2-5aac6e681327" />


Example result:

- Requirements found: **12**
- Ambiguous: **3**
- Incomplete: **2**
- Conflicting pair: **1**
- Duplicate: **1**
- Missing topics: **4**

### Output 2 — Clarification chat

The assistant asks one focused question for each important problem and stops after six questions.

<img width="1920" height="1230" alt="image" src="https://github.com/user-attachments/assets/b4c13f0f-3c5b-433a-8bf8-4f76f50e51eb" />


### Output 3 — SRS draft

Approved requirements are numbered and collected as SRS v1.0. The reviewer can approve, edit or reject each one.

<img width="1920" height="1875" alt="image" src="https://github.com/user-attachments/assets/0a35282e-6cd9-4e73-8894-3c52956716f7" />


### Output 4 — Proposed changes

A transcript or e-mail is read and each change sentence is linked to the requirement it affects, together with the source text.

<img width="1920" height="1875" alt="image" src="https://github.com/user-attachments/assets/eee1cdcb-7ec2-4725-95bf-f87b02d55802" />


### Output 5 — Changes applied (v2.0)

After approval the version is raised automatically. In the sample run, three approved changes took the SRS from **v1.0 to v2.0**.

<img width="1920" height="1875" alt="image" src="https://github.com/user-attachments/assets/5349176c-c60f-4750-9ff0-c9cbe91c8e6e" />


### Output 6 — Dashboard

The dashboard summarises requirement counts, issues, quality score and the version timeline.

<img width="1920" height="1875" alt="image" src="https://github.com/user-attachments/assets/6de5c2f0-8889-4bc9-a1ea-d02293e6cb4d" />


Example result:

- Quality score: **73%**
- Flagged requirements: **7 of 12**
- Current version: **v2.0**

---

## Database Design

<img width="2325" height="1814" alt="image" src="https://github.com/user-attachments/assets/abd92827-48ed-4fca-93c1-45bb59f85d81" />


All data is stored in `backend/spectrail.db` (SQLite). Deleting this file, with the backend stopped, removes every saved project.

---

## Versioning Rules

| Change type | Example | Version change |
|---|---|---|
| Add a requirement | New requirement FR-013 | Major (1.0 → 2.0) |
| Remove a requirement | FR-004 removed | Major (1.0 → 2.0) |
| Modify a requirement | Limit changed from 3 s to 2 s | Minor (1.0 → 1.1) |
| Wording only | Spelling or phrasing fix | Patch (1.0.0 → 1.0.1) |

When several changes are approved together, the highest level is used.

---

## Testing and Verification

The system was verified with a manual test plan on the sample Library Management System BRD.

| Item | Result |
|---|---|
| Test cases executed | 30 |
| Test cases passed | 30 |
| Defects found | 1 |
| Defects fixed | 1 |

The defect was that the dashboard page returned "Not Found" because the dashboard router was not registered in `main.py`. It was fixed by importing the router and adding `app.include_router(dashboard.router)`.

Test areas covered:

- BRD upload for PDF and DOCX
- Detection of vague, incomplete, conflicting and duplicate requirements
- Clarification chat and the six-question limit
- Approve, edit and reject actions
- Transcript and e-mail change extraction
- Version bump for add, remove, modify and wording changes
- Dashboard figures and DOCX export

---

## Results and Impact

The project shows that a transparent rule-based approach can find the most common requirement problems and keep the SRS in step with later decisions, without a black-box model.

The system exposes several kinds of evidence:

- The reason and type of every flag
- The question history of the clarification chat
- The source sentence of every proposed change
- The version number and timeline after every approved change
- A quality score on the dashboard

Potential application areas include:

- Academic software-engineering projects
- Requirement review in small teams
- Training in requirements analysis
- Preparing a first draft of an SRS
- Tracking decisions made in meetings

The generated SRS must be checked by a person before it is used as a contract or a development baseline.

---

## Limitations

- The analysis is rule-based. It can miss problems that are written in an unusual way.
- Only English text is supported.
- The weak-word list and the missing-topic checklist are fixed and may not suit every domain.
- Change extraction depends on change words and shared words, so an indirect statement can be missed or matched to the wrong requirement.
- Scanned PDFs without selectable text cannot be read.
- There is no login system, so the application cannot check who is approving a change.
- The application uses a local SQLite database and is intended for one user or a small team.
- The consistency check between the SRS and the source code is planned but is not part of this version.

---

## Future Work

- Compare the SRS against the implementation (source code and test cases) and report inconsistencies.
- Use a language model for deeper ambiguity detection and for drafting clarification questions.
- Support scanned documents with OCR.
- Add user accounts and role-based approval.
- Support more languages.
- Connect to Microsoft Teams, Jira and e-mail services directly.
- Export the SRS in IEEE 830 / ISO 29148 layouts as PDF as well as DOCX.
- Move from SQLite to PostgreSQL for multi-user deployment.

---

## Public Repository Checklist

Before sharing this repository, confirm that it does not contain:

- Real customer BRDs or confidential documents
- Passwords, API keys or access tokens
- The `.venv` folder and `node_modules`
- The local database file `spectrail.db` with private data
- Python cache folders and build output (`dist`)
- Personal paths or account information

Recommended `.gitignore` entries:

```gitignore
# Python
.venv/
venv/
__pycache__/
*.py[cod]
.pytest_cache/

# Database and uploads
*.db
uploads/

# Node
node_modules/
dist/

# Environment and logs
.env
*.log

# IDE and OS files
.vscode/
.idea/
.DS_Store
Thumbs.db
```

---

## Ethics and Responsible Use

This project is intended for education and research.

A flagged requirement may not be a real problem, and an unflagged requirement may still be unclear. The proposed changes come from simple text matching and may be wrong. Every flag and every change therefore needs a human decision.

Meeting transcripts and e-mails can contain personal or confidential information. Use only data that you are allowed to process, and do not upload it to a public repository.

---

## Author
```
SANDHIYA MANI
Register No. 212224220086
Department of Information Technology, Saveetha Engineering College
```

---

## Articles and References

1. IEEE Std 830-1998, *IEEE Recommended Practice for Software Requirements Specifications*.
2. ISO/IEC/IEEE 29148:2018, *Systems and software engineering — Life cycle processes — Requirements engineering*.
3. T. Preston-Werner, *Semantic Versioning 2.0.0*, https://semver.org.
4. FastAPI documentation, https://fastapi.tiangolo.com.
5. React documentation, https://react.dev.
