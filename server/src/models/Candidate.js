import mongoose from 'mongoose';

const fileMetaSchema = new mongoose.Schema(
  {
    storageKey: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const noteSchema = new mongoose.Schema(
  {
    content: { type: String, required: true, trim: true, maxlength: 2000 },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const educationSchema = new mongoose.Schema(
  {
    degree: { type: String, trim: true, default: '' },
    institution: { type: String, trim: true, default: '' },
    year: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const experienceSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: '' },
    company: { type: String, trim: true, default: '' },
    duration: { type: String, trim: true, default: '' },
    summary: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const candidateSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
    linkedinUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    githubUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    portfolioUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    resumeFile: {
      type: fileMetaSchema,
      default: null,
    },
    skills: {
      type: [String],
      default: [],
    },
    education: {
      type: [educationSchema],
      default: [],
    },
    experience: {
      type: [experienceSchema],
      default: [],
    },
    notes: {
      type: [noteSchema],
      default: [],
    },
    isSeedData: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        if (ret.resumeFile) {
          ret.resumeFile = {
            originalName: ret.resumeFile.originalName,
            mimeType: ret.resumeFile.mimeType,
            size: ret.resumeFile.size,
            uploadedAt: ret.resumeFile.uploadedAt,
          };
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

candidateSchema.index({ fullName: 1, createdAt: -1 });

export const Candidate = mongoose.model('Candidate', candidateSchema);
