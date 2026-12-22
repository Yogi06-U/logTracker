import express from 'express';
import type { Env } from '../config/env';
import { send } from '../http';
import { requireAdmin, requireTrustedOrigin } from '../middleware/adminAuth';
import * as applications from '../services/application.service';
import {
  createApplicationInput,
  objectId,
  updateApplicationInput,
  updateStatusInput,
} from '../validators/applications';

export function applicationRoutes(env: Env) {
  const router = express.Router();
  router.use(
    requireTrustedOrigin(env),
    requireAdmin(env),
    express.json({ limit: '16kb' }),
  );
  router.post('/', async (req, res) => {
    send(
      res,
      await applications.createApplication(
        createApplicationInput.parse(req.body),
      ),
      'Application registered',
      201,
    );
  });
  router.get('/', async (_req, res) =>
    send(res, await applications.listApplications()),
  );
  router.get('/:id', async (req, res) =>
    send(res, await applications.getApplication(objectId.parse(req.params.id))),
  );
  router.patch('/:id', async (req, res) => {
    send(
      res,
      await applications.updateApplication(
        objectId.parse(req.params.id),
        updateApplicationInput.parse(req.body),
      ),
      'Application updated',
    );
  });
  router.patch('/:id/status', async (req, res) => {
    send(
      res,
      await applications.updateApplication(
        objectId.parse(req.params.id),
        updateStatusInput.parse(req.body),
      ),
      'Application status updated',
    );
  });
  router.post('/:id/regenerate-key', async (req, res) => {
    send(
      res,
      await applications.rotateApiKey(objectId.parse(req.params.id)),
      'API key regenerated',
    );
  });
  router.delete('/:id', async (req, res) => {
    send(
      res,
      await applications.deleteApplication(objectId.parse(req.params.id)),
      'Application permanently deleted',
    );
  });
  return router;
}
