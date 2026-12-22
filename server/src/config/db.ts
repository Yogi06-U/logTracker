import mongoose from 'mongoose';
import { ApplicationModel } from '../models/Application';
import { LogModel } from '../models/Log';

export async function connectDatabase(uri: string, dbName?: string) {
  mongoose.set('bufferCommands', false);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
    dbName,
    autoIndex: false,
  });
  await Promise.all([
    ApplicationModel.createIndexes(),
    LogModel.createIndexes(),
  ]);
}
