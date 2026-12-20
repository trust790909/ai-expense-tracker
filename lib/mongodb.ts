import "server-only";
import mongoose from "mongoose";

const globalForMongo = globalThis as typeof globalThis & {
  mongooseConnection?: Promise<typeof mongoose>;
};

export async function connectMongoDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");
  if (mongoose.connection.readyState === 1) return mongoose;
  if (mongoose.connection.readyState === 0) globalForMongo.mongooseConnection = undefined;

  // Share an in-flight connection across requests and development hot reloads.
  globalForMongo.mongooseConnection ??= mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 20000,
    bufferCommands: false,
  });
  try {
    return await globalForMongo.mongooseConnection;
  } catch (error) {
    globalForMongo.mongooseConnection = undefined;
    throw error;
  }
}
