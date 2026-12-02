import { useEffect, useState } from "react";
import { getDashboard } from "./api";

const HEALTH_COLORS = { vague: "#e0a030", incomplete: "#d9534f", conflict: "#8e44ad", duplicate: "#3b82c4" };
const REVIEW_COLORS = { approved: "#2e9e5b", pending: "#aab4bb", rejected: "#d9534f" };
const BUMP_COLORS = { initial: "#2e9e5b", major: "#d9534f", minor: "#e0a030", patch: "#3b82c4" };
const STATE = { final: "Verified", pending_review: "Pending PM", superseded: "Superseded" };

function Kpi({ label, value, sub }) {
  return (
    <div className="dash-kpi">
      <div className="dash-kpi-value">{value}</div>
      <div className="dash-kpi-label">{label}</div>
      {sub && <div className="hint">{sub}</div>}
    </div>
  );
}

function Donut({ data }) {
  const entries = Object.entries(data);
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  if (!total) return <p className="hint">No open issues.</p>;
  let acc = 0;
  const stops = entries.map(([k, n]) => {
    const from = (acc / total) * 100;
    acc += n;
    return `${HEALTH_COLORS[k] || "#888"} ${from}% ${(acc / total) * 100}%`;
  });
  return (
    <div className="dash-donut-wrap">
      <div className="dash-donut" style={{ background: `conic-gradient(${stops.join(",")})` }}>
        <div className="dash-donut-hole">{total}</div>
      </div>
      <ul className="dash-legend">
        {entries.map(([k, n]) => (
          <li key={k}>
            <span className="dash-dot" style={{ background: HEALTH_COLORS[k] || "#888" }} /> {k}: <b>{n}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StackedBar({ data }) {
  const entries = Object.entries(data);
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  if (!total) return <p className="hint">No requirements yet.</p>;
  return (
    <div>
      <div className="dash-bar">
        {entries.map(([k, n]) =>
          n > 0 ? (
            <div key={k} style={{ width: `${(n / total) * 100}%`, background: REVIEW_COLORS[k] }}>
              {n}
            </div>
          ) : null
        )}
      </div>
      <ul className="dash-legend">
        {entries.map(([k, n]) => (
          <li key={k}>
            <span className="dash-dot" style={{ background: REVIEW_COLORS[k] }} /> {k}: <b>{n}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Dashboard({ projectId, onBack }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getDashboard(projectId).then(setD).catch((e) => setError(e.message));
  }, [projectId]);

  if (!d) return <p>{error || "Loading dashboard..."}</p>;

  const verified = d.status === "final";

  return (
    <div>
      <button className="link" onClick={onBack}>&larr; Back</button>
      <h2>Dashboard</h2>

      <div className="dash-kpis">
        <Kpi
          label="Current version"
          value={d.version ? `v${d.version}` : "-"}
          sub={d.version ? (verified ? `Verified by ${d.verified_by}` : "Pending PM verification") : "No SRS yet"}
        />
        <Kpi label="Requirements" value={d.total} sub={`${d.fr} functional, ${d.nfr} non-functional`} />
        <Kpi label="Flagged" value={d.flagged} sub="open issues" />
        <Kpi label="Pending changes" value={d.pending_changes} sub="waiting for review" />
        <Kpi label="Quality" value={`${d.quality}%`} sub="requirements without issues" />
      </div>

      <div className="dash-grid">
        <div className="card">
          <h3>Requirement health</h3>
          <Donut data={d.health} />
        </div>
        <div className="card">
          <h3>Review status</h3>
          <StackedBar data={d.review} />
        </div>
      </div>

      <div className="card">
        <h3>Version timeline</h3>
        {d.timeline.length === 0 ? (
          <p className="hint">No version yet. Create v1.0 from the SRS draft.</p>
        ) : (
          <div className="dash-timeline">
            {d.timeline.map((v) => (
              <div key={v.version} className="dash-node">
                <div className="dash-node-dot" style={{ background: BUMP_COLORS[v.bump] || "#888" }} />
                <b>v{v.version}</b>
                <div className="hint">{v.date}</div>
                <div className="hint">{v.bump}</div>
                <div className="hint">{v.count} reqs</div>
                {v.changes > 0 && <div className="hint">{v.changes} change(s)</div>}
                <span className={`pill ${v.status === "final" ? "pill-final" : "pill-pending"}`}>
                  {STATE[v.status] || v.status}
                </span>
              </div>
            ))}
          </div>
        )}
        <ul className="dash-legend">
          {Object.entries(BUMP_COLORS).map(([k, c]) => (
            <li key={k}>
              <span className="dash-dot" style={{ background: c }} /> {k}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}