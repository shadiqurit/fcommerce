import { env } from './config/env.js';
import { createApp } from './app.js';
import { prisma } from './config/prisma.js';

process.env.TZ = env.tz;

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`PicoF-Commerce API listening on http://localhost:${env.port} (${env.nodeEnv})`);
});

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Closing server...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
