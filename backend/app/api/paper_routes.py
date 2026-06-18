from fastapi import APIRouter, UploadFile, File
from pathlib import Path
import shutil
import uuid

from services.paper_parser import parse_pdf_text
from services.paper_indexer import index_paper_text

paper_router = APIRouter(prefix="/papers", tags=["papers"])

UPLOAD_DIR = Path("resource/papers")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

@paper_router.post("/upload")
async def upload_paper(file: UploadFile = File(...)):
    paper_id = str(uuid.uuid4())
    file_path = UPLOAD_DIR / f"{paper_id}.pdf"

    with file_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    text = parse_pdf_text(str(file_path))
    text_path = UPLOAD_DIR / f"{paper_id}.txt"
    text_path.write_text(text, encoding="utf-8")

    chunk_count = 0
    index_error = None
    try:
        chunk_count = index_paper_text(
            paper_id=paper_id,
            filename=file.filename,
            text=text,
        )
    except Exception as exc:
        index_error = str(exc)

    return {
        "paper_id": paper_id,
        "filename": file.filename,
        "file_path": str(file_path),
        "text_path": str(text_path),
        "text_length": len(text),
        "chunk_count": chunk_count,
        "index_error": index_error,
    }
