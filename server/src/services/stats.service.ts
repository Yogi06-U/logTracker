import type { Types } from 'mongoose';
import type {
  ApplicationStats,
  DashboardStats,
  LogLevel,
  TimelinePoint,
  TimeRange,
} from '../../../shared/contracts';
import { ApplicationModel } from '../models/Application';
import { LogModel, type LogRecord } from '../models/Log';
import { serializeLog } from './log.service';

const hour = 60 * 60 * 1000;
const durations: Record<TimeRange, number> = {
  '24h': 24 * hour,
  '7d': 7 * 24 * hour,
  '30d': 30 * 24 * hour,
};

function timeWindow(range: TimeRange) {
  const end = new Date();
  const start = new Date(end.getTime() - durations[range]);
  return { start, end, match: { timestamp: { $gte: start, $lte: end } } };
}

export async function overview(range: TimeRange): Promise<DashboardStats> {
  const { match } = timeWindow(range);
  const [counts, totalApplications, activeApplications, recentErrors] =
    await Promise.all([
      LogModel.aggregate<{ _id: LogLevel; count: number }>([
        { $match: match },
        { $group: { _id: '$level', count: { $sum: 1 } } },
      ]),
      ApplicationModel.countDocuments(),
      ApplicationModel.countDocuments({ isActive: true }),
      LogModel.find({ ...match, level: 'ERROR' })
        .sort({ timestamp: -1, _id: -1 })
        .limit(5)
        .lean<(LogRecord & { _id: Types.ObjectId })[]>(),
    ]);
  const severity = { DEBUG: 0, INFO: 0, WARN: 0, ERROR: 0 };
  let totalLogs = 0;
  for (const { _id, count } of counts) {
    severity[_id] = count;
    totalLogs += count;
  }
  return {
    totalLogs,
    totalApplications,
    activeApplications,
    severity,
    recentErrors: recentErrors.map(serializeLog),
    errorRate: totalLogs
      ? Math.round((10_000 * severity.ERROR) / totalLogs) / 100
      : 0,
  };
}

export async function timeline(range: TimeRange): Promise<TimelinePoint[]> {
  const { start, end, match } = timeWindow(range);
  const unit = range === '24h' ? 'hour' : 'day';
  const interval = unit === 'hour' ? hour : 24 * hour;
  const buckets = await LogModel.aggregate<{ _id: Date; count: number }>([
    { $match: match },
    {
      $group: {
        _id: { $dateTrunc: { date: '$timestamp', unit, timezone: 'UTC' } },
        count: { $sum: 1 },
      },
    },
  ]);
  const counts = new Map(
    buckets.map(({ _id, count }) => [_id.getTime(), count]),
  );
  const result: TimelinePoint[] = [];
  for (
    let time = Math.floor(start.getTime() / interval) * interval;
    time <= end.getTime();
    time += interval
  ) {
    result.push({
      timestamp: new Date(time).toISOString(),
      count: counts.get(time) ?? 0,
    });
  }
  return result;
}

export async function applicationStats(range: TimeRange) {
  const { match } = timeWindow(range);
  return LogModel.aggregate<ApplicationStats>([
    { $match: match },
    {
      $group: {
        _id: '$applicationId',
        count: { $sum: 1 },
        lastName: {
          $top: {
            sortBy: { timestamp: -1, _id: -1 },
            output: '$applicationName',
          },
        },
      },
    },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 10 },
    {
      $lookup: {
        from: ApplicationModel.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'application',
      },
    },
    {
      $project: {
        _id: 0,
        applicationId: { $toString: '$_id' },
        count: 1,
        name: { $ifNull: [{ $first: '$application.name' }, '$lastName'] },
      },
    },
  ]);
}
