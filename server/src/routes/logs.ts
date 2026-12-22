import express, { type Response } from 'express';
import type { Env } from '../config/env';
import { AppError, send } from '../http';
import { requireAdmin } from '../middleware/adminAuth';
import {
  requireApplicationKey,
  type IngestionLocals,
} from '../middleware/apiKeyAuth';
import { requestLimit } from '../middleware/rateLimiter';
import { getLog, ingestLog, queryLogs } from '../services/log.service';
import { objectId } from '../validators/applications';
import { ingestInput, logQuery } from '../validators/logs';

export function logRoutes(env: Env) {
  const router = express.Router();
  router.post(
    '/',
    requestLimit(300, 60_000, 'Too many log submissions'),
    requireApplicationKey,
    express.json({ limit: '16kb', inflate: false }),
    async (req, res: Response<unknown, IngestionLocals>) => {
      if (!req.is('application/json'))
        throw new AppError(415, 'Use application/json');
      send(
        res,
        await ingestLog(res.locals.application, ingestInput.parse(req.body)),
        'Log recorded successfully',
        201,
      );
    },
  );
  router.get('/', requireAdmin(env), async (req, res) => {
    res.json(await queryLogs(logQuery.parse(req.query)));
  });
  router.get('/:id', requireAdmin(env), async (req, res) => {
    send(res, await getLog(objectId.parse(req.params.id)));
  });
  return router;
}
