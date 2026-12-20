import mongoose from "mongoose";
import { MongoClient } from "mongodb";
import { env } from "./env";

let mongoClient: MongoClient | null = null;

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  await mongoose.connect(env.mongodbUri);
  console.log("Connected to MongoDB via Mongoose");
}

export async function getMongoClient(): Promise<MongoClient> {
  if (!mongoClient) {
    mongoClient = new MongoClient(env.mongodbUri);
    await mongoClient.connect();
  }
  return mongoClient;
}
