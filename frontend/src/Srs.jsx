import { useEffect, useState } from "react";
import { addGap, approveAll, exportUrl, finalizeSrs, getDraft, reviewReq, verifySrs } from "./api";

export default function Srs({ projectId, onBack, onChanges }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null); // { id, text }
  const [pm, setPm] = useState("");

  useEffect(() => {
    getDraft(projectId).then(setDraft).catch((e) => setError(e.message));
  }, [projectId]);

  // Every button goes through this: call the API, then show the new draft
  async function run(fn) {
    setError("");
    try {
      setDraft(await fn());
    } catch (e) {
      setError(e.message);
    }
  }

  // Two confirmations before a flagged requirement is accepted as it is
  function confirmFlagged(r) {
    const problems = r.issues.map((i) => `- ${i.type}: ${i.message}`).join("\n");
    const first = window.confirm(
      `${r.code || r.id} is FLAGGED and still has open issues:\n${problems}\n\n` +
        `Do you need to skip this requirement (approve it without fixing)?`
    );
    if (!first) return false;
    return window.confirm(
      `Are you sure?\n\n"${r.text}"\n\nThis requirement will go into the SRS exactly as written.`
    );
  }

  function approveOne(r) {
    if (r.issues.length > 0 && !confirmFlagged(r)) return;
    run(() => reviewReq(projectId, r.id, "approve"));
  }

  function approveEverything(flaggedPending) {
    if (flaggedPending.length > 0) {
      const names = flaggedPending.map((r) => r.code || r.id).join(", ");
      const first = window.confirm(
        `${flaggedPending.length} pending requirement(s) are FLAGGED (${names}).\n\n` +
          `Do you need to skip these requirements (approve them without fixing)?`
      );
      if (!first) return;
      const second = window.confirm(
        `Are you sure?\n\nThese ${flaggedPending.length} requirement(s) will go into the SRS exactly as written.`
      );
      if (!second) return;
    }
    run(() => approveAll(projectId));
  }

  if (!draft) return <p>{error || "Loading draft..."}</p>;

  const { counts, items, missing, finalized } = draft;
  const locked = Boolean(finalized);
  const verified = locked && finalized.status === "final";
  const flagged = items.filter((r) => r.status !== "rejected" && r.issues.length > 0).length;
  const flaggedPending = items.filter((r) => r.status === "pending" && r.issues.length > 0);

  return (
    <div>
      <button className="link" onClick={onBack}>&larr; Back</button>
      <h2>
        Step 3: SRS {locked ? `v${finalized.version}` : "draft"}{" "}
        {locked &&
          (verified ? (
            <span className="pill pill-final">FINAL</span>
          ) : (
            <span className="pill pill-pending">PENDING VERIFICATION</span>
          ))}
      </h2>
      {error && <p className="error">{error}</p>}

      <div className="stats">
        <div><b>{counts.approved}</b> approved</div>
        <div><b>{counts.pending}</b> pending</div>
        <div><b>{counts.rejected}</b> rejected</div>
      </div>

      {!locked && flagged > 0 && (
        <p className="error">
          {flagged} requirement(s) are flagged (skipped in the chat or still have open issues). Edit or reject
          them, or confirm twice to approve them as they are.
        </p>
      )}

      {!locked && (
        <div className="reply">
          <button onClick={() => approveEverything(flaggedPending)} disabled={counts.pending === 0}>
            Approve all pending
          </button>
          <button
            className="primary"
            disabled={counts.pending > 0 || counts.approved === 0}
            onClick={() => {
              if (
                flagged > 0 &&
                !window.confirm(`${flagged} requirement(s) still have open issues. Continue anyway?`)
              )
                return;
              run(() => finalizeSrs(projectId));
            }}
          >
            Create v1.0 for PM review
          </button>
        </div>
      )}

      {locked && (
        <div className="card">
          {verified ? (
            <p>
              Verified by <b>{finalized.verified_by}</b> on {finalized.verified_at}.{" "}
              <a href={exportUrl(projectId)}>Download DOCX</a>
            </p>
          ) : (
            <>
              <p>v{finalized.version} was created on {finalized.date} and is not final yet.</p>
              <ol>
                <li>
                  <a href={exportUrl(projectId)}>Download DOCX</a> and send it to the project manager.
                </li>
                <li>When the project manager approves it, enter their name and confirm below.</li>
              </ol>
              <div className="reply">
                <input
                  placeholder="Project manager name"
                  value={pm}
                  onChange={(e) => setPm(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={!pm.trim()}
                  onClick={() => run(() => verifySrs(projectId, pm))}
                >
                  Mark as verified
                </button>
              </div>
            </>
          )}
          <div className="reply">
            <button className="primary" onClick={onChanges}>
              Upload meeting / email changes
            </button>
          </div>
        </div>
      )}

      {["FR", "NFR"].map((kind) => (
        <section key={kind}>
          <h3>{kind === "FR" ? "Functional requirements" : "Non-functional requirements"}</h3>
          {items.filter((r) => r.type === kind).map((r) => (
            <div key={r.id} className={`card st-${r.status}`}>
              <div className="card-head">
                <span className="rid">{r.status === "rejected" ? "-" : r.code}</span>
                <span className="src">{r.source}</span>
                <span className={`pill pill-${r.status}`}>{r.status}</span>
                {r.issues.map((i, n) => (
                  <span key={n} className={`pill pill-${i.type}`} title={i.message}>{i.type}</span>
                ))}
              </div>

              {!locked && r.status !== "rejected" && r.issues.length > 0 && (
                <p className="error">
                  FLAGGED: {r.issues.map((i) => i.message).join(" ")}
                </p>
              )}

              {editing?.id === r.id ? (
                <div className="reply">
                  <input value={editing.text} onChange={(e) => setEditing({ id: r.id, text: e.target.value })} />
                  <button
                    className="primary"
                    onClick={async () => {
                      await run(() => reviewReq(projectId, r.id, "edit", editing.text));
                      setEditing(null);
                    }}
                  >
                    Save
                  </button>
                  <button onClick={() => setEditing(null)}>Cancel</button>
                </div>
              ) : (
                <p className={r.status === "rejected" ? "struck" : ""}>{r.text}</p>
              )}

              {!locked && editing?.id !== r.id && (
                <div className="reply">
                  {r.status !== "approved" && <button onClick={() => approveOne(r)}>Approve</button>}
                  {r.status !== "rejected" && <button onClick={() => run(() => reviewReq(projectId, r.id, "reject"))}>Reject</button>}
                  {r.status !== "pending" && <button onClick={() => run(() => reviewReq(projectId, r.id, "reset"))}>Undo</button>}
                  <button onClick={() => setEditing({ id: r.id, text: r.text })}>Edit</button>
                </div>
              )}
            </div>
          ))}
        </section>
      ))}

      {!locked && missing.length > 0 && (
        <section>
          <h3>Missing topics (optional)</h3>
          {missing.map((m) => (
            <div key={m.topic} className="card">
              <b>{m.topic}</b>: {m.suggestion}
              <div className="reply">
                <button onClick={() => run(() => addGap(projectId, m.topic))}>Add to SRS</button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}