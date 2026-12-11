import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth.js";
import {
  createAndProcessDocument,
  findUserDocument,
  listUserDocuments,
  openDocumentDownload,
  removeUserDocument,
} from "../services/documentService.js";

export async function uploadDocument(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.file)
      return res
        .status(400)
        .json({ error: "Attach a PDF using form field 'document'." });
    const doc = await createAndProcessDocument(req.file, req.user!.id);
    return res.status(201).json({
      success: true,
      message: "PDF uploaded and indexed",
      data: {
        id: doc?._id?.toHexString(),
        name: doc?.name,
        fileSize: doc?.fileSize,
        chunkCount: doc?.chunkCount,
        status: doc?.status,
        createdAt: doc?.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
}
export async function getDocuments(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await listUserDocuments(req.user!.id);
    const documentsWithIds = data.map((document) => {
      if (!document._id) throw new Error("Document record is missing its ID");
      return { ...document, id: document._id.toHexString() };
    });
    return res.json({
      success: true,
      count: documentsWithIds.length,
      data: documentsWithIds,
    });
  } catch (error) {
    next(error);
  }
}
export async function getDocument(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const doc = await findUserDocument(String(req.params.id), req.user!.id);
    if (!doc) return res.status(404).json({ error: "Document not found" });
    const { gridFsId, ...safe } = doc;
    return res.json({ success: true, data: safe });
  } catch (error) {
    next(error);
  }
}
export async function downloadDocument(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const doc = await findUserDocument(String(req.params.id), req.user!.id);
    if (!doc) return res.status(404).json({ error: "Document not found" });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
    );
    const stream = openDocumentDownload(doc.gridFsId);
    stream.on("error", next);
    stream.pipe(res);
  } catch (error) {
    next(error);
  }
}
export async function deleteDocument(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const doc = await removeUserDocument(String(req.params.id), req.user!.id);
    if (!doc) return res.status(404).json({ error: "Document not found" });
    return res.json({
      success: true,
      message: "Document and indexed chunks deleted",
    });
  } catch (error) {
    next(error);
  }
}
