/**
 * Test database. By default a temporary in-memory MongoDB replica set is started
 * (downloaded automatically on the first run). To use your own server instead,
 * set MONGODB_TEST_URI. The database name must contain "test" because it is wiped.
 */
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { connectDb, disconnectDb } from '../config/db.js';

let server;

export async function startDb() {
  let uri = process.env.MONGODB_TEST_URI;
  if (uri) {
    const name = new URL(uri).pathname.slice(1);
    if (!name.includes('test')) throw new Error('MONGODB_TEST_URI must point to a database with "test" in its name.');
  } else {
    server = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = server.getUri('library_board_test');
  }
  await connectDb(uri);
}

export async function stopDb() {
  await disconnectDb();
  await server?.stop();
}
