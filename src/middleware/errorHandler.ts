import type { ErrorRequestHandler } from "express";
const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  if (res.headersSent) return;
  if (err?.name === "MulterError") {
    const tooLarge = err.code === "LIMIT_FILE_SIZE";
    return res
      .status(tooLarge ? 413 : 400)
      .json({
        error: tooLarge
          ? "PDF exceeds the 15 MB upload limit."
          : "Upload rejected.",
      });
  }
  if (
    err instanceof Error &&
    /Only PDF|valid PDF|No extractable text/.test(err.message)
  )
    return res.status(400).json({ error: err.message });
  if (
    err instanceof Error &&
    err.message === "PDF was uploaded but RAG processing failed"
  ) {
    return res
      .status(500)
      .json({
        error: err.message,
        documentId: (err as Error & { documentId?: string }).documentId,
        status: "failed",
      });
  }
  return res.status(500).json({ error: "Request failed. Check server logs." });
};
export default errorHandler;
