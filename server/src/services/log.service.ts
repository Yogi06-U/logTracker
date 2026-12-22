import { Types, type FilterQuery } from 'mongoose';
import type { z } from 'zod';
import type {
  Log,
  PaginatedResponse,
  Json,
  LogLevel,
} from '../../../shared/contracts';
import { AppError } from '../http';
import type { IngestionLocals } from '../middleware/apiKeyAuth';
import { LogModel, type LogRecord } from '../models/Log';
import type { ingestInput, logQuery } from '../validators/logs';

export function serializeLog(log: {
  _id: Types.ObjectId;
  applicationId: Types.ObjectId;
  applicationName: string;
  level: LogLevel;
  message: string;
  metadata?: Record<string, Json>;
  timestamp: Date;
}): Log {
  return {
    id: log._id.toString(),
    applicationId: log.applicationId.toString(),
    applicationName: log.applicationName,
    level: log.level,
    message: log.message,
    metadata: log.metadata,
    timestamp: log.timestamp.toISOString(),
  };
}

export async function ingestLog(
  application: IngestionLocals['application'],
  input: z.infer<typeof ingestInput>,
) {
  const log = await LogModel.create({
    ...input,
    applicationId: application._id,
    applicationName: application.name,
  });
  return {
    id: log.id,
    level: log.level,
    timestamp: log.timestamp.toISOString(),
  };
}

export async function queryLogs(
  query: z.infer<typeof logQuery>,
): Promise<PaginatedResponse<Log>> {
  const {
    applicationId,
    level,
    search,
    startDate,
    endDate,
    sort,
    page,
    limit,
  } = query;
  const filter: FilterQuery<
    Pick<Log, 'level' | 'message'> & {
      applicationId: Types.ObjectId;
      timestamp: Date;
    }
  > = {};
  if (applicationId) filter.applicationId = new Types.ObjectId(applicationId);
  if (level) filter.level = level;
  if (search)
    filter.message = new RegExp(
      search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i',
    );
  if (startDate || endDate) {
    filter.timestamp = {
      ...(startDate && { $gte: startDate }),
      ...(endDate && { $lte: endDate }),
    };
  }
  const direction = sort === 'asc' ? 1 : -1;
  const [logs, total] = await Promise.all([
    LogModel.find(filter)
      .sort({ timestamp: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<(LogRecord & { _id: Types.ObjectId })[]>(),
    LogModel.countDocuments(filter),
  ]);
  return {
    success: true,
    data: logs.map(serializeLog),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getLog(id: string) {
  const log = await LogModel.findById(id).lean<
    LogRecord & { _id: Types.ObjectId }
  >();
  if (!log) throw new AppError(404, 'Log not found');
  return serializeLog(log);
}
