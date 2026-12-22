import { Schema, model, Types } from 'mongoose';
import { logLevels, type Json, type LogLevel } from '../../../shared/contracts';

export interface LogRecord {
  applicationId: Types.ObjectId;
  applicationName: string;
  level: LogLevel;
  message: string;
  metadata?: Record<string, Json>;
  timestamp: Date;
}

const schema = new Schema<LogRecord>(
  {
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    applicationName: { type: String, required: true },
    level: { type: String, enum: logLevels, required: true },
    message: { type: String, required: true, maxlength: 2000 },
    metadata: Schema.Types.Mixed,
    timestamp: { type: Date, default: Date.now, required: true },
  },
  { minimize: false },
);

schema.index({ applicationId: 1, timestamp: -1, _id: -1 });
schema.index({ level: 1, timestamp: -1, _id: -1 });
schema.index({ timestamp: -1, _id: -1 });
schema.index({ timestamp: 1 }, { expireAfterSeconds: 2592000 });

export const LogModel = model('Log', schema);
