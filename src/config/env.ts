import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || "development",
  mongodbUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/bechedaw",
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  betterAuthSecret:
    process.env.BETTER_AUTH_SECRET || "bechedaw-dev-secret-change-in-production-32chars",
  betterAuthUrl: process.env.BETTER_AUTH_URL || "http://localhost:5000",
  jwtSecret: process.env.JWT_SECRET || "bechedaw-jwt-secret-change-in-production-32chars",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
};
