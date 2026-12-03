import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const BACKEND_DIR = path.resolve(__dirname, '..');
export const ROOT_DIR = path.resolve(BACKEND_DIR, '..');

// Load .env from workspace root first, then backend/.env as fallback (never overwrite explicit process.env)
for (const envPath of [path.join(ROOT_DIR, '.env'), path.join(BACKEND_DIR, '.env')]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

function loadRuntimeConfig() {
  const cfgPath = path.join(ROOT_DIR, 'runtimeConfig.json');
  if (!fs.existsSync(cfgPath)) {
    return {};
  }
  return JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
}

export const runtimeConfig = loadRuntimeConfig();

function parseBool(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const s = String(val).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function parseJsonHeaders(raw) {
  if (!raw || !String(raw).trim()) return {};
  try {
    const obj = JSON.parse(String(raw).trim());
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch {
    return {};
  }
}

export function getEnvConfig() {
  const srv = runtimeConfig.server || {};
  const dbCfg = runtimeConfig.database || {};
  const syncCfg = runtimeConfig.sync || {};
  const tpsCfg = runtimeConfig.tps || {};

  return {
    appName: runtimeConfig.appName || 'TPS Competency Portal',
    division: runtimeConfig.division || 'GD Division',
    host: process.env.HOST || srv.host || '127.0.0.1',
    port: Number(process.env.PORT || srv.backendPort || 5050),
    uploadDir: path.resolve(ROOT_DIR, process.env.TPS_UPLOAD_DIR || srv.uploadDir || 'backend/uploads'),

    pgHost: (process.env.POSTGRES_HOST || process.env.PGHOST || dbCfg.defaultHost || '').trim(),
    pgPort: Number(process.env.POSTGRES_PORT || process.env.PGPORT || dbCfg.defaultPort || 5432),
    pgDb: (process.env.POSTGRES_DB || process.env.PGDATABASE || '').trim(),
    pgUser: (process.env.POSTGRES_USER || process.env.PGUSER || '').trim(),
    pgPassword: (process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD || '').trim(),
    pgMaxPool: Number(process.env.POSTGRES_POOL_MAX || dbCfg.maxPoolSize || 10),
    pgConnTimeoutMs: Number(process.env.POSTGRES_CONN_TIMEOUT_MS || dbCfg.connectionTimeoutMillis || 5000),

    empApiUrl: (process.env.TIEI_EMP_API_URL || '').trim(),
    empApiKey: (process.env.TIEI_EMP_API_KEY || '').trim(),
    empApiHeaders: parseJsonHeaders(process.env.TIEI_EMP_API_HEADERS),

    kaizenApiUrl: (process.env.TIEI_KAIZEN_API_URL || '').trim(),
    kaizenApiKey: (process.env.TIEI_KAIZEN_API_KEY || '').trim(),
    kaizenApiHeaders: parseJsonHeaders(process.env.TIEI_KAIZEN_API_HEADERS),

    autoSyncOnStartup: parseBool(process.env.AUTO_SYNC_ON_STARTUP, syncCfg.autoSyncOnStartup ?? true),
    syncCronExpression: (process.env.SYNC_CRON_EXPRESSION || process.env.SYNC_CRON || syncCfg.cronExpression || '0 * * * *').trim(),
    dynamicLoginSync: parseBool(process.env.DYNAMIC_LOGIN_SYNC, syncCfg.dynamicLoginSync ?? true),
    apiTimeoutMs: Number(process.env.TIEI_API_TIMEOUT_MS || syncCfg.apiTimeoutMs || 45000),

    localFallbackFile: path.resolve(ROOT_DIR, process.env.LOCAL_FALLBACK_FILE || syncCfg.localFallbackFile || 'backend/data/tiei_employees_cache.json'),
    kaizenLocalFallbackFile: path.resolve(ROOT_DIR, process.env.KAIZEN_LOCAL_FALLBACK_FILE || syncCfg.kaizenLocalFallbackFile || 'backend/data/tiei_kaizens_cache.json'),

    jwtSecret: (process.env.JWT_SECRET || '').trim(),
    basicRoles: tpsCfg.basicRoles || ['AE', 'TL'],
    advanceRoles: tpsCfg.advanceRoles || ['GL', 'AM', 'DM'],
    adminRoles: tpsCfg.adminRoles || ['TPS_COORDINATOR', 'TPS_OFFICE', 'TRAINER'],
    adminEmpNos: tpsCfg.adminEmpNos || ['TPS001', '25308', '25145'],
  };
}
