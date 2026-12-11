import { MongoClient, type Collection, type Db } from "mongodb";

export type UserDoc = {
  _id?: import("mongodb").ObjectId;
  email: string;
  passwordHash: string;
  createdAt: Date;
};

export type DocumentDoc = {
  _id?: import("mongodb").ObjectId;
  ownerId: string;
  gridFsId: import("mongodb").ObjectId;
  name: string;
  mimeType: "application/pdf";
  fileSize: number;
  chunkCount: number;
  status: "processing" | "completed" | "failed";
  processingError?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type ChunkDoc = {
  _id?: import("mongodb").ObjectId;
  ownerId: string;
  documentId: string;
  documentName: string;
  pageNumber: number;
  chunkIndex: number;
  text: string;
  embedding: number[];
  embeddingModel: string;
  createdAt: Date;
};

let client: MongoClient;
let db: Db;

export async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required");
  client = new MongoClient(uri);
  await client.connect();
  db = client.db(process.env.MONGODB_DB || "virallens");
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("documents").createIndex({ ownerId: 1, createdAt: -1 }),
    db.collection("chunks").createIndex({ ownerId: 1, documentId: 1 }),
  ]);
  console.log("Connected to MongoDB");
}

export function getDb(): Db {
  if (!db) throw new Error("Database is not connected");
  return db;
}

export function users(): Collection<UserDoc> {
  return getDb().collection<UserDoc>("users");
}
export function documents(): Collection<DocumentDoc> {
  return getDb().collection<DocumentDoc>("documents");
}
export function chunks(): Collection<ChunkDoc> {
  return getDb().collection<ChunkDoc>("chunks");
}
