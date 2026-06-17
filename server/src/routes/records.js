import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const recordSchema = z.object({
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime(),
  durationMs: z.number().int().min(0),
  amount: z.string().trim().min(1).max(30),
  shape: z.string().trim().min(1).max(80),
  color: z.string().trim().min(1).max(30),
  comfort: z.number().int().min(1).max(5),
  urgency: z.number().int().min(1).max(5),
  notes: z.string().max(1000).optional().default(""),
});

function toRecord(row) {
  return {
    id: row.id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationMs: row.duration_ms,
    amount: row.amount,
    shape: row.shape,
    color: row.color,
    comfort: row.comfort,
    urgency: row.urgency,
    notes: row.notes ?? "",
    createdAt: row.created_at,
  };
}

function toMysqlDateTime(value) {
  return new Date(value).toISOString().slice(0, 23).replace("T", " ");
}

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit ?? 300), 1000);
    const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 300;
    const [rows] = await pool.execute(
      `SELECT id, started_at, ended_at, duration_ms, amount, shape, color, comfort, urgency, notes, created_at
       FROM bowel_records
       WHERE user_id = :userId
       ORDER BY started_at DESC
       LIMIT ${safeLimit}`,
      { userId: req.user.id },
    );

    return res.json({ records: rows.map(toRecord) });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const input = recordSchema.parse(req.body);

    const [result] = await pool.execute(
      `INSERT INTO bowel_records
       (user_id, started_at, ended_at, duration_ms, amount, shape, color, comfort, urgency, notes)
       VALUES (:userId, :startedAt, :endedAt, :durationMs, :amount, :shape, :color, :comfort, :urgency, :notes)`,
      {
        userId: req.user.id,
        startedAt: toMysqlDateTime(input.startedAt),
        endedAt: toMysqlDateTime(input.endedAt),
        durationMs: input.durationMs,
        amount: input.amount,
        shape: input.shape,
        color: input.color,
        comfort: input.comfort,
        urgency: input.urgency,
        notes: input.notes,
      },
    );

    const [rows] = await pool.execute(
      `SELECT id, started_at, ended_at, duration_ms, amount, shape, color, comfort, urgency, notes, created_at
       FROM bowel_records
       WHERE id = :id AND user_id = :userId`,
      { id: result.insertId, userId: req.user.id },
    );

    return res.status(201).json({ record: toRecord(rows[0]) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const [result] = await pool.execute(
      "DELETE FROM bowel_records WHERE id = :id AND user_id = :userId",
      { id: Number(req.params.id), userId: req.user.id },
    );

    if (!result.affectedRows) {
      return res.status(404).json({ message: "记录不存在" });
    }

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});

export default router;
