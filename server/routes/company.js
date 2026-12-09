import express from 'express';
import { requireRole } from '../auth.js';

const VALID_JOB_TYPES = new Set(['Full-time', 'Part-time', 'Internship', 'Contract']);
const VALID_WORK_MODES = new Set(['Remote', 'Hybrid', 'On-site']);
const VALID_APP_STATUSES = new Set([
  'Applied',
  'Shortlisted',
  'Interviewing',
  'Hired',
  'Rejected',
]);

export function createCompanyRouter(db) {
  const router = express.Router();

  router.use(requireRole('company'));

  router.get('/profile', async (req, res) => {
    const profile = await db.get(
      'SELECT * FROM company_profiles WHERE user_id = $1',
      [req.user.id]
    );
    return res.json({ user: req.user, profile });
  });

  router.put('/profile', async (req, res) => {
    const { contactName, companyName, industry, website, location, size, description } =
      req.body || {};

    if (!companyName?.trim()) {
      return res.status(400).json({ error: 'Company name is required.' });
    }
    if (contactName?.trim()) {
      await db.run('UPDATE users SET name = $1 WHERE id = $2', [
        contactName.trim(),
        req.user.id,
      ]);
    }
    await db.run(
      `UPDATE company_profiles
       SET company_name = $1, industry = $2, website = $3, location = $4, size = $5, description = $6
       WHERE user_id = $7`,
      [
        companyName.trim(),
        (industry || '').trim(),
        (website || '').trim(),
        (location || '').trim(),
        (size || '').trim(),
        (description || '').trim(),
        req.user.id,
      ]
    );

    const updatedUser = await db.get(
      'SELECT id, email, role, name, status, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    const profile = await db.get(
      'SELECT * FROM company_profiles WHERE user_id = $1',
      [req.user.id]
    );
    return res.json({ user: { ...updatedUser, profile } });
  });

  router.get('/jobs', async (req, res) => {
    const jobs = (
      await db.all(
        `SELECT j.*,
                (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicant_count
         FROM jobs j
         WHERE j.company_id = $1
         ORDER BY j.created_at DESC, j.id DESC`,
        [req.user.id]
      )
    ).map((j) => ({ ...j, applicant_count: Number(j.applicant_count || 0) }));
    return res.json({ jobs });
  });

  router.post('/jobs', async (req, res) => {
    const {
      title,
      category = 'Engineering',
      jobType = 'Full-time',
      workMode = 'On-site',
      location,
      experienceLevel = 'Entry Level',
      salaryMin = 0,
      salaryMax = 0,
      skills = '',
      description,
      requirements = '',
    } = req.body || {};

    if (!title?.trim() || !location?.trim() || !description?.trim()) {
      return res.status(400).json({ error: 'Title, location, and description are required.' });
    }
    if (!VALID_JOB_TYPES.has(jobType)) {
      return res.status(400).json({ error: 'Invalid job type.' });
    }
    if (!VALID_WORK_MODES.has(workMode)) {
      return res.status(400).json({ error: 'Invalid work mode.' });
    }

    const result = await db.run(
      `INSERT INTO jobs (
        company_id, title, category, job_type, work_mode, location,
        experience_level, salary_min, salary_max, skills, description, requirements, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'open') RETURNING id`,
      [
        req.user.id,
        title.trim(),
        String(category).trim() || 'Engineering',
        jobType,
        workMode,
        location.trim(),
        String(experienceLevel).trim() || 'Entry Level',
        Number(salaryMin) || 0,
        Number(salaryMax) || 0,
        String(skills).trim(),
        description.trim(),
        String(requirements).trim(),
      ]
    );

    const job = await db.get('SELECT * FROM jobs WHERE id = $1', [result.lastId]);
    return res.status(201).json({ job });
  });

  router.put('/jobs/:id', async (req, res) => {
    const jobId = Number(req.params.id);
    const existing = await db.get(
      'SELECT * FROM jobs WHERE id = $1 AND company_id = $2',
      [jobId, req.user.id]
    );

    if (!existing) {
      return res.status(404).json({ error: 'Job posting not found.' });
    }

    const {
      title = existing.title,
      category = existing.category,
      jobType = existing.job_type,
      workMode = existing.work_mode,
      location = existing.location,
      experienceLevel = existing.experience_level,
      salaryMin = existing.salary_min,
      salaryMax = existing.salary_max,
      skills = existing.skills,
      description = existing.description,
      requirements = existing.requirements,
      status = existing.status,
    } = req.body || {};

    if (!VALID_JOB_TYPES.has(jobType) || !VALID_WORK_MODES.has(workMode)) {
      return res.status(400).json({ error: 'Invalid job type or work mode.' });
    }
    const nextStatus =
      status === 'closed' ? 'closed' : existing.status === 'flagged' ? 'flagged' : 'open';

    await db.run(
      `UPDATE jobs
       SET title = $1, category = $2, job_type = $3, work_mode = $4, location = $5,
           experience_level = $6, salary_min = $7, salary_max = $8, skills = $9,
           description = $10, requirements = $11, status = $12
       WHERE id = $13 AND company_id = $14`,
      [
        String(title).trim(),
        String(category).trim(),
        jobType,
        workMode,
        String(location).trim(),
        String(experienceLevel).trim(),
        Number(salaryMin) || 0,
        Number(salaryMax) || 0,
        String(skills).trim(),
        String(description).trim(),
        String(requirements).trim(),
        nextStatus,
        jobId,
        req.user.id,
      ]
    );

    const job = await db.get('SELECT * FROM jobs WHERE id = $1', [jobId]);
    return res.json({ job });
  });

  router.delete('/jobs/:id', async (req, res) => {
    const jobId = Number(req.params.id);
    const deleted = await db.run(
      'DELETE FROM jobs WHERE id = $1 AND company_id = $2 RETURNING id',
      [jobId, req.user.id]
    );
    if (deleted.rowCount === 0) {
      return res.status(404).json({ error: 'Job posting not found.' });
    }
    return res.json({ ok: true });
  });

  router.get('/jobs/:id/applications', async (req, res) => {
    const jobId = Number(req.params.id);
    const job = await db.get(
      'SELECT * FROM jobs WHERE id = $1 AND company_id = $2',
      [jobId, req.user.id]
    );

    if (!job) {
      return res.status(404).json({ error: 'Job posting not found.' });
    }

    const applications = await db.all(
      `SELECT a.*, u.name AS student_name, u.email AS student_email,
              sp.university, sp.degree, sp.graduation_year, sp.skills, sp.location AS student_location,
              sp.phone AS student_phone
       FROM applications a
       JOIN users u ON u.id = a.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = a.student_id
       WHERE a.job_id = $1
       ORDER BY a.created_at DESC`,
      [jobId]
    );

    return res.json({ job, applications });
  });

  router.patch('/applications/:id', async (req, res) => {
    const appId = Number(req.params.id);
    const { status } = req.body || {};

    if (!VALID_APP_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Invalid application status.' });
    }

    const application = await db.get(
      `SELECT a.* FROM applications a
       JOIN jobs j ON j.id = a.job_id
       WHERE a.id = $1 AND j.company_id = $2`,
      [appId, req.user.id]
    );

    if (!application) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    await db.run(
      'UPDATE applications SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [status, appId]
    );
    const updated = await db.get('SELECT * FROM applications WHERE id = $1', [appId]);
    return res.json({ application: updated });
  });

  return router;
}
