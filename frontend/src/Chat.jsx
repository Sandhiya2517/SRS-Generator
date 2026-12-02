import { useEffect, useRef, useState } from "react";
import { answerClarify, getClarify, startClarify } from "./api";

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

  if (!state) return error ? <p className="error">{error}</p> : <p>Preparing questions...</p>;

  return (
    <div>
      <button className="link" onClick={onBack}>
        ← Back to analysis
      </button>
      <h2>Step 2: Clarify</h2>
      <p className="hint">
        {state.total - state.remaining} of {state.total} answered
      </p>

      <div className="chat">
        {state.messages.map((m, i) => (
          <div key={i} className={`msg msg-${m.role}`}>
            {m.text}
          </div>
        ))}
        <div ref={bottom} />
      </div>

      {error && <p className="error">{error}</p>}

      {current?.kind === "conflict" && (
        <div className="reply">
          {current.keys.map((k) => (
            <button key={k} disabled={busy} onClick={() => send({ keep: k })}>
              Keep {k}
            </button>
          ))}
          <button disabled={busy} onClick={() => send({ skip: true })}>
            Skip
          </button>
        </div>
      )}

      {current?.kind === "text" && (
        <div className="reply">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Your answer" />
          <button disabled={busy || !draft.trim()} onClick={() => send({ answer: draft })}>
            Send answer
          </button>
          <button disabled={busy} onClick={() => send({ skip: true })}>
            Skip
          </button>
        </div>
      )}

      {!current && (
        <div>
          <p className="hint">All questions are done.</p>
          <button className="primary" onClick={onDone}>
            Generate SRS draft
          </button>
        </div>
      )}
    </div>
  );
}