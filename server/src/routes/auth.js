import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { hashPassword, signToken, verifyPassword } from "../utils/auth.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const credentialSchema = z.object({
  email: z.string().email("邮箱格式不正确").max(190),
  password: z.string().min(8, "密码至少 8 位").max(128),
});

const registerSchema = credentialSchema.extend({
  displayName: z.string().trim().min(1, "昵称不能为空").max(60),
});

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    createdAt: user.created_at,
  };
}

router.post("/register", async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const passwordHash = await hashPassword(input.password);

    const [result] = await pool.execute(
      "INSERT INTO users (email, password_hash, display_name) VALUES (:email, :passwordHash, :displayName)",
      {
        email: input.email.toLowerCase(),
        passwordHash,
        displayName: input.displayName,
      },
    );

    const [rows] = await pool.execute(
      "SELECT id, email, display_name, created_at FROM users WHERE id = :id",
      { id: result.insertId },
    );
    const user = rows[0];

    return res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "该邮箱已注册" });
    }
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const input = credentialSchema.parse(req.body);
    const [rows] = await pool.execute(
      "SELECT id, email, display_name, password_hash, created_at FROM users WHERE email = :email",
      { email: input.email.toLowerCase() },
    );

    const user = rows[0];
    if (!user || !(await verifyPassword(input.password, user.password_hash))) {
      return res.status(401).json({ message: "邮箱或密码错误" });
    }

    return res.json({ token: signToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, (req, res) => {
  return res.json({ user: publicUser(req.user) });
});

export default router;
