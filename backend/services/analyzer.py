import re
from itertools import combinations

REQ_RE = re.compile(
    r"\b(should|must|shall|can|may|will|able to|needs? to|allow|support|provide|generate|send|require)\b",
    re.I,
)
STOP = set(
    "the and for are can may must should shall will able system that this with from "
    "their they its has have been being not all any each per when before after than "
    "also who which such into via use used new".split()
)

# Words that make a requirement vague. "fix" is a measurable replacement used in Step 5.
WEAK = [
    {"re": re.compile(r"\b(quickly|fast|rapidly|rapid)\b", re.I),
     "label": "is not measurable (speed)",
     "q": "What response time is acceptable, and for what share of requests?",
     "fix": "within 2 seconds for 95% of requests"},
    {"re": re.compile(r"\b(user[- ]friendly|easy to use|easy|intuitive|simple)\b", re.I),
     "label": "is not testable (usability)",
     "q": "How would you prove it is easy? For example, steps or time for a first-time user.",
     "fix": "usable by a first-time user in 3 steps or fewer"},
    {"re": re.compile(r"\b(secure|securely)\b", re.I),
     "label": "is not testable (security)",
     "q": "Which protections are required? For example HTTPS, hashed passwords, role checks.",
     "fix": "protected with HTTPS and hashed passwords"},
    {"re": re.compile(r"(,\s*)?\b(etc|and so on|and more)\b\.?", re.I),
     "label": "leaves the list open-ended",
     "q": "List every item that is in scope.",
     "fix": " (every item must be listed explicitly)"},
    {"re": re.compile(r"\b(as appropriate|appropriate|appropriately)\b", re.I),
     "label": "does not say who decides or when",
     "q": "What is the exact rule or condition?",
     "fix": "on the 1st of every month"},
    {"re": re.compile(
        r"\b(efficient|efficiently|flexible|robust|scalable|seamless|seamlessly|reliable|optimal|adequate|reasonable)\b", re.I),
     "label": "is a quality word without a target",
     "q": "What measurable target should it meet?",
     "fix": "at 99% availability"},
]

# A topic is mentioned but no number or rule is given.
INCOMPLETE = [
    {"re": re.compile(r"\b(fine|fines|fee|fees|charge|charges|penalty)\b", re.I),
     "msg": "No amount or rule is given",
     "q": "What is the exact amount, and is it per day or one-off?",
     "add": "(Rs 2 per overdue day)"},
    {"re": re.compile(r"\breminders?\b", re.I),
     "msg": "No timing or channel is given",
     "q": "How many days before the due date, and by email or SMS?",
     "add": "(3 days before the due date, by email)"},
    {"re": re.compile(r"\b(limit|maximum|minimum|timeout|expire[sd]?|expiry)\b", re.I),
     "msg": "No value is given",
     "q": "What is the exact value?",
     "add": "(state the exact value)"},
]

# Topics a good SRS usually covers.
GAPS = [
    {"k": "Password policy", "re": re.compile(r"password", re.I),
     "add": "The system shall require passwords of at least 8 characters and lock the account for 15 minutes after 5 failed attempts."},
    {"k": "Data protection", "re": re.compile(r"encrypt|https|ssl|\bhash", re.I),
     "add": "The system shall transmit all data over HTTPS and store passwords only as salted hashes."},
    {"k": "Audit log", "re": re.compile(r"audit|activity log|logging|\blogs\b", re.I),
     "add": "The system shall record who changed which record and when, and keep this log for 12 months."},
    {"k": "Error handling", "re": re.compile(r"error|invalid|fail", re.I),
     "add": "The system shall show a clear message when an operation fails and leave the data unchanged."},
    {"k": "Backup and recovery", "re": re.compile(r"backup|recover|restore", re.I),
     "add": "The system shall back up its database daily and restore it within 4 hours of a failure."},
]


# ---------- small text helpers ----------
def stem(w: str) -> str:
    return re.sub(r"(ation|ions?|ing|ed|es|s|e)$", "", w)


def norm(t: str) -> str:
    return re.sub(r"\blog[- ]in\b", "login", t.lower())


def words(text: str, extra_stop=None) -> set:
    out = set()
    for w in re.sub(r"[^a-z0-9\s]", " ", norm(text)).split():
        if len(w) > 2 and w not in STOP and not (extra_stop and w in extra_stop) and not w.isdigit():
            out.add(stem(w))
    return out


def nums(text: str):
    out = []
    pat = r"(\d+)\s*(days?|hours?|minutes?|seconds?|months?|attempts?|characters?|%)"
    for m in re.finditer(pat, text, re.I):
        out.append({"n": int(m.group(1)), "u": re.sub(r"s$", "", m.group(2).lower())})
    return out


def num_conflict(ta: str, tb: str):
    found = None
    for x in nums(ta):
        for y in nums(tb):
            if x["u"] == y["u"] and x["n"] != y["n"] and x["u"] != "%":
                found = (x, y)
    return found


# ---------- BRD text -> requirement list ----------
def parse_brd(text: str):
    out = []
    n = 0
    for i, line in enumerate(text.splitlines()):
        t = re.sub(r"^\s*(?:[-*\u2022]|\d+[.)])\s*", "", line).strip()
        if not t:
            continue
        for s in re.split(r"(?<=[.!?])\s+(?=[A-Z])", t):
            if REQ_RE.search(s):
                n += 1
                out.append({"id": f"R{n}", "text": s.strip(), "source": f"BRD line {i + 1}"})
    return out


# ---------- issue detection ----------
def analyze(reqs):
    for r in reqs:
        r["issues"] = []
        r["marks"] = []
        r["w"] = words(r["text"])

    for r in reqs:
        for rule in WEAK:
            ms = list(rule["re"].finditer(r["text"]))
            if ms:
                for m in ms:
                    r["marks"].append({"start": m.start(), "end": m.end(), "kind": "vague"})
                shown = re.sub(r"^,\s*", "", ms[0].group(0))
                shown = re.sub(r"\.$", "", shown).strip()
                r["issues"].append({"type": "vague", "msg": f'"{shown}" {rule["label"]}', "q": rule["q"]})
        if not re.search(r"\d", r["text"]):
            for rule in INCOMPLETE:
                m = rule["re"].search(r["text"])
                if m:
                    r["marks"].append({"start": m.start(), "end": m.end(), "kind": "incomplete"})
                    r["issues"].append({"type": "incomplete", "msg": rule["msg"], "q": rule["q"]})

    for a, b in combinations(reqs, 2):
        ov = len(a["w"] & b["w"])
        un = len(a["w"] | b["w"])
        d = num_conflict(a["text"], b["text"]) if ov >= 3 else None
        if d:
            x, y = d
            a["issues"].append({"type": "conflict", "lead": True, "pair": [a["id"], b["id"]],
                                "msg": f'Says {x["n"]} {x["u"]}s, but {b["id"]} says {y["n"]} {y["u"]}s'})
            b["issues"].append({"type": "conflict", "lead": False, "pair": [a["id"], b["id"]],
                                "msg": f'Says {y["n"]} {y["u"]}s, but {a["id"]} says {x["n"]} {x["u"]}s'})
        elif un > 0 and ov / un >= 0.7:
            b["issues"].append({"type": "duplicate", "msg": f'Repeats {a["id"]} in different words'})
    return reqs


def gaps_of(reqs):
    all_text = " ".join(r["text"] for r in reqs)
    return [{"k": g["k"], "add": g["add"], "ok": bool(g["re"].search(all_text))} for g in GAPS]

# ---------- clarification questions ----------
def suggest(r):
    """Rewrite a flagged requirement with a measurable default the user can edit."""
    t = r["text"]
    for rule in WEAK:
        if rule["re"].search(t):
            seen = False

            def repl(m):
                nonlocal seen
                if seen:  # a second match in the same sentence is dropped
                    return "@@DROP@@"
                seen = True
                return rule["fix"]

            t = rule["re"].sub(repl, t)
            t = re.sub(r"\s+and\s+@@DROP@@", "", t).replace("@@DROP@@", "")
    if not re.search(r"\d", r["text"]):
        for rule in INCOMPLETE:
            if rule["re"].search(r["text"]):
                t = re.sub(r"[.\s]*$", "", t) + " " + rule["add"]
    return re.sub(r"[.\s]*$", "", t) + "."


def build_queue(reqs, limit=6):
    """Pick the most serious issues: conflicts first, then incomplete, then vague."""
    qs = []
    for r in reqs:
        lead = next((i for i in r["issues"] if i["type"] == "conflict" and i["lead"]), None)
        if lead:
            qs.append({"kind": "conflict", "sev": 3, "a": lead["pair"][0], "b": lead["pair"][1]})
            continue
        if any(i["type"] == "conflict" for i in r["issues"]):
            continue
        t = next((i for i in r["issues"] if i["type"] == "incomplete"), None) or next(
            (i for i in r["issues"] if i["type"] == "vague"), None)
        if t:
            qs.append({"kind": "text", "sev": 2 if t["type"] == "incomplete" else 1,
                       "key": r["id"], "why": t["msg"], "q": t["q"], "suggestion": suggest(r)})
    qs.sort(key=lambda q: -q["sev"])  # sort is stable, so BRD order is kept within a level
    return qs[:limit]

# ---------- functional or non-functional ----------
NFR_RE = re.compile(
    r"\b(seconds?|performance|response|secure|security|passwords?|https|encrypt\w*|backup|availability|"
    r"concurrent|uptime|usab\w*|user[- ]friendly|easy to use)\b",
    re.I,
)


def req_type(text: str) -> str:
    return "NFR" if NFR_RE.search(text) else "FR"