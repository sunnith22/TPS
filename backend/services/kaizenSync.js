import { getEnvConfig } from '../config/env.js';
import { query as defaultQuery, withTransaction as defaultWithTransaction } from '../db/pool.js';
import { fetchJsonFromApi } from './apiHttpClient.js';
import { expandNumericEmpVariants } from './domainHelper.js';

/**
 * Parses numeric cost savings values safely, handling empty objects `{}` and formatted strings.
 */
export function parseCost(val) {
  if (val === null || val === undefined || typeof val === 'object') return 0.0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0.0;
  const cleaned = String(val).replace(/,/g, '').replace(/₹|Rs\.?|INR/gi, '').trim();
  if (!cleaned) return 0.0;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0.0;
}

/**
 * Parses integer point counts safely, handling `{}` and formatted numbers.
 */
export function parsePoints(val) {
  if (val === null || val === undefined || typeof val === 'object') return 0;
  const num = Number.parseFloat(String(val).replace(/,/g, '').trim());
  return Number.isFinite(num) ? Math.trunc(num) : 0;
}

/**
 * Strips HTML tags and normalizes text fields from Suggestions API payloads.
 */
export function cleanKaizenText(val) {
  if (val === null || val === undefined || typeof val === 'object') return '';
  let text = String(val).trim();
  if (!text || text.toLowerCase() === 'none' || text.toLowerCase() === 'null') return '';
  text = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text;
}

/**
 * Determines whether a suggestion/Kaizen status counts toward approved Kaizens.
 */
export function isApprovedStatus(status) {
  const s = String(status || '').trim().toUpperCase();
  return ['APPROVED', 'IMPLEMENTED', 'CLOSED', 'COMPLETED', 'ACCEPTED'].includes(s);
}

/**
 * Extracts array of suggestion records from list or wrapped JSON payload.
 */
export function extractKaizenRecords(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const key of ['data', 'items', 'records', 'suggestions', 'rows', 'results']) {
      if (Array.isArray(payload[key])) return payload[key];
    }
    if ('SUGGESTION_NO' in payload || 'control_no' in payload) {
      return [payload];
    }
  }
  throw new Error("Suggestion/Kaizen API response must be a JSON array or object wrapping 'data'/'items'.");
}

/**
 * Normalizes a raw Suggestion/Kaizen API item into canonical fields.
 */
export function sanitizeKaizenRecord(item) {
  if (!item || typeof item !== 'object') return null;

  const controlNo = cleanKaizenText(
    item.SUGGESTION_NO ?? item.control_no ?? item.CONTROL_NO ?? item.id ?? ''
  ).toUpperCase();
  if (!controlNo) return null;

  const empNo = cleanKaizenText(item.CREATED_BY ?? item.EMP_NO ?? item.emp_no ?? '').toUpperCase();
  const monthYear = cleanKaizenText(item.MONTH_YEAR ?? item.month_year ?? '');
  const workName =
    cleanKaizenText(item.SUGGESTION_NAME ?? item.WORK_NAME ?? item.work_name ?? '') ||
    `Suggestion ${controlNo}`;
  const departmentNo = cleanKaizenText(item.DEPARTMENT_NO ?? item.department_no ?? '');
  const departmentName = cleanKaizenText(
    item.DEPARTMENT_NAME ?? item.department_name ?? item.line ?? ''
  );
  const requestDate =
    cleanKaizenText(
      item['SUGGESTION DATE'] ?? item.SUGGESTION_DATE ?? item.request_date ?? ''
    ) || monthYear;
  const status = cleanKaizenText(item.STATUS ?? item.status ?? '').toUpperCase() || 'SUBMITTED';
  const points = parsePoints(item.SUG_TOTAL_POINTS ?? item.points);
  const totalCost = parseCost(item.COST_SAVINGS ?? item.total_cost);
  const actions = cleanKaizenText(item.ACTIONS ?? item.actions ?? '');
  const category = cleanKaizenText(item.CATEGORY ?? item.category ?? '') || 'Suggestion / Kaizen';
  const machine = cleanKaizenText(item.MACHINE ?? item.machine ?? '') || departmentNo || '-';

  return {
    control_no: controlNo,
    emp_no: empNo,
    month_year: monthYear,
    work_name: workName,
    category,
    department_no: departmentNo,
    department_name: departmentName,
    line: departmentName || departmentNo || 'GD',
    machine,
    total_cost: totalCost,
    status,
    request_date: requestDate,
    points,
    actions,
  };
}

function buildEmpLookup(rows) {
  const lookup = new Map();
  for (const row of rows) {
    const eno = String(row.emp_no || '').trim().toUpperCase();
    if (!eno) continue;
    const info = {
      id: row.id,
      emp_no: row.emp_no,
      name: row.name,
      working_area: row.working_area || 'GD',
    };
    lookup.set(eno, info);
    for (const v of expandNumericEmpVariants([eno])) {
      if (!lookup.has(v)) lookup.set(v, info);
    }
  }
  return lookup;
}

/**
 * Recomputes per-employee Kaizen submission/approval counts and total cost savings.
 */
export async function recalculateEmployeeKaizenMetrics(execQuery = defaultQuery) {
  const res = await execQuery(
    'SELECT emp_id, status, COALESCE(total_cost, 0) AS total_cost FROM kaizen_requests WHERE emp_id IS NOT NULL'
  );
  const agg = new Map();
  for (const r of res.rows || []) {
    const eid = Number(r.emp_id);
    if (!agg.has(eid)) {
      agg.set(eid, { submitted: 0, approved: 0, savings: 0 });
    }
    const entry = agg.get(eid);
    entry.submitted += 1;
    if (isApprovedStatus(r.status)) entry.approved += 1;
    entry.savings += Number(r.total_cost || 0);
  }

  await execQuery('UPDATE employees SET kaizens_submitted = 0, kaizens_approved = 0, cost_savings_inr = 0');
  for (const [eid, entry] of agg.entries()) {
    await execQuery(
      'UPDATE employees SET kaizens_submitted = $1, kaizens_approved = $2, cost_savings_inr = $3 WHERE id = $4',
      [entry.submitted, entry.approved, Math.round(entry.savings * 100) / 100, eid]
    );
  }
}

/**
 * Upserts suggestion/Kaizen records into PostgreSQL and refreshes employee Kaizen rollups.
 */
export async function syncKaizensData(
  records,
  sourceLabel = 'API',
  { queryFn = null, withTransactionFn = null } = {}
) {
  const rawList = extractKaizenRecords(records);
  const sanitized = [];
  for (const r of rawList) {
    const s = sanitizeKaizenRecord(r);
    if (s) sanitized.push(s);
  }

  if (sanitized.length === 0) {
    return {
      success: false,
      error: 'No valid Suggestion/Kaizen records (with SUGGESTION_NO) found in payload.',
      processed: 0,
    };
  }

  const nowIso = new Date().toISOString();

  const runInsideTx = async (execQuery) => {
    const empRes = await execQuery('SELECT id, emp_no, name, working_area FROM employees');
    const empLookup = buildEmpLookup(empRes.rows || []);

    const existingRes = await execQuery('SELECT control_no FROM kaizen_requests WHERE control_no IS NOT NULL');
    const existingControls = new Set(
      (existingRes.rows || []).map((r) => String(r.control_no).trim().toUpperCase())
    );

    let inserted = 0;
    let updated = 0;
    let matched = 0;
    let unmatched = 0;

    for (const s of sanitized) {
      let info = s.emp_no ? empLookup.get(s.emp_no) || null : null;
      if (!info && s.emp_no && /^\d+$/.test(s.emp_no)) {
        for (const v of expandNumericEmpVariants([s.emp_no])) {
          if (empLookup.has(v)) {
            info = empLookup.get(v);
            break;
          }
        }
      }

      let empId = null;
      let resolvedEmpNo = s.emp_no;
      let ownerName = s.emp_no ? `Associate #${s.emp_no}` : 'TIEI Associate';
      let lineVal = s.line;

      if (info) {
        empId = info.id;
        resolvedEmpNo = info.emp_no;
        ownerName = info.name;
        lineVal = s.department_name || info.working_area || s.line;
        matched += 1;
      } else {
        unmatched += 1;
      }

      const wasExisting = existingControls.has(s.control_no);
      await execQuery(
        `INSERT INTO kaizen_requests (
           control_no, emp_id, emp_no, emp_name, work_name, category,
           line, department_no, department_name, machine, total_cost,
           status, request_date, month_year, points, actions, synced_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14, $15, $16, $17
         )
         ON CONFLICT (control_no) DO UPDATE SET
           emp_id = COALESCE(EXCLUDED.emp_id, kaizen_requests.emp_id),
           emp_no = COALESCE(NULLIF(EXCLUDED.emp_no, ''), kaizen_requests.emp_no),
           emp_name = EXCLUDED.emp_name,
           work_name = EXCLUDED.work_name,
           category = EXCLUDED.category,
           line = EXCLUDED.line,
           department_no = EXCLUDED.department_no,
           department_name = EXCLUDED.department_name,
           machine = EXCLUDED.machine,
           total_cost = EXCLUDED.total_cost,
           status = EXCLUDED.status,
           request_date = EXCLUDED.request_date,
           month_year = EXCLUDED.month_year,
           points = EXCLUDED.points,
           actions = EXCLUDED.actions,
           synced_at = EXCLUDED.synced_at`,
        [
          s.control_no,
          empId,
          resolvedEmpNo,
          ownerName,
          s.work_name,
          s.category,
          lineVal,
          s.department_no,
          s.department_name,
          s.machine,
          s.total_cost,
          s.status,
          s.request_date,
          s.month_year,
          s.points,
          s.actions,
          nowIso,
        ]
      );

      if (wasExisting) {
        updated += 1;
      } else {
        existingControls.add(s.control_no);
        inserted += 1;
      }
    }

    await recalculateEmployeeKaizenMetrics(execQuery);

    return {
      success: true,
      source: sourceLabel,
      synced_at: nowIso,
      total_received: rawList.length,
      valid_processed: sanitized.length,
      matched_employees: matched,
      unmatched_employees: unmatched,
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
 * Connects to configured .env Suggestions/Kaizen API (or local cache) and syncs DB.
 */
export async function fetchAndSyncKaizensFromApi({
  apiUrl = null,
  authHeader = null,
  customHeaders = null,
  timeoutMs = null,
  queryFn = null,
  withTransactionFn = null,
  httpClient = undefined,
} = {}) {
  const cfg = getEnvConfig();
  const resolvedUrl = String(apiUrl ?? cfg.kaizenApiUrl ?? '').trim();
  const resolvedAuth = authHeader ?? cfg.kaizenApiKey;
  const resolvedHeaders = customHeaders ?? cfg.kaizenApiHeaders;

  const { records, sourceLabel } = await fetchJsonFromApi({
    apiUrl: resolvedUrl,
    authHeader: resolvedAuth,
    customHeaders: resolvedHeaders,
    timeoutMs: timeoutMs ?? cfg.apiTimeoutMs,
    fallbackFile: cfg.kaizenLocalFallbackFile,
    label: 'TIEI KAIZEN SYNC',
    httpClient,
  });

  return syncKaizensData(records, sourceLabel, { queryFn, withTransactionFn });
}
