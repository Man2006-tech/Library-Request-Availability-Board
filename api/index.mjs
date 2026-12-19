import { env, assertEnv } from '../server/config/env.js';
import { connectDb } from '../server/config/db.js';
import { app } from '../server/app.js';

let dbReady;

export default async function handler(req, res) {
  assertEnv();
  if (!dbReady) {
    dbReady = connectDb(env.mongoUri).catch((err) => {
      dbReady = null;
      throw err;
    });
  }
  await dbReady;
  return app(req, res);
}
