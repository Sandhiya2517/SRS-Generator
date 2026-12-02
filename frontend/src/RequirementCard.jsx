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

export default function RequirementCard({ req }) {
  const types = [...new Set(req.issues.map((i) => i.type))];
  return (
    <article className="card">
      <div className="card-head">
        <span className="rid">{req.id}</span>
        <span className="src">{req.source}</span>
        {types.map((t) => (
          <span key={t} className={`pill pill-${t}`}>
            {t}
          </span>
        ))}
      </div>
      <p>{highlight(req.text, req.marks)}</p>
      {req.issues.length > 0 && (
        <ul>
          {req.issues.map((i, k) => (
            <li key={k}>
              <span className={`pill pill-${i.type}`}>{i.type}</span> {i.message}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}