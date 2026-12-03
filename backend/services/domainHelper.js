import { query } from '../db/pool.js';

export const TPS_BASIC_ROLES = new Set(['AE', 'TL']);
export const TPS_ADVANCE_ROLES = new Set(['GL', 'AM', 'DM']);
export const TPS_ELIGIBLE_ROLES = new Set(['AE', 'TL', 'GL', 'AM', 'DM']);
export const ADMIN_ROLES = new Set(['TPS_COORDINATOR', 'TPS_OFFICE', 'TRAINER']);
export const ADMIN_EMP_NOS = new Set(['TPS001', '25308', '25145']);

export const DEPT_GROUPS = [
  ['Mfg', 'Mfg'],
  ['Assembly', 'Assembly'],
  ['Quality', 'Quality'],
  ['Maint.', 'Maintenance'],
  ['Logistics', 'Logistics'],
  ['Support', 'Support & Admin']
];

export const PLANT_MAP_ZONES = [
  { zone_id: 'TNGA_ASSY', label: 'TNGA ASSY', sub_label: 'TNGA Assembly & Line Supply' },
  { zone_id: 'GD', label: 'GD', sub_label: 'GD Production, Assy, QA & Engg' },
  { zone_id: 'TNGA_MC', label: 'TNGA M/C', sub_label: 'TNGA Head, Block & Crank Machining' },
  { zone_id: 'WAREHOUSE', label: 'Warehouse / W/H', sub_label: 'New Warehouse, PC & SCM' },
  { zone_id: 'DOJO', label: 'Dojo', sub_label: 'FST, Dojo Training & L&D' },
  { zone_id: 'UTILITY', label: 'Utility', sub_label: 'Utility, Facility & Safety' },
  { zone_id: 'D_CENTER', label: 'D Center', sub_label: 'Information Systems & Data Center' }
];

export const KVP_MASTER = [
  { id: 1, category: 'Muri', subcategory: 'Cycle Time', name: 'Average cycle time more than Takt time', desc: 'Line bottleneck where operator cycle exceeds designated takt time' },
  { id: 2, category: 'Muri', subcategory: 'Mistake Proofing', name: 'Poor Pokayoke setting', desc: 'Inadequate sensors, limits, or fool-proofing causing operator strain' },
  { id: 3, category: 'Muri', subcategory: 'Ergonomics', name: 'Poor ergonomics', desc: 'Heavy lifting, awkward posture, or repetitive stress causing physical fatigue' },
  { id: 4, category: 'Mura', subcategory: 'Variability', name: 'Each model has different cycle time', desc: 'Fluctuating work content between variant batches creating line imbalance' },
  { id: 5, category: 'Mura', subcategory: 'Obstacles', name: 'Various Obstacles While working', desc: 'Intermittent disruptions, chip entanglement, missing tools' },
  { id: 6, category: 'Muda', subcategory: 'Repair', name: 'Repair / Rework process', desc: 'Secondary manual rework, filing, weld touch-up or defect correction' },
  { id: 7, category: 'Muda', subcategory: 'Overproduction', name: 'Advance production', desc: 'Making parts before required by downstream process or exceeding batch limit' },
  { id: 8, category: 'Muda', subcategory: 'Processing', name: 'Double Job / Over inspection', desc: 'Redundant visual checks, duplicate handling, over-tightened specs' },
  { id: 9, category: 'Muda', subcategory: 'Conveyance', name: 'Long distance of transportation', desc: 'Excessive travel distance between machining stations or storage' },
  { id: 10, category: 'Muda', subcategory: 'Conveyance', name: 'Many conveyance methods per route', desc: 'Mixing carts, tuggers, forklifts, and manual carry on a single route' },
  { id: 11, category: 'Muda', subcategory: 'Stock', name: 'Over necessary stock', desc: 'Excessive WIP buffers, raw materials, or finished engine blocks in aisles' },
  { id: 12, category: 'Muda', subcategory: 'Motion', name: 'Many times of returning', desc: 'Operator walking back and forth to retrieve parts, tools, or gages' },
  { id: 13, category: 'Muda', subcategory: 'Motion', name: 'Many working position change', desc: 'Frequent repositioning, bending, stretching, or reaching beyond envelope' },
  { id: 14, category: 'Muda', subcategory: 'Motion', name: 'Part area larger than working area', desc: 'Parts bin layout forces unnatural reaching or extended walking' },
  { id: 15, category: 'Muda', subcategory: 'Motion', name: 'Poor work posture', desc: 'Stooping, squatting, or working with raised arms' },
  { id: 16, category: 'Muda', subcategory: 'Motion', name: 'Double handling', desc: 'Putting down a part and picking it up again instead of direct transfer' },
  { id: 17, category: 'Muda', subcategory: 'Motion', name: 'Change Direction of Part', desc: 'Rotating or reorienting parts multiple times before fixture loading' },
  { id: 18, category: 'Muda', subcategory: 'Waiting', name: 'Process interference', desc: 'Waiting for upstream station or logistics delivery' },
  { id: 19, category: 'Muda', subcategory: 'Waiting', name: 'Poor relation between man - machine time', desc: 'Operator standing idle watching machine run auto cycle' },
  { id: 20, category: 'Muda', subcategory: 'Waiting', name: 'Average cycle time less than Takt time', desc: 'Starving line or idle wait due to uneven workload allocation' },
  { id: 21, category: 'Others', subcategory: 'Environment', name: 'Others (Gemba 5S & Environment)', desc: 'Lighting, noise, oil mist, chip accumulation, general worksite improvements' }
];

export const HIERARCHY_CONFIG = [
  { rank: 1, role: 'Manager', title: '1) Section Manager / HOD', description: 'Full Section Oversight: Evaluates all DMs, AMs, GLs, TLs, and AEs', demo_emp_no: 'MGR001', demo_name: 'SECTION HEAD', icon: 'fa-user-tie', color: 'rose', badge_bg: 'bg-rose-600' },
  { rank: 2, role: 'DM', title: '2) Deputy Manager (TPS Advance)', description: 'Department Leadership: Eligible for TPS Advance & views team competency graphs', demo_emp_no: '25646', demo_name: 'DEPUTY MANAGER', icon: 'fa-building-user', color: 'violet', badge_bg: 'bg-violet-600' },
  { rank: 3, role: 'AM', title: '3) Assistant Manager (TPS Advance)', description: 'Area Operations: Eligible for TPS Advance & supervises GLs, TLs, and AEs', demo_emp_no: 'AM001', demo_name: 'ASSISTANT MANAGER', icon: 'fa-award', color: 'indigo', badge_bg: 'bg-indigo-600' },
  { rank: 4, role: 'GL', title: '4) Group Leader (TPS Advance)', description: 'Shift & Line In-charge: Eligible for TPS Advance & guides TLs and AEs', demo_emp_no: 'GL001', demo_name: 'GROUP LEADER', icon: 'fa-users-gear', color: 'blue', badge_bg: 'bg-blue-600' },
  { rank: 5, role: 'TL', title: '5) Team Leader (TPS Basics)', description: 'Cell & Station Lead: Eligible for TPS Basics & oversees Associate Engineers', demo_emp_no: '50031', demo_name: 'TEAM LEADER', icon: 'fa-screwdriver-wrench', color: 'emerald', badge_bg: 'bg-emerald-600' },
  { rank: 6, role: 'AE', title: '6) Associate Engineer (TPS Basics)', description: 'Shopfloor Associate: Eligible for TPS Basics training batches', demo_emp_no: '70201', demo_name: 'ASSOCIATE ENGINEER', icon: 'fa-helmet-safety', color: 'purple', badge_bg: 'bg-purple-600' },
  { rank: 7, role: 'TPS_COORDINATOR', title: '7) TPS Coordinator (Admin)', description: 'Plant Competency Admin: Schedules Batches, Attendance & Certifications', demo_emp_no: 'TPS001', demo_name: 'TPS COORDINATOR', icon: 'fa-laptop-code', color: 'amber', badge_bg: 'bg-[#EA7625]' }
];

export function isTpsAdminUser(role, empNo) {
  if (role && ADMIN_ROLES.has(String(role).trim().toUpperCase())) return true;
  if (empNo && ADMIN_EMP_NOS.has(String(empNo).trim().toUpperCase())) return true;
  return false;
}

export function intVal(v, def = 0) {
  if (v === null || v === undefined || v === '') return def;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : def;
}

export function numVal(v, def = 0) {
  if (v === null || v === undefined || v === '') return def;
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

export function round1(v) {
  return Math.round(v * 10) / 10;
}

export function round2(v) {
  return Math.round(v * 100) / 100;
}

export function isEmpBasicCertified(emp) {
  if (intVal(emp.tps_basic_certified, 0) === 1) return true;
  return TPS_BASIC_ROLES.has(emp.hierarchy_role)
    && (intVal(emp.practitioner_certified, 0) === 1 || intVal(emp.current_level, 1) >= 2);
}

export function isEmpAdvanceCertified(emp) {
  if (intVal(emp.tps_advance_certified, 0) === 1) return true;
  return TPS_ADVANCE_ROLES.has(emp.hierarchy_role)
    && (intVal(emp.champion_certified, 0) === 1
      || intVal(emp.practitioner_certified, 0) === 1
      || intVal(emp.current_level, 1) >= 2);
}

export function mapWorkingAreaToZone(workingArea) {
  const up = String(workingArea || '').toUpperCase().trim();
  if (!up) return 'GD';
  if (up.includes('DOJO') || up.includes('LEARNING AND DEVELOPMENT')) return 'DOJO';
  if (up.includes('INFORMATION SYSTEMS') || up.includes('D CENTER') || up.includes('DATA CENTER')) return 'D_CENTER';
  if (['UTILITY', 'INFRA', 'FACILITY', 'SAFETY'].some((k) => up.includes(k))) return 'UTILITY';
  if (up.includes('TNGA') && ['ASSY', 'ASSEMBLY', 'LINE SUPPLY'].some((k) => up.includes(k))) return 'TNGA_ASSY';
  if (up.includes('TNGA') && ['HEAD', 'CRANK', 'BLOCK', 'MACHINING'].some((k) => up.includes(k))) return 'TNGA_MC';
  if (['WAREHOUSE', 'W/H', 'PC -', 'PC AND', 'SCM', 'LOGISTICS', 'PURCHASE', 'SERVICE PARTS'].some((k) => up.includes(k))) return 'WAREHOUSE';
  return 'GD';
}

export function mapWorkingAreaToDeptGroup(workingArea) {
  const up = String(workingArea || '').toUpperCase().trim();
  if (!up) return 'Support';
  if (['LOGISTICS', 'PC -', 'PC AND', 'SCM', 'PURCHASE', 'SERVICE PARTS', 'LINE SUPPLY'].some((k) => up.includes(k))) return 'Logistics';
  if (['QC', 'QE', 'SQE', 'QUALITY'].some((k) => up.includes(k))) return 'Quality';
  if (['MAINTENANCE', 'TOOL MGMT', 'DIE MAINTENANCE', 'UTILITY', 'INFRA', 'FACILITY'].some((k) => up.includes(k))) return 'Maint.';
  if (['ASSY', 'ASSEMBLY'].some((k) => up.includes(k))) return 'Assembly';
  if (['ENG-PROD', 'TNGA - HEAD', 'TNGA - BLOCK', 'TNGA - CRANK', 'TNGA - MACHINING', 'PRODUCTION', 'MANUFACTURING', 'PE -', 'PE-', 'PLANT ENGINEERING', 'SHOP FLOOR'].some((k) => up.includes(k))) return 'Mfg';
  return 'Support';
}

export function resolveRoleAndRank(empNo, height, explicitDesig = '') {
  if (empNo && ADMIN_EMP_NOS.has(String(empNo).trim().toUpperCase())) {
    return { role: 'TPS_COORDINATOR', rank: 7, designation: 'TPS Coordinator' };
  }
  const dUp = String(explicitDesig || '').toUpperCase().trim();
  if (dUp) {
    if (dUp.includes('TPS COORDINATOR') || dUp.includes('TPS_COORDINATOR')) return { role: 'TPS_COORDINATOR', rank: 7, designation: 'TPS Coordinator' };
    if (dUp.includes('DEPUTY MANAGER') || ['DM', 'DY MANAGER', 'DY. MANAGER'].includes(dUp)) return { role: 'DM', rank: 2, designation: 'Deputy Manager' };
    if (['ASSISTANT MANAGER', 'ASST MANAGER', 'ASST. MANAGER'].some((k) => dUp.includes(k)) || dUp === 'AM') return { role: 'AM', rank: 3, designation: 'Assistant Manager' };
    if (dUp.includes('GROUP LEADER') || dUp === 'GL') return { role: 'GL', rank: 4, designation: 'Group Leader' };
    if (dUp.includes('TEAM LEADER') || dUp === 'TL') return { role: 'TL', rank: 5, designation: 'Team Leader' };
    if (['ASSOCIATE ENGINEER', 'OPERATOR', 'WORKMEN', 'GET', 'DIPLOMA'].some((k) => dUp.includes(k)) || dUp === 'AE' || dUp === 'WT') {
      return { role: 'AE', rank: 6, designation: 'Associate Engineer' };
    }
    if (['SECTION MANAGER', 'HOD', 'GENERAL MANAGER', 'DGM', 'AGM', 'DIRECTOR', 'VP', 'MANAGER'].some((k) => dUp.includes(k))) {
      return { role: 'Manager', rank: 1, designation: String(explicitDesig).trim() };
    }
  }
  if (height >= 5) return { role: 'Manager', rank: 1, designation: 'Section Manager / HOD' };
  if (height === 4) return { role: 'DM', rank: 2, designation: 'Deputy Manager' };
  if (height === 3) return { role: 'AM', rank: 3, designation: 'Assistant Manager' };
  if (height === 2) return { role: 'GL', rank: 4, designation: 'Group Leader' };
  if (height === 1) return { role: 'TL', rank: 5, designation: 'Team Leader' };
  return { role: 'AE', rank: 6, designation: 'Associate Engineer' };
}

export async function getSubordinateEmpNos(supervisorEmpNo, queryFn = query) {
  const subordinates = [];
  if (!supervisorEmpNo) return subordinates;

  let currentLayer = [String(supervisorEmpNo)];
  const visited = new Set(currentLayer);

  while (currentLayer.length > 0) {
    const placeholders = currentLayer.map((_, idx) => `$${idx + 1}`).join(',');
    const { rows } = await queryFn(
      `SELECT emp_no FROM employees WHERE reports_to_emp_no IN (${placeholders})`,
      currentLayer
    );
    const nextLayer = [];
    for (const r of rows) {
      if (r.emp_no && !visited.has(r.emp_no)) {
        visited.add(r.emp_no);
        subordinates.push(r.emp_no);
        nextLayer.push(r.emp_no);
      }
    }
    currentLayer = nextLayer;
  }
  return subordinates;
}

export function expandNumericEmpVariants(empNos) {
  const variants = new Set();
  for (const x of empNos || []) {
    if (!x) continue;
    const xu = String(x).trim().toUpperCase();
    if (!xu) continue;
    variants.add(xu);
    if (/^\d+$/.test(xu)) {
      variants.add(xu.replace(/^0+(?!$)/, ''));
      variants.add(xu.padStart(5, '0'));
    }
  }
  return Array.from(variants);
}

export function expandSessionDates(startDate, endDate) {
  try {
    const sd = new Date(`${String(startDate).slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(sd.getTime())) throw new Error('Invalid date');
    let ed = endDate ? new Date(`${String(endDate).slice(0, 10)}T00:00:00Z`) : sd;
    if (Number.isNaN(ed.getTime()) || ed < sd) ed = sd;

    const out = [];
    for (let i = 0; i < 14; i++) {
      const cur = new Date(sd.getTime() + i * 86400000);
      if (cur > ed) break;
      out.push(cur.toISOString().slice(0, 10));
    }
    return out;
  } catch {
    return [startDate || new Date().toISOString().slice(0, 10)];
  }
}
