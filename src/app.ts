
import express from "express";
import cors from "cors";
import helmet from "helmet";

const app = express();

app.use(helmet());
app.use(cors({
  origin: "http://localhost:3000"
}));
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "PBL6 Backend API is running"
  });
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: "ok",
      timestamp: new Date().toISOString()
    }
  });
});

export default app;
