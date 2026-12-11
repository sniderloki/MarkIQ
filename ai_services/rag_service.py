"""Retrieval over the organization's uploaded knowledge documents.

Text files (.txt, .md, .csv, .json) are split into chunks and ranked by keyword
overlap with the query. This is lexical retrieval, not vector embeddings.
"""
import re
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from database.models import KnowledgeDocument

TEXT_TYPES = {".txt", ".md", ".csv", ".json"}
CHUNK_WORDS = 180
_word = re.compile(r"[a-z0-9]+")
STOP = set("the a an and or of to in for on with is are be this that it as at by from your our you we".split())


def extract_text(path: Path) -> str:
    if path.suffix.lower() not in TEXT_TYPES:
        raise ValueError(f"{path.suffix or 'This file type'} is not supported yet. Upload .txt, .md, .csv or .json.")
    return path.read_text(encoding="utf-8", errors="ignore")


def _chunks(text: str):
    words = text.split()
    for i in range(0, len(words), CHUNK_WORDS):
        yield " ".join(words[i:i + CHUNK_WORDS])


def _terms(text: str) -> set[str]:
    return {w for w in _word.findall(text.lower()) if w not in STOP and len(w) > 2}


class RAGService:
    """Retrieval-augmented generation support for campaign knowledge."""

    def __init__(self, db: Session, organization_id: int):
        self.db, self.organization_id = db, organization_id

    def search(self, query: str, limit: int = 5) -> list[dict]:
        q = _terms(query)
        if not q:
            return []
        docs = self.db.scalars(select(KnowledgeDocument).where(
            KnowledgeDocument.organization_id == self.organization_id, KnowledgeDocument.processing_status == "ready")).all()
        scored = []
        for doc in docs:
            path = Path(doc.storage_path or "")
            if not path.exists():
                continue
            for chunk in _chunks(extract_text(path)):
                score = len(q & _terms(chunk))
                if score:
                    scored.append({"document_id": doc.id, "filename": doc.filename, "score": score, "text": chunk})
        return sorted(scored, key=lambda r: r["score"], reverse=True)[:limit]
