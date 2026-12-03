import jwt from 'jsonwebtoken';
import { getEnvConfig } from '../config/env.js';
import { isTpsAdminUser } from '../services/domainHelper.js';

/**
 * Extracts optional JWT payload if a valid Bearer token is present on Authorization header.
 */
export function tryDecodeJwt(req) {
  const auth = req.headers?.authorization || '';
  if (!auth.toLowerCase().startsWith('bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  try {
    const cfg = getEnvConfig();
    return jwt.verify(token, cfg.jwtSecret);
  } catch {
    return null;
  }
}

/**
 * Resolves the calling actor's emp_no, role, and verified DB record (if available).
 */
export async function resolveActor(req, queryFn) {
  const jwtPayload = tryDecodeJwt(req);
  const body = req.body && typeof req.body === 'object' ? req.body : {};

  let empNo =
    req.headers['x-user-emp-no'] ||
    jwtPayload?.emp_no ||
    body.user_emp_no ||
    body.admin_emp_no ||
    req.query?.viewer_emp_no ||
    null;

  let role =
    req.headers['x-user-role'] ||
    jwtPayload?.hierarchy_role ||
    body.user_role ||
    null;

  let name = jwtPayload?.name || body.created_by || 'TPS Coordinator';

  if (empNo && queryFn) {
    const res = await queryFn(
      'SELECT id, emp_no, name, hierarchy_role, hierarchy_rank FROM employees WHERE UPPER(emp_no) = $1',
      [String(empNo).trim().toUpperCase()]
    );
    if (res.rows?.length) {
      role = res.rows[0].hierarchy_role;
      name = res.rows[0].name;
      empNo = res.rows[0].emp_no;
    }
  }

  return {
    empNo: empNo ? String(empNo).trim().toUpperCase() : null,
    role: role ? String(role).trim() : null,
    name,
    isAdmin: isTpsAdminUser(role, empNo),
  };
}
