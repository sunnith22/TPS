import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { BACKEND_DIR } from '../config/env.js';
import { query, verifyPostgresConnection, closePool } from './pool.js';

export const SCHEMA_DDL = [
  `CREATE TABLE IF NOT EXISTS employees (
    id SERIAL PRIMARY KEY,
    emp_no VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    division VARCHAR(100),
    working_area VARCHAR(150),
    designation VARCHAR(150),
    boss_name VARCHAR(150),
    current_level INTEGER DEFAULT 1,
    target_level INTEGER DEFAULT 2,
    training_status INTEGER DEFAULT 0,
    pre_test_score NUMERIC DEFAULT 0,
    post_test_score NUMERIC DEFAULT 0,
    assignment_status INTEGER DEFAULT 0,
    presentation_mgr INTEGER DEFAULT 0,
    presentation_vp INTEGER DEFAULT 0,
    presentation_dmd INTEGER DEFAULT 0,
    practitioner_certified INTEGER DEFAULT 0,
    tps_basic_certified INTEGER DEFAULT 0,
    tps_advance_certified INTEGER DEFAULT 0,
    jishuken_1 INTEGER DEFAULT 0,
    jishuken_2 INTEGER DEFAULT 0,
    champion_eval NUMERIC DEFAULT 0,
    champion_certified INTEGER DEFAULT 0,
    kaizens_submitted INTEGER DEFAULT 0,
    kaizens_approved INTEGER DEFAULT 0,
    cost_savings_inr NUMERIC DEFAULT 0,
    kpi_score NUMERIC DEFAULT 70.0,
    hierarchy_role VARCHAR(50) DEFAULT 'TL',
    hierarchy_rank INTEGER DEFAULT 5,
    reports_to_emp_no VARCHAR(50),
    gender VARCHAR(20) DEFAULT 'Male',
    avatar TEXT,
    password VARCHAR(100) DEFAULT 'tiei123',
    email VARCHAR(255),
    dept_code VARCHAR(50),
    last_synced_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS step_evidence (
    id SERIAL PRIMARY KEY,
    emp_id INTEGER REFERENCES employees (id) ON DELETE CASCADE,
    step_num INTEGER,
    step_title VARCHAR(255),
    filename VARCHAR(255),
    file_url TEXT,
    file_size VARCHAR(50),
    uploaded_at TEXT,
    remarks TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS training_batches (
    id SERIAL PRIMARY KEY,
    batch_code VARCHAR(100) UNIQUE,
    batch_name VARCHAR(255),
    category VARCHAR(60) DEFAULT 'TPS Basics',
    level_name VARCHAR(100),
    module_name VARCHAR(255),
    trainer_name VARCHAR(150),
    venue VARCHAR(150),
    start_date VARCHAR(50),
    end_date VARCHAR(50),
    start_time VARCHAR(30) DEFAULT '09:00',
    end_time VARCHAR(30) DEFAULT '17:00',
    capacity INTEGER DEFAULT 20,
    enrolled_count INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'Scheduled',
    created_by VARCHAR(150),
    created_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS batch_enrollments (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER,
    batch_code VARCHAR(100) NOT NULL,
    emp_id INTEGER NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
    emp_no VARCHAR(50) NOT NULL,
    emp_name VARCHAR(255),
    hierarchy_role VARCHAR(50),
    working_area VARCHAR(150),
    category VARCHAR(60),
    completion_status VARCHAR(50) DEFAULT 'Enrolled',
    enrolled_by VARCHAR(150),
    enrolled_at TEXT,
    UNIQUE (batch_code, emp_no)
  )`,
  `CREATE TABLE IF NOT EXISTS training_attendance (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER,
    batch_code VARCHAR(100),
    emp_id INTEGER REFERENCES employees (id) ON DELETE CASCADE,
    emp_no VARCHAR(50),
    emp_name VARCHAR(255),
    department VARCHAR(150),
    session_date VARCHAR(50),
    session_topic VARCHAR(255),
    status VARCHAR(50),
    marked_by VARCHAR(150),
    marked_at TEXT,
    remarks TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS department_nominations (
    id SERIAL PRIMARY KEY,
    emp_id INTEGER REFERENCES employees (id) ON DELETE SET NULL,
    emp_no VARCHAR(50),
    emp_name VARCHAR(255),
    department VARCHAR(150),
    designation VARCHAR(150),
    proposed_level VARCHAR(100),
    nominated_by VARCHAR(150),
    nomination_date VARCHAR(50),
    justification TEXT,
    status VARCHAR(50),
    batch_code VARCHAR(100)
  )`,
  `CREATE TABLE IF NOT EXISTS komarigoto (
    id SERIAL PRIMARY KEY,
    emp_id INTEGER REFERENCES employees (id) ON DELETE CASCADE,
    challenge TEXT,
    category VARCHAR(50),
    current_condition TEXT,
    target_condition TEXT,
    impact TEXT,
    priority INTEGER,
    viewpoints_21 TEXT,
    countermeasures TEXT,
    feasibility VARCHAR(50),
    unfeasible_reason TEXT,
    status VARCHAR(50)
  )`,
  `CREATE TABLE IF NOT EXISTS certifications (
    id SERIAL PRIMARY KEY,
    cert_no VARCHAR(100) UNIQUE,
    emp_id INTEGER REFERENCES employees (id) ON DELETE CASCADE,
    emp_name VARCHAR(255),
    level_name VARCHAR(100),
    issue_date VARCHAR(50),
    signatory VARCHAR(150),
    status VARCHAR(50),
    batch_code VARCHAR(100)
  )`,
  `CREATE TABLE IF NOT EXISTS kaizen_requests (
    id SERIAL PRIMARY KEY,
    control_no VARCHAR(100) UNIQUE,
    emp_id INTEGER REFERENCES employees (id) ON DELETE SET NULL,
    emp_no VARCHAR(50),
    emp_name VARCHAR(255),
    work_name TEXT,
    category VARCHAR(100),
    line VARCHAR(150),
    machine VARCHAR(100),
    material_cost NUMERIC DEFAULT 0,
    man_hours_cost NUMERIC DEFAULT 0,
    machine_cost NUMERIC DEFAULT 0,
    total_cost NUMERIC DEFAULT 0,
    status VARCHAR(50),
    request_date VARCHAR(50),
    month_year VARCHAR(50),
    department_no VARCHAR(50),
    department_name VARCHAR(150),
    points INTEGER DEFAULT 0,
    actions TEXT,
    synced_at TEXT
  )`
];

export const COLUMN_ALTERS = [
  'ALTER TABLE employees ADD COLUMN IF NOT EXISTS email VARCHAR(255)',
  'ALTER TABLE employees ADD COLUMN IF NOT EXISTS dept_code VARCHAR(50)',
  'ALTER TABLE employees ADD COLUMN IF NOT EXISTS last_synced_at TEXT',
  'ALTER TABLE employees ADD COLUMN IF NOT EXISTS tps_basic_certified INTEGER DEFAULT 0',
  'ALTER TABLE employees ADD COLUMN IF NOT EXISTS tps_advance_certified INTEGER DEFAULT 0',
  'ALTER TABLE training_batches ADD COLUMN IF NOT EXISTS batch_name VARCHAR(255)',
  "ALTER TABLE training_batches ADD COLUMN IF NOT EXISTS category VARCHAR(60) DEFAULT 'TPS Basics'",
  'ALTER TABLE training_batches ADD COLUMN IF NOT EXISTS module_name VARCHAR(255)',
  "ALTER TABLE training_batches ADD COLUMN IF NOT EXISTS start_time VARCHAR(30) DEFAULT '09:00'",
  "ALTER TABLE training_batches ADD COLUMN IF NOT EXISTS end_time VARCHAR(30) DEFAULT '17:00'",
  'ALTER TABLE training_batches ADD COLUMN IF NOT EXISTS created_by VARCHAR(150)',
  'ALTER TABLE training_batches ADD COLUMN IF NOT EXISTS created_at TEXT',
  'ALTER TABLE training_attendance ADD COLUMN IF NOT EXISTS batch_id INTEGER',
  'ALTER TABLE training_attendance ADD COLUMN IF NOT EXISTS department VARCHAR(150)',
  'ALTER TABLE training_attendance ADD COLUMN IF NOT EXISTS session_date VARCHAR(50)',
  'ALTER TABLE training_attendance ADD COLUMN IF NOT EXISTS session_topic VARCHAR(255)',
  'ALTER TABLE certifications ADD COLUMN IF NOT EXISTS batch_code VARCHAR(100)',
  'ALTER TABLE kaizen_requests ADD COLUMN IF NOT EXISTS emp_no VARCHAR(50)',
  'ALTER TABLE kaizen_requests ADD COLUMN IF NOT EXISTS month_year VARCHAR(50)',
  'ALTER TABLE kaizen_requests ADD COLUMN IF NOT EXISTS department_no VARCHAR(50)',
  'ALTER TABLE kaizen_requests ADD COLUMN IF NOT EXISTS department_name VARCHAR(150)',
  'ALTER TABLE kaizen_requests ADD COLUMN IF NOT EXISTS points INTEGER DEFAULT 0',
  'ALTER TABLE kaizen_requests ADD COLUMN IF NOT EXISTS actions TEXT',
  'ALTER TABLE kaizen_requests ADD COLUMN IF NOT EXISTS synced_at TEXT'
];

export async function ensureSchema() {
  for (const ddl of SCHEMA_DDL) {
    await query(ddl);
  }
  for (const alter of COLUMN_ALTERS) {
    await query(alter);
  }
  console.log('[POSTGRES] Verified all 9 relational TPS tables & columns.');
}

export async function seedEmployeesIfEmpty() {
  const { rows } = await query('SELECT COUNT(*)::int AS cnt FROM employees');
  if (rows[0]?.cnt > 0) return 0;

  const seedFile = path.join(BACKEND_DIR, 'data', 'employees_seed.json');
  if (!fs.existsSync(seedFile)) return 0;

  const seedRecords = JSON.parse(fs.readFileSync(seedFile, 'utf-8'));
  const insertSql = `
    INSERT INTO employees (
      id, emp_no, name, division, working_area, designation, boss_name,
      current_level, target_level, training_status, pre_test_score, post_test_score,
      assignment_status, presentation_mgr, presentation_vp, presentation_dmd,
      practitioner_certified, tps_basic_certified, tps_advance_certified,
      jishuken_1, jishuken_2, champion_eval, champion_certified,
      kaizens_submitted, kaizens_approved, cost_savings_inr, kpi_score,
      hierarchy_role, hierarchy_rank, reports_to_emp_no, gender, avatar,
      password, email, dept_code, last_synced_at
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,
      $20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36
    ) ON CONFLICT (emp_no) DO NOTHING
  `;

  for (const r of seedRecords) {
    await query(insertSql, [
      r.id, r.emp_no, r.name, r.division || 'GD', r.working_area || 'PRODUCTION',
      r.designation || 'Associate Engineer', r.boss_name ?? null,
      r.current_level ?? 1, r.target_level ?? 2, r.training_status ?? 0,
      r.pre_test_score ?? 0, r.post_test_score ?? 0, r.assignment_status ?? 0,
      r.presentation_mgr ?? 0, r.presentation_vp ?? 0, r.presentation_dmd ?? 0,
      r.practitioner_certified ?? 0, r.tps_basic_certified ?? 0, r.tps_advance_certified ?? 0,
      r.jishuken_1 ?? 0, r.jishuken_2 ?? 0, r.champion_eval ?? 0, r.champion_certified ?? 0,
      r.kaizens_submitted ?? 0, r.kaizens_approved ?? 0, r.cost_savings_inr ?? 0,
      r.kpi_score ?? 70.0, r.hierarchy_role || 'AE', r.hierarchy_rank ?? 6,
      r.reports_to_emp_no ?? null, r.gender || 'Male', r.avatar ?? null,
      r.password || 'tiei123', r.email || '', r.dept_code ?? null, r.last_synced_at ?? null
    ]);
  }

  await query("SELECT setval(pg_get_serial_sequence('employees', 'id'), COALESCE(MAX(id), 1)) FROM employees");
  console.log(`[POSTGRES] Seeded ${seedRecords.length} authentic associates from employees_seed.json.`);
  return seedRecords.length;
}

export async function initDatabase() {
  await verifyPostgresConnection();
  await ensureSchema();
  await seedEmployeesIfEmpty();
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) {
  initDatabase()
    .then(async () => {
      await closePool();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[INIT SCHEMA ERROR]', err.message);
      await closePool().catch(() => {});
      process.exit(1);
    });
}
