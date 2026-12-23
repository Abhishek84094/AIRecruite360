import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError, sendError } from '../utils/http.js';

export function notFoundHandler(req, res, _next) {
  return sendError(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

export function errorHandler(err, req, res, _next) {
  // Ensure any files already staged by Multer on a failed request are cleaned up
  if (req?.files) {
    const stagedPaths = [];
    for (const group of Object.values(req.files)) {
      if (Array.isArray(group)) {
        for (const f of group) {
          if (f?.path) stagedPaths.push(f.path);
        }
      }
    }
    if (stagedPaths.length > 0) {
      void removeFilesQuietly(stagedPaths);
    }
  }

  // Handle Zod validation errors
  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    return sendError(res, 'Validation failed', 400, errors);
  }

  // Handle Multer upload errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(
        res,
        `Uploaded file exceeds the allowed size limit (resume: ${env.maxResumeSizeMb} MB, project ZIP: ${env.maxProjectZipSizeMb} MB).`,
        400,
        [{ field: err.field || 'file', message: 'File too large' }]
      );
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return sendError(res, `Unexpected upload field: ${err.field || 'file'}.`, 400);
    }
    return sendError(res, `File upload error: ${err.message}`, 400);
  }

  // Handle malformed JSON body
  if (err?.type === 'entity.parse.failed') {
    return sendError(res, 'Invalid JSON request body.', 400);
  }

  // Handle Mongoose CastError (invalid ObjectId)
  if (err instanceof mongoose.Error.CastError) {
    return sendError(res, `Invalid identifier format for field "${err.path}".`, 400);
  }

  // Handle Mongoose ValidationError
  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return sendError(res, 'Validation failed', 400, errors);
  }

  // Handle MongoDB duplicate key error
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'record';
    return sendError(res, `A record with that ${field} already exists.`, 409, [
      { field, message: `Duplicate value for ${field}` },
    ]);
  }

  // Handle MongoDB / Mongoose connectivity and buffering errors
  if (
    err?.name === 'MongooseServerSelectionError' ||
    err?.name === 'MongoNetworkError' ||
    err?.name === 'MongoServerSelectionError' ||
    (err?.name === 'MongooseError' && /buffering timed out/i.test(err?.message || ''))
  ) {
    return sendError(
      res,
      'Database service is temporarily unavailable. Please try again shortly.',
      503
    );
  }

  // Handle operational AppError
  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode, err.errors);
  }

  // Log unexpected error without leaking stack trace or sensitive payloads to clients
  if (!env.isTest) {
    console.error('[server error]', err?.name, err?.message);
  }
  return sendError(res, 'Internal server error', 500);
}

export async function removeFilesQuietly(filePaths) {
  await Promise.all(
    filePaths
      .filter(Boolean)
      .map(async (fp) => {
        try {
          const resolved = path.resolve(fp);
          if (resolved.startsWith(path.resolve(env.uploadDir))) {
            await fs.unlink(resolved);
          }
        } catch {
          // Ignore missing files on cleanup
        }
      })
  );
}
