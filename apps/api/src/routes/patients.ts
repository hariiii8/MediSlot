import { Router } from 'express';

import { createPatientProfileSchema, updatePatientProfileSchema } from '@medislot/shared';

import {
  requireAuthentication,
  requirePatientAccess,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import type { RouterAuthDeps } from './onboarding.js';
import {
  PatientProfileError,
  createPatientProfileForUser,
  deleteOwnedDependentProfile,
  listPatientProfilesForUser,
  updateOwnedPatientProfile,
} from '../services/patient-profile.service.js';

export function createPatientsRouter(deps: RouterAuthDeps): Router {
  const router = Router();
  const auth = requireAuthentication(deps);
  const patientOnly = requirePatientAccess();

  router.get('/profiles', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const { auth: userAuth } = req as AuthenticatedRequest;
    const profiles = await listPatientProfilesForUser(deps.db, userAuth!.userId);
    res.json({ success: true, data: { profiles } });
  });

  router.post('/profiles', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = createPatientProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid patient profile payload',
          details: parsed.error.issues,
        },
      });
      return;
    }
    const { auth: userAuth } = req as AuthenticatedRequest;
    const profile = await createPatientProfileForUser(deps.db, userAuth!.userId, parsed.data);
    res.status(201).json({ success: true, data: { profile } });
  });

  router.patch('/profiles/:profileId', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = updatePatientProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid update payload',
          details: parsed.error.issues,
        },
      });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const profile = await updateOwnedPatientProfile(
        deps.db,
        userAuth!.userId,
        String(req.params.profileId),
        parsed.data,
      );
      res.json({ success: true, data: { profile } });
    } catch (err) {
      if (err instanceof PatientProfileError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.delete('/profiles/:profileId', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      await deleteOwnedDependentProfile(deps.db, userAuth!.userId, String(req.params.profileId));
      res.json({ success: true, data: { deleted: true } });
    } catch (err) {
      if (err instanceof PatientProfileError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  return router;
}
