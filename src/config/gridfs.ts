import { GridFSBucket } from "mongodb";
import { getDb } from "../models/db.js";

let bucket: GridFSBucket | undefined;

export function getPdfBucket(): GridFSBucket {
  if (!bucket) bucket = new GridFSBucket(getDb(), { bucketName: "pdfFiles" });
  return bucket;
}
