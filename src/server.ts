import { createApp } from './app.js';
import { closeDB, connectDB } from './config/db.js';
import { env } from './config/env.js';

async function startServer(): Promise<void> {
  await connectDB();
  console.log('Connected to MongoDB');

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`Server listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`${signal} received; shutting down gracefully`);
    server.close(async () => {
      await closeDB();
      process.exit(0);
    });
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
