import io

import pymupdf  # PyMuPDF
from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph


class ExtractError(Exception):
    pass


def _pdf_text(data: bytes) -> str:
    try:
        pdf = pymupdf.open(stream=data, filetype="pdf")
    except Exception:
        raise ExtractError("This PDF could not be opened. It may be damaged or password protected.")
    pages = [page.get_text() for page in pdf]
    return "\n".join(pages)


def _docx_text(data: bytes) -> str:
    try:
        doc = Document(io.BytesIO(data))
    except Exception:
        raise ExtractError("This DOCX could not be opened. It may be damaged.")
    lines = []
    for child in doc.element.body.iterchildren():
        if child.tag.endswith("}p"):
            text = Paragraph(child, doc).text.strip()
            if text:
                lines.append(text)
        elif child.tag.endswith("}tbl"):
            for row in Table(child, doc).rows:
                cells = [c.text.strip() for c in row.cells]
                line = " | ".join(c for c in cells if c)
                if line:
                    lines.append(line)
    return "\n".join(lines)


def clean(text: str) -> str:
    lines = [" ".join(line.split()) for line in text.splitlines()]
    return "\n".join(line for line in lines if line)


def extract_text(filename: str, data: bytes) -> str:
    name = filename.lower()
    if name.endswith(".pdf"):
        text = _pdf_text(data)
    elif name.endswith(".docx"):
        text = _docx_text(data)
    elif name.endswith(".txt"):
        text = data.decode("utf-8", errors="ignore")
    else:
        raise ExtractError("Only PDF, DOCX and TXT files are supported.")
    text = clean(text)
    if not text:
        raise ExtractError("No text found. If this is a scanned PDF, it needs OCR, which is not supported yet.")
    return text