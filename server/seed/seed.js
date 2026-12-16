/** Run with: npm run seed   (deletes and recreates the demo data) */
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { seedDatabase } from './data.js';

const password = process.env.SEED_PASSWORD || '';
if (env.isProduction) {
  console.error('Refusing to seed a production database.');
  process.exit(1);
}
if (password.length < 8 || password.startsWith('replace-')) {
  console.error('Set SEED_PASSWORD (8+ characters) in server/.env first.');
  process.exit(1);
}
await connectDb(env.mongoUri);
const { users, books } = await seedDatabase(password);
console.log(`Seeded ${Object.keys(users).length} users and ${Object.keys(books).length} books.`);
console.log('Sign in as demo.student@example.edu or staff@example.edu with your SEED_PASSWORD.');
await disconnectDb();
