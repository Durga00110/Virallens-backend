import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";

export type AuthRequest = Request & {
  user?: { id: string; email: string };
};

export function signToken(user: { id: string; email: string }) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters");
  }
  return jwt.sign(user, secret, { expiresIn: "12h", issuer: "virallens" });
}

export function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const token = req.header("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Authentication required" });

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("JWT_SECRET missing");
    const payload = jwt.verify(token, secret, {
      issuer: "virallens",
    }) as { id: string; email: string };
    if (!ObjectId.isValid(payload.id)) {
      return res.status(401).json({ error: "Invalid token" });
    }
    req.user = { id: payload.id, email: payload.email };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
