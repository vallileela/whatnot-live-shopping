import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { isCloudinaryConfigured, uploadFileToCloudinary } from '../services/mediaStorage.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const UPLOADS_DIR = path.resolve(SERVER_ROOT, 'data', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.mp4',
  '.mov',
  '.webm',
  '.m4v',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || (file.mimetype.startsWith('video/') ? '.mp4' : '.jpg');
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : file.mimetype.startsWith('video/') ? '.mp4' : '.jpg';
    const prefix = file.mimetype.startsWith('video/') ? 'vid' : 'img';
    cb(null, `${prefix}-${Date.now()}-${uuidv4().slice(0, 8)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB max for demo MP4 videos
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isMediaMime = file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/');
    if (isMediaMime || ALLOWED_EXTENSIONS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only image (JPG, PNG, WEBP) and video (MP4, MOV, WEBM) files are allowed.'));
    }
  },
});

export const uploadsRouter = Router();

uploadsRouter.post('/uploads', requireAuth, requireRole('seller', 'admin'), (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No media file received.' });
    }
    const kind = req.file.mimetype.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(req.file.filename)
      ? 'video'
      : 'image';

    if (isCloudinaryConfigured()) {
      try {
        const cloudUrl = await uploadFileToCloudinary(req.file.path, kind);
        fs.rmSync(req.file.path, { force: true });
        return res.status(201).json({
          url: cloudUrl,
          kind,
          storage: 'cloudinary',
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          filename: req.file.filename,
        });
      } catch (cloudErr) {
        return res.status(502).json({
          error: cloudErr instanceof Error ? cloudErr.message : 'Cloud media upload failed.',
        });
      }
    }

    return res.status(201).json({
      url: `/uploads/${req.file.filename}`,
      kind,
      storage: 'disk',
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      filename: req.file.filename,
    });
  });
});
