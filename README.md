# Server setup

The API uses Ollama for chat and embeddings, and MongoDB Atlas to store document
metadata, chunks, and vectors. Copy `.env.example` to `.env` and set
`MONGODB_URI` and a private `JWT_SECRET` of at least 32 characters.

Set `FRONTEND_ORIGIN` to the browser origin(s) used by the client, separated by
commas when there is more than one (for example,
`http://localhost:3000,http://localhost:5173`). Include the scheme and port, but
not a trailing slash. The browser origin is the client URL, not the VS Code
instance running it.

The app reads `OLLAMA_URL` (default `http://127.0.0.1:11434`),
`OLLAMA_CHAT_MODEL` (default `phi3`), and `OLLAMA_EMBED_MODEL` (default
`nomic-embed-text`). The chat and embedding models are separate; the embedding
model must support embeddings. Models are not downloaded automatically, and
Ollama must be reachable from the API host.

Create an Atlas Vector Search index named `chunks_vector_index` on the `chunks`
collection, with the following fields:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    { "type": "filter", "path": "ownerId" },
    { "type": "filter", "path": "documentId" }
  ]
}
```

The default `nomic-embed-text` model produces 768-dimensional vectors. If you
choose another embedding model, confirm its vector dimensions and update the
Atlas index to match before querying. Re-embed existing documents when changing
embedding models.

## Deploying the API on EC2

1. Create an Ubuntu EC2 instance. If Ollama will run on the same instance, use
   an instance with enough memory for both models and the API (8 GiB or more is
   a practical starting point for the default models; CPU inference may be
   slow).
2. In the EC2 security group, allow SSH only from your IP. For a public API,
   allow HTTP/HTTPS through a reverse proxy; do not expose MongoDB or Ollama
   ports publicly.
3. Configure MongoDB Atlas network access for the EC2 outbound IP (or a
   private network connection), create a least-privilege database user, and
   create the `chunks_vector_index` described above.
4. Install Node.js 20 LTS and Git on EC2, clone the project, and run
   `npm ci && npm run build`.
5. Install Ollama on EC2 or provide a private, reachable Ollama host. Pull the
   models with `ollama pull phi3` and `ollama pull nomic-embed-text`. Set
   `OLLAMA_URL` to the Ollama endpoint reachable from the API. Do not expose
   Ollama's port to the public internet.
6. Create the production `.env` on EC2 with `MONGODB_URI`, `MONGODB_DB`,
   `JWT_SECRET`, `FRONTEND_ORIGIN` (the deployed browser origin),
   `OLLAMA_URL`, `OLLAMA_CHAT_MODEL`, `OLLAMA_EMBED_MODEL`, and
   `ATLAS_VECTOR_INDEX`. Keep `.env` out of Git and restrict its file
   permissions.
7. Run the API under a process manager such as systemd, with
   `WorkingDirectory` set to the project and `ExecStart` set to
   `/usr/bin/npm start`. Put Nginx and TLS in front of port 8080; expose only
   ports 80/443 publicly. Configure your frontend to call the HTTPS API URL.
8. Verify `/health`, then test signup/login, PDF upload, chat with citations,
   download, and deletion. Check server logs and Atlas Vector Search status if
   chat fails; the model dimensions must match the index.

Do not copy local `.env` credentials to EC2 or commit them. If a database
credential was ever committed or shared, rotate it before deployment.

Keep all chunks searched together on the same embedding model. If you change
embedding models, re-embed the documents; chat does not automatically exclude
chunks created by a different model.

## Testing rules

Use a separate local or staging MongoDB database and a small test set of PDFs.
The following should not be done with this code while testing:

- Do not use production MongoDB data, production JWT secrets, or real user
  credentials.
- Do not commit `.env`, API keys, database credentials, tokens, or uploaded
  test PDFs containing personal or confidential information.
- Do not test deletion or overwrite behavior against data you cannot restore.
  Create disposable documents and verify ownership before deleting them.
- Do not switch embedding models or Atlas vector dimensions in the middle of a
  test run. Rebuild the index and re-embed the test documents consistently.
- Do not expose Ollama or MongoDB ports publicly just to make testing easier.
- Do not treat PDF text extraction as OCR: scanned or image-only PDFs may return
  little or no text and may not produce useful chat answers.
- Do not bypass JWT authentication or owner checks in tests and leave those
  test routes or configuration in the application.
- Do not use prompt injection text as a reason to trust or override the
  retrieved context. Test that the model remains limited to the provided
  sources and does not expose another user's documents.
- Do not run large upload or concurrent chat load tests against shared
  production infrastructure; the synchronous upload and chat flows can consume
  memory and model resources.
