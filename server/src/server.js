import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { ZodError } from "zod";
import { config } from "./config.js";
import { pingDatabase } from "./db.js";
import authRouter from "./routes/auth.js";
import recordsRouter from "./routes/records.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: config.clientOrigin,
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(morgan(config.nodeEnv === "production" ? "combined" : "dev"));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "toilet-fairy-api" });
});

app.use("/api/auth", authRouter);
app.use("/api/records", recordsRouter);

app.use((error, _req, res, _next) => {
  if (error instanceof ZodError) {
    return res.status(400).json({ message: error.errors[0]?.message ?? "请求参数不正确" });
  }

  console.error(error);
  return res.status(500).json({ message: "服务器开小差了，请稍后再试" });
});

async function bootstrap() {
  await pingDatabase();
  app.listen(config.port, () => {
    console.log(`Toilet Fairy API listening on http://localhost:${config.port}`);
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start API server");
  console.error(error);
  process.exit(1);
});
