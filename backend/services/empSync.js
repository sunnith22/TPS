import { getEnvConfig } from '../config/env.js';
import { query as defaultQuery, withTransaction as defaultWithTransaction } from '../db/pool.js';
import { fetchJsonFromApi } from './apiHttpClient.js';
import { expandNumericEmpVariants, resolveRoleAndRank } from './domainHelper.js';

function cleanHrField(val) {
  if (val === null || val === undefined || typeof val === 'object') return '';
  const text = String(val).trim();
  if (!text || text.toLowerCase() === 'none' || text.toLowerCase() === 'null') return '';
  return text;
}

/**
 * Extracts array of records from list or wrapped API payload.
 */
export function extractEmployeeRecords(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const key of ['data', 'items', 'records', 'employees', 'rows', 'results']) {
      if (Array.isArray(payload[key])) return payload[key];
    }
    if ('EMP_NO' in payload || 'emp_no' in payload || 'EMP_NAME' in payload) {
      return [payload];
    }
  }
  throw new Error("Employee API response must be a JSON array or object wrapping 'data'/'items'.");
}

/**
 * Normalizes an arbitrary HRMS employee JSON object into canonical fields.
 */
export function sanitizeEmployeeRecord(item) {
  if (!item || typeof item !== 'object') return null;

  const empNoRaw = cleanHrField(
    item.EMP_NO ?? item.emp_no ?? item.employee_id ?? item.EMP_ID ?? item.id ?? ''
  );
  const name = cleanHrField(
    item.EMP_NAME ?? item.name ?? item.employee_name ?? item.NAME ?? ''
  );

  const empNo = empNoRaw.replace(/^#+/, '').toUpperCase();
  if (!empNo || !name) return null;

  let workingArea = cleanHrField(
    item.AREA ?? item.working_area ?? item.DEPARTMENT_NAME ?? item.department ?? item.LINE ?? ''
  );
  if (!workingArea) workingArea = 'GD';

  const deptCode = cleanHrField(
    item.DEPARTMENT_NO ?? item.dept_code ?? item.DEPT_CODE ?? item.dept ?? ''
  ).toUpperCase();

  let email = cleanHrField(item.EMAIL_ID ?? item.email ?? item.EMAIL ?? '').toLowerCase();
  if (!email.includes('@')) email = '';

  const bossNoRaw = cleanHrField(
    item.REPORTING_TO_EMP_NO ?? item.reports_to_emp_no ?? item.MANAGER_EMP_NO ?? item.BOSS_NO ?? ''
  );
  const reportsToEmpNo = bossNoRaw ? bossNoRaw.replace(/^#+/, '').toUpperCase() : null;

  const explicitDesig = cleanHrField(
    item.DESIGNATION ?? item.designation ?? item.ROLE ?? item.role ?? ''
  );

  return {
    empNo,
    name,
    workingArea,
    deptCode,
    email,
    reportsToEmpNo,
    explicitDesig,
  };
}

/**
 * Computes bottom-up reporting tree height (leaves = 0) across all records.
 */
export function computeHierarchyHeights(sanitizedRecords) {
  const bossToSubs = new Map();
  for (const s of sanitizedRecords) {
    if (s.reportsToEmpNo && s.reportsToEmpNo !== s.empNo) {
      if (!bossToSubs.has(s.reportsToEmpNo)) {
        bossToSubs.set(s.reportsToEmpNo, []);
      }
      bossToSubs.get(s.reportsToEmpNo).push(s.empNo);
    }
  }

  const memo = new Map();
  function getHeight(empNo, visited) {
    if (memo.has(empNo)) return memo.get(empNo);
    if (visited.has(empNo)) return 0;
    visited.add(empNo);

    const children = bossToSubs.get(empNo) || [];
    if (children.length === 0) {
      memo.set(empNo, 0);
      return 0;
    }

    let maxChild = 0;
    for (const child of children) {
      const ch = getHeight(child, new Set(visited));
      if (ch > maxChild) maxChild = ch;
    }
    const h = 1 + maxChild;
    memo.set(empNo, h);
    return h;
  }

  for (const s of sanitizedRecords) {
    getHeight(s.empNo, new Set());
  }
  return memo;
}

function buildExistingLookup(rows) {
  const map = new Map();
  for (const row of rows) {
    const eno = String(row.emp_no || '').trim().toUpperCase();
    if (!eno) continue;
    map.set(eno, row);
    for (const v of expandNumericEmpVariants([eno])) {
      if (!map.has(v)) map.set(v, row);
    }
  }
  return map;
}

/**
 * Safely upserts HRMS employee records into PostgreSQL.
 * Preserves all TPS competency scores, levels, certifications, avatars, and passwords.
 */
export async function syncEmployeesData(
  records,
  sourceLabel = 'API',
  { queryFn = null, withTransactionFn = null } = {}
) {
  const rawList = extractEmployeeRecords(records);
  const sanitized = [];
  const bossLookup = new Map();

  for (const r of rawList) {
    const s = sanitizeEmployeeRecord(r);
    if (s) {
      sanitized.push(s);
      bossLookup.set(s.empNo, s.name);
    }
  }

  if (sanitized.length === 0) {
    return {
      success: false,
      error: 'No valid employee records (with EMP_NO & EMP_NAME) found in payload.',
      processed: 0,
    };
  }

  const heightMap = computeHierarchyHeights(sanitized);
  const nowIso = new Date().toISOString();

  const runInsideTx = async (execQuery) => {
    const existingRes = await execQuery(
      'SELECT id, emp_no, hierarchy_role, hierarchy_rank, boss_name, email FROM employees'
    );
    const existingLookup = buildExistingLookup(existingRes.rows || []);

    let inserted = 0;
    let updated = 0;

    for (const s of sanitized) {
      const h = heightMap.get(s.empNo) || 0;
      const { role, rank, designation } = resolveRoleAndRank(s.empNo, h, s.explicitDesig);

      let bossName = null;
      if (s.reportsToEmpNo && bossLookup.has(s.reportsToEmpNo)) {
        bossName = `${bossLookup.get(s.reportsToEmpNo)} (#${s.reportsToEmpNo})`;
      } else if (s.reportsToEmpNo) {
        bossName = `Reporting to #${s.reportsToEmpNo}`;
      }

      const variants = expandNumericEmpVariants([s.empNo]);
      let existing = existingLookup.get(s.empNo) || null;
      if (!existing) {
        for (const v of variants) {
          if (existingLookup.has(v)) {
            existing = existingLookup.get(v);
            break;
          }
        }
      }

      if (existing) {
        const finalBossName = bossName || existing.boss_name;
        const finalEmail = s.email || existing.email || '';

        await execQuery(
          `UPDATE employees SET
             emp_no = $1,
             name = $2,
             working_area = $3,
             dept_code = $4,
             email = $5,
             reports_to_emp_no = COALESCE($6, reports_to_emp_no),
             boss_name = COALESCE($7, boss_name),
             hierarchy_role = $8,
             hierarchy_rank = $9,
             designation = $10,
             last_synced_at = $11
           WHERE id = $12`,
          [
            s.empNo,
            s.name,
            s.workingArea,
            s.deptCode,
            finalEmail,
            s.reportsToEmpNo,
            finalBossName,
            role,
            rank,
            designation,
            nowIso,
            existing.id,
          ]
        );
        updated += 1;
      } else {
        const insertRes = await execQuery(
          `INSERT INTO employees (
             emp_no, name, division, working_area, dept_code, email,
             designation, boss_name, reports_to_emp_no,
             hierarchy_role, hierarchy_rank, gender,
             current_level, target_level, training_status,
             pre_test_score, post_test_score, assignment_status,
             presentation_mgr, presentation_vp, presentation_dmd,
             practitioner_certified, jishuken_1, jishuken_2,
             champion_eval, champion_certified,
             kaizens_submitted, kaizens_approved, cost_savings_inr, kpi_score,
             password, avatar, last_synced_at
           ) VALUES (
             $1, $2, 'GD', $3, $4, $5,
             $6, $7, $8,
             $9, $10, 'Male',
             1, 2, 0,
             0, 0, 0,
             0, 0, 0,
             0, 0, 0,
             0, 0,
             0, 0, 0, 70.0,
             'tiei123', NULL, $11
           )
           ON CONFLICT (emp_no) DO UPDATE SET
             name = EXCLUDED.name,
             working_area = EXCLUDED.working_area,
             dept_code = EXCLUDED.dept_code,
             email = COALESCE(NULLIF(EXCLUDED.email, ''), employees.email),
             reports_to_emp_no = COALESCE(EXCLUDED.reports_to_emp_no, employees.reports_to_emp_no),
             boss_name = COALESCE(EXCLUDED.boss_name, employees.boss_name),
             hierarchy_role = EXCLUDED.hierarchy_role,
             hierarchy_rank = EXCLUDED.hierarchy_rank,
             designation = EXCLUDED.designation,
             last_synced_at = EXCLUDED.last_synced_at
           RETURNING id`,
          [
            s.empNo,
            s.name,
            s.workingArea,
            s.deptCode,
            s.email,
            designation,
            bossName || 'TIEI Management',
            s.reportsToEmpNo,
            role,
            rank,
            nowIso,
          ]
        );
        const insertedRow = insertRes.rows?.[0] || { id: null, emp_no: s.empNo };
        existingLookup.set(s.empNo, insertedRow);
        inserted += 1;
      }
    }

    return {
      success: true,
      source: sourceLabel,
      synced_at: nowIso,
      total_received: rawList.length,
      valid_processed: sanitized.length,
      new_inserted: inserted,
      updated,
    };
  };

  if (queryFn) {
    return runInsideTx(queryFn);
  }
  const tx = withTransactionFn || defaultWithTransaction;
  return tx((client) => runInsideTx((sql, params) => client.query(sql, params)));
}

/**
 * Fetches HRMS Employees JSON from configured .env API (or local cache) and syncs PostgreSQL.
 */
export async function fetchAndSyncFromApi({
  apiUrl = null,
  authHeader = null,
  customHeaders = null,
  timeoutMs = null,
  queryFn = null,
  withTransactionFn = null,
  httpClient = undefined,
} = {}) {
  const cfg = getEnvConfig();
  const resolvedUrl = String(apiUrl ?? cfg.empApiUrl ?? '').trim();
  const resolvedAuth = authHeader ?? cfg.empApiKey;
  const resolvedHeaders = customHeaders ?? cfg.empApiHeaders;

  const { records, sourceLabel } = await fetchJsonFromApi({
    apiUrl: resolvedUrl,
    authHeader: resolvedAuth,
    customHeaders: resolvedHeaders,
    timeoutMs: timeoutMs ?? cfg.apiTimeoutMs,
    fallbackFile: cfg.localFallbackFile,
    label: 'TIEI EMP SYNC',
    httpClient,
  });

  return syncEmployeesData(records, sourceLabel, { queryFn, withTransactionFn });
}

/**
 * Attempts real-time API lookup when an associate signs in with an ID/email not yet in DB.
 */
export async function resolveUnknownEmployeeFromApi(
  queryIdentifier,
  { queryFn = defaultQuery, withTransactionFn = defaultWithTransaction, httpClient = undefined } = {}
) {
  const cfg = getEnvConfig();
  if (!cfg.dynamicLoginSync || (!cfg.empApiUrl && !cfg.localFallbackFile)) {
    return null;
  }

  try {
    await fetchAndSyncFromApi({ queryFn, withTransactionFn, httpClient });

    const cleanId = String(queryIdentifier || '').replace(/^#+/, '').trim();
    const upperId = cleanId.toUpperCase();
    const lowerEmail = String(queryIdentifier || '').toLowerCase().trim();

    let res = await queryFn('SELECT * FROM employees WHERE UPPER(emp_no) = $1', [upperId]);
    if (res.rows?.length) return res.rows[0];

    if (lowerEmail.includes('@')) {
      res = await queryFn('SELECT * FROM employees WHERE LOWER(email) = $1', [lowerEmail]);
      if (res.rows?.length) return res.rows[0];
    }

    if (/^\d+$/.test(cleanId)) {
      const variants = expandNumericEmpVariants([cleanId]);
      res = await queryFn('SELECT * FROM employees WHERE UPPER(emp_no) = ANY($1::text[])', [variants]);
      if (res.rows?.length) return res.rows[0];
    }
    return null;
  } catch (err) {
    console.warn(`[TIEI EMP SYNC WARNING] Dynamic API lookup failed: ${err.message}`);
    return null;
  }
}
