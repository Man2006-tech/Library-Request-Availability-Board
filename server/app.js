import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { api } from './routes/index.js';
import { csrfGuard } from './middleware/security.js';
import { apiNotFound, errorHandler } from './middleware/errors.js';

export const app = express();

app.disable('x-powered-by');
if (env.isProduction) app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: { directives: { imgSrc: ["'self'", 'data:', 'blob:', 'https:'], upgradeInsecureRequests: env.isProduction ? [] : null } }
}));
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, csrfGuard, api, apiNotFound);

// In production Express also serves the built React app (client/dist).
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*splat}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use(errorHandler);
