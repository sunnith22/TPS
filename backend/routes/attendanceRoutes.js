import { Router } from 'express';
import { query as defaultQuery, withTransaction as defaultWithTransaction } from '../db/pool.js';
import {
  getSubordinateEmpNos,
  intVal,
  isTpsAdminUser,
  round1,
} from '../services/domainHelper.js';
import { resolveActor } from './authMiddleware.js';

/**
 * Factory for session-wise training attendance GET/POST and attendance summary eligibility routes.
 */
export function createAttendanceRouter({
  queryFn = defaultQuery,
  withTransactionFn = defaultWithTransaction,
} = {}) {
  const router = Router();

  router.get('/attendance', async (req, res, next) => {
    try {
      const batchIdParam = req.query.batch_id;
      const sessionDate = req.query.session_date;
      const empNo = req.query.emp_no;
      const viewerEmpNo = req.query.viewer_emp_no;
      const viewerRole = req.query.viewer_role;

      const conditions = ['1=1'];
      const params = [];
      let idx = 1;

      if (batchIdParam && batchIdParam !== 'ALL') {
        const cleanB = String(batchIdParam).trim();
        if (/^\d+$/.test(cleanB)) {
          conditions.push(`(batch_id = $${idx} OR batch_code = $${idx + 1})`);
          params.push(Number.parseInt(cleanB, 10), cleanB);
          idx += 2;
        } else {
          conditions.push(`batch_code = $${idx}`);
          params.push(cleanB);
          idx += 1;
        }
      }

      if (sessionDate) {
        conditions.push(`session_date = $${idx}`);
        params.push(sessionDate);
        idx += 1;
      }

      if (empNo) {
        conditions.push(`UPPER(emp_no) = $${idx}`);
        params.push(String(empNo).trim().toUpperCase());
        idx += 1;
      } else if (['AE', 'WT'].includes(viewerRole) && viewerEmpNo) {
        conditions.push(`UPPER(emp_no) = $${idx}`);
        params.push(String(viewerEmpNo).trim().toUpperCase());
        idx += 1;
      } else if (
        ['TL', 'GL', 'AM', 'DM', 'Manager'].includes(viewerRole) &&
        viewerEmpNo &&
        !isTpsAdminUser(viewerRole, viewerEmpNo)
      ) {
        const subNos = await getSubordinateEmpNos(viewerEmpNo, queryFn);
        const allowed = [String(viewerEmpNo).trim(), ...subNos];
        conditions.push(`emp_no = ANY($${idx}::text[])`);
        params.push(allowed);
        idx += 1;
      }

      const sql = `SELECT * FROM training_attendance WHERE ${conditions.join(' AND ')} ORDER BY session_date DESC, emp_name ASC`;
      const result = await queryFn(sql, params);
      res.json(result.rows || []);
    } catch (err) {
      next(err);
    }
  });

  router.post('/attendance', async (req, res, next) => {
    try {
      const actor = await resolveActor(req, queryFn);
      if (!actor.isAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Access Denied: Only TPS Coordinator has permission to mark or update training attendance.',
        });
      }

      const body = req.body;
      const items = Array.isArray(body) ? body : [body || {}];
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

      const updatedIds = await withTransactionFn(async (client) => {
        const execQ = (sql, params) => client.query(sql, params);
        const ids = [];

        for (const item of items) {
          const attId = item.id ? Number.parseInt(item.id, 10) : null;
          const batchId = item.batch_id;
          const empId = item.emp_id ? Number.parseInt(item.emp_id, 10) : null;
          const status = item.status || 'Present';
          const remarks = item.remarks || '';
          const sessionDate = item.session_date;

          if (attId) {
            await execQ(
              'UPDATE training_attendance SET status = $1, remarks = $2, marked_by = $3, marked_at = $4 WHERE id = $5',
              [status, remarks, actor.name, nowIso, attId]
            );
            ids.push(attId);
          } else if (batchId && empId && sessionDate) {
            const isIntBatch = /^\d+$/.test(String(batchId).trim());
            const existing = isIntBatch
              ? await execQ(
                  'SELECT id FROM training_attendance WHERE (batch_id = $1 OR batch_code = $2) AND emp_id = $3 AND session_date = $4',
                  [Number.parseInt(batchId, 10), String(batchId), empId, sessionDate]
                )
              : await execQ(
                  'SELECT id FROM training_attendance WHERE batch_code = $1 AND emp_id = $2 AND session_date = $3',
                  [String(batchId), empId, sessionDate]
                );

            if (existing.rows?.length) {
              const exId = existing.rows[0].id;
              await execQ(
                'UPDATE training_attendance SET status = $1, remarks = $2, marked_by = $3, marked_at = $4 WHERE id = $5',
                [status, remarks, actor.name, nowIso, exId]
              );
              ids.push(exId);
            } else {
              const empRes = await execQ('SELECT emp_no, name, working_area FROM employees WHERE id = $1', [empId]);
              const emp = empRes.rows?.[0] || {};
              const batchRes = isIntBatch
                ? await execQ(
                    'SELECT id, batch_code FROM training_batches WHERE id = $1 OR batch_code = $2',
                    [Number.parseInt(batchId, 10), String(batchId)]
                  )
                : await execQ('SELECT id, batch_code FROM training_batches WHERE batch_code = $1', [String(batchId)]);
              const batch = batchRes.rows?.[0] || {};

              const ins = await execQ(
                `INSERT INTO training_attendance (
                   batch_id, batch_code, emp_id, emp_no, emp_name, department,
                   session_date, session_topic, status, marked_by, marked_at, remarks
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                 RETURNING id`,
                [
                  batch.id ?? (isIntBatch ? Number.parseInt(batchId, 10) : null),
                  batch.batch_code ?? String(batchId),
                  empId,
                  emp.emp_no || '',
                  emp.name || '',
                  emp.working_area || 'GD',
                  sessionDate,
                  item.session_topic || 'Training Session',
                  status,
                  actor.name,
                  nowIso,
                  remarks,
                ]
              );
              if (ins.rows?.[0]?.id) ids.push(ins.rows[0].id);
            }
          }
        }
        return ids;
      });

      res.json({ success: true, updated_ids: updatedIds });
    } catch (err) {
      next(err);
    }
  });

  router.get('/attendance/summary', async (req, res, next) => {
    try {
      const batchParam = String(req.query.batch_id || '').trim();
      const viewerEmpNo = req.query.viewer_emp_no;
      const viewerRole = req.query.viewer_role;
      const isIntBatch = /^\d+$/.test(batchParam);

      const whereBatch = isIntBatch
        ? 'batch_id = $1 OR batch_code = $2'
        : 'batch_code = $1';
      const batchArgs = isIntBatch ? [Number.parseInt(batchParam, 10), batchParam] : [batchParam];

      const aggRes = await queryFn(
        `SELECT emp_id, emp_no, emp_name, department,
                COUNT(*)::int AS total_sessions,
                COALESCE(SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END), 0)::int AS attended_sessions,
                COALESCE(SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END), 0)::int AS absent_sessions
         FROM training_attendance
         WHERE ${whereBatch}
         GROUP BY emp_id, emp_no, emp_name, department
         ORDER BY emp_name ASC`,
        batchArgs
      );

      let candidates = (aggRes.rows || []).map((d) => {
        const tot = intVal(d.total_sessions);
        const att = intVal(d.attended_sessions);
        const pct = tot > 0 ? round1((att / tot) * 100) : 0.0;
        return {
          ...d,
          attendance_pct: pct,
          is_eligible: pct >= 80.0,
        };
      });

      if (['AE', 'WT'].includes(viewerRole) && viewerEmpNo) {
        const vUp = String(viewerEmpNo).trim().toUpperCase();
        candidates = candidates.filter((c) => String(c.emp_no || '').toUpperCase() === vUp);
      } else if (
        ['TL', 'GL', 'AM', 'DM', 'Manager'].includes(viewerRole) &&
        viewerEmpNo &&
        !isTpsAdminUser(viewerRole, viewerEmpNo)
      ) {
        const subNos = await getSubordinateEmpNos(viewerEmpNo, queryFn);
        const allowed = new Set([String(viewerEmpNo).trim().toUpperCase(), ...subNos.map((s) => s.toUpperCase())]);
        candidates = candidates.filter((c) => allowed.has(String(c.emp_no || '').toUpperCase()));
      }

      const filteredPresent = candidates.reduce((s, c) => s + intVal(c.attended_sessions), 0);
      const filteredRecords = candidates.reduce((s, c) => s + intVal(c.total_sessions), 0);
      const overallPct = filteredRecords > 0 ? round1((filteredPresent / filteredRecords) * 100) : 0.0;

      const sessRes = await queryFn(
        `SELECT DISTINCT session_date, session_topic
         FROM training_attendance
         WHERE ${whereBatch}
         ORDER BY session_date ASC`,
        batchArgs
      );

      res.json({
        batch_id: batchParam,
        overall_attendance_pct: overallPct,
        total_enrolled: candidates.length,
        eligible_count: candidates.filter((c) => c.is_eligible).length,
        sessions: sessRes.rows || [],
        candidates,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
