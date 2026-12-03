import cron from 'node-cron';
import { getEnvConfig } from '../config/env.js';
import { fetchAndSyncFromApi } from './empSync.js';
import { fetchAndSyncKaizensFromApi } from './kaizenSync.js';

let scheduledTask = null;

/**
 * Executes a single Employee + Kaizen synchronization cycle from configured .env APIs.
 */
export async function runSyncCycle({ logFn = console.log, warnFn = console.warn } = {}) {
  const cfg = getEnvConfig();
  const summary = { empResult: null, kaizenResult: null };

  if (cfg.empApiUrl || cfg.localFallbackFile) {
    try {
      const empResult = await fetchAndSyncFromApi();
      summary.empResult = empResult;
      if (empResult.success) {
        logFn(
          `[TIEI EMP SYNC] Synced ${empResult.valid_processed} employees ` +
          `(+${empResult.new_inserted} new, ${empResult.updated} updated) from ${empResult.source}.`
        );
      }
    } catch (err) {
      warnFn(`[TIEI EMP SYNC WARNING] Sync skipped/failed: ${err.message}`);
    }
  }

  if (cfg.kaizenApiUrl || cfg.kaizenLocalFallbackFile) {
    try {
      const kaizenResult = await fetchAndSyncKaizensFromApi();
      summary.kaizenResult = kaizenResult;
      if (kaizenResult.success) {
        logFn(
          `[TIEI KAIZEN SYNC] Synced ${kaizenResult.valid_processed} suggestions ` +
          `(+${kaizenResult.new_inserted} new, ${kaizenResult.updated} updated, ` +
          `${kaizenResult.matched_employees} matched).`
        );
      }
    } catch (err) {
      warnFn(`[TIEI KAIZEN SYNC WARNING] Sync skipped/failed: ${err.message}`);
    }
  }

  return summary;
}

/**
 * Starts the node-cron hourly sync scheduler and optional startup sync.
 */
export function startSyncScheduler({
  runStartupSync = true,
  cronExpression = null,
  logFn = console.log,
  warnFn = console.warn,
} = {}) {
  const cfg = getEnvConfig();
  const expr = String(cronExpression || cfg.syncCronExpression || '0 * * * *').trim();

  if (runStartupSync && cfg.autoSyncOnStartup) {
    // Non-blocking startup sync so Express starts listening promptly
    setImmediate(() => {
      runSyncCycle({ logFn, warnFn }).catch((err) => {
        warnFn(`[SYNC STARTUP WARNING] ${err.message}`);
      });
    });
  }

  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }

  if (!cron.validate(expr)) {
    warnFn(`[SYNC SCHEDULER] Invalid cron expression "${expr}"; periodic sync disabled.`);
    return null;
  }

  scheduledTask = cron.schedule(expr, () => {
    runSyncCycle({ logFn, warnFn }).catch((err) => {
      warnFn(`[SYNC CRON WARNING] ${err.message}`);
    });
  });

  logFn(`[TIEI SYNC SCHEDULER] Active via node-cron (Schedule: "${expr}").`);
  return scheduledTask;
}

export function stopSyncScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
