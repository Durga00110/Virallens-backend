import { createHash } from "node:crypto";
import { createClient } from "redis";
import { z } from "zod";

const CACHE_TTL_SECONDS = 60 * 60;
const RETRY_DELAY_MS = 5000;
const cachedChatResponseSchema = z.object({
  success: z.literal(true),
  answer: z.string(),
  sources: z.array(
    z.object({
      source: z.number(),
      documentId: z.string(),
      documentName: z.string(),
      pageNumber: z.number(),
      score: z.number(),
    }),
  ),
});

export type CachedChatResponse = z.infer<typeof cachedChatResponseSchema>;

type RedisClient = ReturnType<typeof createClient>;

let redisClient: RedisClient | undefined;
let connectionPromise: Promise<RedisClient | undefined> | undefined;
let retryAfter = 0;

function getRedisClient(): RedisClient | undefined {
  const url = process.env.REDIS_URL;
  if (!url) return undefined;
  if (!redisClient) {
    redisClient = createClient({
      url,
      socket: { connectTimeout: 1000, reconnectStrategy: false },
    });
    redisClient.on("error", (error) => {
      console.warn("Redis chat cache client error", error);
    });
  }
  return redisClient;
}

async function getReadyRedisClient(): Promise<RedisClient | undefined> {
  if (Date.now() < retryAfter) return undefined;
  const client = getRedisClient();
  if (!client) return undefined;
  if (client.isReady) return client;
  if (!connectionPromise) {
    connectionPromise = client
      .connect()
      .then(() => client)
      .catch((error: unknown) => {
        console.warn(
          "Redis chat cache unavailable; continuing without cache",
          error,
        );
        retryAfter = Date.now() + RETRY_DELAY_MS;
        if (redisClient === client) redisClient = undefined;
        return undefined;
      })
      .finally(() => {
        connectionPromise = undefined;
      });
  }
  return connectionPromise;
}

function getCacheKey(
  ownerId: string,
  documentId: string,
  question: string,
): string {
  const identity = JSON.stringify({
    ownerId,
    documentId,
    question,
    chatModel: process.env.OLLAMA_CHAT_MODEL || "phi3",
    embeddingModel: process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text",
    vectorIndex: process.env.ATLAS_VECTOR_INDEX || "chunks_vector_index",
  });
  const digest = createHash("sha256").update(identity).digest("hex");
  return `virallens:chat:v1:${digest}`;
}

function reportCacheFailure(client: RedisClient, error: unknown): void {
  console.warn(
    "Redis chat cache operation failed; continuing without cache",
    error,
  );
  retryAfter = Date.now() + RETRY_DELAY_MS;
  if (redisClient === client) redisClient = undefined;
}

export async function getCachedChatResponse(
  ownerId: string,
  documentId: string,
  question: string,
): Promise<CachedChatResponse | undefined> {
  let client: RedisClient | undefined;
  try {
    client = await getReadyRedisClient();
    if (!client) return undefined;
    const key = getCacheKey(ownerId, documentId, question);
    const value = await client.get(key);
    if (!value) return undefined;
    const parsed = cachedChatResponseSchema.safeParse(JSON.parse(value));
    if (!parsed.success) {
      console.warn("Ignoring invalid Redis chat cache entry");
      await client.del(key);
      return undefined;
    }
    return parsed.data;
  } catch (error) {
    if (client) reportCacheFailure(client, error);
    else {
      retryAfter = Date.now() + RETRY_DELAY_MS;
      console.warn(
        "Redis chat cache read failed; continuing without cache",
        error,
      );
    }
    return undefined;
  }
}

export async function setCachedChatResponse(
  ownerId: string,
  documentId: string,
  question: string,
  response: CachedChatResponse,
): Promise<void> {
  let client: RedisClient | undefined;
  try {
    client = await getReadyRedisClient();
    if (!client) return;
    await client.set(
      getCacheKey(ownerId, documentId, question),
      JSON.stringify(response),
      { EX: CACHE_TTL_SECONDS },
    );
  } catch (error) {
    if (client) reportCacheFailure(client, error);
    else {
      retryAfter = Date.now() + RETRY_DELAY_MS;
      console.warn(
        "Redis chat cache write failed; continuing without cache",
        error,
      );
    }
  }
}
