import { Router } from 'express';
import { getEnvConfig } from '../config/env.js';
import { query as defaultQuery, withTransaction as defaultWithTransaction } from '../db/pool.js';
import { fetchAndSyncFromApi, syncEmployeesData } from '../services/empSync.js';
import { fetchAndSyncKaizensFromApi } from '../services/kaizenSync.js';
import { intVal } from '../services/domainHelper.js';

/**
 * Factory for HRMS Employee & Kaizen Suggestion synchronization routes.
 */
export function createSyncRouter({
  queryFn = defaultQuery,
  withTransactionFn = defaultWithTransaction,
  fetchEmpSyncFn = fetchAndSyncFromApi,
  syncEmpDataFn = syncEmployeesData,
  fetchKaizenSyncFn = fetchAndSyncKaizensFromApi,
} = {}) {
  const router = Router();

  router.post('/employees/sync', async (req, res) => {
    const cfg = getEnvConfig();
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    const apiUrl = String(data.api_url || cfg.empApiUrl || '').trim();
    const authToken = data.auth_token || data.api_key || cfg.empApiKey;
    const headers = data.headers || cfg.empApiHeaders;

    if (!apiUrl && !cfg.localFallbackFile) {
      return res.status(400).json({
        success: false,
        error: 'Employee API URL is not configured. Set TIEI_EMP_API_URL in .env.',
      });
    }

    try {
      const result = await fetchEmpSyncFn({
        apiUrl: apiUrl || null,
        authHeader: authToken,
        customHeaders: headers,
        queryFn: queryFn === defaultQuery ? null : queryFn,
        withTransactionFn,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ success: false, error: err.message });
    }
  });

  router.post('/employees/import', async (req, res) => {
    const payload = req.body;
    if (!payload) {
      return res.status(400).json({ success: false, error: 'Empty JSON body.' });
    }
    try {
      const result = await syncEmpDataFn(payload, 'Direct JSON Push', {
        queryFn: queryFn === defaultQuery ? null : queryFn,
        withTransactionFn,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  router.get('/employees/sync/status', async (_req, res, next) => {
    try {
      const cfg = getEnvConfig();
      const rowRes = await queryFn(
        'SELECT MAX(last_synced_at) AS last_synced, COUNT(*)::int AS total FROM employees'
      );
      const row = rowRes.rows?.[0] || {};
      res.json({
        api_url_configured: Boolean(cfg.empApiUrl),
        api_url: cfg.empApiUrl || '',
        auto_sync_enabled: Boolean(cfg.autoSyncOnStartup),
        dynamic_login_sync: Boolean(cfg.dynamicLoginSync),
        last_synced_at: row.last_synced || null,
        total_employees: intVal(row.total),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/kaizens/sync', async (req, res) => {
    const cfg = getEnvConfig();
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    const apiUrl = String(data.api_url || cfg.kaizenApiUrl || '').trim();
    const authToken = data.auth_token || data.api_key || cfg.kaizenApiKey;
    const headers = data.headers || cfg.kaizenApiHeaders;

    if (!apiUrl && !cfg.kaizenLocalFallbackFile) {
      return res.status(400).json({
        success: false,
        error: 'Kaizen API URL is not configured. Set TIEI_KAIZEN_API_URL in .env.',
      });
    }

    try {
      const result = await fetchKaizenSyncFn({
        apiUrl: apiUrl || null,
        authHeader: authToken,
        customHeaders: headers,
        queryFn: queryFn === defaultQuery ? null : queryFn,
        withTransactionFn,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ success: false, error: err.message });
    }
  });

  router.get('/kaizens/sync/status', async (_req, res, next) => {
    try {
      const cfg = getEnvConfig();
      const rowRes = await queryFn(
        'SELECT MAX(synced_at) AS last_synced, COUNT(*)::int AS total FROM kaizen_requests'
      );
      const empCountRes = await queryFn(
        'SELECT COUNT(*)::int AS cnt FROM employees WHERE kaizens_submitted > 0'
      );
      const row = rowRes.rows?.[0] || {};
      const empRow = empCountRes.rows?.[0] || {};
      res.json({
        api_url_configured: Boolean(cfg.kaizenApiUrl),
        api_url: cfg.kaizenApiUrl || '',
        last_synced_at: row.last_synced || null,
        total_kaizen_requests: intVal(row.total),
        employees_with_kaizens: intVal(empRow.cnt),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
