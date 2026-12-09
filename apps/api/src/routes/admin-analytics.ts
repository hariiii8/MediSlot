import { Router } from 'express';

import {
  requireAuthentication,
  requireHospitalRole,
  requirePlatformSuperAdmin,
} from '../middleware/auth.js';
import {
  exportHospitalAppointmentsCsv,
  getHospitalOperationalAnalytics,
  getPlatformAnalytics,
  listPlatformAuditLogs,
  listPlatformUsers,
} from '../services/admin-analytics.service.js';
import type { RouterAuthDeps } from './onboarding.js';

export function createAdminAnalyticsRouter(deps: RouterAuthDeps): Router {
  const router = Router();
  const auth = requireAuthentication(deps);
  const superAdminOnly = requirePlatformSuperAdmin;
  const hospitalAdminOrManager = requireHospitalRole(
    ['HOSPITAL_ADMIN', 'HOSPITAL_MANAGER'],
    (req) => String(req.params['hospitalId'] ?? ''),
  );

  router.get('/admin/analytics', auth, superAdminOnly, async (_req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const analytics = await getPlatformAnalytics(deps.db);
    res.json({ success: true, data: analytics });
  });

  router.get('/admin/audit-logs', auth, superAdminOnly, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
    const logs = await listPlatformAuditLogs(deps.db, limit);
    res.json({ success: true, data: { logs } });
  });

  router.get('/admin/users', auth, superAdminOnly, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 100)));
    const items = await listPlatformUsers(deps.db, limit);
    res.json({ success: true, data: { users: items } });
  });

  router.get('/hospitals/:hospitalId/analytics', auth, hospitalAdminOrManager, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const analytics = await getHospitalOperationalAnalytics(deps.db, String(req.params.hospitalId));
    res.json({ success: true, data: analytics });
  });

  router.get(
    '/hospitals/:hospitalId/reports/appointments.csv',
    auth,
    hospitalAdminOrManager,
    async (req, res) => {
      if (!deps.db) {
        res.status(503).json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
        return;
      }
      const csv = await exportHospitalAppointmentsCsv(deps.db, String(req.params.hospitalId));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="appointments.csv"');
      res.send(csv);
    },
  );

  return router;
}
