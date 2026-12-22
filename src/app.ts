import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { env } from "./config/env";
import { auth } from "./config/auth";
import authRoutes from "./modules/auth/auth.routes";
import categoriesRoutes from "./modules/categories/categories.routes";
import listingsRoutes from "./modules/listings/listings.routes";
import ordersRoutes from "./modules/orders/orders.routes";
import paymentsRoutes from "./modules/payments/payments.routes";
import reviewsRoutes from "./modules/reviews/reviews.routes";
import sellerApplicationsRoutes from "./modules/sellerApplications/sellerApplications.routes";
import analyticsRoutes from "./modules/analytics/analytics.routes";
import adminRoutes from "./modules/admin/admin.routes";
import aiRoutes from "./modules/ai/ai.routes";
import notificationsRoutes from "./modules/notifications/notifications.routes";

const app = express();
app.set("trust proxy", 1);

app.use(
  cors({
    origin: [
      env.clientUrl,
      "https://bechedaw-client-sable.vercel.app",
      "http://localhost:3000",
    ],
    credentials: true,
  })
);

// ponytail: tolerate duplicate slashes from misconfigured client API URLs (e.g. host//api/v1)
app.use((req, _res, next) => {
  const [path, ...query] = req.url.split("?");
  req.url = path.replace(/\/{2,}/g, "/") + (query.length ? `?${query.join("?")}` : "");
  next();
});

app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "Bechedaw.com API is running" });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/categories", categoriesRoutes);
app.use("/api/v1/listings", listingsRoutes);
app.use("/api/v1/orders", ordersRoutes);
app.use("/api/v1/payments", paymentsRoutes);
app.use("/api/v1/reviews", reviewsRoutes);
app.use("/api/v1/seller-applications", sellerApplicationsRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/ai", aiRoutes);
app.use("/api/v1/notifications", notificationsRoutes);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

export default app;
