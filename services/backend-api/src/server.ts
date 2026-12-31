import cors from 'cors';
import express from 'express';
import { securityHeadersMiddleware } from './auth/rateLimit.js';
import { getDbPath, openDatabase } from './db/connection.js';
import { requireAuth } from './middleware/authMiddleware.js';
import { adminRoutes } from './routes/adminRoutes.js';
import { biAndProcurementRoutes } from './routes/biAndProcurementRoutes.js';
import { commandCenterRoutes } from './routes/commandCenterRoutes.js';
import {
  governanceAndExtrasRoutes,
  publicPlatformExtrasRoutes,
} from './routes/governanceAndExtrasRoutes.js';
import { kitchenWarehouseRoutes } from './routes/kitchenWarehouseRoutes.js';
import { mealPlanFinanceRoutes } from './routes/mealPlanFinanceRoutes.js';
import { menuPortalReportRoutes } from './routes/menuPortalReportRoutes.js';
import {
  protectedAuthAndUploadRoutes,
  publicRoutes,
} from './routes/publicAndAuthRoutes.js';
import { supplyChainRoutes } from './routes/supplyChainRoutes.js';

const PORT = Number(process.env.PORT ?? 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:5173';

export const app = express();
app.use(securityHeadersMiddleware);
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '8mb' }));

openDatabase();

// Public routes (health, public QR trace, auth login/logout/me, forgot-password, IoT sensor API-key ingest, public meal images)
app.use(publicRoutes);
app.use(publicPlatformExtrasRoutes);

// All remaining /api routes require a valid server-verified session cookie
app.use('/api', requireAuth);
app.use('/api', protectedAuthAndUploadRoutes);
app.use('/api', adminRoutes);
app.use('/api', supplyChainRoutes);
app.use('/api', kitchenWarehouseRoutes);
app.use('/api', mealPlanFinanceRoutes);
app.use('/api', governanceAndExtrasRoutes);
app.use('/api', commandCenterRoutes);
app.use('/api', biAndProcurementRoutes);
app.use('/api', menuPortalReportRoutes);

if (process.env.FO_DISABLE_LISTEN !== '1') {
  app.listen(PORT, () => {
    console.log(`[FO Backend API] Running at http://localhost:${PORT}`);
    console.log(`[FO Backend API] Connected to SQLite DB: ${getDbPath()}`);
  });
}
