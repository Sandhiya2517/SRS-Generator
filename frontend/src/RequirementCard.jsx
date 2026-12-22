// Wrap the flagged words of a requirement in <mark> tags.
function highlight(text, marks) {
  const sorted = [...marks].sort((a, b) => a.start - b.start || b.end - a.end);
  const parts = [];
  let pos = 0;
  sorted.forEach((m, i) => {
    if (m.start < pos) return; // skip overlapping marks
    parts.push(text.slice(pos, m.start));
    parts.push(
      <mark key={i} className={`mark-${m.kind}`}>
        {text.slice(m.start, m.end)}
      </mark>
    );
    pos = m.end;
  });
  parts.push(text.slice(pos));
  return parts;
}

// The coloured edge shows the most serious issue: conflict, then incomplete, duplicate, vague.
const ORDER = ["conflict", "incomplete", "duplicate", "vague"];

export default function RequirementCard({ req }) {
  const types = [...new Set(req.issues.map((i) => i.type))];
  const main = ORDER.find((t) => types.includes(t));
  return (
    <article className={`card req ${main ? `sev-${main}` : ""}`}>
      <div className="card-head">
        <span className="rid">{req.id}</span>
        <span className="src">{req.source}</span>
        {types.length === 0 && <span className="pill pill-clean">No issues</span>}
        {types.map((t) => (
          <span key={t} className={`pill pill-${t}`}>
            {t}
          </span>
        ))}
      </div>
      <p className="req-text">{highlight(req.text, req.marks)}</p>
      {req.issues.length > 0 && (
        <ul className="issues">
          {req.issues.map((i, k) => (
            <li key={k}>
              <span className={`pill pill-${i.type}`}>{i.type}</span>
              <span>{i.message}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}