import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { ObjectId } from "mongodb";
import { documents, chunks, type DocumentDoc } from "../models/db.js";
import { getPdfBucket } from "../config/gridfs.js";
import { ingestPdf } from "./ragService.js";

export async function createAndProcessDocument(
  file: Express.Multer.File,
  ownerId: string,
) {
  const bucket = getPdfBucket();
  const safeName =
    file.originalname.replace(/[\\/\0]/g, "_").slice(0, 180) || "document.pdf";
  const uploadStream = bucket.openUploadStream(
    `${new ObjectId().toHexString()}.pdf`,
    {
      contentType: "application/pdf",
      metadata: { ownerId, originalName: safeName },
    },
  );
  await pipeline(Readable.from(file.buffer), uploadStream);

  const now = new Date();
  const record: DocumentDoc = {
    ownerId,
    gridFsId: uploadStream.id,
    name: safeName,
    mimeType: "application/pdf",
    fileSize: file.size,
    chunkCount: 0,
    status: "processing",
    createdAt: now,
    updatedAt: now,
  };
  let documentId: ObjectId;
  try {
    const inserted = await documents().insertOne(record);
    documentId = inserted.insertedId;
  } catch (error) {
    await bucket.delete(uploadStream.id).catch(() => undefined);
    throw error;
  }

  try {
    const chunkCount = await ingestPdf({
      buffer: file.buffer,
      ownerId,
      documentId,
      documentName: safeName,
    });
    return await documents().findOne({ _id: documentId, ownerId });
  } catch (error) {
    await chunks().deleteMany({
      ownerId,
      documentId: documentId.toHexString(),
    });
    await documents().updateOne(
      { _id: documentId, ownerId },
      {
        $set: {
          status: "failed",
          processingError:
            error instanceof Error
              ? error.message.slice(0, 500)
              : "Processing failed",
          updatedAt: new Date(),
        },
      },
    );
    throw Object.assign(
      new Error("PDF was uploaded but RAG processing failed"),
      { documentId: documentId.toHexString(), cause: error },
    );
  }
}

export async function listUserDocuments(ownerId: string) {
  return documents()
    .find({ ownerId }, { projection: { gridFsId: 0, processingError: 0 } })
    .sort({ createdAt: -1 })
    .toArray();
}

export async function findUserDocument(id: string, ownerId: string) {
  if (!ObjectId.isValid(id)) return null;
  return documents().findOne(
    { _id: new ObjectId(id), ownerId },
    { projection: { processingError: 0 } },
  );
}

export async function removeUserDocument(id: string, ownerId: string) {
  if (!ObjectId.isValid(id)) return null;
  const document = await documents().findOne({
    _id: new ObjectId(id),
    ownerId,
  });
  if (!document) return null;
  // Remove chunks first. If GridFS deletion fails, retain metadata for retry/reconciliation.
  await chunks().deleteMany({ ownerId, documentId: id });
  await getPdfBucket().delete(document.gridFsId);
  await documents().deleteOne({ _id: document._id, ownerId });
  return document;
}

export function openDocumentDownload(gridFsId: ObjectId) {
  return getPdfBucket().openDownloadStream(gridFsId);
}
