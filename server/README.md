# Server setup

The API uses Ollama for local chat and embeddings, and MongoDB Atlas to store
document metadata, chunks, and vectors. Copy `.env.example` to `.env` and set
`MONGODB_URI` and a private `JWT_SECRET`.

The chat model defaults to `phi2`; set `OLLAMA_CHAT_MODEL` to the exact local
Ollama model tag if it differs. Chat and embeddings use separate model settings:
`OLLAMA_EMBEDDING_MODEL` must name an Ollama model that supports embeddings.
The default is `mxbai-embed-large`. Phi-2 is used for chat, while the
embedding-capable model creates vectors from document chunks and questions.
The app does not download models automatically. Ollama must be running at
`OLLAMA_BASE_URL`.

Create an Atlas Vector Search index named `chunks_vector_index` on the `chunks`
collection, with the following fields:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 1024,
      "similarity": "cosine"
    },
    { "type": "filter", "path": "ownerId" },
    { "type": "filter", "path": "documentId" },
    { "type": "filter", "path": "embeddingModel" }
  ]
}
```

Documents embedded with a different embedding model use a different vector
space and are excluded from searches. Delete and re-upload them to create
compatible local embeddings.
