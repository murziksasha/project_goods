import mongoose from 'mongoose';
import {
  buildClientDeviceNameKey,
  buildClientDeviceSearchText,
  normalizeClientDeviceName,
} from './search-fields';

export const clientDeviceSchema = new mongoose.Schema(
  {
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: false,
      default: null,
      index: true,
    },
    clientName: {
      type: String,
      required: false,
      default: '',
      trim: true,
    },
    clientPhone: {
      type: String,
      required: false,
      default: '',
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: [2, 'Device name must contain at least 2 characters'],
      maxlength: [120, 'Device name must contain no more than 120 characters'],
    },
    nameKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    serialNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      index: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    source: {
      type: String,
      enum: ['clientCard', 'repairOrder'],
      default: 'repairOrder',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    searchText: {
      type: String,
      default: '',
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

clientDeviceSchema.pre('validate', function updateSearchText() {
  this.name = normalizeClientDeviceName(String(this.name ?? ''));
  this.nameKey = buildClientDeviceNameKey(this.name);
  this.searchText = buildClientDeviceSearchText({
    clientName: this.clientName,
    clientPhone: this.clientPhone,
    name: this.name,
    serialNumber: this.serialNumber,
    note: this.note,
  });
});

clientDeviceSchema.index({ client: 1, nameKey: 1 }, { unique: true });

export type ClientDeviceDocument = mongoose.InferSchemaType<typeof clientDeviceSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const ClientDevice = mongoose.model('ClientDevice', clientDeviceSchema);
