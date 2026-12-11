import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { router, errorHandler } from './routes';

const app = express();
app.set('trust proxy', 1); // Render está detrás de un proxy

const allowed = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

app.use(helmet());
app.use(cors({
  origin: (origin, cb) => (!origin || allowed.includes(origin) ? cb(null, true) : cb(new Error('Origen no permitido por CORS'))),
}));
app.use(express.json({ limit: '50kb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiadas solicitudes. Intenta de nuevo en unos minutos.' } }));
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  return writeLimiter(req, res, next);
});
const writeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 90, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiadas operaciones seguidas. Espera un momento.' } });

app.use('/api', router);
app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use(errorHandler);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`STOCKPULSE API escuchando en el puerto ${port}`));
