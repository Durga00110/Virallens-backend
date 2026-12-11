import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { users } from "../models/db.js";
import { signToken } from "../middleware/auth.js";

export async function signup(req: Request, res: Response, next: NextFunction) {
  const parsed = z
    .object({
      email: z.string().email().max(254),
      password: z.string().min(10).max(128),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Provide a valid email and password of at least 10 characters",
    });
  }

  try {
    const email = parsed.data.email.toLowerCase().trim();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const result = await users().insertOne({
      email,
      passwordHash,
      createdAt: new Date(),
    });
    const id = result.insertedId.toHexString();
    const token = signToken({ id, email });
    return res.status(201).json({ token, user: { id, email } });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return res
        .status(409)
        .json({ error: "An account with that email already exists" });
    }
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  const parsed = z
    .object({ email: z.string().email(), password: z.string().min(1) })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const email = parsed.data.email.toLowerCase().trim();
    const user = await users().findOne({ email });
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const id = user._id!.toHexString();
    return res.json({
      token: signToken({ id, email }),
      user: { id, email },
    });
  } catch (error) {
    next(error);
  }
}
