import express from "express";
import mongoose from "mongoose";

await mongoose.connect(process.env.MONGODB_URI);

const app = express();
app.use(express.json());
app.get("/api/health", (req, res) => res.json({ ok: true }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server: http://localhost:${port}`));
