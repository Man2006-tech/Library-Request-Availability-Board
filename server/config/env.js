import 'dotenv/config';

/** All settings come from environment variables; no secret is written in code. */
export const env = {
  port: Number(process.env.PORT || 5000),
  isProduction: process.env.NODE_ENV === 'production',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/library_board',
  jwtSecret: process.env.JWT_SECRET || '',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  tzOffsetMinutes: Number(process.env.TZ_OFFSET_MINUTES || 300)
};

export function assertEnv() {
  if (env.jwtSecret.length < 32 || env.jwtSecret.startsWith('replace-')) {
    throw new Error('Set JWT_SECRET in server/.env to a random value of at least 32 characters.');
  }
}
