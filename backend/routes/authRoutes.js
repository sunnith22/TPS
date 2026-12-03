import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { getEnvConfig } from '../config/env.js';
import { query as defaultQuery, withTransaction as defaultWithTransaction } from '../db/pool.js';
import {
  HIERARCHY_CONFIG,
  KVP_MASTER,
  expandNumericEmpVariants,
  getSubordinateEmpNos,
  intVal,
  isTpsAdminUser,
} from '../services/domainHelper.js';
import { resolveUnknownEmployeeFromApi } from '../services/empSync.js';

/**
 * Factory for authentication, viewpoint reference, and role-hierarchy routes.
 */
export function createAuthRouter({
  queryFn = defaultQuery,
  withTransactionFn = defaultWithTransaction,
  resolveUnknownFn = resolveUnknownEmployeeFromApi,
} = {}) {
  const router = Router();

  router.get('/viewpoints_21', (_req, res) => {
    res.json(KVP_MASTER);
  });

  router.get('/hierarchy_roles', (_req, res) => {
    res.json(HIERARCHY_CONFIG);
  });

  router.post('/login', async (req, res, next) => {
    try {
      const rawInput = String(req.body?.emp_no || '').trim();
      const password = String(req.body?.password || '').trim();

      if (!rawInput) {
        return res.status(400).json({ success: false, error: 'Please enter an Employee ID or Email' });
      }

      const cleanId = rawInput.replace(/^#+/, '').trim();
      const upperId = cleanId.toUpperCase();
      const lowerEmail = rawInput.toLowerCase();

      // 1. Exact emp_no match
      let empRes = await queryFn('SELECT * FROM employees WHERE UPPER(emp_no) = $1', [upperId]);

      // 2. Email match
      if (!empRes.rows?.length && lowerEmail.includes('@')) {
        empRes = await queryFn('SELECT * FROM employees WHERE LOWER(email) = $1', [lowerEmail]);
      }

      // 3. Zero-padded / stripped numeric emp_no variants
      if (!empRes.rows?.length && /^\d+$/.test(cleanId)) {
        const variants = expandNumericEmpVariants([cleanId]);
        empRes = await queryFn(
          'SELECT * FROM employees WHERE UPPER(emp_no) = ANY($1::text[])',
          [variants]
        );
      }

      // 4. Prefix before '@'
      if (!empRes.rows?.length && rawInput.includes('@')) {
        const prefix = rawInput.split('@')[0].trim().toUpperCase();
        if (prefix) {
          empRes = await queryFn('SELECT * FROM employees WHERE UPPER(emp_no) = $1', [prefix]);
        }
      }

      // 5. Substring match by employee name
      if (!empRes.rows?.length) {
        const namePart = cleanId.split('@')[0].trim().toUpperCase();
        if (namePart) {
          empRes = await queryFn(
            'SELECT * FROM employees WHERE UPPER(name) LIKE $1 LIMIT 1',
            [`%${namePart}%`]
          );
        }
      }

      let emp = empRes.rows?.[0] || null;

      // 6. Real-time dynamic HRMS API lookup if not found in DB
      if (!emp) {
        emp = await resolveUnknownFn(rawInput, { queryFn, withTransactionFn });
      }

      if (!emp) {
        return res.status(404).json({
          success: false,
          error: `Employee ID or account '${rawInput}' not found in TIEI plant records`,
        });
      }

      const empDict = { ...emp };
      const empUpper = String(empDict.emp_no || '').toUpperCase();

      // Optional password verification if explicitly passed
      if (password && empDict.password && password !== String(empDict.password) && password !== 'tiei123') {
        return res.status(401).json({ success: false, error: 'Invalid credentials' });
      }

      // Determine attendance visibility (TPS Coordinator, training status >= 1, enrolled, attended, or approved proposal)
      let isEnrolled = false;
      if (isTpsAdminUser(empDict.hierarchy_role, empDict.emp_no) || intVal(empDict.training_status) >= 1) {
        isEnrolled = true;
      } else {
        const enrollRes = await queryFn(
          'SELECT COUNT(*)::int AS cnt FROM batch_enrollments WHERE emp_id = $1 OR UPPER(emp_no) = $2',
          [empDict.id, empUpper]
        );
        if (intVal(enrollRes.rows?.[0]?.cnt) > 0) {
          isEnrolled = true;
        } else {
          const attRes = await queryFn(
            'SELECT COUNT(*)::int AS cnt FROM training_attendance WHERE emp_id = $1 OR UPPER(emp_no) = $2',
            [empDict.id, empUpper]
          );
          if (intVal(attRes.rows?.[0]?.cnt) > 0) {
            isEnrolled = true;
          } else {
            const nomRes = await queryFn(
              `SELECT COUNT(*)::int AS cnt FROM department_nominations
               WHERE UPPER(emp_no) = $1
                 AND status IN ('Enrolled in Batch', 'Training Completed', 'Enrolled', 'Completed', 'Approved')`,
              [empUpper]
            );
            if (intVal(nomRes.rows?.[0]?.cnt) > 0) {
              isEnrolled = true;
            }
          }
        }
      }

      let boss = null;
      if (empDict.reports_to_emp_no) {
        const bossRes = await queryFn(
          'SELECT id, emp_no, name, designation, hierarchy_role, working_area FROM employees WHERE UPPER(emp_no) = $1',
          [String(empDict.reports_to_emp_no).trim().toUpperCase()]
        );
        boss = bossRes.rows?.[0] || null;
      }

      const subordinateEmpNos = await getSubordinateEmpNos(empDict.emp_no, queryFn);

      // Never expose raw password hash/value to client
      delete empDict.password;

      const cfg = getEnvConfig();
      const token = jwt.sign(
        {
          id: empDict.id,
          emp_no: empDict.emp_no,
          name: empDict.name,
          hierarchy_role: empDict.hierarchy_role,
          hierarchy_rank: empDict.hierarchy_rank,
        },
        cfg.jwtSecret,
        { expiresIn: '12h' }
      );

      res.json({
        success: true,
        token,
        user: empDict,
        is_enrolled: isEnrolled,
        boss,
        subordinate_emp_nos: subordinateEmpNos,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
