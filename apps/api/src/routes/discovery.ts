import { Router } from 'express';

import {
  discoveryDoctorsQuerySchema,
  discoveryHospitalsQuerySchema,
  doctorAvailabilityQuerySchema,
} from '@medislot/shared';

import type { RouterAuthDeps } from './onboarding.js';
import { getDoctorAvailability } from '../services/availability.service.js';
import {
  discoverApprovedHospitals,
  discoverDoctors,
  discoverHospitalDetail,
} from '../services/discovery.service.js';

export function createDiscoveryRouter(deps: RouterAuthDeps): Router {
  const router = Router();

  router.get('/hospitals', async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = discoveryHospitalsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid hospital discovery query' },
      });
      return;
    }
    const items = await discoverApprovedHospitals(deps.db, parsed.data);
    res.json({ success: true, data: { hospitals: items } });
  });

  router.get('/hospitals/:hospitalId', async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const detail = await discoverHospitalDetail(deps.db, req.params.hospitalId);
    if (!detail) {
      res.status(404).json({
        success: false,
        error: { code: 'HOSPITAL_NOT_FOUND', message: 'Approved active hospital not found' },
      });
      return;
    }
    res.json({ success: true, data: detail });
  });

  router.get('/doctors', async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = discoveryDoctorsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid doctor discovery query' },
      });
      return;
    }
    const doctors = await discoverDoctors(deps.db, parsed.data);
    res.json({ success: true, data: { doctors } });
  });

  router.get('/doctors/:doctorId/availability', async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = doctorAvailabilityQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'branchId and date (YYYY-MM-DD) are required' },
      });
      return;
    }
    const availability = await getDoctorAvailability(
      deps.db,
      req.params.doctorId,
      parsed.data.branchId,
      parsed.data.date,
    );
    res.json({ success: true, data: availability });
  });

  return router;
}
