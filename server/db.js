import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { neon } from '@neondatabase/serverless';
import { hashPassword } from './auth.js';

function toSqliteQuery(sqlText, params = []) {
  const bound = [];
  const converted = sqlText.replace(/\$(\d+)/g, (_match, numStr) => {
    const idx = Number(numStr) - 1;
    bound.push(params[idx]);
    return '?';
  });
  return { sql: converted, params: bound };
}

function createSqliteAdapter(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  return {
    kind: 'sqlite',
    async exec(ddlStatements) {
      for (const stmt of ddlStatements) {
        sqlite.exec(stmt);
      }
    },
    async all(sqlText, params = []) {
      const { sql, params: bound } = toSqliteQuery(sqlText, params);
      return sqlite.prepare(sql).all(...bound);
    },
    async get(sqlText, params = []) {
      const { sql, params: bound } = toSqliteQuery(sqlText, params);
      return sqlite.prepare(sql).get(...bound);
    },
    async run(sqlText, params = []) {
      const { sql, params: bound } = toSqliteQuery(sqlText, params);
      const trimmed = sql.trim().toUpperCase();
      if (/\bRETURNING\b/i.test(sql) && (trimmed.startsWith('INSERT') || trimmed.startsWith('UPDATE'))) {
        const row = sqlite.prepare(sql).get(...bound);
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0, lastId: row?.id };
      }
      const info = sqlite.prepare(sql).run(...bound);
      return {
        rows: [],
        rowCount: info.changes ?? 0,
        lastId: info.lastInsertRowid ? Number(info.lastInsertRowid) : undefined,
      };
    },
    close() {
      sqlite.close();
    },
  };
}

function createNeonAdapter(connectionString) {
  let sqlClient = null;
  function getClient() {
    if (!sqlClient) {
      sqlClient = neon(connectionString);
    }
    return sqlClient;
  }

  return {
    kind: 'postgres',
    async exec(ddlStatements) {
      const client = getClient();
      for (const stmt of ddlStatements) {
        await client.query(stmt);
      }
    },
    async all(sqlText, params = []) {
      return await getClient().query(sqlText, params);
    },
    async get(sqlText, params = []) {
      const rows = await getClient().query(sqlText, params);
      return rows[0];
    },
    async run(sqlText, params = []) {
      const rows = await getClient().query(sqlText, params);
      return {
        rows,
        rowCount: rows.length,
        lastId: rows[0]?.id,
      };
    },
    close() {},
  };
}

function getDdlStatements(kind) {
  if (kind === 'postgres') {
    return [
      `CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('student', 'company', 'admin')),
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'suspended')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS student_profiles (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        university TEXT DEFAULT '',
        degree TEXT DEFAULT '',
        graduation_year TEXT DEFAULT '',
        skills TEXT DEFAULT '',
        bio TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        location TEXT DEFAULT '',
        resume_filename TEXT DEFAULT '',
        resume_original_name TEXT DEFAULT '',
        resume_mime TEXT DEFAULT '',
        resume_size INTEGER DEFAULT 0,
        resume_uploaded_at TEXT DEFAULT ''
      )`,
      `CREATE TABLE IF NOT EXISTS company_profiles (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        company_name TEXT NOT NULL,
        industry TEXT DEFAULT '',
        website TEXT DEFAULT '',
        location TEXT DEFAULT '',
        size TEXT DEFAULT '',
        description TEXT DEFAULT '',
        verified INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS jobs (
        id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Engineering',
        job_type TEXT NOT NULL CHECK (job_type IN ('Full-time', 'Part-time', 'Internship', 'Contract')),
        work_mode TEXT NOT NULL CHECK (work_mode IN ('Remote', 'Hybrid', 'On-site')),
        location TEXT NOT NULL,
        experience_level TEXT NOT NULL DEFAULT 'Entry Level',
        salary_min INTEGER DEFAULT 0,
        salary_max INTEGER DEFAULT 0,
        skills TEXT DEFAULT '',
        description TEXT NOT NULL,
        requirements TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'flagged')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS applications (
        id SERIAL PRIMARY KEY,
        job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cover_letter TEXT DEFAULT '',
        resume_filename TEXT NOT NULL,
        resume_original_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Applied' CHECK (status IN ('Applied', 'Shortlisted', 'Interviewing', 'Hired', 'Rejected')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (job_id, student_id)
      )`,
    ];
  }

  return [
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'company', 'admin')),
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'suspended')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS student_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      university TEXT DEFAULT '',
      degree TEXT DEFAULT '',
      graduation_year TEXT DEFAULT '',
      skills TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      location TEXT DEFAULT '',
      resume_filename TEXT DEFAULT '',
      resume_original_name TEXT DEFAULT '',
      resume_mime TEXT DEFAULT '',
      resume_size INTEGER DEFAULT 0,
      resume_uploaded_at TEXT DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS company_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      company_name TEXT NOT NULL,
      industry TEXT DEFAULT '',
      website TEXT DEFAULT '',
      location TEXT DEFAULT '',
      size TEXT DEFAULT '',
      description TEXT DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Engineering',
      job_type TEXT NOT NULL CHECK (job_type IN ('Full-time', 'Part-time', 'Internship', 'Contract')),
      work_mode TEXT NOT NULL CHECK (work_mode IN ('Remote', 'Hybrid', 'On-site')),
      location TEXT NOT NULL,
      experience_level TEXT NOT NULL DEFAULT 'Entry Level',
      salary_min INTEGER DEFAULT 0,
      salary_max INTEGER DEFAULT 0,
      skills TEXT DEFAULT '',
      description TEXT NOT NULL,
      requirements TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'flagged')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cover_letter TEXT DEFAULT '',
      resume_filename TEXT NOT NULL,
      resume_original_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Applied' CHECK (status IN ('Applied', 'Shortlisted', 'Interviewing', 'Hired', 'Rejected')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (job_id, student_id)
    )`,
  ];
}

async function seedDefaults(adapter) {
  const existing = await adapter.get('SELECT COUNT(*) AS count FROM users');
  if (Number(existing?.count || 0) > 0) return;

  await adapter.run(
    `INSERT INTO users (email, password_hash, role, name, status)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING`,
    ['admin@talentbridge.local', hashPassword('Admin@123'), 'admin', 'Platform Admin', 'active']
  );

  const studentRes = await adapter.run(
    `INSERT INTO users (email, password_hash, role, name, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    ['student@talentbridge.local', hashPassword('Student@123'), 'student', 'Aarav Sharma', 'active']
  );
  const studentId = studentRes.lastId;
  await adapter.run(
    `INSERT INTO student_profiles (user_id, university, degree, graduation_year, skills, bio, location)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      studentId,
      'National Institute of Technology',
      'B.Tech Computer Science',
      '2026',
      'JavaScript, React, Node.js, SQL, Python',
      'Final-year CS student passionate about full-stack web engineering and distributed systems.',
      'Bengaluru, India',
    ]
  );

  const comp1Res = await adapter.run(
    `INSERT INTO users (email, password_hash, role, name, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    ['hr@novatech.local', hashPassword('Company@123'), 'company', 'Priya Nair', 'active']
  );
  const c1 = comp1Res.lastId;
  await adapter.run(
    `INSERT INTO company_profiles (user_id, company_name, industry, website, location, size, description, verified)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      c1,
      'NovaTech Systems',
      'Cloud & SaaS',
      'https://novatech.example.com',
      'Bengaluru, India',
      '200-500 employees',
      'Building modern developer infrastructure and cloud observability tools.',
      1,
    ]
  );

  const comp2Res = await adapter.run(
    `INSERT INTO users (email, password_hash, role, name, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    ['talent@finwave.local', hashPassword('Company@123'), 'company', 'Rohan Verma', 'active']
  );
  const c2 = comp2Res.lastId;
  await adapter.run(
    `INSERT INTO company_profiles (user_id, company_name, industry, website, location, size, description, verified)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      c2,
      'FinWave Analytics',
      'FinTech',
      'https://finwave.example.com',
      'Mumbai, India',
      '50-200 employees',
      'Real-time payment intelligence and risk analytics for emerging markets.',
      1,
    ]
  );

  const comp3Res = await adapter.run(
    `INSERT INTO users (email, password_hash, role, name, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    ['careers@pixelcraft.local', hashPassword('Company@123'), 'company', 'Meera Kulkarni', 'pending']
  );
  await adapter.run(
    `INSERT INTO company_profiles (user_id, company_name, industry, website, location, size, description, verified)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      comp3Res.lastId,
      'PixelCraft Studio',
      'Design & Media',
      'https://pixelcraft.example.com',
      'Pune, India',
      '10-50 employees',
      'Interactive web design and brand engineering studio.',
      0,
    ]
  );

  const jobs = [
    [
      c1,
      'Junior Full-Stack Engineer',
      'Engineering',
      'Full-time',
      'Hybrid',
      'Bengaluru, India',
      'Entry Level',
      700000,
      1100000,
      'JavaScript, React, Node.js, SQL',
      'Join our core product team to build responsive web dashboards and REST APIs serving thousands of engineers daily.',
      'Strong fundamentals in JavaScript, React, Node.js, and relational databases.',
    ],
    [
      c1,
      'Backend Software Engineering Intern',
      'Engineering',
      'Internship',
      'Remote',
      'Remote (India)',
      'Internship',
      300000,
      450000,
      'Node.js, Express, REST API, SQL, Docker',
      '6-month paid internship working directly with senior platform engineers on API performance and telemetry pipelines.',
      'Pursuing B.Tech/MCA/B.Sc in CS or equivalent. Familiarity with Node.js or Python.',
    ],
    [
      c2,
      'Data Analyst — Risk & Payments',
      'Data & Analytics',
      'Full-time',
      'On-site',
      'Mumbai, India',
      'Entry Level',
      650000,
      950000,
      'SQL, Python, Excel, Statistics, BI',
      'Analyze transaction patterns, build automated reporting pipelines, and partner with product managers to reduce fraud.',
      'Proficiency in SQL and Python data analysis libraries.',
    ],
    [
      c2,
      'Frontend UI Developer',
      'Design & Frontend',
      'Contract',
      'Remote',
      'Remote',
      'Mid Level',
      800000,
      1300000,
      'JavaScript, React, CSS, Accessibility',
      'Design and ship accessible, high-craft financial analytics interfaces.',
      '2+ years building React applications with clean CSS architecture.',
    ],
  ];

  for (const job of jobs) {
    await adapter.run(
      `INSERT INTO jobs (
        company_id, title, category, job_type, work_mode, location,
        experience_level, salary_min, salary_max, skills, description, requirements, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'open')`,
      job
    );
  }
}

let defaultDb = null;

export function createDb({ sqlitePath = null } = {}) {
  const connectionString =
    !sqlitePath && (process.env.DATABASE_URL || process.env.POSTGRES_URL);
  const adapter = connectionString
    ? createNeonAdapter(connectionString)
    : createSqliteAdapter(
        sqlitePath ||
          process.env.DB_PATH ||
          path.resolve(process.cwd(), 'data', 'job-portal.db')
      );

  let readyPromise = null;

  return {
    kind: adapter.kind,
    async ensureReady() {
      if (!readyPromise) {
        readyPromise = (async () => {
          await adapter.exec(getDdlStatements(adapter.kind));
          await seedDefaults(adapter);
        })().catch((err) => {
          readyPromise = null;
          throw err;
        });
      }
      return readyPromise;
    },
    async all(sqlText, params = []) {
      await this.ensureReady();
      return adapter.all(sqlText, params);
    },
    async get(sqlText, params = []) {
      await this.ensureReady();
      return adapter.get(sqlText, params);
    },
    async run(sqlText, params = []) {
      await this.ensureReady();
      return adapter.run(sqlText, params);
    },
    close() {
      adapter.close();
    },
  };
}

export function getDb() {
  if (!defaultDb) {
    defaultDb = createDb();
  }
  return defaultDb;
}
