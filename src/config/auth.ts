import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import { MongoClient } from "mongodb";
import { env } from "./env";

const client = new MongoClient(env.mongodbUri);
const db = client.db();

export const auth = betterAuth({
  database: mongodbAdapter(db),
  secret: env.betterAuthSecret,
  baseURL: env.betterAuthUrl,
  trustedOrigins: [env.clientUrl],
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "user",
      },
      sellerStatus: {
        type: "string",
        required: false,
      },
      profileImage: {
        type: "string",
        defaultValue:
          "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80",
      },
      phone: {
        type: "string",
        defaultValue: "",
      },
      address: {
        type: "string",
        defaultValue: "",
      },
      businessName: {
        type: "string",
        defaultValue: "",
      },
      businessDescription: {
        type: "string",
        defaultValue: "",
      },
      isBanned: {
        type: "boolean",
        defaultValue: false,
      },
    },
  },
  plugins: [
    jwt({
      jwt: {
        expirationTime: "7d",
      },
      jwks: {
        // Plain key storage avoids decrypt failures when dev/prod share a DB with different secrets
        disablePrivateKeyEncryption: true,
      },
    }),
  ],
});
