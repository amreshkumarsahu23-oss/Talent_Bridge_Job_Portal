import express from 'express';
import { requireRole } from '../auth.js';

export function createAdminRouter(db) {
  const router = express.Router();

  router.use(requireRole('admin'));

  router.get('/overview', async (_req, res) => {
    const students = Number(
      (await db.get("SELECT COUNT(*) AS count FROM users WHERE role = 'student'"))?.count || 0
    );
    const companies = Number(
      (await db.get("SELECT COUNT(*) AS count FROM users WHERE role = 'company'"))?.count || 0
    );
    const pendingCompanies = Number(
      (
        await db.get(
          "SELECT COUNT(*) AS count FROM users u LEFT JOIN company_profiles cp ON cp.user_id = u.id WHERE u.role = 'company' AND (u.status = 'pending' OR cp.verified = 0)"
        )
      )?.count || 0
    );
    const totalJobs = Number(
      (await db.get('SELECT COUNT(*) AS count FROM jobs'))?.count || 0
    );
    const openJobs = Number(
      (await db.get("SELECT COUNT(*) AS count FROM jobs WHERE status = 'open'"))?.count || 0
    );
    const totalApplications = Number(
      (await db.get('SELECT COUNT(*) AS count FROM applications'))?.count || 0
    );

    const statusBreakdown = await db.all(
      'SELECT status, COUNT(*) AS count FROM applications GROUP BY status'
    );

    return res.json({
      stats: {
        students,
        companies,
        pendingCompanies,
        totalJobs,
        openJobs,
        totalApplications,
      },
      statusBreakdown: statusBreakdown.map((r) => ({
        status: r.status,
        count: Number(r.count || 0),
      })),
    });
  });

  router.get('/users', async (req, res) => {
    const { role = '' } = req.query;
    const where = role ? 'WHERE u.role = $1' : "WHERE u.role IN ('student', 'company')";
    const params = role ? [role] : [];

    const users = await db.all(
      `SELECT u.id, u.email, u.role, u.name, u.status, u.created_at,
              sp.university, sp.degree, sp.resume_original_name, sp.resume_filename,
              cp.company_name, cp.industry, cp.verified, cp.location AS company_location
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN company_profiles cp ON cp.user_id = u.id
       ${where}
       ORDER BY u.created_at DESC, u.id DESC`,
      params
    );

    return res.json({ users });
  });

  router.patch('/users/:id', async (req, res) => {
    const userId = Number(req.params.id);
    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Cannot modify your own admin account status.' });
    }

    const user = await db.get('SELECT * FROM users WHERE id = $1', [userId]);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const { status, verified } = req.body || {};
    if (status && ['active', 'pending', 'suspended'].includes(status)) {
      await db.run('UPDATE users SET status = $1 WHERE id = $2', [status, userId]);
    }
    if (user.role === 'company' && typeof verified === 'boolean') {
      await db.run('UPDATE company_profiles SET verified = $1 WHERE user_id = $2', [
        verified ? 1 : 0,
        userId,
      ]);
      if (verified && user.status === 'pending') {
        await db.run("UPDATE users SET status = 'active' WHERE id = $1", [userId]);
      }
    }

    const updated = await db.get(
      `SELECT u.id, u.email, u.role, u.name, u.status, u.created_at,
              cp.company_name, cp.verified
       FROM users u
       LEFT JOIN company_profiles cp ON cp.user_id = u.id
       WHERE u.id = $1`,
      [userId]
    );

    return res.json({ user: updated });
  });

  router.get('/jobs', async (_req, res) => {
    const jobs = (
      await db.all(
        `SELECT j.*, cp.company_name, cp.verified AS company_verified,
                (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicant_count
         FROM jobs j
         JOIN company_profiles cp ON cp.user_id = j.company_id
         ORDER BY j.created_at DESC, j.id DESC`
      )
    ).map((j) => ({ ...j, applicant_count: Number(j.applicant_count || 0) }));
    return res.json({ jobs });
  });

  router.patch('/jobs/:id', async (req, res) => {
    const jobId = Number(req.params.id);
    const { status } = req.body || {};
    if (!['open', 'closed', 'flagged'].includes(status)) {
      return res.status(400).json({ error: 'Invalid job status.' });
    }
    const updated = await db.run(
      'UPDATE jobs SET status = $1 WHERE id = $2 RETURNING *',
      [status, jobId]
    );
    if (updated.rowCount === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    return res.json({ job: updated.rows[0] || (await db.get('SELECT * FROM jobs WHERE id = $1', [jobId])) });
  });

  router.delete('/jobs/:id', async (req, res) => {
    const jobId = Number(req.params.id);
    const deleted = await db.run('DELETE FROM jobs WHERE id = $1 RETURNING id', [jobId]);
    if (deleted.rowCount === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    return res.json({ ok: true });
  });

  router.get('/applications', async (_req, res) => {
    const applications = await db.all(
      `SELECT a.*, j.title AS job_title, cp.company_name,
              u.name AS student_name, u.email AS student_email
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN company_profiles cp ON cp.user_id = j.company_id
       JOIN users u ON u.id = a.student_id
       ORDER BY a.created_at DESC, a.id DESC`
    );
    return res.json({ applications });
  });

  return router;
}
