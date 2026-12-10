import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { initAdmin } from './db';
import { ensureBrandingAssets } from './initBranding';
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import instanceRoutes from './routes/instances';
import versionRoutes from './routes/versions';
import launcherRoutes from './routes/launcher';
import playerRoutes from './routes/players';
import statsRoutes from './routes/stats';
import newsRoutes from './routes/news';
import adminPlayersRoutes from './routes/adminPlayers';
import modStoreRoutes from './routes/modStore';
import backupsRoutes from './routes/backups';
import './social';
import './news';

const PORT = parseInt(process.env.PORT || '3001', 10);
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;

initAdmin(
  process.env.ADMIN_USERNAME || 'admin',
  process.env.ADMIN_PASSWORD || 'admin'
);
ensureBrandingAssets();

const app = express();

app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',') || true,
  credentials: true,
}));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', version: '1.0.0', url: PUBLIC_URL });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/instances', instanceRoutes);
app.use('/api/versions', versionRoutes);
app.use('/api/launcher', launcherRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/admin/players', adminPlayersRoutes);
app.use('/api/modstore', modStoreRoutes);
app.use('/api/backups', backupsRoutes);

const webDist = path.join(__dirname, '../../web/dist');
app.use(express.static(webDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  const indexPath = path.join(webDist, 'index.html');
  if (require('fs').existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).json({ error: 'Interface web non compilée. Lancez npm run build.' });
  }
});

app.listen(PORT, () => {
  console.log(`\n  LazyCity Launcher Server`);
  console.log(`  ─────────────────────────`);
  console.log(`  API:    ${PUBLIC_URL}/api`);
  console.log(`  Web:    ${PUBLIC_URL}`);
  console.log(`  Admin:  ${process.env.ADMIN_USERNAME || 'admin'}`);
  console.log();
});
