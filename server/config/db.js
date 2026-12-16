import mongoose from 'mongoose';

mongoose.set('strictQuery', true);

export async function connectDb(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init())); // build indexes
  return mongoose.connection;
}

export const disconnectDb = () => mongoose.disconnect();
