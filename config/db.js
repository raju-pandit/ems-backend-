import mongoose from 'mongoose';

// Connect to MongoDB Atlas (or configured MongoDB URI) before starting the server
const connectDB = async (uri = process.env.MONGODB_URI || process.env.MONGO_URI) => {
  if (!uri || !uri.trim()) {
    throw new Error('MONGODB_URI (or MONGO_URI) is not defined in environment variables.');
  }

  mongoose.set('strictQuery', true);

  if (mongoose.connection.listenerCount('error') === 0) {
    mongoose.connection.on('error', (err) => {
      console.error(`MongoDB connection error: ${err.message}`);
    });
  }

  if (mongoose.connection.listenerCount('disconnected') === 0) {
    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected.');
    });
  }

  const conn = await mongoose.connect(uri.trim(), {
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`MongoDB Connected: ${conn.connection.host}`);
  return conn;
};

export default connectDB;
