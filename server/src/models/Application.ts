import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      unique: true,
    },
    description: { type: String, trim: true, maxlength: 500 },
    apiKeyHash: { type: String, required: true, unique: true, select: false },
    isActive: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

export const ApplicationModel = model('Application', schema);
