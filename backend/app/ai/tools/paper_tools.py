from langchain_core.tools import tool

from ai.rag.chromaClient import get_paper_vector_store


@tool
async def search_paper(paper_id: str, query: str) -> str:
    """Search relevant content chunks from an uploaded research paper."""
    if not paper_id:
        return "No paper_id provided. Please upload or select a paper first."

    vector_store = get_paper_vector_store(paper_id)
    results = vector_store.similarity_search(query, k=6)

    if len(results) == 0:
        return "No relevant content found in the paper."

    formatted_results = []
    for index, doc in enumerate(results, start=1):
        chunk_index = doc.metadata.get("chunk_index", "unknown")
        filename = doc.metadata.get("filename", "unknown")

        formatted_results.append(
            f"[Source {index}] filename={filename}, chunk_index={chunk_index}\n"
            f"{doc.page_content}"
        )

    return "\n\n".join(formatted_results)