import type { z } from 'zod';
import type { Application } from '../../../shared/contracts';
import { AppError } from '../http';
import { ApplicationModel } from '../models/Application';
import { LogModel } from '../models/Log';
import type {
  createApplicationInput,
  updateApplicationInput,
} from '../validators/applications';
import { hashApiKey, newApiKey } from './apiKey';

function serialize(
  app: {
    _id: { toString(): string };
    name: string;
    description?: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  logCount: number,
): Application {
  return {
    id: app._id.toString(),
    name: app.name,
    description: app.description || undefined,
    isActive: app.isActive,
    createdAt: app.createdAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
    logCount,
  };
}

export async function createApplication(
  input: z.infer<typeof createApplicationInput>,
) {
  const apiKey = newApiKey();
  const app = await ApplicationModel.create({
    ...input,
    apiKeyHash: hashApiKey(apiKey),
  });
  return { application: serialize(app, 0), apiKey };
}

export async function listApplications() {
  const apps = await ApplicationModel.find().sort({ name: 1 }).lean();
  const counts = await LogModel.aggregate<{
    _id: { toString(): string };
    total: number;
  }>([
    { $match: { applicationId: { $in: apps.map((app) => app._id) } } },
    { $group: { _id: '$applicationId', total: { $sum: 1 } } },
  ]);
  const totals = new Map(
    counts.map(({ _id, total }) => [_id.toString(), total]),
  );
  return apps.map((app) => serialize(app, totals.get(app._id.toString()) ?? 0));
}

export async function getApplication(id: string) {
  const app = await ApplicationModel.findById(id).lean();
  if (!app) throw new AppError(404, 'Application not found');
  return serialize(
    app,
    await LogModel.countDocuments({ applicationId: app._id }),
  );
}

export async function updateApplication(
  id: string,
  fields: z.infer<typeof updateApplicationInput> | { isActive: boolean },
) {
  const app = await ApplicationModel.findByIdAndUpdate(
    id,
    { $set: fields },
    { returnDocument: 'after', runValidators: true },
  ).lean();
  if (!app) throw new AppError(404, 'Application not found');
  return serialize(
    app,
    await LogModel.countDocuments({ applicationId: app._id }),
  );
}

export async function rotateApiKey(id: string) {
  const apiKey = newApiKey();
  const result = await ApplicationModel.updateOne(
    { _id: id },
    { $set: { apiKeyHash: hashApiKey(apiKey) } },
  );
  if (!result.matchedCount) throw new AppError(404, 'Application not found');
  return { apiKey };
}

export async function deleteApplication(id: string) {
  const result = await ApplicationModel.deleteOne({ _id: id, isActive: false });
  if (result.deletedCount) return { id };
  if (!(await ApplicationModel.exists({ _id: id })))
    throw new AppError(404, 'Application not found');
  throw new AppError(
    409,
    'Deactivate the application before permanently deleting it',
  );
}
