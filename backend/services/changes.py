import re

STOP = set(
    "the a an and or of to in on for with is are be should must can will shall that this it as by at from "
    "we they system user users".split()
)
CHANGE_RE = re.compile(
    r"\b(change|changed|instead|no longer|should now|must now|increase|reduce|decrease|replace|add|remove|"
    r"drop|also need|we need|extend|limit|update|must have|new|cancel|scrap|rename|reword|clarify|typo)\b",
    re.I,
)
REMOVE_RE = re.compile(r"\b(remove|drop|no longer|not needed|don't need|do not need|cancel|scrap)\b", re.I)
ADD_RE = re.compile(r"\b(add|also need|we need|new|must have|should have|want)\b", re.I)
PATCH_RE = re.compile(r"\b(rename|reword|clarify|typo|wording|spelling)\b", re.I)
NEW_RE = re.compile(r"\b(new feature|also need|we also need|new requirement|in addition|additionally)\b", re.I)
FROM_TO = re.compile(r"from\s+(\d+(?:\.\d+)?\s*\w*)\s+to\s+(\d+(?:\.\d+)?\s*\w*)", re.I)


def clean(text: str) -> str:
    """Strip .vtt timestamps, speaker tags and email headers."""
    lines = []
    for ln in text.splitlines():
        s = ln.strip()
        if not s or s.upper().startswith("WEBVTT") or "-->" in s or s.isdigit():
            continue
        if re.match(r"^(from|to|cc|sent|subject|date):", s, re.I) or s.startswith(">"):
            continue
        s = re.sub(r"<[^>]+>", "", s)                    # <v Name> tags
        s = re.sub(r"^[A-Z][\w .'-]{0,30}:\s+", "", s)   # "Priya: " speaker prefix
        lines.append(s)
    return "\n".join(lines)


def tokens(t: str) -> set:
    words = re.findall(r"[a-z0-9]+", t.lower())
    return {w.rstrip("s") for w in words if w not in STOP and len(w) > 2}


def propose(text: str, items: list) -> list:
    """items = the current SRS snapshot. Returns a list of proposed changes."""
    out, seen = [], set()
    for sent in re.split(r"(?<=[.!?])\s+|\n+", clean(text)):
        sent = sent.strip()
        if len(sent.split()) < 5 or not CHANGE_RE.search(sent) or sent in seen:
            continue
        seen.add(sent)
        st = tokens(sent)

        best, score = None, 0.0
        for it in items:
            rt = tokens(it["text"])
            inter = len(st & rt)
            if inter < 2:
                continue
            s = inter / min(len(st), len(rt))
            if s > score:
                best, score = it, s
        if score < 0.25:
            best = None
                # "also need / new feature" is an addition unless it clearly repeats an existing requirement
        if NEW_RE.search(sent) and score < 0.6:
            best = None
        # only remove when the match is confident, otherwise skip
        if REMOVE_RE.search(sent) and (best is None or score < 0.5):
            continue

        if best and REMOVE_RE.search(sent):
            action, level, new = "remove", "major", ""
        elif best:
            action = "modify"
            m = FROM_TO.search(sent)
            if m and m.group(1).strip() in best["text"]:
                new = best["text"].replace(m.group(1).strip(), m.group(2).strip(), 1)
                level = "minor"
            else:
                new = sent
                level = "patch" if PATCH_RE.search(sent) else "minor"
        elif ADD_RE.search(sent):
            action, level, new = "add", "major", sent
        else:
            continue

        out.append({
            "sentence": sent,
            "action": action,
            "target_id": best["id"] if best else None,
            "old_text": best["text"] if best else "",
            "new_text": new,
            "level": level,
        })
    return out