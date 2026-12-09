import express from 'express';
import { requireRole } from '../auth.js';

export function createJobsRouter(db) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    const {
      q = '',
      jobType = '',
      workMode = '',
      category = '',
      experienceLevel = '',
      location = '',
      minSalary = '',
      sort = 'newest',
    } = req.query;

    const conditions = ["j.status = 'open'", "u.status = 'active'"];
    const params = [];
    const addParam = (val) => {
      params.push(val);
      return `$${params.length}`;
    };

    if (q.trim()) {
      const p = addParam(`%${q.trim()}%`);
      conditions.push(
        `(LOWER(j.title) LIKE LOWER(${p}) OR LOWER(j.description) LIKE LOWER(${p}) OR LOWER(j.skills) LIKE LOWER(${p}) OR LOWER(cp.company_name) LIKE LOWER(${p}) OR LOWER(j.location) LIKE LOWER(${p}))`
      );
    }
    if (jobType.trim()) {
      const p = addParam(jobType.trim());
      conditions.push(`j.job_type = ${p}`);
    }
    if (workMode.trim()) {
      const p = addParam(workMode.trim());
      conditions.push(`j.work_mode = ${p}`);
    }
    if (category.trim()) {
      const p = addParam(category.trim());
      conditions.push(`j.category = ${p}`);
    }
    if (experienceLevel.trim()) {
      const p = addParam(experienceLevel.trim());
      conditions.push(`j.experience_level = ${p}`);
    }
    if (location.trim()) {
      const p = addParam(`%${location.trim()}%`);
      conditions.push(`LOWER(j.location) LIKE LOWER(${p})`);
    }
    if (minSalary && !Number.isNaN(Number(minSalary))) {
      const p = addParam(Number(minSalary));
      conditions.push(`j.salary_max >= ${p}`);
    }

    let orderBy = 'j.created_at DESC, j.id DESC';
    if (sort === 'salary_high') orderBy = 'j.salary_max DESC, j.id DESC';
    if (sort === 'salary_low') orderBy = 'j.salary_min ASC, j.id DESC';

    const sql = `
      SELECT j.*, cp.company_name, cp.industry AS company_industry, cp.verified AS company_verified,
             cp.website AS company_website,
             (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicant_count
      FROM jobs j
      JOIN users u ON u.id = j.company_id
      JOIN company_profiles cp ON cp.user_id = j.company_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${orderBy}
    `;

    const jobs = (await db.all(sql, params)).map((j) => ({
      ...j,
      applicant_count: Number(j.applicant_count || 0),
    }));

    let appliedJobIds = [];
    if (req.user?.role === 'student') {
      const rows = await db.all(
        'SELECT job_id FROM applications WHERE student_id = $1',
        [req.user.id]
      );
      appliedJobIds = rows.map((r) => r.job_id);
    }

    return res.json({ jobs, appliedJobIds });
  });

  router.get('/:id', async (req, res) => {
    const job = await db.get(
      `SELECT j.*, cp.company_name, cp.industry AS company_industry, cp.verified AS company_verified,
              cp.website AS company_website, cp.description AS company_description,
              cp.location AS company_location, cp.size AS company_size,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicant_count
       FROM jobs j
       JOIN users u ON u.id = j.company_id
       JOIN company_profiles cp ON cp.user_id = j.company_id
       WHERE j.id = $1 AND u.status = 'active'`,
      [Number(req.params.id)]
    );

    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    let application = null;
    if (req.user?.role === 'student') {
      application = await db.get(
        'SELECT id, status, created_at FROM applications WHERE job_id = $1 AND student_id = $2',
        [job.id, req.user.id]
      );
    }

    return res.json({
      job: { ...job, applicant_count: Number(job.applicant_count || 0) },
      application,
    });
  });

  router.post('/:id/apply', requireRole('student'), async (req, res) => {
    const jobId = Number(req.params.id);
    const { coverLetter = '' } = req.body || {};

    const job = await db.get(
      `SELECT j.* FROM jobs j
       JOIN users u ON u.id = j.company_id
       WHERE j.id = $1 AND j.status = 'open' AND u.status = 'active'`,
      [jobId]
    );

    if (!job) {
      return res.status(404).json({ error: 'This job is no longer open for applications.' });
    }

    const profile = await db.get(
      'SELECT resume_filename, resume_original_name FROM student_profiles WHERE user_id = $1',
      [req.user.id]
    );

    if (!profile?.resume_filename) {
      return res.status(400).json({
        error: 'Please upload your resume before applying for a job.',
      });
    }

    const existing = await db.get(
      'SELECT id FROM applications WHERE job_id = $1 AND student_id = $2',
      [jobId, req.user.id]
    );
    if (existing) {
      return res.status(409).json({ error: 'You have already applied for this job.' });
    }

    const result = await db.run(
      `INSERT INTO applications (job_id, student_id, cover_letter, resume_filename, resume_original_name)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [
        jobId,
        req.user.id,
        String(coverLetter).trim(),
        profile.resume_filename,
        profile.resume_original_name,
      ]
    );

    const application = await db.get('SELECT * FROM applications WHERE id = $1', [
      result.lastId,
    ]);

    return res.status(201).json({ application });
  });

  return router;
}
