import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app';
import { loadEnv } from './config/env';
import { connectDatabase } from './config/db';

async function start() {
  const env = loadEnv();
  await connectDatabase(env.MONGODB_URI);
  const server = createApp(env).listen(env.PORT, () => {
    console.log(`LogTrack API listening on port ${env.PORT}`);
  });
  server.on('error', () => {
    console.error('Could not start HTTP listener');
    void mongoose.disconnect().finally(() => {
      process.exitCode = 1;
    });
  });
  function shutdown() {
    server.close((error) => {
      void mongoose.disconnect().finally(() => {
        process.exitCode = error ? 1 : 0;
      });
    });
  }
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void start().catch((error: unknown) => {
  const message =
    error instanceof Error && error.message.startsWith('Invalid environment')
      ? error.message
      : 'Could not connect to MongoDB or create database indexes';
  console.error(message);
  void mongoose.disconnect().finally(() => {
    process.exitCode = 1;
  });
});
