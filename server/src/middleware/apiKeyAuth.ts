import type { RequestHandler } from 'express';
import type { ParamsDictionary, Query } from 'express-serve-static-core';
import type { Types } from 'mongoose';
import { AppError } from '../http';
import { ApplicationModel } from '../models/Application';
import { hashApiKey } from '../services/apiKey';

export interface IngestionLocals extends Record<string, unknown> {
  application: { _id: Types.ObjectId; name: string };
}

export const requireApplicationKey: RequestHandler<
  ParamsDictionary,
  unknown,
  unknown,
  Query,
  IngestionLocals
> = async (req, res, next) => {
  const key = req.get('x-api-key');
  if (!key || !/^lt_[A-Za-z0-9_-]{43}$/.test(key))
    throw new AppError(401, 'Missing or invalid application API key');
  const app = await ApplicationModel.findOne({ apiKeyHash: hashApiKey(key) })
    .select('name isActive')
    .lean();
  if (!app) throw new AppError(401, 'Missing or invalid application API key');
  if (!app.isActive) throw new AppError(403, 'Application is inactive');
  res.locals.application = app;
  next();
};
