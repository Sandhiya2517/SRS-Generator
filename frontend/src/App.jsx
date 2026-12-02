import { useEffect, useState } from "react";
import { analyzeBrd, createProject, getAnalysis, uploadBrd } from "./api";
import Chat from "./Chat";
import RequirementCard from "./RequirementCard";
import Srs from "./Srs";
import "./App.css";
import Changes from "./Changes";
import Dashboard from "./Dashboard";

// React runs effects twice in dev mode. Sharing one request keeps it to one project.
let projectRequest = null;

export default function App() {
  const [projectId, setProjectId] = useState(null);
  const [doc, setDoc] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(1);

  // 1. Find or create the project
  useEffect(() => {
    const saved = localStorage.getItem("projectId");
    if (saved) {
      setProjectId(Number(saved));
      return;
    }
    projectRequest ??= createProject("Library Management System");
    projectRequest
      .then((p) => {
        localStorage.setItem("projectId", p.id);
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
      setProjectId(p.id);
      setResult(null);
      setDoc(null);
      setError("");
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
    }
  }

  const s = result?.summary;

  if (stage === 2) {
    return (
      <div className="page">
        <h1>SpecTrail</h1>
        <Chat
          projectId={projectId}
          onBack={() => {
            getAnalysis(projectId).then((data) => data && setResult(data)); // numbers changed after the chat
            setStage(1);
          }}
          onDone={() => setStage(3)}
        />
      </div>
    );
  }

    if (stage === 3) {
    return (
      <div className="page">
        <h1>SpecTrail</h1>
        <Srs projectId={projectId} onBack={() => setStage(1)} onChanges={() => setStage(4)} />
      </div>
    );
  }

  if (stage === 4) {
    return (
      <div className="page">
        <h1>SpecTrail</h1>
        <Changes projectId={projectId} onBack={() => setStage(3)} />
      </div>
    );
  }
    if (stage === 5) {
    return (
      <div className="page">
        <h1>SpecTrail</h1>
        <Dashboard projectId={projectId} onBack={() => setStage(1)} />
      </div>
    );
  }

  return (
    <div className="page">
      <h1>SpecTrail</h1>
      <h2>Step 1: BRD analysis</h2>
            <button onClick={newProject} disabled={busy}>
        + New project
      </button>
      <input type="file" accept=".pdf,.docx,.txt" onChange={onFile} disabled={!projectId || busy} />
      {busy && <p>Reading and analysing...</p>}
      {error && <p className="error">{error}</p>}
      {doc && (
        <p className="hint">
          {doc.filename}: {doc.characters} characters
        </p>
      )}

      {s && (
        <>
          <div className="stats">
            <div><b>{s.requirements}</b> requirements</div>
            <div><b>{s.vague}</b> ambiguous</div>
            <div><b>{s.incomplete}</b> incomplete</div>
            <div><b>{s.conflict}</b> conflicting pairs</div>
            <div><b>{s.duplicate}</b> duplicate</div>
            <div><b>{s.missing_topics}</b> missing topics</div>
          </div>

          <div className="reply">
            <button className="primary" onClick={() => setStage(2)}>
              Start clarification chat
            </button>
            <button className="primary" onClick={() => setStage(3)}>
              Generate SRS draft
            </button>
          </div>

          {result.requirements.map((r) => (
            <RequirementCard key={r.id} req={r} />
          ))}

          {result.missing.length > 0 && (
            <section>
              <h3>Missing topics</h3>
              <ul>
                {result.missing.map((m) => (
                  <li key={m.topic}>
                    <b>{m.topic}</b>: {m.suggestion}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}