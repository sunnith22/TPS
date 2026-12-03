import { Router } from 'express';
import { query as defaultQuery, withTransaction as defaultWithTransaction } from '../db/pool.js';
import {
  TPS_ADVANCE_ROLES,
  TPS_BASIC_ROLES,
  expandSessionDates,
  intVal,
  isEmpAdvanceCertified,
  isEmpBasicCertified,
  round1,
} from '../services/domainHelper.js';
import { resolveActor } from './authMiddleware.js';

async function findBatchRow(execQ, batchIdentifier) {
  const clean = String(batchIdentifier || '').trim();
  if (!clean) return null;
  if (/^\d+$/.test(clean)) {
    const r = await execQ(
      'SELECT * FROM training_batches WHERE id = $1 OR UPPER(batch_code) = $2',
      [Number.parseInt(clean, 10), clean.toUpperCase()]
    );
    if (r.rows?.length) return r.rows[0];
  }
  const r2 = await execQ(
    'SELECT * FROM training_batches WHERE UPPER(batch_code) = $1',
    [clean.toUpperCase()]
  );
  return r2.rows?.[0] || null;
}

async function syncBatchCounts(execQ, batchId, batchCode) {
  const res = await execQ(
    'SELECT COUNT(*)::int AS cnt FROM batch_enrollments WHERE batch_id = $1 OR batch_code = $2',
    [batchId, batchCode]
  );
  const cnt = intVal(res.rows?.[0]?.cnt);
  await execQ('UPDATE training_batches SET enrolled_count = $1 WHERE id = $2', [cnt, batchId]);
  return cnt;
}

async function loadSelectedTrainees(execQ, selectedEmpNos, selectedEmpIds) {
  if (Array.isArray(selectedEmpNos) && selectedEmpNos.length > 0) {
    const upperNos = selectedEmpNos.map((x) => String(x).trim().toUpperCase()).filter(Boolean);
    if (!upperNos.length) return [];
    const r = await execQ(
      'SELECT id, emp_no, name, working_area, hierarchy_role, training_status FROM employees WHERE UPPER(emp_no) = ANY($1::text[])',
      [upperNos]
    );
    return r.rows || [];
  }
  if (Array.isArray(selectedEmpIds) && selectedEmpIds.length > 0) {
    const intIds = selectedEmpIds.map((x) => Number.parseInt(x, 10)).filter(Number.isFinite);
    if (!intIds.length) return [];
    const r = await execQ(
      'SELECT id, emp_no, name, working_area, hierarchy_role, training_status FROM employees WHERE id = ANY($1::int[])',
      [intIds]
    );
    return r.rows || [];
  }
  return [];
}

/**
 * Factory for TPS Basics (Green: AE & TL) & TPS Advance (Orange: GL, AM, DM)
 * training batch scheduling, roster management, session generation, and certification.
 */
export function createTrainingRouter({
  queryFn = defaultQuery,
  withTransactionFn = defaultWithTransaction,
} = {}) {
  const router = Router();

  router.get('/training_batches', async (req, res, next) => {
    try {
      const viewerEmpNo = req.query.viewer_emp_no;
      const rowsRes = await queryFn('SELECT * FROM training_batches ORDER BY start_date DESC, id DESC');
      const enrolledCodes = new Set();

      if (viewerEmpNo) {
        const vUp = String(viewerEmpNo).trim().toUpperCase();
        const eRes = await queryFn(
          `SELECT DISTINCT batch_code FROM batch_enrollments WHERE UPPER(emp_no) = $1
           UNION
           SELECT DISTINCT batch_code FROM training_attendance WHERE UPPER(emp_no) = $2`,
          [vUp, vUp]
        );
        for (const r of eRes.rows || []) {
          if (r.batch_code) enrolledCodes.add(String(r.batch_code).toUpperCase());
        }
      }

      const batches = [];
      for (const b of rowsRes.rows || []) {
        const bc = b.batch_code || '';
        const bid = b.id;

        const ecRes = await queryFn(
          'SELECT COUNT(*)::int AS cnt FROM batch_enrollments WHERE batch_id = $1 OR batch_code = $2',
          [bid, bc]
        );
        let ecnt = intVal(ecRes.rows?.[0]?.cnt);
        if (ecnt === 0) {
          const ecRes2 = await queryFn(
            'SELECT COUNT(DISTINCT emp_id)::int AS cnt FROM training_attendance WHERE batch_id = $1 OR batch_code = $2',
            [bid, bc]
          );
          ecnt = intVal(ecRes2.rows?.[0]?.cnt);
        }

        const certRes = await queryFn(
          "SELECT COUNT(*)::int AS cnt FROM batch_enrollments WHERE (batch_id = $1 OR batch_code = $2) AND completion_status = 'Certified'",
          [bid, bc]
        );
        const sessRes = await queryFn(
          'SELECT COUNT(DISTINCT session_date)::int AS cnt FROM training_attendance WHERE batch_id = $1 OR batch_code = $2',
          [bid, bc]
        );

        batches.push({
          ...b,
          enrolled_count: ecnt,
          certified_count: intVal(certRes.rows?.[0]?.cnt),
          sessions_count: intVal(sessRes.rows?.[0]?.cnt),
          is_viewer_enrolled: enrolledCodes.has(bc.toUpperCase()),
        });
      }

      res.json(batches);
    } catch (err) {
      next(err);
    }
  });

  router.post('/training_batches', async (req, res, next) => {
    try {
      const actor = await resolveActor(req, queryFn);
      if (!actor.isAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Access Denied: Only TPS Coordinator (Admin) can schedule training batches.',
        });
      }

      const data = req.body || {};
      const category = String(data.category || 'TPS Basics').trim();
      if (!['TPS Basics', 'TPS Advance'].includes(category)) {
        return res.status(400).json({
          success: false,
          error: "Category must be either 'TPS Basics' or 'TPS Advance'.",
        });
      }

      const eligibleRoles = category === 'TPS Basics' ? TPS_BASIC_ROLES : TPS_ADVANCE_ROLES;
      let batchName = String(data.batch_name || '').trim();
      const moduleName = String(data.module_name || batchName || `${category} Training Session`).trim();
      batchName = batchName || moduleName;
      const venue = String(data.venue || '').trim();
      const trainerName = String(data.trainer_name || actor.name).trim();
      const startDate = String(data.start_date || '').trim();
      const endDate = String(data.end_date || startDate).trim();
      const startTime = String(data.start_time || '09:00').trim();
      const endTime = String(data.end_time || '17:00').trim();
      const capacity = intVal(data.capacity, 25) || 25;
      const sessionTopic = String(data.session_topic || moduleName).trim();

      if (!startDate || !venue) {
        return res.status(400).json({
          success: false,
          error: 'Date and Venue are required to schedule a training batch.',
        });
      }

      const result = await withTransactionFn(async (client) => {
        const execQ = (sql, params) => client.query(sql, params);
        const trainees = await loadSelectedTrainees(execQ, data.emp_nos, data.emp_ids);

        const validTrainees = [];
        const invalidNames = [];
        for (const tr of trainees) {
          if (eligibleRoles.has(tr.hierarchy_role)) {
            validTrainees.push(tr);
          } else {
            invalidNames.push(`${tr.name} (${tr.hierarchy_role})`);
          }
        }

        if (invalidNames.length > 0) {
          const err = new Error(
            `Role eligibility mismatch for ${category} (${[...eligibleRoles].join('/')} only): ${invalidNames.slice(0, 5).join(', ')}`
          );
          err.statusCode = 400;
          throw err;
        }

        let rawCode = String(data.batch_code || '').trim().toUpperCase();
        if (!rawCode) {
          const prefix = category === 'TPS Basics' ? 'TPS-BAS' : 'TPS-ADV';
          const cntRes = await execQ('SELECT COUNT(*)::int AS cnt FROM training_batches');
          const seq = intVal(cntRes.rows?.[0]?.cnt) + 1;
          rawCode = `${prefix}-${startDate.replace(/-/g, '')}-${String(seq).padStart(2, '0')}`;
        }

        const existingRes = await execQ(
          'SELECT id FROM training_batches WHERE UPPER(batch_code) = $1',
          [rawCode]
        );
        if (existingRes.rows?.length) {
          rawCode = `${rawCode}-${Math.floor(10 + Math.random() * 90)}`;
        }

        const levelName = category === 'TPS Basics' ? 'TPS Basics (AE & TL)' : 'TPS Advance (GL, AM & DM)';
        const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

        const insBatch = await execQ(
          `INSERT INTO training_batches (
             batch_code, batch_name, category, level_name, module_name, trainer_name,
             venue, start_date, end_date, start_time, end_time,
             capacity, enrolled_count, status, created_by, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'Scheduled', $14, $15)
           RETURNING *`,
          [
            rawCode,
            batchName,
            category,
            levelName,
            moduleName,
            trainerName,
            venue,
            startDate,
            endDate,
            startTime,
            endTime,
            capacity,
            validTrainees.length,
            actor.name,
            nowIso,
          ]
        );

        const createdBatch = insBatch.rows[0];
        const batchId = createdBatch.id;
        const sessionDates = expandSessionDates(startDate, endDate);
        const topicWithTime = `${sessionTopic} (${startTime} - ${endTime})`;

        for (const tr of validTrainees) {
          await execQ(
            `INSERT INTO batch_enrollments (
               batch_id, batch_code, emp_id, emp_no, emp_name, hierarchy_role,
               working_area, category, completion_status, enrolled_by, enrolled_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Enrolled', $9, $10)
             ON CONFLICT (batch_code, emp_no) DO NOTHING`,
            [
              batchId,
              rawCode,
              tr.id,
              tr.emp_no,
              tr.name,
              tr.hierarchy_role,
              tr.working_area,
              category,
              actor.name,
              nowIso,
            ]
          );

          for (const sDate of sessionDates) {
            await execQ(
              `INSERT INTO training_attendance (
                 batch_id, batch_code, emp_id, emp_no, emp_name, department,
                 session_date, session_topic, status, marked_by, marked_at, remarks
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Pending', $9, $10, $11)`,
              [
                batchId,
                rawCode,
                tr.id,
                tr.emp_no,
                tr.name,
                tr.working_area || 'GD',
                sDate,
                topicWithTime,
                actor.name,
                nowIso,
                `Venue: ${venue}`,
              ]
            );
          }

          if (intVal(tr.training_status) < 1) {
            await execQ('UPDATE employees SET training_status = 1 WHERE id = $1', [tr.id]);
          }

          await execQ(
            `UPDATE department_nominations SET status = 'Enrolled in Batch', batch_code = $1
             WHERE UPPER(emp_no) = $2 AND status = 'Proposed'`,
            [rawCode, String(tr.emp_no).toUpperCase()]
          );
        }

        await syncBatchCounts(execQ, batchId, rawCode);

        return {
          success: true,
          batch: createdBatch,
          enrolled_count: validTrainees.length,
          session_dates: sessionDates,
          message: `Batch ${rawCode} (${category}) scheduled with ${validTrainees.length} trainees!`,
        };
      });

      res.json(result);
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ success: false, error: err.message });
      }
      next(err);
    }
  });

  router.delete('/training_batches/:batchIdentifier', async (req, res, next) => {
    try {
      const actor = await resolveActor(req, queryFn);
      if (!actor.isAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Access Denied: Only TPS Coordinator can delete batches.',
        });
      }

      const batch = await findBatchRow(queryFn, req.params.batchIdentifier);
      if (!batch) {
        return res.status(404).json({ success: false, error: 'Batch not found' });
      }

      await withTransactionFn(async (client) => {
        await client.query(
          'DELETE FROM training_attendance WHERE batch_id = $1 OR batch_code = $2',
          [batch.id, batch.batch_code]
        );
        await client.query(
          'DELETE FROM batch_enrollments WHERE batch_id = $1 OR batch_code = $2',
          [batch.id, batch.batch_code]
        );
        await client.query('DELETE FROM training_batches WHERE id = $1', [batch.id]);
      });

      res.json({ success: true, deleted_batch_code: batch.batch_code });
    } catch (err) {
      next(err);
    }
  });

  router.get('/training_batches/:batchIdentifier/members', async (req, res, next) => {
    try {
      const batch = await findBatchRow(queryFn, req.params.batchIdentifier);
      const bId = batch?.id ?? (/^\d+$/.test(req.params.batchIdentifier) ? Number.parseInt(req.params.batchIdentifier, 10) : -1);
      const bCode = batch?.batch_code ?? String(req.params.batchIdentifier);

      const resEnroll = await queryFn(
        `SELECT e.id, e.emp_no, e.name, e.designation, e.working_area, e.hierarchy_role,
                e.hierarchy_rank, e.avatar, e.boss_name,
                e.practitioner_certified, e.champion_certified,
                COALESCE(e.tps_basic_certified, 0) AS tps_basic_certified,
                COALESCE(e.tps_advance_certified, 0) AS tps_advance_certified,
                MAX(COALESCE(be.completion_status, 'Enrolled')) AS completion_status,
                COUNT(ta.id)::int AS total_sessions,
                COALESCE(SUM(CASE WHEN ta.status = 'Present' THEN 1 ELSE 0 END), 0)::int AS attended_sessions
         FROM batch_enrollments be
         JOIN employees e ON be.emp_id = e.id
         LEFT JOIN training_attendance ta ON (ta.emp_id = e.id AND (ta.batch_id = $1 OR ta.batch_code = $2))
         WHERE be.batch_id = $3 OR be.batch_code = $4
         GROUP BY e.id, e.emp_no, e.name, e.designation, e.working_area, e.hierarchy_role,
                  e.hierarchy_rank, e.avatar, e.boss_name, e.practitioner_certified,
                  e.champion_certified, e.tps_basic_certified, e.tps_advance_certified
         ORDER BY e.hierarchy_rank ASC, e.name ASC`,
        [bId, bCode, bId, bCode]
      );

      let rows = resEnroll.rows || [];
      let fallbackAtt = false;
      if (rows.length === 0) {
        fallbackAtt = true;
        const resAtt = await queryFn(
          `SELECT e.id, e.emp_no, e.name, e.designation, e.working_area, e.hierarchy_role,
                  e.hierarchy_rank, e.avatar, e.boss_name,
                  e.practitioner_certified, e.champion_certified,
                  COALESCE(e.tps_basic_certified, 0) AS tps_basic_certified,
                  COALESCE(e.tps_advance_certified, 0) AS tps_advance_certified,
                  COUNT(ta.id)::int AS total_sessions,
                  COALESCE(SUM(CASE WHEN ta.status = 'Present' THEN 1 ELSE 0 END), 0)::int AS attended_sessions
           FROM training_attendance ta
           JOIN employees e ON ta.emp_id = e.id
           WHERE ta.batch_id = $1 OR ta.batch_code = $2
           GROUP BY e.id, e.emp_no, e.name, e.designation, e.working_area, e.hierarchy_role,
                    e.hierarchy_rank, e.avatar, e.boss_name, e.practitioner_certified,
                    e.champion_certified, e.tps_basic_certified, e.tps_advance_certified
           ORDER BY e.hierarchy_rank ASC, e.name ASC`,
          [bId, bCode]
        );
        rows = resAtt.rows || [];
      }

      const members = rows.map((d) => {
        const tot = intVal(d.total_sessions);
        const att = intVal(d.attended_sessions);
        const pct = tot > 0 ? round1((att / tot) * 100) : 0.0;
        return {
          ...d,
          batch_code: bCode,
          completion_status: fallbackAtt ? 'Enrolled' : d.completion_status,
          attendance_pct: pct,
          is_eligible: pct >= 80.0,
          is_basic_certified: isEmpBasicCertified(d),
          is_advance_certified: isEmpAdvanceCertified(d),
        };
      });

      res.json(members);
    } catch (err) {
      next(err);
    }
  });

  router.post('/training_batches/:batchIdentifier/members', async (req, res, next) => {
    try {
      const actor = await resolveActor(req, queryFn);
      if (!actor.isAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Access Denied: Only TPS Coordinator (Admin) can add batch trainees.',
        });
      }

      const batch = await findBatchRow(queryFn, req.params.batchIdentifier);
      if (!batch) {
        return res.status(404).json({ success: false, error: 'Batch not found' });
      }

      const category = batch.category || 'TPS Basics';
      const eligibleRoles = category === 'TPS Basics' ? TPS_BASIC_ROLES : TPS_ADVANCE_ROLES;
      const data = req.body || {};

      const out = await withTransactionFn(async (client) => {
        const execQ = (sql, params) => client.query(sql, params);
        const trainees = await loadSelectedTrainees(execQ, data.emp_nos, data.emp_ids);

        const validTrainees = [];
        const invalidNames = [];
        for (const tr of trainees) {
          if (eligibleRoles.has(tr.hierarchy_role)) {
            validTrainees.push(tr);
          } else {
            invalidNames.push(`${tr.name} (${tr.hierarchy_role})`);
          }
        }

        if (invalidNames.length > 0) {
          const err = new Error(
            `Ineligible roles for ${category} (${[...eligibleRoles].join('/')} only): ${invalidNames.slice(0, 5).join(', ')}`
          );
          err.statusCode = 400;
          throw err;
        }

        const sessRes = await execQ(
          'SELECT DISTINCT session_date, session_topic FROM training_attendance WHERE batch_id = $1 OR batch_code = $2 ORDER BY session_date ASC',
          [batch.id, batch.batch_code]
        );
        let sessions = (sessRes.rows || []).map((s) => [s.session_date, s.session_topic]);
        if (sessions.length === 0) {
          const dates = expandSessionDates(batch.start_date, batch.end_date);
          const topic = `${batch.module_name || batch.batch_name || category} (${batch.start_time || '09:00'} - ${batch.end_time || '17:00'})`;
          sessions = dates.map((d) => [d, topic]);
        }

        const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
        let added = 0;

        for (const tr of validTrainees) {
          const exEnroll = await execQ(
            'SELECT id FROM batch_enrollments WHERE batch_code = $1 AND emp_no = $2',
            [batch.batch_code, tr.emp_no]
          );
          if (!exEnroll.rows?.length) {
            await execQ(
              `INSERT INTO batch_enrollments (
                 batch_id, batch_code, emp_id, emp_no, emp_name, hierarchy_role,
                 working_area, category, completion_status, enrolled_by, enrolled_at
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Enrolled', $9, $10)`,
              [
                batch.id,
                batch.batch_code,
                tr.id,
                tr.emp_no,
                tr.name,
                tr.hierarchy_role,
                tr.working_area,
                category,
                actor.name,
                nowIso,
              ]
            );
            added += 1;
          }

          for (const [sDate, sTopic] of sessions) {
            const exAtt = await execQ(
              'SELECT id FROM training_attendance WHERE batch_code = $1 AND emp_no = $2 AND session_date = $3',
              [batch.batch_code, tr.emp_no, sDate]
            );
            if (!exAtt.rows?.length) {
              await execQ(
                `INSERT INTO training_attendance (
                   batch_id, batch_code, emp_id, emp_no, emp_name, department,
                   session_date, session_topic, status, marked_by, marked_at, remarks
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Pending', $9, $10, $11)`,
                [
                  batch.id,
                  batch.batch_code,
                  tr.id,
                  tr.emp_no,
                  tr.name,
                  tr.working_area || 'GD',
                  sDate,
                  sTopic,
                  actor.name,
                  nowIso,
                  `Venue: ${batch.venue || ''}`,
                ]
              );
            }
          }

          if (intVal(tr.training_status) < 1) {
            await execQ('UPDATE employees SET training_status = 1 WHERE id = $1', [tr.id]);
          }
          await execQ(
            `UPDATE department_nominations SET status = 'Enrolled in Batch', batch_code = $1
             WHERE UPPER(emp_no) = $2 AND status = 'Proposed'`,
            [batch.batch_code, String(tr.emp_no).toUpperCase()]
          );
        }

        const totalNow = await syncBatchCounts(execQ, batch.id, batch.batch_code);
        return { success: true, added_count: added, enrolled_count: totalNow };
      });

      res.json(out);
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ success: false, error: err.message });
      }
      next(err);
    }
  });

  router.delete('/training_batches/:batchIdentifier/members/:empNo', async (req, res, next) => {
    try {
      const actor = await resolveActor(req, queryFn);
      if (!actor.isAdmin) {
        return res.status(403).json({ success: false, error: 'Access Denied' });
      }

      const batch = await findBatchRow(queryFn, req.params.batchIdentifier);
      if (!batch) {
        return res.status(404).json({ success: false, error: 'Batch not found' });
      }

      const empUpper = String(req.params.empNo || '').trim().toUpperCase();
      const totalNow = await withTransactionFn(async (client) => {
        const execQ = (sql, params) => client.query(sql, params);
        await execQ(
          'DELETE FROM batch_enrollments WHERE (batch_id = $1 OR batch_code = $2) AND UPPER(emp_no) = $3',
          [batch.id, batch.batch_code, empUpper]
        );
        await execQ(
          'DELETE FROM training_attendance WHERE (batch_id = $1 OR batch_code = $2) AND UPPER(emp_no) = $3',
          [batch.id, batch.batch_code, empUpper]
        );
        return syncBatchCounts(execQ, batch.id, batch.batch_code);
      });

      res.json({ success: true, enrolled_count: totalNow });
    } catch (err) {
      next(err);
    }
  });

  router.post('/training_batches/:batchIdentifier/sessions', async (req, res, next) => {
    try {
      const actor = await resolveActor(req, queryFn);
      if (!actor.isAdmin) {
        return res.status(403).json({ success: false, error: 'Access Denied' });
      }

      const batch = await findBatchRow(queryFn, req.params.batchIdentifier);
      if (!batch) {
        return res.status(404).json({ success: false, error: 'Batch not found' });
      }

      const data = req.body || {};
      const sessionDate = String(data.session_date || '').trim();
      if (!sessionDate) {
        return res.status(400).json({ success: false, error: 'Session date is required' });
      }

      const startTime = String(data.start_time || batch.start_time || '09:00').trim();
      const endTime = String(data.end_time || batch.end_time || '17:00').trim();
      const sessionTopic = String(data.session_topic || batch.module_name || 'Training Session').trim();
      const topicLabel = `${sessionTopic} (${startTime} - ${endTime})`;
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

      const created = await withTransactionFn(async (client) => {
        const mRes = await client.query(
          'SELECT emp_id, emp_no, emp_name, working_area FROM batch_enrollments WHERE batch_id = $1 OR batch_code = $2',
          [batch.id, batch.batch_code]
        );
        let cnt = 0;
        for (const m of mRes.rows || []) {
          const ex = await client.query(
            'SELECT id FROM training_attendance WHERE batch_code = $1 AND emp_no = $2 AND session_date = $3',
            [batch.batch_code, m.emp_no, sessionDate]
          );
          if (!ex.rows?.length) {
            await client.query(
              `INSERT INTO training_attendance (
                 batch_id, batch_code, emp_id, emp_no, emp_name, department,
                 session_date, session_topic, status, marked_by, marked_at, remarks
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Pending', $9, $10, $11)`,
              [
                batch.id,
                batch.batch_code,
                m.emp_id,
                m.emp_no,
                m.emp_name,
                m.working_area || 'GD',
                sessionDate,
                topicLabel,
                actor.name,
                nowIso,
                `Venue: ${batch.venue || ''}`,
              ]
            );
            cnt += 1;
          }
        }
        return cnt;
      });

      res.json({
        success: true,
        created_attendance_rows: created,
        session_date: sessionDate,
        session_topic: topicLabel,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/training_batches/:batchIdentifier/certify', async (req, res, next) => {
    try {
      const actor = await resolveActor(req, queryFn);
      if (!actor.isAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Access Denied: Only TPS Coordinator can certify trainees.',
        });
      }

      const batch = await findBatchRow(queryFn, req.params.batchIdentifier);
      if (!batch) {
        return res.status(404).json({ success: false, error: 'Batch not found' });
      }

      const data = req.body || {};
      const signatory = data.signatory || `${actor.name} (TPS Coordinator)`;
      const category = batch.category || 'TPS Basics';
      const levelLabel = category === 'TPS Advance' ? 'TPS Advance (GL / AM / DM)' : 'TPS Basics (AE & TL)';
      const reqEmpNos = (data.emp_nos || []).map((x) => String(x).trim().toUpperCase()).filter(Boolean);
      const todayStr = new Date().toISOString().slice(0, 10);

      const certifiedList = await withTransactionFn(async (client) => {
        const execQ = (sql, params) => client.query(sql, params);
        let enrollRows;
        if (reqEmpNos.length > 0) {
          const er = await execQ(
            'SELECT emp_id, emp_no, emp_name FROM batch_enrollments WHERE (batch_id = $1 OR batch_code = $2) AND UPPER(emp_no) = ANY($3::text[])',
            [batch.id, batch.batch_code, reqEmpNos]
          );
          enrollRows = er.rows || [];
        } else {
          const er = await execQ(
            'SELECT emp_id, emp_no, emp_name FROM batch_enrollments WHERE batch_id = $1 OR batch_code = $2',
            [batch.id, batch.batch_code]
          );
          enrollRows = er.rows || [];
        }

        const doneNos = [];
        for (const er of enrollRows) {
          if (category === 'TPS Advance') {
            await execQ(
              'UPDATE employees SET tps_advance_certified = 1, champion_certified = 1, current_level = 3, target_level = 4, training_status = 2 WHERE id = $1',
              [er.emp_id]
            );
          } else {
            await execQ(
              'UPDATE employees SET tps_basic_certified = 1, practitioner_certified = 1, current_level = 2, target_level = 3, training_status = 2 WHERE id = $1',
              [er.emp_id]
            );
          }

          await execQ(
            "UPDATE batch_enrollments SET completion_status = 'Certified' WHERE (batch_id = $1 OR batch_code = $2) AND emp_id = $3",
            [batch.id, batch.batch_code, er.emp_id]
          );

          await execQ(
            "UPDATE department_nominations SET status = 'Training Completed', batch_code = $1 WHERE UPPER(emp_no) = $2",
            [batch.batch_code, String(er.emp_no).toUpperCase()]
          );

          const exCert = await execQ(
            'SELECT id FROM certifications WHERE emp_id = $1 AND batch_code = $2 AND level_name = $3',
            [er.emp_id, batch.batch_code, levelLabel]
          );
          if (!exCert.rows?.length) {
            const rnd = Math.floor(10 + Math.random() * 90);
            const certNo = `TIEI/${category === 'TPS Advance' ? 'ADV' : 'BSC'}/2026/${er.emp_no}-${rnd}`;
            await execQ(
              `INSERT INTO certifications (cert_no, emp_id, emp_name, level_name, issue_date, signatory, status, batch_code)
               VALUES ($1, $2, $3, $4, $5, $6, 'Active', $7)`,
              [certNo, er.emp_id, er.emp_name, levelLabel, todayStr, signatory, batch.batch_code]
            );
          }
          doneNos.push(er.emp_no);
        }

        const remRes = await execQ(
          "SELECT COUNT(*)::int AS cnt FROM batch_enrollments WHERE (batch_id = $1 OR batch_code = $2) AND completion_status != 'Certified'",
          [batch.id, batch.batch_code]
        );
        if (doneNos.length > 0 && intVal(remRes.rows?.[0]?.cnt) === 0) {
          await execQ("UPDATE training_batches SET status = 'Completed' WHERE id = $1", [batch.id]);
        }

        return doneNos;
      });

      res.json({
        success: true,
        batch_code: batch.batch_code,
        category,
        certified_count: certifiedList.length,
        certified_emp_nos: certifiedList,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
