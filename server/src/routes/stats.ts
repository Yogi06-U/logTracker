import express from 'express';
import { z } from 'zod';
import type { Env } from '../config/env';
import { send } from '../http';
import { requireAdmin } from '../middleware/adminAuth';
import {
  applicationStats,
  overview,
  timeline,
} from '../services/stats.service';

const statsQuery = z.strictObject({
  range: z.enum(['24h', '7d', '30d']).default('24h'),
});

export function statsRoutes(env: Env) {
  const router = express.Router();
  router.use(requireAdmin(env));
  router.get('/overview', async (req, res) =>
    send(res, await overview(statsQuery.parse(req.query).range)),
  );
  router.get('/timeline', async (req, res) =>
    send(res, await timeline(statsQuery.parse(req.query).range)),
  );
  router.get('/applications', async (req, res) =>
    send(res, await applicationStats(statsQuery.parse(req.query).range)),
  );
  return router;
}
