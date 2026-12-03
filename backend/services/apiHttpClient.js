import fs from 'node:fs/promises';
import path from 'node:path';
import axios from 'axios';
import { getEnvConfig } from '../config/env.js';

/**
 * Formats Authorization header from raw token or pre-prefixed auth string.
 * @param {string|null|undefined} authHeader
 * @returns {string|null}
 */
export function formatAuthorizationHeader(authHeader) {
  const token = String(authHeader || '').trim();
  if (!token) return null;
  const lower = token.toLowerCase();
  if (lower.startsWith('bearer ') || lower.startsWith('basic ') || lower.startsWith('token ')) {
    return token;
  }
  return `Bearer ${token}`;
}

async function readLocalFallback(fallbackFile, label, reason = null) {
  const raw = await fs.readFile(fallbackFile, 'utf8');
  const parsed = JSON.parse(raw);
  const basename = path.basename(fallbackFile);
  const sourceLabel = reason
    ? `Local Fallback Cache (API offline: ${reason})`
    : `Local Cache: ${basename}`;
  return { records: parsed, sourceLabel };
}

/**
 * Shared HTTP JSON GET client using Axios with Bearer auth, custom headers,
 * timeout, and optional local JSON cache fallback when remote API is offline.
 */
export async function fetchJsonFromApi({
  apiUrl,
  authHeader = null,
  customHeaders = null,
  timeoutMs = null,
  fallbackFile = null,
  label = 'TIEI API',
  httpClient = axios,
} = {}) {
  const cfg = getEnvConfig();
  const cleanUrl = String(apiUrl || '').trim();
  const resolvedTimeout = Number(timeoutMs || cfg.apiTimeoutMs || 45000);

  if (!cleanUrl) {
    if (fallbackFile) {
      try {
        await fs.access(fallbackFile);
        return await readLocalFallback(fallbackFile, label);
      } catch {
        // Fallback file does not exist
      }
    }
    throw new Error(`${label} URL is not configured.`);
  }

  const headers = {
    'User-Agent': 'TIEI-TPS-Backend/2.0',
    Accept: 'application/json',
  };

  const formattedAuth = formatAuthorizationHeader(authHeader);
  if (formattedAuth) {
    headers.Authorization = formattedAuth;
  }

  if (customHeaders && typeof customHeaders === 'object') {
    Object.assign(headers, customHeaders);
  }

  try {
    const response = await httpClient.get(cleanUrl, {
      headers,
      timeout: resolvedTimeout,
      validateStatus: () => true,
    });

    if (response.status !== 200) {
      const msg = typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data || {});
      throw new Error(`HTTP Error ${response.status} connecting to ${label}: ${msg}`);
    }

    const records = typeof response.data === 'string'
      ? JSON.parse(response.data)
      : response.data;

    if (fallbackFile) {
      try {
        await fs.mkdir(path.dirname(fallbackFile), { recursive: true });
        await fs.writeFile(fallbackFile, JSON.stringify(records, null, 2), 'utf8');
      } catch {
        // Non-fatal cache write error
      }
    }

    return { records, sourceLabel: cleanUrl };
  } catch (err) {
    // Only fall back to local cache for network/transport failures, matching Python URLError handling
    const isHttpError = String(err.message || '').startsWith('HTTP Error ');
    if (!isHttpError && fallbackFile) {
      try {
        await fs.access(fallbackFile);
        return await readLocalFallback(fallbackFile, label, err.message);
      } catch {
        // No readable fallback cache
      }
    }
    if (isHttpError) {
      throw err;
    }
    throw new Error(`Connection failed to '${cleanUrl}': ${err.message}`);
  }
}
