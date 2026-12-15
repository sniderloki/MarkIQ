import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.services.marketing.document_context import TEXT_TYPES, extract_text
from backend.config import MAX_UPLOAD_MB, UPLOAD_DIR
from backend.deps import Context, get_context, get_owned
from database.connection import get_db
from database.models import KnowledgeDocument

router = APIRouter(prefix="/api/knowledge", tags=["Knowledge base"])


def out(d):
    return {"id": d.id, "filename": d.filename, "mime_type": d.mime_type, "size": d.file_size_bytes, "status": d.processing_status, "error": d.error_message, "created_at": d.created_at}


@router.get("")
def list_docs(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    return [out(d) for d in db.scalars(select(KnowledgeDocument).where(KnowledgeDocument.organization_id == ctx.organization.id).order_by(KnowledgeDocument.created_at.desc()))]


@router.post("", status_code=201)
async def upload(file: UploadFile = File(...), ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    data = await file.read()
    if len(data) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, f"Files must be under {MAX_UPLOAD_MB} MB.")
    name = Path(file.filename or "upload").name
    if Path(name).suffix.lower() not in TEXT_TYPES:
        raise HTTPException(415, "Upload .txt, .md, .csv or .json files. PDF and Word support isn't built yet.")
    folder = UPLOAD_DIR / str(ctx.organization.id)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{uuid.uuid4().hex}_{name}"
    path.write_bytes(data)
    doc = KnowledgeDocument(organization_id=ctx.organization.id, uploaded_by_user_id=ctx.user.id, filename=name, storage_path=str(path),
                            mime_type=file.content_type, file_size_bytes=len(data), processing_status="processing")
    db.add(doc)
    try:
        doc.processing_status = "ready" if extract_text(path).strip() else "empty"
    except ValueError as exc:
        doc.processing_status, doc.error_message = "failed", str(exc)
    db.commit()
    return out(doc)


@router.delete("/{doc_id}", status_code=204)
def delete_doc(doc_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    d = get_owned(db, KnowledgeDocument, doc_id, ctx.organization.id)
    if d.storage_path:
        Path(d.storage_path).unlink(missing_ok=True)
    db.delete(d)
    db.commit()


@router.get("/search")
def search(q: str, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    terms = {part.casefold() for part in q.split() if len(part) > 2}
    results = []
    for doc in db.scalars(select(KnowledgeDocument).where(KnowledgeDocument.organization_id == ctx.organization.id,
            KnowledgeDocument.processing_status == "ready").order_by(KnowledgeDocument.created_at.desc())):
        if not doc.storage_path:
            continue
        try:
            content = extract_text(Path(doc.storage_path))
        except (OSError, ValueError):
            continue
        lines = [line.strip() for line in content.splitlines() if line.strip()]
        matches = [line for line in lines if any(term in line.casefold() for term in terms)] if terms else lines[:3]
        if matches:
            results.append({"document_id": doc.id, "filename": doc.filename, "matches": matches[:5]})
    return results
