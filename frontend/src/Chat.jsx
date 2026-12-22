import { useEffect, useRef, useState } from "react";
import { answerClarify, getClarify, startClarify } from "./api";
import { Icon, Loading, Notice, PageHeader } from "./Layout";

export default function Chat({ projectId, onBack, onDone }) {
  const [state, setState] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef(null);

  // Open the chat: continue the old one, or start a new one
  useEffect(() => {
    getClarify(projectId)
      .then((s) => (s.started ? s : startClarify(projectId)))
      .then(setState)
      .catch((e) => setError(e.message));
  }, [projectId]);

  const current = state?.current;

  // Put the suggested answer in the box each time a new question appears
  useEffect(() => {
    setDraft(current?.suggestion || "");
  }, [current]);

  // Keep the newest message in view
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [state]);

  async function send(body) {
    setBusy(true);
    setError("");
    try {
      setState(await answerClarify(projectId, { question_id: current.id, ...body }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!state) {
    return error ? <Notice tone="error" icon="alert">{error}</Notice> : <Loading text="Preparing questions..." />;
  }

  const answered = state.total - state.remaining;
  const pct = state.total ? Math.round((answered / state.total) * 100) : 100;

  return (
    <div>
      <PageHeader
        step={2}
        title="Clarify"
        subtitle="Answer a few short questions so the worst issues are fixed before the SRS is written. You can skip any question."
        onBack={onBack}
        backLabel="Back to analysis"
      />

      <div className="progress-row">
        <span>{answered} of {state.total} answered</span>
        <span>{pct}%</span>
      </div>
      <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100">
        <i style={{ width: `${pct}%` }} />
      </div>

      <div className="chat">
        {state.messages.map((m, i) => (
          <div key={i} className={`bubble-row ${m.role}`}>
            <span className="avatar">{m.role === "ai" ? "AI" : "You"}</span>
            <div className={`msg msg-${m.role}`}>{m.text}</div>
          </div>
        ))}
        <div ref={bottom} />
      </div>

      {error && <div style={{ marginTop: 14 }}><Notice tone="error" icon="alert">{error}</Notice></div>}

      {current?.kind === "conflict" && (
        <div className="composer">
          <div className="label">Which requirement should stay?</div>
          <div className="reply">
            {current.keys.map((k) => (
              <button key={k} className="btn btn-primary" disabled={busy} onClick={() => send({ keep: k })}>
                Keep {k}
              </button>
            ))}
            <button className="btn btn-ghost" disabled={busy} onClick={() => send({ skip: true })}>
              Skip
            </button>
          </div>
        </div>
      )}

      {current?.kind === "text" && (
        <div className="composer">
          <div className="label">Your answer (a suggestion is filled in, edit it if you like)</div>
          <div className="reply">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Your answer" />
            <button className="btn btn-primary" disabled={busy || !draft.trim()} onClick={() => send({ answer: draft })}>
              Send answer
            </button>
            <button className="btn btn-ghost" disabled={busy} onClick={() => send({ skip: true })}>
              Skip
            </button>
          </div>
        </div>
      )}

      {!current && (
        <div className="card done-card">
          <div className="tick"><Icon name="check" size={24} /></div>
          <h3 style={{ marginBottom: 4 }}>All questions are done</h3>
          <p className="hint" style={{ marginBottom: 16 }}>Next, review every requirement and create the SRS.</p>
          <button className="btn btn-primary" onClick={onDone}>
            Generate SRS draft
          </button>
        </div>
      )}
    </div>
  );
}