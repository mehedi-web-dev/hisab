import mongoose, { type ClientSession } from "mongoose";

const globalForMongoose = globalThis as unknown as {
  mongooseConn: typeof mongoose | null;
  mongoosePromise: Promise<typeof mongoose> | null;
};

/**
 * Establishes and caches a Mongoose connection to MongoDB Atlas.
 */
export async function connectToDatabase(): Promise<typeof mongoose> {
  if (globalForMongoose.mongooseConn && mongoose.connection.readyState === 1) {
    return globalForMongoose.mongooseConn;
  }

  const uri = process.env.MONGODB_URI ?? process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not set.");
  }

  if (!globalForMongoose.mongoosePromise) {
    globalForMongoose.mongoosePromise = mongoose.connect(uri, {
      bufferCommands: false,
      maxPoolSize: 10,
    });
  }

  try {
    globalForMongoose.mongooseConn = await globalForMongoose.mongoosePromise;
    return globalForMongoose.mongooseConn;
  } catch (err) {
    globalForMongoose.mongoosePromise = null;
    throw err;
  }
}

/**
 * Executes an async callback inside a MongoDB multi-document ACID transaction.
 * Requires a MongoDB replica set (standard on MongoDB Atlas).
 */
export async function runInTransaction<T>(
  fn: (session: ClientSession) => Promise<T>
): Promise<T> {
  await connectToDatabase();
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Checks MongoDB connectivity for health checks.
 */
export async function pingDatabase(): Promise<boolean> {
  await connectToDatabase();
  const db = mongoose.connection.db;
  if (!db) {
    return false;
  }
  await db.admin().ping();
  return true;
}
