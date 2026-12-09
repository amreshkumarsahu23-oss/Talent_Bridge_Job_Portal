import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createDb } from '../server/db.js';
import { createApp } from '../server/index.js';

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

test('Job Portal end-to-end API flow', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-portal-test-'));
  const dbPath = path.join(tempDir, 'test.db');
  const db = createDb({ sqlitePath: dbPath });
  await db.ensureReady();
  const app = createApp(db);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Student registration
    const stuReg = await fetch(`${baseUrl}/api/auth/register/student`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Student',
        email: 'teststudent@example.com',
        password: 'Password123',
        university: 'IIT Delhi',
        degree: 'B.Tech',
        graduationYear: '2026',
        skills: 'React, Node.js',
      }),
    });
    assert.equal(stuReg.status, 201);
    const stuCookie = extractCookie(stuReg);
    assert.ok(stuCookie);

    // 2. Upload resume
    const form = new FormData();
    form.append(
      'resume',
      new Blob(['%PDF-1.4 fake test resume'], { type: 'application/pdf' }),
      'test_resume.pdf'
    );
    const uploadRes = await fetch(`${baseUrl}/api/student/resume`, {
      method: 'POST',
      headers: { Cookie: stuCookie },
      body: form,
    });
    assert.equal(uploadRes.status, 200);
    const uploadData = await uploadRes.json();
    assert.equal(uploadData.profile.resume_original_name, 'test_resume.pdf');

    // 3. Company registration
    const compReg = await fetch(`${baseUrl}/api/auth/register/company`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contactName: 'HR Lead',
        companyName: 'CloudScale AI',
        email: 'hr@cloudscale.example.com',
        password: 'Password123',
        industry: 'AI',
        location: 'Hyderabad',
      }),
    });
    assert.equal(compReg.status, 201);
    const compCookie = extractCookie(compReg);
    const compUser = (await compReg.json()).user;

    // 4. Company posts a job
    const postJob = await fetch(`${baseUrl}/api/company/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: compCookie },
      body: JSON.stringify({
        title: 'Associate AI Engineer',
        category: 'Engineering',
        jobType: 'Full-time',
        workMode: 'Remote',
        location: 'Remote',
        experienceLevel: 'Entry Level',
        salaryMin: 900000,
        salaryMax: 1400000,
        skills: 'Python, Node.js, SQL',
        description: 'Build reliable backend AI pipelines.',
      }),
    });
    assert.equal(postJob.status, 201);
    const createdJob = (await postJob.json()).job;

    // 5. Search & filter jobs
    const searchRes = await fetch(
      `${baseUrl}/api/jobs?q=CloudScale&workMode=Remote&minSalary=1000000`
    );
    assert.equal(searchRes.status, 200);
    const searchData = await searchRes.json();
    assert.equal(searchData.jobs.length, 1);
    assert.equal(searchData.jobs[0].id, createdJob.id);

    // 6. Student applies & duplicate application is rejected
    const applyRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({ coverLetter: 'Excited to contribute!' }),
    });
    assert.equal(applyRes.status, 201);
    const appRecord = (await applyRes.json()).application;

    const dupApply = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({}),
    });
    assert.equal(dupApply.status, 409);

    // 7. Company reviews applicants and updates status
    const compApps = await fetch(
      `${baseUrl}/api/company/jobs/${createdJob.id}/applications`,
      { headers: { Cookie: compCookie } }
    );
    assert.equal(compApps.status, 200);
    const compAppsData = await compApps.json();
    assert.equal(compAppsData.applications.length, 1);

    const statusPatch = await fetch(
      `${baseUrl}/api/company/applications/${appRecord.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: compCookie },
        body: JSON.stringify({ status: 'Shortlisted' }),
      }
    );
    assert.equal(statusPatch.status, 200);
    assert.equal((await statusPatch.json()).application.status, 'Shortlisted');

    // 8. Admin login & verify company + overview
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@talentbridge.local',
        password: 'Admin@123',
      }),
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = extractCookie(adminLogin);

    const verifyComp = await fetch(`${baseUrl}/api/admin/users/${compUser.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ verified: true, status: 'active' }),
    });
    assert.equal(verifyComp.status, 200);
    assert.equal((await verifyComp.json()).user.verified, 1);

    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(overviewRes.status, 200);
    const overviewData = await overviewRes.json();
    assert.ok(overviewData.stats.students >= 2);
    assert.ok(overviewData.stats.totalApplications >= 1);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
