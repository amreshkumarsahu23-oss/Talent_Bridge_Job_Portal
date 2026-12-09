import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { del, get, put } from '@vercel/blob';
import express from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../auth.js';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx']);
const MAX_RESUME_BYTES = 4 * 1024 * 1024; // 4 MB (fits under Vercel 4.5 MB payload limit)

function getLocalUploadDir() {
  const dir = process.env.VERCEL
    ? path.join('/tmp', 'uploads', 'resumes')
    : path.resolve(process.cwd(), 'uploads', 'resumes');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error('Only PDF, DOC, and DOCX resume files are allowed.'));
    }
    return cb(null, true);
  },
});

function hasBlobStorage() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function createStudentRouter(db) {
  const router = express.Router();

  router.get('/profile', requireRole('student'), async (req, res) => {
    const profile = await db.get(
      'SELECT * FROM student_profiles WHERE user_id = $1',
      [req.user.id]
    );
    return res.json({ user: req.user, profile });
  });

  router.put('/profile', requireRole('student'), async (req, res) => {
    const { name, university, degree, graduation_year, skills, bio, phone, location } =
      req.body || {};
    if (name?.trim()) {
      await db.run('UPDATE users SET name = $1 WHERE id = $2', [name.trim(), req.user.id]);
    }
    await db.run(
      `UPDATE student_profiles
       SET university = $1, degree = $2, graduation_year = $3, skills = $4, bio = $5, phone = $6, location = $7
       WHERE user_id = $8`,
      [
        (university || '').trim(),
        (degree || '').trim(),
        (graduation_year || '').trim(),
        (skills || '').trim(),
        (bio || '').trim(),
        (phone || '').trim(),
        (location || '').trim(),
        req.user.id,
      ]
    );
    const updatedUser = await db.get(
      'SELECT id, email, role, name, status, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    const profile = await db.get(
      'SELECT * FROM student_profiles WHERE user_id = $1',
      [req.user.id]
    );
    return res.json({ user: { ...updatedUser, profile } });
  });

  router.post('/resume', requireRole('student'), (req, res, next) => {
    upload.single('resume')(req, res, async (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'Resume upload failed.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Please select a resume file to upload.' });
      }

      try {
        const ext = path.extname(req.file.originalname).toLowerCase();
        const uniqueName = `${Date.now()}-${crypto.randomUUID()}${ext}`;

        if (hasBlobStorage()) {
          await put(`resumes/${uniqueName}`, req.file.buffer, {
            access: 'private',
            contentType: req.file.mimetype || 'application/octet-stream',
          });
        } else {
          fs.writeFileSync(path.join(getLocalUploadDir(), uniqueName), req.file.buffer);
        }

        const existing = await db.get(
          'SELECT resume_filename FROM student_profiles WHERE user_id = $1',
          [req.user.id]
        );

        const uploadedAt = new Date().toISOString();
        await db.run(
          `UPDATE student_profiles
           SET resume_filename = $1, resume_original_name = $2, resume_mime = $3, resume_size = $4, resume_uploaded_at = $5
           WHERE user_id = $6`,
          [
            uniqueName,
            req.file.originalname,
            req.file.mimetype || 'application/octet-stream',
            req.file.size,
            uploadedAt,
            req.user.id,
          ]
        );

        if (existing?.resume_filename && existing.resume_filename !== uniqueName) {
          const ref = await db.get(
            'SELECT COUNT(*) AS count FROM applications WHERE resume_filename = $1',
            [existing.resume_filename]
          );
          if (Number(ref?.count || 0) === 0) {
            if (hasBlobStorage()) {
              try {
                await del(`resumes/${existing.resume_filename}`);
              } catch {
                // ignore cleanup failure
              }
            } else {
              const oldPath = path.join(getLocalUploadDir(), existing.resume_filename);
              if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
            }
          }
        }

        const profile = await db.get(
          'SELECT * FROM student_profiles WHERE user_id = $1',
          [req.user.id]
        );
        return res.json({ profile });
      } catch (uploadErr) {
        return next(uploadErr);
      }
    });
  });

  router.get('/applications', requireRole('student'), async (req, res) => {
    const applications = await db.all(
      `SELECT a.*, j.title AS job_title, j.location AS job_location, j.job_type, j.work_mode,
              cp.company_name
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN company_profiles cp ON cp.user_id = j.company_id
       WHERE a.student_id = $1
       ORDER BY a.created_at DESC`,
      [req.user.id]
    );
    return res.json({ applications });
  });

  router.get('/resumes/:filename', requireAuth, async (req, res) => {
    const safeName = path.basename(req.params.filename);
    let allowed = false;

    if (req.user.role === 'admin') {
      allowed = true;
    } else if (req.user.role === 'student') {
      const ownProfile = await db.get(
        'SELECT 1 AS ok FROM student_profiles WHERE user_id = $1 AND resume_filename = $2',
        [req.user.id, safeName]
      );
      const ownApp = await db.get(
        'SELECT 1 AS ok FROM applications WHERE student_id = $1 AND resume_filename = $2',
        [req.user.id, safeName]
      );
      allowed = Boolean(ownProfile || ownApp);
    } else if (req.user.role === 'company') {
      const appForCompany = await db.get(
        `SELECT 1 AS ok FROM applications a
         JOIN jobs j ON j.id = a.job_id
         WHERE j.company_id = $1 AND a.resume_filename = $2`,
        [req.user.id, safeName]
      );
      allowed = Boolean(appForCompany);
    }

    if (!allowed) {
      return res.status(403).json({ error: 'Not authorized to access this resume.' });
    }

    if (hasBlobStorage()) {
      const blobResult = await get(`resumes/${safeName}`, { access: 'private' });
      if (!blobResult || blobResult.statusCode !== 200) {
        return res.status(404).json({ error: 'Resume file not found.' });
      }
      res.setHeader(
        'Content-Type',
        blobResult.blob?.contentType || 'application/octet-stream'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      return Readable.fromWeb(blobResult.stream).pipe(res);
    }

    const filePath = path.join(getLocalUploadDir(), safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Resume file not found.' });
    }
    return res.download(filePath, safeName);
  });

  return router;
}
