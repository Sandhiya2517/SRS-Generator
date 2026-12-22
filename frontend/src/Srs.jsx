import { useEffect, useState } from "react";
import { addGap, approveAll, exportUrl, finalizeSrs, getDraft, reviewReq, verifySrs } from "./api";
import { Icon, Loading, Notice, PageHeader } from "./Layout";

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

  if (!draft) {
    return error ? <Notice tone="error" icon="alert">{error}</Notice> : <Loading text="Loading draft..." />;
  }

  const { counts, items, missing, finalized } = draft;
  const locked = Boolean(finalized);
  const verified = locked && finalized.status === "final";
  const flagged = items.filter((r) => r.status !== "rejected" && r.issues.length > 0).length;
  const flaggedPending = items.filter((r) => r.status === "pending" && r.issues.length > 0);

  const badge = locked ? (
    verified ? <span className="pill pill-final">Final</span> : <span className="pill pill-pending">Pending verification</span>
  ) : null;

  return (
    <div>
      <PageHeader
        step={3}
        title={`SRS ${locked ? `v${finalized.version}` : "draft"}`}
        badge={badge}
        subtitle={
          locked
            ? "This version is locked. New changes come in as a new version from Step 4."
            : "Approve, edit or reject every requirement. When none is pending, create SRS v1.0 for the project manager."
        }
        onBack={onBack}
        backLabel="Back to analysis"
      />

      {error && <Notice tone="error" icon="alert">{error}</Notice>}

      <div className="stats">
        <div className="stat tone-good"><b>{counts.approved}</b><span>approved</span></div>
        <div className="stat tone-idle"><b>{counts.pending}</b><span>pending</span></div>
        <div className="stat tone-incomplete"><b>{counts.rejected}</b><span>rejected</span></div>
        <div className="stat tone-vague"><b>{flagged}</b><span>flagged</span></div>
      </div>

      {!locked && flagged > 0 && (
        <div style={{ marginTop: 16 }}>
          <Notice tone="warn" icon="alert">
            {flagged} requirement(s) are flagged (skipped in the chat or still have open issues). Edit or reject them,
            or confirm twice to approve them as they are.
          </Notice>
        </div>
      )}

      {!locked && (
        <div className="actions-bar">
          <button className="btn" onClick={() => approveEverything(flaggedPending)} disabled={counts.pending === 0}>
            <Icon name="check" size={17} /> Approve all pending
          </button>
          <button
            className="btn btn-primary"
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
        <div className="card verify" style={{ marginTop: 16 }}>
          {verified ? (
            <div className="verified-line">
              <span className="tick"><Icon name="check" size={18} /></span>
              <p>
                Verified by <b>{finalized.verified_by}</b> on {finalized.verified_at}.
              </p>
              <a className="btn btn-sm" href={exportUrl(projectId)} style={{ marginLeft: "auto" }}>
                <Icon name="download" size={15} /> Download DOCX
              </a>
            </div>
          ) : (
            <>
              <h3 className="card-title" style={{ marginBottom: 0 }}>
                v{finalized.version} was created on {finalized.date} and is not final yet
              </h3>
              <ol className="verify-steps">
                <li>
                  <span>
                    <a href={exportUrl(projectId)}>Download DOCX</a> and send it to the project manager.
                  </span>
                </li>
                <li>
                  <span>When the project manager approves it, enter their name and confirm below.</span>
                </li>
              </ol>
              <div className="reply">
                <input
                  placeholder="Project manager name"
                  value={pm}
                  onChange={(e) => setPm(e.target.value)}
                />
                <button
                  className="btn btn-primary"
                  disabled={!pm.trim()}
                  onClick={() => run(() => verifySrs(projectId, pm))}
                >
                  Mark as verified
                </button>
              </div>
            </>
          )}
          <div className="reply" style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
            <button className="btn btn-primary" onClick={onChanges}>
              <Icon name="layers" size={17} /> Upload meeting / email changes
            </button>
          </div>
        </div>
      )}

      {["FR", "NFR"].map((kind) => {
        const list = items.filter((r) => r.type === kind);
        return (
          <section key={kind} className="section">
            <div className="section-head">
              <h2 className="section-title">
                {kind === "FR" ? "Functional requirements" : "Non-functional requirements"}
                <span className="count">{list.length}</span>
              </h2>
            </div>
            {list.map((r) => {
              const open = r.status !== "rejected" && r.issues.length > 0;
              return (
                <div key={r.id} className={`card req sev-${open ? r.issues[0].type : r.status} st-${r.status}`}>
                  <div className="card-head">
                    <span className="rid">{r.status === "rejected" ? "-" : r.code}</span>
                    <span className="src">{r.source}</span>
                    <span className={`pill pill-${r.status}`}>{r.status}</span>
                    {r.issues.map((i, n) => (
                      <span key={n} className={`pill pill-${i.type}`} title={i.message}>{i.type}</span>
                    ))}
                  </div>

                  {!locked && open && (
                    <div className="flag-note">
                      <Icon name="alert" size={16} />
                      <span>Flagged: {r.issues.map((i) => i.message).join(" ")}</span>
                    </div>
                  )}

                  {editing?.id === r.id ? (
                    <div className="reply">
                      <input value={editing.text} onChange={(e) => setEditing({ id: r.id, text: e.target.value })} />
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={async () => {
                          await run(() => reviewReq(projectId, r.id, "edit", editing.text));
                          setEditing(null);
                        }}
                      >
                        Save
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  ) : (
                    <p className={`req-text ${r.status === "rejected" ? "struck" : ""}`}>{r.text}</p>
                  )}

                  {!locked && editing?.id !== r.id && (
                    <div className="card-foot">
                      {r.status !== "approved" && (
                        <button className="btn btn-sm" onClick={() => approveOne(r)}>Approve</button>
                      )}
                      {r.status !== "rejected" && (
                        <button className="btn btn-sm btn-danger" onClick={() => run(() => reviewReq(projectId, r.id, "reject"))}>
                          Reject
                        </button>
                      )}
                      {r.status !== "pending" && (
                        <button className="btn btn-sm btn-ghost" onClick={() => run(() => reviewReq(projectId, r.id, "reset"))}>
                          Undo
                        </button>
                      )}
                      <button className="btn btn-sm btn-ghost spacer" onClick={() => setEditing({ id: r.id, text: r.text })}>
                        Edit
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {list.length === 0 && <div className="card empty">No {kind} requirements.</div>}
          </section>
        );
      })}

      {!locked && missing.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">
              Missing topics <span className="count">{missing.length}</span>
            </h2>
          </div>
          <p className="hint" style={{ marginBottom: 12 }}>Optional. Add a ready sentence to the SRS with one click.</p>
          {missing.map((m) => (
            <div key={m.topic} className="card gap">
              <p>
                <b>{m.topic}</b>
                {m.suggestion}
              </p>
              <button className="btn btn-sm" onClick={() => run(() => addGap(projectId, m.topic))}>
                <Icon name="plus" size={15} /> Add to SRS
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}