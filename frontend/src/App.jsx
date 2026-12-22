import { useEffect, useState } from "react";
import { analyzeBrd, createProject, getAnalysis, uploadBrd } from "./api";
import Chat from "./Chat";
import RequirementCard from "./RequirementCard";
import Srs from "./Srs";
import "./App.css";
import Changes from "./Changes";
import Dashboard from "./Dashboard";
import { Icon, Loading, Notice, PageHeader, Shell } from "./Layout";

// React runs effects twice in dev mode. Sharing one request keeps it to one project.
let projectRequest = null;
const DEFAULT_NAME = "Untitled Project";

export default function App() {
  const [projectId, setProjectId] = useState(null);
  const [projectName, setProjectName] = useState(localStorage.getItem("projectName") || DEFAULT_NAME);
  const [doc, setDoc] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(1);
  const [filter, setFilter] = useState("all"); // all | flagged | clean

  // 1. Find or create the project
  useEffect(() => {
    const saved = localStorage.getItem("projectId");
    if (saved) {
      setProjectId(Number(saved));
      return;
    }
    projectRequest ??= createProject(DEFAULT_NAME);
    projectRequest
      .then((p) => {
        localStorage.setItem("projectId", p.id);
        localStorage.setItem("projectName", DEFAULT_NAME);
        setProjectId(p.id);
      })
      .catch(() => setError("Backend not reachable. Is uvicorn running?"));
  }, []);

  // 2. Load an earlier analysis after a page refresh
  useEffect(() => {
    if (!projectId) return;
    getAnalysis(projectId)
      .then((data) => data && setResult(data))
      .catch(() => {});
  }, [projectId]);

  async function newProject() {
    const name = window.prompt("Project name", "New project");
    if (!name) return;
    try {
      const p = await createProject(name);
      localStorage.setItem("projectId", p.id);
      localStorage.setItem("projectName", name);
      setProjectId(p.id);
      setProjectName(name);
      setResult(null);
      setDoc(null);
      setError("");
      setFilter("all");
      setStage(1);
    } catch {
      setError("Could not create the project. Is uvicorn running?");
    }
  }

  async function onFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      setDoc(await uploadBrd(projectId, file));
      setResult(await analyzeBrd(projectId)); // analyse right after upload
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  // Move between steps. Going back to step 1 refreshes the numbers, because the chat can change them.
  function go(n) {
    if (n === 1 && projectId) getAnalysis(projectId).then((data) => data && setResult(data)).catch(() => {});
    setStage(n);
  }

  const s = result?.summary;
  const flaggedCount = result ? result.requirements.filter((r) => r.issues.length > 0).length : 0;
  const shown = result
    ? result.requirements.filter((r) =>
        filter === "all" ? true : filter === "flagged" ? r.issues.length > 0 : r.issues.length === 0
      )
    : [];

  let page;
  if (stage === 2) {
    page = <Chat projectId={projectId} onBack={() => go(1)} onDone={() => setStage(3)} />;
  } else if (stage === 3) {
    page = <Srs projectId={projectId} onBack={() => go(1)} onChanges={() => setStage(4)} />;
  } else if (stage === 4) {
    page = <Changes projectId={projectId} onBack={() => setStage(3)} onDashboard={() => setStage(5)} />;
  } else if (stage === 5) {
    page = <Dashboard projectId={projectId} onBack={() => setStage(4)} />;
  } else {
    page = (
      <>
        <PageHeader
          step={1}
          title="BRD analysis"
          subtitle="Upload a business requirements document. The system finds vague, incomplete, conflicting and duplicate requirements and the topics that are missing."
        />

        <label className={`drop ${busy || !projectId ? "is-busy" : ""}`}>
          <span className="drop-icon"><Icon name="upload" size={24} /></span>
          <span>
            <strong>{doc ? "Upload a different BRD" : "Choose a BRD file to analyse"}</strong>
            <span>PDF, DOCX or TXT, up to 10 MB</span>
          </span>
          <input type="file" accept=".pdf,.docx,.txt" onChange={onFile} disabled={!projectId || busy} />
        </label>

        {busy && <Loading text="Reading and analysing..." />}
        {error && <div style={{ marginTop: 14 }}><Notice tone="error" icon="alert">{error}</Notice></div>}
        {doc && (
          <div className="file-chip">
            <Icon name="doc" size={15} /> {doc.filename} &middot; {doc.characters} characters read
          </div>
        )}

        {!s && !busy && (
          <div className="steps-intro">
            <div className="card"><div className="n">1</div><b>Analyse</b><span>Flags weak, incomplete, conflicting and repeated requirements.</span></div>
            <div className="card"><div className="n">2</div><b>Clarify</b><span>A short chat of at most six questions fixes the worst issues.</span></div>
            <div className="card"><div className="n">3</div><b>Verify</b><span>You review every line, then the project manager verifies SRS v1.0.</span></div>
            <div className="card"><div className="n">4</div><b>Track changes</b><span>Meeting and e-mail changes become new, versioned SRS releases.</span></div>
          </div>
        )}

        {s && (
          <>
            <div className="section">
              <div className="stats">
                <div className="stat tone-brand"><b>{s.requirements}</b><span>requirements</span></div>
                <div className="stat tone-vague"><b>{s.vague}</b><span>ambiguous</span></div>
                <div className="stat tone-incomplete"><b>{s.incomplete}</b><span>incomplete</span></div>
                <div className="stat tone-conflict"><b>{s.conflict}</b><span>conflicting pairs</span></div>
                <div className="stat tone-duplicate"><b>{s.duplicate}</b><span>duplicate</span></div>
                <div className="stat tone-idle"><b>{s.missing_topics}</b><span>missing topics</span></div>
              </div>
            </div>

            <div className="actions-bar">
              <button className="btn btn-primary" onClick={() => setStage(2)}>
                <Icon name="chat" size={17} /> Start clarification chat
              </button>
              <button className="btn" onClick={() => setStage(3)}>
                <Icon name="check" size={17} /> Generate SRS draft
              </button>
            </div>

            <div className="section">
              <div className="section-head">
                <h2 className="section-title">
                  Requirements <span className="count">{result.requirements.length}</span>
                </h2>
                <div className="tabs" role="tablist" aria-label="Filter requirements">
                  {[
                    ["all", `All`],
                    ["flagged", `Flagged (${flaggedCount})`],
                    ["clean", `No issues (${result.requirements.length - flaggedCount})`],
                  ].map(([k, label]) => (
                    <button key={k} className={`tab ${filter === k ? "is-on" : ""}`} onClick={() => setFilter(k)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {shown.map((r) => (
                <RequirementCard key={r.id} req={r} />
              ))}
              {shown.length === 0 && <div className="card empty">Nothing to show for this filter.</div>}
            </div>

            {result.missing.length > 0 && (
              <div className="section">
                <div className="section-head">
                  <h2 className="section-title">
                    Missing topics <span className="count">{result.missing.length}</span>
                  </h2>
                </div>
                <p className="hint" style={{ marginBottom: 12 }}>
                  The BRD does not mention these. Each has a ready sentence you can add to the SRS in Step 3.
                </p>
                {result.missing.map((m) => (
                  <div key={m.topic} className="card gap">
                    <p>
                      <b>{m.topic}</b>
                      {m.suggestion}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <Shell stage={stage} go={go} unlocked={Boolean(result)} projectName={projectName} onNew={newProject} busy={busy}>
      {page}
    </Shell>
  );
}