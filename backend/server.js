import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";

import userRoutes from "./routes/userRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import statsRoutes from "./routes/statsRoutes.js";
import businessRoutes from "./routes/businessRoutes.js";
import supplierRoutes from "./routes/supplierRoutes.js";
import purchaseRoutes from "./routes/purchaseRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";

import User from "./models/User.js";
import { createCataloguePublisher, cataloguePublicationMiddleware } from "./services/cataloguePublisher.js";

dotenv.config();

const app = express();

const parseAllowedOrigins = (value) =>
  (value || "")
    .split(/[\s,;]+/)
    .map((origin) => origin.trim())
    .filter(Boolean);

const allowedOrigins = parseAllowedOrigins(process.env.CORS_ORIGINS);
const isOriginAllowed = (origin) => {
  if (!origin || allowedOrigins.length === 0) {
    return true;
  }

  return allowedOrigins.some((allowedOrigin) => {
    if (allowedOrigin === origin) {
      return true;
    }

    if (allowedOrigin.startsWith("*.")) {
      const suffix = allowedOrigin.slice(1);
      return origin.endsWith(suffix);
    }

    return false;
  });
};

app.use(
  cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`CORS origin not allowed: ${origin}`));
    },
    exposedHeaders: ["X-Catalogue-Publication"],
    credentials: true,
  })
);

app.use(express.json());
const cataloguePublisher = createCataloguePublisher({
  getConfig: () => ({ origin: process.env.PUBLIC_STOREFRONT_URL, secret: process.env.CATALOGUE_REVALIDATE_TOKEN }),
});
app.use("/api", cataloguePublicationMiddleware(cataloguePublisher));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use("/api/users", userRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/business", businessRoutes);
app.use("/api/suppliers", supplierRoutes);
app.use("/api/purchases", purchaseRoutes);
app.use("/api/documents", documentRoutes);
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

const seedAdmin = async () => {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.warn("Admin non defini dans .env");
    return;
  }

  const existing = await User.findOne({ email });

  if (!existing) {
    await User.create({
      username: "Admin",
      email,
      password,
      role: "admin",
    });

    console.log("Admin cree");
  } else {
    console.log("Admin deja existant");
  }
};

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("MongoDB connected");
    await seedAdmin();
    // Also refresh after a restart, including edits made outside this process.
    void cataloguePublisher.publish();
    const retryTimer = setInterval(() => { void cataloguePublisher.retry(); }, 30_000);
    retryTimer.unref();
  })
  .catch((err) => {
    console.error("MongoDB error:", err.message);
    process.exit(1);
  });

const PORT = process.env.PORT || 9000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
