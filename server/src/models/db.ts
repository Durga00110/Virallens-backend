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
  name: string;
  mimeType: string;
  chunkCount: number;
  createdAt: Date;
};

export type ChunkDoc = {
  _id?: import("mongodb").ObjectId;
  ownerId: string;
  documentId: string;
  documentName: string;
  pageNumber: number;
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
  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db.collection("documents").createIndex({ ownerId: 1, createdAt: -1 });
  await db.collection("chunks").createIndex({ ownerId: 1, documentId: 1 });
  console.log("Connected to MongoDB");
}

export function users(): Collection<UserDoc> {
  return db.collection<UserDoc>("users");
}

