import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { getEnvConfig } from '../config/env.js';
import { query as defaultQuery, withTransaction as defaultWithTransaction } from '../db/pool.js';
import {
  getSubordinateEmpNos,
  intVal,
  isTpsAdminUser,
  numVal,
} from '../services/domainHelper.js';

const ALLOWED_JOURNEY_FIELDS = new Set([
  'training_status',
  'pre_test_score',
  'post_test_score',
  'assignment_status',
  'presentation_mgr',
  'presentation_vp',
  'presentation_dmd',
  'practitioner_certified',
  'jishuken_1',
  'jishuken_2',
  'champion_eval',
  'champion_certified',
  'current_level',
  'target_level',
]);

const ALLOWED_AVATAR_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

function createUploadMiddlewares(uploadDir) {
  const avatarDir = path.join(uploadDir, 'avatars');
  fs.mkdirSync(uploadDir, { recursive: true });
  fs.mkdirSync(avatarDir, { recursive: true });

  const avatarStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, avatarDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase().replace('.', '') || 'png';
      const ident = String(req.params.empIdentifier || req.body?.emp_no || req.body?.emp_id || 'emp')
        .replace(/[^a-zA-Z0-9_-]/g, '');
      cb(null, `avatar_${ident}_${Date.now()}.${ext}`);
    },
  });

  const evidenceStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const cleanName = path.basename(file.originalname || 'evidence.pdf').replace(/\s+/g, '_');
      const empId = String(req.params.empId || 'emp').replace(/[^a-zA-Z0-9_-]/g, '');
      const stepNum = String(req.body?.step_num || 1).replace(/[^0-9]/g, '');
      cb(null, `emp${empId}_step${stepNum}_${Date.now()}_${cleanName}`);
    },
  });

  const avatarUpload = multer({ storage: avatarStorage, limits: { fileSize: 10 * 1024 * 1024 } });
  const evidenceUpload = multer({ storage: evidenceStorage, limits: { fileSize: 25 * 1024 * 1024 } });
  return { avatarUpload, evidenceUpload, avatarDir, uploadDir };
}

function tryUnlinkLocalUpload(uploadDir, fileUrl) {
  if (!fileUrl || !String(fileUrl).startsWith('/static/uploads/')) return;
  const rel = String(fileUrl).replace(/^\/static\/uploads\//, '');
  const fullPath = path.join(uploadDir, rel);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup failure
    }
  }
}

/**
 * Factory for employee directory, detail dossier, journey updates, avatars,
 * step evidence, Komarigoto challenges, and promotion readiness routes.
 */
export function createEmployeeRouter({
  queryFn = defaultQuery,
  withTransactionFn = defaultWithTransaction,
  uploadDir = null,
} = {}) {
  const router = Router();
  const cfg = getEnvConfig();
  const resolvedUploadDir = uploadDir || cfg.uploadDir;
  const { avatarUpload, evidenceUpload } = createUploadMiddlewares(resolvedUploadDir);

  router.get('/employees', async (req, res, next) => {
    try {
      const supervisor = req.query.supervisor || req.query.current_user;
      const includeSelf = String(req.query.include_self ?? 'true').toLowerCase() === 'true';
      const area = req.query.area;
      const search = req.query.search;
      const level = req.query.level;
      const role = req.query.role;
      const category = req.query.category;
      const eligibleOnly = String(req.query.eligible_only ?? 'false').toLowerCase() === 'true';

      let allowedEmpNos = null;
      if (supervisor) {
        const supClean = String(supervisor).trim();
        const userRes = await queryFn(
          'SELECT emp_no, hierarchy_role FROM employees WHERE UPPER(emp_no) = $1',
          [supClean.toUpperCase()]
        );
        const userRow = userRes.rows?.[0] || null;
        const uRole = userRow?.hierarchy_role || null;
        if (!isTpsAdminUser(uRole, supClean)) {
          const baseEmp = userRow?.emp_no || supClean;
          const subNos = await getSubordinateEmpNos(baseEmp, queryFn);
          if (includeSelf && !subNos.includes(baseEmp)) {
            subNos.unshift(baseEmp);
          }
          allowedEmpNos = subNos;
        }
      }

      if (allowedEmpNos !== null && allowedEmpNos.length === 0) {
        return res.json([]);
      }

      const conditions = ['1=1'];
      const params = [];
      let idx = 1;

      if (allowedEmpNos !== null) {
        conditions.push(`emp_no = ANY($${idx}::text[])`);
        params.push(allowedEmpNos);
        idx += 1;
      }
      if (area && area !== 'ALL') {
        conditions.push(`working_area = $${idx}`);
        params.push(area);
        idx += 1;
      }
      if (level && level !== 'ALL') {
        conditions.push(`current_level = $${idx}`);
        params.push(Number.parseInt(level, 10));
        idx += 1;
      }
      if (role && role !== 'ALL') {
        conditions.push(`hierarchy_role = $${idx}`);
        params.push(role);
        idx += 1;
      }
      if (category === 'TPS Basics') {
        conditions.push("hierarchy_role IN ('AE', 'TL')");
      } else if (category === 'TPS Advance') {
        conditions.push("hierarchy_role IN ('GL', 'AM', 'DM')");
      } else if (eligibleOnly) {
        conditions.push("hierarchy_role IN ('AE', 'TL', 'GL', 'AM', 'DM')");
      }

      if (search) {
        const sq = `%${String(search).trim().toUpperCase()}%`;
        conditions.push(
          `(UPPER(COALESCE(name, '')) LIKE $${idx} OR UPPER(COALESCE(emp_no, '')) LIKE $${idx + 1} OR UPPER(COALESCE(boss_name, '')) LIKE $${idx + 2} OR UPPER(COALESCE(working_area, '')) LIKE $${idx + 3})`
        );
        params.push(sq, sq, sq, sq);
        idx += 4;
      }

      const sql = `SELECT * FROM employees WHERE ${conditions.join(' AND ')} ORDER BY hierarchy_rank ASC, name ASC`;
      const result = await queryFn(sql, params);
      const clean = (result.rows || []).map(({ password: _pw, ...rest }) => rest);
      res.json(clean);
    } catch (err) {
      next(err);
    }
  });

  router.get('/employees/:empId', async (req, res, next) => {
    try {
      const empId = Number.parseInt(req.params.empId, 10);
      if (!Number.isFinite(empId)) {
        return res.status(400).json({ error: 'Invalid employee ID' });
      }

      const empRes = await queryFn('SELECT * FROM employees WHERE id = $1', [empId]);
      if (!empRes.rows?.length) {
        return res.status(404).json({ error: 'Not found' });
      }

      const empDict = { ...empRes.rows[0] };
      delete empDict.password;

      const [chalRes, certRes, kaizenRes, evRes, subNos] = await Promise.all([
        queryFn('SELECT * FROM komarigoto WHERE emp_id = $1 ORDER BY id DESC', [empId]),
        queryFn('SELECT * FROM certifications WHERE emp_id = $1 ORDER BY id DESC', [empId]),
        queryFn('SELECT * FROM kaizen_requests WHERE emp_id = $1 ORDER BY id DESC', [empId]),
        queryFn('SELECT * FROM step_evidence WHERE emp_id = $1 ORDER BY step_num ASC, id DESC', [empId]),
        getSubordinateEmpNos(empDict.emp_no, queryFn),
      ]);

      empDict.subordinates_count = subNos.length;
      empDict.subordinate_emp_nos = subNos;
      empDict.challenges = chalRes.rows || [];
      empDict.certifications = certRes.rows || [];
      empDict.kaizen_history = kaizenRes.rows || [];
      empDict.evidence = evRes.rows || [];

      res.json(empDict);
    } catch (err) {
      next(err);
    }
  });

  router.post('/employees/:empId/journey_update', async (req, res, next) => {
    try {
      const empId = Number.parseInt(req.params.empId, 10);
      if (!Number.isFinite(empId)) {
        return res.status(400).json({ error: 'Invalid employee ID' });
      }

      const field = req.body?.field;
      const val = req.body?.value;

      if (!ALLOWED_JOURNEY_FIELDS.has(field)) {
        return res.status(400).json({ error: 'Invalid field' });
      }

      const updatedEmp = await withTransactionFn(async (client) => {
        const execQ = (sql, params) => client.query(sql, params);
        await execQ(`UPDATE employees SET ${field} = $1 WHERE id = $2`, [val, empId]);

        const empRes = await execQ('SELECT * FROM employees WHERE id = $1', [empId]);
        if (!empRes.rows?.length) return null;
        const emp = empRes.rows[0];

        if (
          intVal(emp.presentation_mgr) === 2 &&
          intVal(emp.presentation_vp) === 2 &&
          intVal(emp.practitioner_certified) === 0
        ) {
          await execQ(
            'UPDATE employees SET practitioner_certified = 1, tps_basic_certified = 1, current_level = 2, target_level = 3 WHERE id = $1',
            [empId]
          );
          const certNo = `TIEI/TPS/2026/${String(empId).padStart(3, '0')}`;
          const today = new Date().toISOString().slice(0, 10);
          await execQ(
            `INSERT INTO certifications (cert_no, emp_id, emp_name, level_name, issue_date, signatory, status)
             VALUES ($1, $2, $3, 'Level 2 - TPS Practitioner', $4, 'Antony John Sudhakar P (VP)', 'Active')
             ON CONFLICT (cert_no) DO NOTHING`,
            [certNo, empId, emp.name, today]
          );
        }

        const freshRes = await execQ('SELECT * FROM employees WHERE id = $1', [empId]);
        return freshRes.rows?.[0] || null;
      });

      if (!updatedEmp) {
        return res.status(404).json({ error: 'Not found' });
      }
      const { password: _pw, ...clean } = updatedEmp;
      res.json(clean);
    } catch (err) {
      next(err);
    }
  });

  async function findEmployeeByIdentifier(identifier) {
    const clean = String(identifier || '').trim();
    if (!clean) return null;
    if (/^\d+$/.test(clean)) {
      const r = await queryFn(
        'SELECT * FROM employees WHERE id = $1 OR UPPER(emp_no) = $2',
        [Number.parseInt(clean, 10), clean.toUpperCase()]
      );
      if (r.rows?.length) return r.rows[0];
    }
    const r2 = await queryFn('SELECT * FROM employees WHERE UPPER(emp_no) = $1', [clean.toUpperCase()]);
    return r2.rows?.[0] || null;
  }

  async function handleAvatarDelete(req, res, next) {
    try {
      const identifier = req.params.empIdentifier || req.query.emp_no || req.query.emp_id || req.body?.emp_no || req.body?.emp_id;
      if (!identifier) {
        return res.status(400).json({ success: false, error: 'Employee identifier (emp_no or emp_id) is required' });
      }
      const emp = await findEmployeeByIdentifier(identifier);
      if (!emp) {
        return res.status(404).json({ success: false, error: `Employee '${identifier}' not found in master records` });
      }
      tryUnlinkLocalUpload(resolvedUploadDir, emp.avatar);
      await queryFn('UPDATE employees SET avatar = NULL WHERE id = $1', [emp.id]);
      res.json({
        success: true,
        message: 'Profile photo removed successfully',
        avatar_url: null,
        emp_no: emp.emp_no,
      });
    } catch (err) {
      next(err);
    }
  }

  async function handleAvatarUpload(req, res, next) {
    try {
      const identifier =
        req.params.empIdentifier ||
        req.body?.emp_no ||
        req.body?.emp_id ||
        req.query.emp_no ||
        req.query.emp_id;
      if (!identifier) {
        return res.status(400).json({ success: false, error: 'Employee identifier (emp_no or emp_id) is required' });
      }
      const emp = await findEmployeeByIdentifier(identifier);
      if (!emp) {
        return res.status(404).json({ success: false, error: `Employee '${identifier}' not found in master records` });
      }
      if (!req.file) {
        return res.status(400).json({ success: false, error: "No file uploaded. Expected 'file' parameter." });
      }

      const ext = path.extname(req.file.originalname || '').toLowerCase().replace('.', '');
      if (!ALLOWED_AVATAR_EXTS.has(ext)) {
        try {
          fs.unlinkSync(req.file.path);
        } catch {
          // ignore
        }
        return res.status(400).json({
          success: false,
          error: `Invalid image format '.${ext}'. Allowed: ${[...ALLOWED_AVATAR_EXTS].join(', ')}`,
        });
      }

      tryUnlinkLocalUpload(resolvedUploadDir, emp.avatar);
      const fileUrl = `/static/uploads/avatars/${req.file.filename}`;
      await queryFn('UPDATE employees SET avatar = $1 WHERE id = $2', [fileUrl, emp.id]);

      res.json({
        success: true,
        avatar_url: fileUrl,
        emp_no: emp.emp_no,
        filename: req.file.filename,
        storage_path: req.file.path,
        message: `Profile photo updated successfully for employee #${emp.emp_no}`,
      });
    } catch (err) {
      next(err);
    }
  }

  router.post('/profile/avatar', avatarUpload.single('file'), handleAvatarUpload);
  router.delete('/profile/avatar', handleAvatarDelete);
  router.post('/employees/:empIdentifier/avatar', avatarUpload.single('file'), handleAvatarUpload);
  router.delete('/employees/:empIdentifier/avatar', handleAvatarDelete);

  router.get('/employees/:empId/evidence', async (req, res, next) => {
    try {
      const empId = Number.parseInt(req.params.empId, 10);
      if (!Number.isFinite(empId)) {
        return res.status(400).json({ error: 'Invalid employee ID' });
      }
      const rows = await queryFn(
        'SELECT * FROM step_evidence WHERE emp_id = $1 ORDER BY step_num ASC, id DESC',
        [empId]
      );
      res.json(rows.rows || []);
    } catch (err) {
      next(err);
    }
  });

  router.post('/employees/:empId/evidence', evidenceUpload.single('file'), async (req, res, next) => {
    try {
      const empId = Number.parseInt(req.params.empId, 10);
      if (!Number.isFinite(empId)) {
        return res.status(400).json({ error: 'Invalid employee ID' });
      }

      const stepNum = Number.parseInt(req.body?.step_num ?? 1, 10) || 1;
      const stepTitle = String(req.body?.step_title || '');
      const remarks = String(req.body?.remarks || '');
      let filename = req.body?.filename || `Evidence_Step_${stepNum}.pdf`;
      let fileUrl = req.body?.file_url || `/static/uploads/${filename}`;
      let fileSize = req.body?.file_size || '124 KB';

      if (req.file) {
        filename = req.file.originalname;
        fileUrl = `/static/uploads/${req.file.filename}`;
        fileSize = `${(req.file.size / 1024).toFixed(1)} KB`;
      }

      const nowIso = new Date().toISOString();
      const inserted = await queryFn(
        `INSERT INTO step_evidence (emp_id, step_num, step_title, filename, file_url, file_size, uploaded_at, remarks)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [empId, stepNum, stepTitle, filename, fileUrl, fileSize, nowIso, remarks]
      );
      res.json(inserted.rows?.[0] || {});
    } catch (err) {
      next(err);
    }
  });

  router.post('/komarigoto', async (req, res, next) => {
    try {
      const d = req.body || {};
      const empId = Number.parseInt(d.emp_id, 10);
      const inserted = await withTransactionFn(async (client) => {
        const ins = await client.query(
          `INSERT INTO komarigoto (
             emp_id, challenge, category, current_condition, target_condition,
             impact, priority, viewpoints_21, countermeasures, feasibility, unfeasible_reason, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           RETURNING id`,
          [
            empId,
            d.challenge || '',
            d.category || 'P',
            d.current_condition || '',
            d.target_condition || '',
            d.impact || '',
            intVal(d.priority, 1),
            d.viewpoints_21 || '',
            d.countermeasures || '',
            d.feasibility || 'Feasible',
            d.unfeasible_reason || '',
            d.status || 'Identified',
          ]
        );
        await client.query(
          'UPDATE employees SET assignment_status = 2 WHERE id = $1 AND COALESCE(assignment_status, 0) < 2',
          [empId]
        );
        return ins.rows?.[0]?.id;
      });
      res.json({ success: true, id: inserted });
    } catch (err) {
      next(err);
    }
  });

  router.get('/promotion_readiness/:empId', async (req, res, next) => {
    try {
      const empId = Number.parseInt(req.params.empId, 10);
      if (!Number.isFinite(empId)) {
        return res.status(400).json({ error: 'Invalid employee ID' });
      }

      const empRes = await queryFn('SELECT * FROM employees WHERE id = $1', [empId]);
      if (!empRes.rows?.length) {
        return res.status(404).json({ error: 'Not found' });
      }
      const emp = empRes.rows[0];
      const targetLevel = intVal(emp.target_level, 2);
      const gaps = [];

      if (targetLevel === 2) {
        gaps.push({
          item: 'TPS Intermediate Training',
          required: 'Completed (100%)',
          actual: intVal(emp.training_status) < 2 ? 'Pending' : 'Completed',
          met: intVal(emp.training_status) >= 2,
        });
        const postScore = numVal(emp.post_test_score);
        gaps.push({
          item: 'Post-Training Test Score',
          required: '>= 70%',
          actual: `${postScore}%`,
          met: postScore >= 70,
        });
        gaps.push({
          item: 'Action Learning (KOMARIGOTO & 21 KVP)',
          required: 'Submitted & Verified',
          actual: intVal(emp.assignment_status) < 2 ? 'Not Submitted' : 'Submitted',
          met: intVal(emp.assignment_status) >= 2,
        });
        const presMet = intVal(emp.presentation_mgr) >= 2 && intVal(emp.presentation_vp) >= 2;
        gaps.push({
          item: 'Board Presentation to MGR & VP',
          required: 'Completed',
          actual: presMet ? 'Completed' : 'Pending Leadership Review',
          met: presMet,
        });
        const kApp = intVal(emp.kaizens_approved);
        gaps.push({
          item: 'Approved Shop-Floor Kaizens',
          required: '>= 2 Kaizens',
          actual: `${kApp} Kaizens`,
          met: kApp >= 2,
        });
      } else if (targetLevel === 3) {
        const pract = intVal(emp.practitioner_certified) > 0;
        gaps.push({
          item: 'TPS Practitioner Certification',
          required: 'Certified',
          actual: pract ? 'Certified' : 'Not Certified',
          met: pract,
        });
        const j1 = intVal(emp.jishuken_1) > 0;
        gaps.push({
          item: 'Jishuken-1 Participation',
          required: 'Completed',
          actual: j1 ? 'Completed' : 'Pending',
          met: j1,
        });
        const j2 = intVal(emp.jishuken_2) > 0;
        gaps.push({
          item: 'Jishuken-2 Participation',
          required: 'Completed',
          actual: j2 ? 'Completed' : 'Pending',
          met: j2,
        });
        const champEval = numVal(emp.champion_eval);
        gaps.push({
          item: 'Master Trainer Evaluation',
          required: '>= 80%',
          actual: `${champEval}%`,
          met: champEval >= 80,
        });
        const kApp = intVal(emp.kaizens_approved);
        gaps.push({
          item: 'Approved Shop-Floor Kaizens',
          required: '>= 5 Kaizens',
          actual: `${kApp} Kaizens`,
          met: kApp >= 5,
        });
      }

      const unmetCount = gaps.filter((g) => !g.met).length;
      let eligibility = 'Not Eligible (Major Gaps Pending)';
      let statusColor = 'rose';
      if (unmetCount === 0) {
        eligibility = 'Eligible for Promotion / Level Upgrade';
        statusColor = 'emerald';
      } else if (unmetCount <= 2) {
        eligibility = 'Partially Eligible (Action Plan Required)';
        statusColor = 'amber';
      }

      res.json({
        employee: {
          id: emp.id,
          name: emp.name,
          emp_no: emp.emp_no,
          hierarchy_role: emp.hierarchy_role,
          current_level: emp.current_level,
        },
        eligible_for_promotion: unmetCount === 0,
        emp_name: emp.name,
        emp_no: emp.emp_no,
        current_level: emp.current_level,
        target_level: targetLevel,
        eligibility_status: eligibility,
        status_color: statusColor,
        gaps,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
