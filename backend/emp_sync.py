"""
TIEI Employee API Ingestion & Synchronization Engine
Integrates external TIEI HRMS / ERP Employee APIs into TPS Database.

Field Mapping:
- EMP_NO             -> employees.emp_no
- EMP_NAME           -> employees.name
- EMP_BOSS           -> employees.reports_to_emp_no
- EMP_DEPT           -> employees.dept_code
- ADD_OFFICE_MAILID  -> employees.email
- DEP_DEPTNAME       -> employees.working_area
"""

import sqlite3
import json
import os
import time
import threading
import urllib.request
import urllib.error
import ssl
from collections import defaultdict
from datetime import datetime

try:
    import config
except ImportError:
    try:
        from . import config
    except ImportError:
        import backend.config as config

def _get_table_columns(conn, table_name):
    """Cross-database helper to list existing columns for SQLite or PostgreSQL."""
    cursor = conn.cursor()
    if getattr(conn, 'is_postgres', False):
        cursor.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name = ?",
            (table_name,)
        )
        return [r['column_name'] if isinstance(r, dict) else r[0] for r in cursor.fetchall()]
    cursor.execute(f"PRAGMA table_info({table_name})")
    return [row[1] if not isinstance(row, dict) else row['name'] for row in cursor.fetchall()]

def ensure_sync_columns(conn):
    """Ensure sync and TPS category certification columns exist in employees table."""
    cursor = conn.cursor()
    cols = _get_table_columns(conn, 'employees')

    if 'email' not in cols:
        cursor.execute("ALTER TABLE employees ADD COLUMN email TEXT")
    if 'dept_code' not in cols:
        cursor.execute("ALTER TABLE employees ADD COLUMN dept_code TEXT")
    if 'last_synced_at' not in cols:
        cursor.execute("ALTER TABLE employees ADD COLUMN last_synced_at TEXT")
    if 'tps_basic_certified' not in cols:
        cursor.execute("ALTER TABLE employees ADD COLUMN tps_basic_certified INTEGER DEFAULT 0")
    if 'tps_advance_certified' not in cols:
        cursor.execute("ALTER TABLE employees ADD COLUMN tps_advance_certified INTEGER DEFAULT 0")
    conn.commit()

def sanitize_employee_record(item):
    """
    Validates and normalizes incoming TIEI API payload.
    Handles empty records, dict emails like {}, and formats employee IDs.
    """
    if not isinstance(item, dict):
        return None

    emp_no = str(item.get('EMP_NO') or item.get('emp_no') or '').strip()
    if not emp_no or emp_no.lower() in ('null', 'none', '{}'):
        return None  # Skip metadata or header objects lacking EMP_NO

    name = str(item.get('EMP_NAME') or item.get('name') or '').strip().upper()
    if not name:
        name = f"ASSOCIATE {emp_no}"

    boss_emp_no = str(item.get('EMP_BOSS') or item.get('reports_to') or '').strip()
    if boss_emp_no.lower() in ('null', 'none', '{}'):
        boss_emp_no = None

    dept_code = str(item.get('EMP_DEPT') or item.get('dept_code') or '').strip()
    if dept_code.lower() in ('null', 'none', '{}'):
        dept_code = None

    dept_name = str(item.get('DEP_DEPTNAME') or item.get('dept_name') or item.get('working_area') or '').strip()
    if not dept_name or dept_name.lower() in ('null', 'none', '{}'):
        dept_name = "PRODUCTION"

    # ADD_OFFICE_MAILID can be string or empty dict {}
    raw_email = item.get('ADD_OFFICE_MAILID') or item.get('email')
    email = ""
    if isinstance(raw_email, str):
        email = raw_email.strip().lower()

    # Optional explicit designation / role if HRMS API supplies one
    raw_desig = item.get('DESIGNATION') or item.get('EMP_DESIG') or item.get('designation') or item.get('GRADE') or ''
    explicit_desig = str(raw_desig).strip() if isinstance(raw_desig, str) and raw_desig.strip().lower() not in ('null', 'none', '{}') else ''

    return {
        "emp_no": emp_no,
        "name": name,
        "reports_to_emp_no": boss_emp_no,
        "dept_code": dept_code,
        "working_area": dept_name,
        "email": email,
        "explicit_desig": explicit_desig
    }

def _resolve_role_and_rank(emp_no, height, explicit_desig=""):
    """
    Maps employee hierarchy role and rank for TPS eligibility:
    - TPS Basics Eligible: AE, TL
    - TPS Advance Eligible: GL, AM, DM
    - Executive / Oversight (above DM): Manager (Section Manager / HOD / Director)
    - Admin: TPS_COORDINATOR
    """
    if emp_no in ('TPS001', '25308', '25145'):
        return 'TPS_COORDINATOR', 7, 'TPS Coordinator'

    d_up = (explicit_desig or '').upper().strip()
    if d_up:
        if any(k in d_up for k in ('TPS COORDINATOR', 'TPS_COORDINATOR')):
            return 'TPS_COORDINATOR', 7, 'TPS Coordinator'
        if any(k in d_up for k in ('DEPUTY MANAGER',)) or d_up in ('DM', 'DY MANAGER', 'DY. MANAGER'):
            return 'DM', 2, 'Deputy Manager'
        if any(k in d_up for k in ('ASSISTANT MANAGER', 'ASST MANAGER', 'ASST. MANAGER')) or d_up == 'AM':
            return 'AM', 3, 'Assistant Manager'
        if any(k in d_up for k in ('GROUP LEADER',)) or d_up == 'GL':
            return 'GL', 4, 'Group Leader'
        if any(k in d_up for k in ('TEAM LEADER',)) or d_up == 'TL':
            return 'TL', 5, 'Team Leader'
        if any(k in d_up for k in ('ASSOCIATE ENGINEER', 'OPERATOR', 'WORKMEN', 'GET', 'DIPLOMA')) or d_up in ('AE', 'WT'):
            return 'AE', 6, 'Associate Engineer'
        if any(k in d_up for k in ('SECTION MANAGER', 'HOD', 'GENERAL MANAGER', 'DGM', 'AGM', 'DIRECTOR', 'VP', 'MANAGER')):
            return 'Manager', 1, explicit_desig.strip()

    # Dynamic tree height fallback (when API supplies reporting tree without designations)
    if height >= 5:
        return 'Manager', 1, 'Section Manager / HOD'
    elif height == 4:
        return 'DM', 2, 'Deputy Manager'
    elif height == 3:
        return 'AM', 3, 'Assistant Manager'
    elif height == 2:
        return 'GL', 4, 'Group Leader'
    elif height == 1:
        return 'TL', 5, 'Team Leader'
    else:
        return 'AE', 6, 'Associate Engineer'

def sync_employees_data(conn, records, source_label="API"):
    """
    Safely upserts employees into local database:
    - Existing records: preserves current_level, certifications, kaizens, scores.
    - New records: inserts with default role 'AE', level 1, password 'tiei123'.
    - Resolves boss names automatically.
    """
    ensure_sync_columns(conn)
    cursor = conn.cursor()

    if not isinstance(records, list):
        if isinstance(records, dict) and 'data' in records:
            records = records['data']
        elif isinstance(records, dict) and 'records' in records:
            records = records['records']
        elif isinstance(records, dict) and 'employees' in records:
            records = records['employees']
        elif isinstance(records, dict) and ('EMP_NO' in records or 'emp_no' in records):
            records = [records]
        else:
            raise ValueError("Employee API response must be a JSON array or have a 'data' array")

    now_iso = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

    sanitized = []
    boss_lookup = {}
    for r in records:
        clean = sanitize_employee_record(r)
        if clean:
            sanitized.append(clean)
            boss_lookup[clean['emp_no']] = clean['name']

    # Also pull existing employee names into boss_lookup
    existing_emps = cursor.execute("SELECT emp_no, name, hierarchy_role FROM employees").fetchall()
    for row in existing_emps:
        r_no = row['emp_no'] if isinstance(row, dict) else row[0]
        r_name = row['name'] if isinstance(row, dict) else row[1]
        boss_lookup[r_no] = r_name

    # Build reporting tree across all records to compute dynamic hierarchy
    boss_to_subs = defaultdict(list)
    emp_map = {}
    for s in sanitized:
        emp_map[s['emp_no']] = s
        b_no = s['reports_to_emp_no']
        if b_no and b_no != s['emp_no']:
            boss_to_subs[b_no].append(s['emp_no'])

    # Compute tree heights from bottom (leaves = 0)
    height_memo = {}
    def get_height(emp_no, memo, visited=None):
        if visited is None: visited = set()
        if emp_no in memo: return memo[emp_no]
        if emp_no in visited: return 0
        visited.add(emp_no)
        children = boss_to_subs.get(emp_no, [])
        if not children:
            memo[emp_no] = 0
            return 0
        h = 1 + max(get_height(c, memo, visited.copy()) for c in children)
        memo[emp_no] = h
        return h

    for emp_no in emp_map:
        get_height(emp_no, height_memo)

    inserted = 0
    updated = 0

    for s in sanitized:
        emp_no = s['emp_no']
        name = s['name']
        boss_no = s['reports_to_emp_no']
        working_area = s['working_area']
        dept_code = s['dept_code']
        email = s['email']

        # Determine hierarchy role, rank and designation dynamically
        h = height_memo.get(emp_no, 0)
        role, rank, designation = _resolve_role_and_rank(emp_no, h, s.get('explicit_desig', ''))

        # Determine boss name string
        boss_name = None
        if boss_no and boss_no in boss_lookup:
            boss_name = f"{boss_lookup[boss_no]} (#{boss_no})"
        elif boss_no:
            boss_name = f"Reporting to #{boss_no}"

        # Check if already exists in DB (checks exact, zero-stripped, and zero-padded variants)
        variants = [emp_no]
        if emp_no.isdigit():
            stripped_v = emp_no.lstrip('0')
            if stripped_v:
                variants.append(stripped_v)
            variants.append(emp_no.zfill(5))
        variants = list(set(variants))
        placeholders = ','.join(['?'] * len(variants))
        exists = cursor.execute(f"SELECT id, hierarchy_role, hierarchy_rank, boss_name, email FROM employees WHERE emp_no IN ({placeholders})", variants).fetchone()

        if exists:
            # Safe Update: DO NOT touch TPS scores, levels, or certifications!
            emp_id = exists['id'] if isinstance(exists, dict) else exists[0]
            existing_boss_name = exists['boss_name'] if isinstance(exists, dict) else exists[3]
            existing_email = exists['email'] if isinstance(exists, dict) else exists[4]

            final_boss_name = boss_name or existing_boss_name
            final_email = email or existing_email

            cursor.execute("""
                UPDATE employees SET
                    emp_no = ?,
                    name = ?,
                    working_area = ?,
                    dept_code = ?,
                    email = ?,
                    reports_to_emp_no = COALESCE(?, reports_to_emp_no),
                    boss_name = COALESCE(?, boss_name),
                    hierarchy_role = ?,
                    hierarchy_rank = ?,
                    designation = ?,
                    last_synced_at = ?
                WHERE id = ?
            """, (emp_no, name, working_area, dept_code, final_email, boss_no, final_boss_name, role, rank, designation, now_iso, emp_id))
            updated += 1
        else:
            cursor.execute("""
                INSERT INTO employees (
                    emp_no, name, division, working_area, dept_code, email,
                    designation, boss_name, reports_to_emp_no,
                    hierarchy_role, hierarchy_rank, gender,
                    current_level, target_level, training_status,
                    pre_test_score, post_test_score, assignment_status,
                    presentation_mgr, presentation_vp, presentation_dmd,
                    practitioner_certified, jishuken_1, jishuken_2,
                    champion_eval, champion_certified,
                    kaizens_submitted, kaizens_approved, cost_savings_inr, kpi_score,
                    password, avatar, last_synced_at
                ) VALUES (
                    ?, ?, ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, 'Male',
                    1, 2, 0,
                    0, 0, 0,
                    0, 0, 0,
                    0, 0, 0,
                    0, 0,
                    0, 0, 0, 70.0,
                    'tiei123',
                    None,
                    ?
                )
            """, (
                emp_no, name, "GD", working_area, dept_code, email,
                designation, boss_name or "TIEI Management", boss_no,
                role, rank, now_iso
            ))
            inserted += 1

    conn.commit()
    return {
        "success": True,
        "source": source_label,
        "synced_at": now_iso,
        "total_received": len(records),
        "valid_processed": len(sanitized),
        "new_inserted": inserted,
        "updated": updated
    }

def fetch_json_from_api(api_url, auth_header=None, custom_headers=None, timeout=None, fallback_file=None, label="TIEI API"):
    """
    Shared HTTP JSON GET client supporting Bearer tokens, custom headers, and local cache fallback.
    Returns (records, source_label).
    """
    api_url = (api_url or "").strip()
    timeout = timeout or getattr(config, 'API_TIMEOUT_SECONDS', 45)

    if not api_url:
        if fallback_file and os.path.exists(fallback_file):
            print(f"[{label}] No remote API URL specified, using local cache: {fallback_file}")
            with open(fallback_file, 'r', encoding='utf-8') as f:
                return json.load(f), f"Local Cache: {os.path.basename(fallback_file)}"
        raise ValueError(f"{label} URL is not configured.")

    headers = {
        "User-Agent": "TIEI-TPS-Backend/2.0",
        "Accept": "application/json"
    }

    if auth_header:
        token_str = str(auth_header).strip()
        if token_str:
            if not token_str.lower().startswith(('bearer ', 'basic ', 'token ')):
                headers["Authorization"] = f"Bearer {token_str}"
            else:
                headers["Authorization"] = token_str

    if custom_headers and isinstance(custom_headers, dict):
        headers.update(custom_headers)

    req = urllib.request.Request(api_url, headers=headers, method="GET")
    ctx = ssl.create_default_context()

    try:
        with urllib.request.urlopen(req, context=ctx, timeout=timeout) as response:
            status_code = response.getcode()
            if status_code != 200:
                raise RuntimeError(f"{label} returned HTTP status {status_code}")
            raw_body = response.read().decode('utf-8')
            records = json.loads(raw_body)

            if fallback_file:
                try:
                    with open(fallback_file, 'w', encoding='utf-8') as f:
                        json.dump(records, f, indent=2)
                except Exception:
                    pass

            return records, api_url
    except urllib.error.HTTPError as e:
        error_msg = e.read().decode('utf-8', errors='ignore')
        raise RuntimeError(f"HTTP Error {e.code} connecting to {label}: {error_msg or e.reason}")
    except urllib.error.URLError as e:
        if fallback_file and os.path.exists(fallback_file):
            print(f"[{label} WARNING] Remote API unreachable ({e.reason}). Falling back to local cache: {fallback_file}")
            with open(fallback_file, 'r', encoding='utf-8') as f:
                records = json.load(f)
            return records, f"Local Fallback Cache (API offline: {e.reason})"
        raise RuntimeError(f"Connection failed to '{api_url}': {e.reason}")


def fetch_and_sync_from_api(conn, api_url=None, auth_header=None, custom_headers=None, timeout=None):
    """
    Connects to the external HTTP/HTTPS TIEI Employee Details API and updates database.
    Defaults to settings configured in backend/config.py.
    """
    resolved_url = (api_url or config.TIEI_EMP_API_URL).strip()
    resolved_auth = auth_header or config.TIEI_EMP_API_KEY
    resolved_headers = custom_headers or config.TIEI_EMP_API_HEADERS
    fallback_file = getattr(config, 'LOCAL_FALLBACK_FILE', None)

    records, source_label = fetch_json_from_api(
        resolved_url,
        auth_header=resolved_auth,
        custom_headers=resolved_headers,
        timeout=timeout,
        fallback_file=fallback_file,
        label="TIEI EMP SYNC"
    )
    return sync_employees_data(conn, records, source_label=source_label)

def resolve_unknown_employee_from_api(conn, query_identifier):
    """
    Called when an associate tries to log in with an ID/email that is not in the local database.
    Attempts to pull fresh data from the configured external API.
    """
    if not config.DYNAMIC_LOGIN_SYNC or not (config.TIEI_EMP_API_URL or getattr(config, 'LOCAL_FALLBACK_FILE', None)):
        return None

    try:
        print(f"[TIEI EMP SYNC] Attempting real-time API lookup for unknown associate: '{query_identifier}'...")
        fetch_and_sync_from_api(conn)
        
        # Check if the employee is now present in the database
        cursor = conn.cursor()
        clean_id = str(query_identifier).lstrip('#').strip()
        upper_id = clean_id.upper()
        lower_email = str(query_identifier).lower().strip()

        emp = cursor.execute('SELECT * FROM employees WHERE UPPER(emp_no) = ?', (upper_id,)).fetchone()
        if not emp and '@' in lower_email:
            emp = cursor.execute('SELECT * FROM employees WHERE LOWER(email) = ?', (lower_email,)).fetchone()
        if not emp and clean_id.isdigit():
            padded = clean_id.zfill(5).upper()
            stripped = clean_id.lstrip('0').upper()
            emp = cursor.execute('SELECT * FROM employees WHERE UPPER(emp_no) = ? OR UPPER(emp_no) = ?', (padded, stripped)).fetchone()
        return dict(emp) if emp else None
    except Exception as e:
        print(f"[TIEI EMP SYNC WARNING] Dynamic API lookup failed: {e}")
        return None

def start_background_sync_scheduler(get_db_fn, extra_sync_fns=None):
    """
    Starts a background daemon thread that runs periodic synchronization in the background.
    """
    interval_hours = getattr(config, 'BACKGROUND_SYNC_INTERVAL_HOURS', 1)
    if interval_hours <= 0:
        return

    interval_seconds = interval_hours * 3600
    callbacks = list(extra_sync_fns or [])

    def worker():
        print(f"[TIEI EMP SYNC] Background sync scheduler active (Interval: every {interval_hours} hours).")
        while True:
            time.sleep(interval_seconds)
            try:
                if config.TIEI_EMP_API_URL:
                    conn = get_db_fn()
                    res = fetch_and_sync_from_api(conn)
                    conn.close()
                    print(f"[TIEI EMP SYNC BACKGROUND] Periodic sync complete: {res.get('valid_processed')} processed ({res.get('new_inserted')} new, {res.get('updated')} updated).")
            except Exception as e:
                print(f"[TIEI EMP SYNC BACKGROUND ERROR] Periodic sync failed: {e}")

            for fn in callbacks:
                try:
                    conn = get_db_fn()
                    fn(conn)
                    conn.close()
                except Exception as e:
                    print(f"[TIEI SYNC BACKGROUND ERROR] {getattr(fn, '__name__', 'callback')} failed: {e}")

    thread = threading.Thread(target=worker, daemon=True, name="TIEI_Employee_Sync_Worker")
    thread.start()
