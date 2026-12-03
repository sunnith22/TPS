import { Router } from 'express';
import { query as defaultQuery, withTransaction as defaultWithTransaction } from '../db/pool.js';
import {
  TPS_ADVANCE_ROLES,
  expandNumericEmpVariants,
  getSubordinateEmpNos,
  intVal,
  isTpsAdminUser,
} from '../services/domainHelper.js';

/**
 * Factory for Certifications, Scoped Kaizen/Suggestion Requests, and Department Nominations/Proposals routes.
 */
export function createNominationCertRouter({
  queryFn = defaultQuery,
  withTransactionFn = defaultWithTransaction,
} = {}) {
  const router = Router();

  router.get('/certifications', async (req, res, next) => {
    try {
      const supervisor = req.query.supervisor || req.query.emp_no;
      let whereSql = '';
      const params = [];

      if (supervisor) {
        const supClean = String(supervisor).trim();
        const userRes = await queryFn(
          'SELECT emp_no, hierarchy_role FROM employees WHERE UPPER(emp_no) = $1',
          [supClean.toUpperCase()]
        );
        const uRow = userRes.rows?.[0] || null;
        if (!isTpsAdminUser(uRow?.hierarchy_role, supClean)) {
          const uEmp = uRow?.emp_no || supClean;
          const allowed = [uEmp, ...(await getSubordinateEmpNos(uEmp, queryFn))];
          whereSql = ' WHERE e.emp_no = ANY($1::text[])';
          params.push(allowed);
        }
      }

      const resCert = await queryFn(
        `SELECT c.*, e.division, e.working_area, e.designation, e.emp_no, e.hierarchy_role,
                COALESCE(e.tps_basic_certified, 0) AS tps_basic_certified,
                COALESCE(e.tps_advance_certified, 0) AS tps_advance_certified
         FROM certifications c
         JOIN employees e ON c.emp_id = e.id
         ${whereSql}
         ORDER BY c.id DESC`,
        params
      );
      res.json(resCert.rows || []);
    } catch (err) {
      next(err);
    }
  });

  router.post('/certifications/issue', async (req, res, next) => {
    try {
      const data = req.body || {};
      const empId = Number.parseInt(data.emp_id, 10);
      if (!Number.isFinite(empId)) {
        return res.status(400).json({ error: 'Valid emp_id is required' });
      }

      const empRes = await queryFn('SELECT * FROM employees WHERE id = $1', [empId]);
      if (!empRes.rows?.length) {
        return res.status(404).json({ error: 'Employee not found' });
      }

      const emp = empRes.rows[0];
      let category = data.category;
      let levelName = data.level_name;
      const signatory = data.signatory || 'TPS Coordinator (TIEI)';
      const batchCode = data.batch_code || null;

      if (!category) {
        category =
          TPS_ADVANCE_ROLES.has(emp.hierarchy_role) ||
          (levelName && (levelName.includes('Advance') || levelName.includes('Level 3')))
            ? 'TPS Advance'
            : 'TPS Basics';
      }
      if (!levelName) {
        levelName = category === 'TPS Advance' ? 'TPS Advance (GL / AM / DM)' : 'TPS Basics (AE / TL)';
      }

      const rnd = Math.floor(100 + Math.random() * 900);
      const certNo = `TIEI/TPS/2026/${emp.emp_no}-${rnd}`;
      const todayStr = new Date().toISOString().slice(0, 10);

      await withTransactionFn(async (client) => {
        await client.query(
          `INSERT INTO certifications (cert_no, emp_id, emp_name, level_name, issue_date, signatory, status, batch_code)
           VALUES ($1, $2, $3, $4, $5, $6, 'Active', $7)`,
          [certNo, empId, emp.name, levelName, todayStr, signatory, batchCode]
        );

        if (category === 'TPS Advance') {
          await client.query(
            'UPDATE employees SET tps_advance_certified = 1, champion_certified = 1, current_level = 3, target_level = 4, training_status = 2 WHERE id = $1',
            [empId]
          );
        } else {
          await client.query(
            'UPDATE employees SET tps_basic_certified = 1, practitioner_certified = 1, current_level = 2, target_level = 3, training_status = 2 WHERE id = $1',
            [empId]
          );
        }
      });

      res.json({ success: true, cert_no: certNo, category });
    } catch (err) {
      next(err);
    }
  });

  router.get('/kaizen_requests', async (req, res, next) => {
    try {
      const supervisor = req.query.supervisor || req.query.emp_no;
      const status = req.query.status;
      const month = req.query.month;
      const search = req.query.search;

      const conditions = ['1=1'];
      const params = [];
      let idx = 1;

      if (supervisor) {
        const supClean = String(supervisor).trim().toUpperCase();
        const supRes = await queryFn(
          'SELECT emp_no, hierarchy_role FROM employees WHERE UPPER(emp_no) = $1',
          [supClean]
        );
        const sRow = supRes.rows?.[0] || null;
        if (!isTpsAdminUser(sRow?.hierarchy_role, supClean)) {
          const uEmp = sRow?.emp_no || supClean;
          const allowed = [uEmp, ...(await getSubordinateEmpNos(uEmp, queryFn))];
          const variants = expandNumericEmpVariants(allowed);
          conditions.push(`UPPER(COALESCE(emp_no, '')) = ANY($${idx}::text[])`);
          params.push(variants);
          idx += 1;
        }
      }

      if (status && status !== 'ALL') {
        conditions.push(`UPPER(COALESCE(status, '')) = $${idx}`);
        params.push(String(status).trim().toUpperCase());
        idx += 1;
      }

      if (month && month !== 'ALL') {
        conditions.push(`UPPER(COALESCE(month_year, '')) = $${idx}`);
        params.push(String(month).trim().toUpperCase());
        idx += 1;
      }

      if (search) {
        const sq = `%${String(search).trim().toUpperCase()}%`;
        conditions.push(
          `(UPPER(COALESCE(control_no, '')) LIKE $${idx} OR UPPER(COALESCE(emp_name, '')) LIKE $${idx + 1} OR UPPER(COALESCE(emp_no, '')) LIKE $${idx + 2} OR UPPER(COALESCE(work_name, '')) LIKE $${idx + 3} OR UPPER(COALESCE(department_name, line, '')) LIKE $${idx + 4} OR UPPER(COALESCE(actions, '')) LIKE $${idx + 5})`
        );
        params.push(sq, sq, sq, sq, sq, sq);
        idx += 6;
      }

      const sql = `SELECT * FROM kaizen_requests WHERE ${conditions.join(' AND ')} ORDER BY id DESC`;
      const result = await queryFn(sql, params);
      res.json(result.rows || []);
    } catch (err) {
      next(err);
    }
  });

  router.get('/department_nominations/stats', async (req, res, next) => {
    try {
      const supervisor = req.query.supervisor || req.query.emp_no || req.query.current_user;
      let whereClause = '';
      const params = [];
      let canViewGraphs = true;

      if (supervisor) {
        const supClean = String(supervisor).trim().toUpperCase();
        if (!isTpsAdminUser(null, supClean)) {
          const supRes = await queryFn(
            'SELECT emp_no, hierarchy_role, hierarchy_rank FROM employees WHERE UPPER(emp_no) = $1',
            [supClean]
          );
          const supEmp = supRes.rows?.[0] || null;
          const role = supEmp?.hierarchy_role || null;
          const rank = supEmp?.hierarchy_rank;

          if (!isTpsAdminUser(role, supClean) && intVal(rank, 99) > 3) {
            canViewGraphs = false;
          }

          if (!isTpsAdminUser(role, supClean)) {
            const subIds = await getSubordinateEmpNos(supEmp?.emp_no || supClean, queryFn);
            if (subIds.length > 0) {
              whereClause = ' WHERE UPPER(emp_no) = ANY($1::text[])';
              params.push(subIds.map((s) => s.toUpperCase()));
            } else {
              whereClause = ' WHERE 1=0';
            }
          }
        }
      }

      const rowsRes = await queryFn(
        `SELECT department,
                COUNT(*)::int AS total_proposed,
                COALESCE(SUM(CASE WHEN status IN ('Enrolled in Batch', 'Training Completed') THEN 1 ELSE 0 END), 0)::int AS enrolled,
                COALESCE(SUM(CASE WHEN status = 'Training Completed' THEN 1 ELSE 0 END), 0)::int AS completed,
                COALESCE(SUM(CASE WHEN status = 'Proposed' THEN 1 ELSE 0 END), 0)::int AS pending_review
         FROM department_nominations
         ${whereClause}
         GROUP BY department
         ORDER BY total_proposed DESC`,
        params
      );

      const rows = rowsRes.rows || [];
      const departments = rows.map((r) => r.department);
      const proposed = rows.map((r) => intVal(r.total_proposed));
      const enrolled = rows.map((r) => intVal(r.enrolled));
      const completed = rows.map((r) => intVal(r.completed));
      const pending = rows.map((r) => intVal(r.pending_review));

      res.json({
        can_view_graphs: canViewGraphs,
        departments,
        proposed,
        enrolled,
        completed,
        pending,
        total_proposed: proposed.reduce((a, b) => a + b, 0),
        total_enrolled: enrolled.reduce((a, b) => a + b, 0),
        total_completed: completed.reduce((a, b) => a + b, 0),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/department_nominations', async (req, res, next) => {
    try {
      const dept = req.query.department;
      const status = req.query.status;
      const search = req.query.search;
      const supervisor = req.query.supervisor || req.query.emp_no;

      const conditions = ['1=1'];
      const params = [];
      let idx = 1;

      if (supervisor) {
        const supClean = String(supervisor).trim().toUpperCase();
        const supRes = await queryFn(
          'SELECT emp_no, hierarchy_role FROM employees WHERE UPPER(emp_no) = $1',
          [supClean]
        );
        const supEmp = supRes.rows?.[0] || null;
        if (!isTpsAdminUser(supEmp?.hierarchy_role, supClean)) {
          const uEmp = supEmp?.emp_no || supClean;
          const allowed = [uEmp, ...(await getSubordinateEmpNos(uEmp, queryFn))];
          conditions.push(`UPPER(emp_no) = ANY($${idx}::text[])`);
          params.push(allowed.map((x) => x.toUpperCase()));
          idx += 1;
        }
      }

      if (dept && dept !== 'ALL') {
        conditions.push(`department = $${idx}`);
        params.push(dept);
        idx += 1;
      }
      if (status && status !== 'ALL') {
        conditions.push(`status = $${idx}`);
        params.push(status);
        idx += 1;
      }
      if (search) {
        const sq = `%${String(search).trim().toUpperCase()}%`;
        conditions.push(
          `(UPPER(COALESCE(emp_name, '')) LIKE $${idx} OR UPPER(COALESCE(emp_no, '')) LIKE $${idx + 1} OR UPPER(COALESCE(justification, '')) LIKE $${idx + 2})`
        );
        params.push(sq, sq, sq);
        idx += 3;
      }

      const sql = `SELECT * FROM department_nominations WHERE ${conditions.join(' AND ')} ORDER BY id DESC`;
      const result = await queryFn(sql, params);
      res.json(result.rows || []);
    } catch (err) {
      next(err);
    }
  });

  router.post('/department_nominations', async (req, res, next) => {
    try {
      const payload = req.body || {};
      const records = Array.isArray(payload)
        ? payload
        : payload.proposals || payload.data || [payload];

      const todayStr = new Date().toISOString().slice(0, 10);
      const inserted = await withTransactionFn(async (client) => {
        let cnt = 0;
        for (const item of records) {
          const empNo = String(item.emp_no || item.EMP_NO || '').trim().toUpperCase();
          const empName = String(item.emp_name || item.EMP_NAME || '').trim();
          if (!empNo && !empName) continue;

          const matchedRes = await client.query(
            'SELECT id, working_area, designation, hierarchy_role FROM employees WHERE UPPER(emp_no) = $1',
            [empNo]
          );
          const matched = matchedRes.rows?.[0] || null;
          const empId = matched?.id ?? null;
          const department = item.department || matched?.working_area || 'GD';
          const designation = item.designation || matched?.designation || '';
          const hRole = matched?.hierarchy_role || '';
          const defaultCat = TPS_ADVANCE_ROLES.has(hRole) ? 'TPS Advance' : 'TPS Basics';

          await client.query(
            `INSERT INTO department_nominations (
               emp_id, emp_no, emp_name, department, designation, proposed_level,
               nominated_by, nomination_date, justification, status, batch_code
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              empId,
              empNo,
              empName,
              department,
              designation,
              item.proposed_level || defaultCat,
              item.nominated_by || 'External API',
              todayStr,
              item.justification || 'API Department Proposal',
              item.status || 'Proposed',
              item.batch_code || '-',
            ]
          );
          cnt += 1;
        }
        return cnt;
      });

      res.json({ success: true, inserted });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
