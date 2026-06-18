from langchain_core.documents import Document

from ai.rag.chromaClient import get_paper_vector_store
from services.paper_chunker import chunk_text


def index_paper_text(paper_id: str, filename: str, text: str) -> int:
    chunks = chunk_text(text)

    documents = [
        Document(
            page_content=chunk,
            metadata={
                "paper_id": paper_id,
                "filename": filename,
                "chunk_index": index,
            },
        )
        for index, chunk in enumerate(chunks)
    ]

    vector_store = get_paper_vector_store(paper_id)
    vector_store.add_documents(documents)

    return len(documents)