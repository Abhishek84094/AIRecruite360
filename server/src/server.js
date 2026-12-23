import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

async function bootstrap() {
  try {
    await connectDatabase(env.mongodbUri);
    console.log(`[db] Connected to MongoDB (${env.mongodbUri.replace(/\/\/[^@]+@/, '//***@')})`);
  } catch (err) {
    console.error('[db] Failed to connect to MongoDB:', err?.message);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[server] AIRecruit360 API listening on http://localhost:${env.port}`);
    console.log(`[server] Allowed client origin: ${env.clientUrl}`);
    console.log(
      `[server] Groq AI status: ${env.groqApiKey ? `configured (${env.groqModel})` : 'not configured (deterministic matching still active)'}`
    );
  });

  const shutdown = async (signal) => {
    console.log(`\n[server] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
