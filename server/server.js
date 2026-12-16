import { env, assertEnv } from './config/env.js';
import { connectDb } from './config/db.js';
import { app } from './app.js';

try {
  assertEnv();
  await connectDb(env.mongoUri);
  app.listen(env.port, () => console.log(`Library API running on http://localhost:${env.port}`));
} catch (err) {
  console.error('Could not start the server:', err.message);
  process.exit(1);
}
