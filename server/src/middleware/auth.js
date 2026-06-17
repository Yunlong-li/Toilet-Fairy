import { pool } from "../db.js";
import { verifyToken } from "../utils/auth.js";

export async function requireAuth(req, res, next) {
  try {
    const header = req.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";

    if (!token) {
      return res.status(401).json({ message: "请先登录" });
    }

    const payload = verifyToken(token);
    const [rows] = await pool.execute(
      "SELECT id, email, display_name, created_at FROM users WHERE id = :id",
      { id: Number(payload.sub) },
    );

    if (!rows.length) {
      return res.status(401).json({ message: "登录状态已失效" });
    }

    req.user = rows[0];
    return next();
  } catch {
    return res.status(401).json({ message: "登录状态已失效" });
  }
}
