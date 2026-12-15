"""Text extraction for organization scoped business reference documents."""
from io import BytesIO
from pathlib import Path

TEXT_TYPES = {".txt", ".md", ".csv", ".json"}
RICH_TYPES = {".pdf", ".docx"}
SUPPORTED_TYPES = TEXT_TYPES | RICH_TYPES


def extract_text_from_bytes(data: bytes, filename: str | Path) -> str:
    suffix = Path(str(filename)).suffix.lower()
    if suffix in TEXT_TYPES:
        return data.decode("utf-8", errors="ignore")
    if suffix == ".pdf":
        try:
            from pypdf import PdfReader
        except ImportError as exc:
            raise ValueError("PDF support requires the pypdf package.") from exc
        reader = PdfReader(BytesIO(data))
        return "\n".join((page.extract_text() or "") for page in reader.pages)
    if suffix == ".docx":
        try:
            from docx import Document
        except ImportError as exc:
            raise ValueError("DOCX support requires the python-docx package.") from exc
        document = Document(BytesIO(data))
        parts = [paragraph.text for paragraph in document.paragraphs]
        for table in document.tables:
            for row in table.rows:
                parts.append(" | ".join(cell.text for cell in row.cells))
        return "\n".join(parts)
    raise ValueError(
        f"{suffix or 'This file type'} is not supported. Upload .txt, .md, .csv, .json, .pdf or .docx."
    )


def extract_text(path: Path) -> str:
    return extract_text_from_bytes(path.read_bytes(), path)
