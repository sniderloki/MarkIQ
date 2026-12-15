"""Text extraction for organization scoped business reference documents."""
from pathlib import Path

TEXT_TYPES = {".txt", ".md", ".csv", ".json"}


def extract_text(path: Path) -> str:
    if path.suffix.lower() not in TEXT_TYPES:
        raise ValueError(f"{path.suffix or 'This file type'} is not supported. Upload .txt, .md, .csv or .json.")
    return path.read_text(encoding="utf-8", errors="ignore")
