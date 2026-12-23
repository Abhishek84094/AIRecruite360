import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/http.js';

export const RESUMES_SUBDIR = 'resumes';
export const PROJECTS_SUBDIR = 'projects';

const RESUME_ALLOWED_EXTS = new Set(['.pdf', '.docx']);
const RESUME_ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream', // checked against extension + magic bytes below
]);

const PROJECT_ALLOWED_EXTS = new Set(['.zip']);
const PROJECT_ALLOWED_MIMES = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'multipart/x-zip',
  'application/octet-stream',
]);

export function ensureUploadDirectories() {
  const resumesDir = path.join(env.uploadDir, RESUMES_SUBDIR);
  const projectsDir = path.join(env.uploadDir, PROJECTS_SUBDIR);
  fs.mkdirSync(resumesDir, { recursive: true });
  fs.mkdirSync(projectsDir, { recursive: true });
}

export function resolveSafeUploadPath(storageKey) {
  if (!storageKey || typeof storageKey !== 'string') {
    throw new AppError('Invalid file storage key.', 400);
  }
  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
  const resolved = path.resolve(env.uploadDir, normalized);
  const rootResolved = path.resolve(env.uploadDir);
  if (!resolved.startsWith(rootResolved + path.sep)) {
    throw new AppError('Access to requested file path is denied.', 403);
  }
  return resolved;
}

const storage = multer.diskStorage({
  destination(_req, file, cb) {
    ensureUploadDirectories();
    const subdir = file.fieldname === 'project' ? PROJECTS_SUBDIR : RESUMES_SUBDIR;
    cb(null, path.join(env.uploadDir, subdir));
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt =
      file.fieldname === 'project'
        ? '.zip'
        : RESUME_ALLOWED_EXTS.has(ext)
          ? ext
          : '.bin';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (file.fieldname === 'resume') {
    if (!RESUME_ALLOWED_EXTS.has(ext) || !RESUME_ALLOWED_MIMES.has(file.mimetype)) {
      return cb(
        new AppError('Resume must be a PDF (.pdf) or Word document (.docx).', 400, [
          { field: 'resume', message: 'Only PDF and DOCX files are accepted' },
        ])
      );
    }
    return cb(null, true);
  }

  if (file.fieldname === 'project') {
    if (!PROJECT_ALLOWED_EXTS.has(ext) || !PROJECT_ALLOWED_MIMES.has(file.mimetype)) {
      return cb(
        new AppError('Project archive must be a ZIP file (.zip).', 400, [
          { field: 'project', message: 'Only ZIP files are accepted' },
        ])
      );
    }
    return cb(null, true);
  }

  return cb(new AppError(`Unexpected file field: ${file.fieldname}`, 400));
}

export const applicationUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: Math.max(env.maxResumeSizeBytes, env.maxProjectZipSizeBytes),
    files: 2,
    fields: 20,
  },
}).fields([
  { name: 'resume', maxCount: 1 },
  { name: 'project', maxCount: 1 },
]);

async function readMagicBytes(filePath, length = 8) {
  const handle = await fsp.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function validateUploadedFile(file, kind) {
  if (!file) return null;
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (kind === 'resume') {
    if (file.size > env.maxResumeSizeBytes) {
      throw new AppError(
        `Resume exceeds maximum allowed size of ${env.maxResumeSizeMb} MB.`,
        400,
        [{ field: 'resume', message: `Max size is ${env.maxResumeSizeMb} MB` }]
      );
    }
    if (file.size === 0) {
      throw new AppError('Resume file is empty.', 400, [
        { field: 'resume', message: 'Empty file uploaded' },
      ]);
    }
    const header = await readMagicBytes(file.path, 5);
    if (ext === '.pdf') {
      if (header.toString('ascii') !== '%PDF-') {
        throw new AppError('Uploaded PDF file failed content signature validation.', 400, [
          { field: 'resume', message: 'Invalid PDF file content' },
        ]);
      }
      return {
        storageKey: `${RESUMES_SUBDIR}/${file.filename}`,
        originalName: path.basename(file.originalname).slice(0, 200),
        mimeType: 'application/pdf',
        size: file.size,
      };
    }
    if (ext === '.docx') {
      const isZip =
        header.length >= 4 &&
        header[0] === 0x50 &&
        header[1] === 0x4b &&
        header[2] === 0x03 &&
        header[3] === 0x04;
      if (!isZip) {
        throw new AppError('Uploaded DOCX file failed content signature validation.', 400, [
          { field: 'resume', message: 'Invalid DOCX file content' },
        ]);
      }
      return {
        storageKey: `${RESUMES_SUBDIR}/${file.filename}`,
        originalName: path.basename(file.originalname).slice(0, 200),
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: file.size,
      };
    }
    throw new AppError('Resume must be a PDF or DOCX file.', 400);
  }

  if (kind === 'project') {
    if (file.size > env.maxProjectZipSizeBytes) {
      throw new AppError(
        `Project ZIP exceeds maximum allowed size of ${env.maxProjectZipSizeMb} MB.`,
        400,
        [{ field: 'project', message: `Max size is ${env.maxProjectZipSizeMb} MB` }]
      );
    }
    if (file.size === 0) {
      throw new AppError('Project ZIP file is empty.', 400, [
        { field: 'project', message: 'Empty file uploaded' },
      ]);
    }
    const header = await readMagicBytes(file.path, 4);
    const isZip =
      header.length >= 4 &&
      header[0] === 0x50 &&
      header[1] === 0x4b &&
      ((header[2] === 0x03 && header[3] === 0x04) ||
        (header[2] === 0x05 && header[3] === 0x06));
    if (!isZip) {
      throw new AppError('Uploaded project archive is not a valid ZIP file.', 400, [
        { field: 'project', message: 'Invalid ZIP signature' },
      ]);
    }
    return {
      storageKey: `${PROJECTS_SUBDIR}/${file.filename}`,
      originalName: path.basename(file.originalname).slice(0, 200),
      mimeType: 'application/zip',
      size: file.size,
    };
  }

  return null;
}
