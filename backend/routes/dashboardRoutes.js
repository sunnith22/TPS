import { Router } from 'express';
import { query as defaultQuery } from '../db/pool.js';
import {
  DEPT_GROUPS,
  PLANT_MAP_ZONES,
  TPS_ADVANCE_ROLES,
  TPS_BASIC_ROLES,
  getSubordinateEmpNos,
  intVal,
  isEmpAdvanceCertified,
  isEmpBasicCertified,
  isTpsAdminUser,
  mapWorkingAreaToDeptGroup,
  mapWorkingAreaToZone,
  numVal,
  round1,
} from '../services/domainHelper.js';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function resolveViewerScope(supervisor, queryFn) {
  let canViewGraphs = true;
  let isAdmin = false;
  let allowedEmpNos = null;
  let viewerRole = 'ADMIN';
  let viewerName = 'TPS Administration';

  if (supervisor) {
    const supClean = String(supervisor).trim();
    const userRes = await queryFn(
      'SELECT emp_no, name, hierarchy_role, hierarchy_rank FROM employees WHERE UPPER(emp_no) = $1',
      [supClean.toUpperCase()]
    );

    if (userRes.rows?.length) {
      const userRow = userRes.rows[0];
      viewerName = userRow.name;
      viewerRole = userRow.hierarchy_role;
      const uRank = userRow.hierarchy_rank;

      if (isTpsAdminUser(viewerRole, supClean)) {
        isAdmin = true;
        canViewGraphs = true;
        allowedEmpNos = null;
      } else if (
        ['Manager', 'DM', 'AM'].includes(viewerRole) ||
        (uRank !== null && uRank !== undefined && intVal(uRank, 99) <= 3)
      ) {
        canViewGraphs = true;
        isAdmin = false;
        const subNos = await getSubordinateEmpNos(userRow.emp_no, queryFn);
        allowedEmpNos = [userRow.emp_no, ...subNos];
      } else {
        canViewGraphs = false;
        isAdmin = false;
        const subNos = await getSubordinateEmpNos(userRow.emp_no, queryFn);
        allowedEmpNos = [userRow.emp_no, ...subNos];
      }
    } else if (isTpsAdminUser(null, supClean)) {
      isAdmin = true;
      canViewGraphs = true;
      allowedEmpNos = null;
    }
  }

  return { canViewGraphs, isAdmin, allowedEmpNos, viewerRole, viewerName };
}

function buildDeptRowsAndTotals(emps, roleList, isCertFn) {
  const deptMap = {};
  for (const [k, label] of DEPT_GROUPS) {
    deptMap[k] = {
      key: k,
      department: label,
      total: 0,
      training_completed: 0,
      certified: 0,
      pending: 0,
    };
    for (const r of roleList) {
      const lr = r.toLowerCase();
      deptMap[k][`${lr}_total`] = 0;
      deptMap[k][`${lr}_certified`] = 0;
    }
  }

  for (const e of emps) {
    const dk = mapWorkingAreaToDeptGroup(e.working_area);
    const b = deptMap[dk];
    b.total += 1;
    if (intVal(e.training_status) >= 2) {
      b.training_completed += 1;
    }
    const cert = isCertFn(e);
    if (cert) {
      b.certified += 1;
    } else {
      b.pending += 1;
    }
    const hr = String(e.hierarchy_role || '');
    if (roleList.includes(hr)) {
      const lr = hr.toLowerCase();
      b[`${lr}_total`] += 1;
      if (cert) b[`${lr}_certified`] += 1;
    }
  }

  const list = Object.values(deptMap).map((b) => ({
    ...b,
    percentage: b.total > 0 ? round1((b.certified / b.total) * 100) : 0.0,
  }));

  const totalsRow = {
    key: 'TOTAL',
    department: 'Total',
    total: list.reduce((acc, x) => acc + x.total, 0),
    training_completed: list.reduce((acc, x) => acc + x.training_completed, 0),
    certified: list.reduce((acc, x) => acc + x.certified, 0),
    pending: list.reduce((acc, x) => acc + x.pending, 0),
  };
  for (const r of roleList) {
    const lr = r.toLowerCase();
    totalsRow[`${lr}_total`] = list.reduce((acc, x) => acc + (x[`${lr}_total`] || 0), 0);
    totalsRow[`${lr}_certified`] = list.reduce((acc, x) => acc + (x[`${lr}_certified`] || 0), 0);
  }
  totalsRow.percentage = totalsRow.total > 0 ? round1((totalsRow.certified / totalsRow.total) * 100) : 0.0;

  return { list, totalsRow };
}

/**
 * Factory for executive dashboard KPI, isolated TPS Basics/Advance charts, and plant map drilldown.
 */
export function createDashboardRouter({ queryFn = defaultQuery } = {}) {
  const router = Router();

  router.get('/stats', async (req, res, next) => {
    try {
      const supervisor = req.query.supervisor || req.query.current_user || req.query.emp_no;
      const scope = await resolveViewerScope(supervisor, queryFn);

      let empSql = `
        SELECT id, emp_no, name, working_area, hierarchy_role, hierarchy_rank,
               current_level, training_status, assignment_status,
               practitioner_certified, champion_certified,
               COALESCE(tps_basic_certified, 0) AS tps_basic_certified,
               COALESCE(tps_advance_certified, 0) AS tps_advance_certified,
               kaizens_submitted, kaizens_approved, cost_savings_inr, kpi_score
        FROM employees
      `;
      const empParams = [];
      if (scope.allowedEmpNos !== null) {
        empSql += ' WHERE emp_no = ANY($1::text[])';
        empParams.push(scope.allowedEmpNos);
      }

      const scopedRes = await queryFn(empSql, empParams);
      const scopedEmps = scopedRes.rows || [];

      const totalEmps = scopedEmps.length;
      const trainedEmps = scopedEmps.filter((e) => intVal(e.training_status) >= 2).length;
      const assignmentsSub = scopedEmps.filter((e) => intVal(e.assignment_status) >= 1).length;

      // Strictly isolated TPS Basics (AE & TL)
      const aeEmps = scopedEmps.filter((e) => e.hierarchy_role === 'AE');
      const tlEmps = scopedEmps.filter((e) => e.hierarchy_role === 'TL');
      const basicPool = [...aeEmps, ...tlEmps];
      const aeCert = aeEmps.filter(isEmpBasicCertified).length;
      const tlCert = tlEmps.filter(isEmpBasicCertified).length;
      const basicCertifiedCount = aeCert + tlCert;
      const basicPct = basicPool.length > 0 ? round1((basicCertifiedCount / basicPool.length) * 100) : 0.0;
      const { list: basicDeptList, totalsRow: basicTotalsRow } = buildDeptRowsAndTotals(
        basicPool,
        ['AE', 'TL'],
        isEmpBasicCertified
      );

      // Strictly isolated TPS Advance (GL, AM, DM)
      const glEmps = scopedEmps.filter((e) => e.hierarchy_role === 'GL');
      const amEmps = scopedEmps.filter((e) => e.hierarchy_role === 'AM');
      const dmEmps = scopedEmps.filter((e) => e.hierarchy_role === 'DM');
      const advancePool = [...glEmps, ...amEmps, ...dmEmps];
      const glAdvCert = glEmps.filter(isEmpAdvanceCertified).length;
      const amAdvCert = amEmps.filter(isEmpAdvanceCertified).length;
      const dmAdvCert = dmEmps.filter(isEmpAdvanceCertified).length;
      const advanceCertifiedCount = glAdvCert + amAdvCert + dmAdvCert;
      const advancePct = advancePool.length > 0 ? round1((advanceCertifiedCount / advancePool.length) * 100) : 0.0;
      const { list: advDeptList, totalsRow: advTotalsRow } = buildDeptRowsAndTotals(
        advancePool,
        ['GL', 'AM', 'DM'],
        isEmpAdvanceCertified
      );

      const practitionerCerts = basicCertifiedCount;
      const championCerts = advanceCertifiedCount;
      const totalCertified = scopedEmps.filter(
        (e) => isEmpBasicCertified(e) || isEmpAdvanceCertified(e)
      ).length;

      const totalKaizensSub = scopedEmps.reduce((s, e) => s + intVal(e.kaizens_submitted), 0);
      const totalKaizensApp = scopedEmps.reduce((s, e) => s + intVal(e.kaizens_approved), 0);
      const totalSavings = scopedEmps.reduce((s, e) => s + numVal(e.cost_savings_inr), 0);
      const avgKpi =
        totalEmps > 0
          ? round1(scopedEmps.reduce((s, e) => s + numVal(e.kpi_score, 70.0), 0) / totalEmps)
          : 70.0;

      const batchCountRes = await queryFn('SELECT COUNT(*)::int AS cnt FROM training_batches');
      const activeBatchesCount = intVal(batchCountRes.rows?.[0]?.cnt);

      const levelStats = {};
      const roleStats = {};
      const areaAgg = {};

      for (const e of scopedEmps) {
        const lvl = intVal(e.current_level, 1);
        levelStats[lvl] = (levelStats[lvl] || 0) + 1;
        const r = e.hierarchy_role || 'AE';
        roleStats[r] = (roleStats[r] || 0) + 1;

        const wa = e.working_area || 'GD';
        if (!areaAgg[wa]) {
          areaAgg[wa] = {
            working_area: wa,
            total: 0,
            basic_certified: 0,
            advance_certified: 0,
            certified: 0,
            kpi_sum: 0,
          };
        }
        areaAgg[wa].total += 1;
        const isB = isEmpBasicCertified(e);
        const isA = isEmpAdvanceCertified(e);
        if (isB) areaAgg[wa].basic_certified += 1;
        if (isA) areaAgg[wa].advance_certified += 1;
        if (isB || isA) areaAgg[wa].certified += 1;
        areaAgg[wa].kpi_sum += numVal(e.kpi_score, 70.0);
      }

      const areaStats = Object.values(areaAgg)
        .sort((a, b) => b.total - a.total)
        .slice(0, 12)
        .map((info) => ({
          working_area: info.working_area,
          total: info.total,
          basic_certified: info.basic_certified,
          advance_certified: info.advance_certified,
          certified: info.certified,
          avg_kpi: info.total ? round1(info.kpi_sum / info.total) : 70.0,
        }));

      // Plant Map Zones
      const zoneAgg = {};
      for (const z of PLANT_MAP_ZONES) {
        zoneAgg[z.zone_id] = {
          zone_id: z.zone_id,
          label: z.label,
          sub_label: z.sub_label,
          total_employees: 0,
          eligible_basic: 0,
          eligible_advance: 0,
          basic_certified: 0,
          advance_certified: 0,
          departments: new Set(),
        };
      }

      for (const e of scopedEmps) {
        const zid = mapWorkingAreaToZone(e.working_area);
        const zdata = zoneAgg[zid];
        zdata.total_employees += 1;
        zdata.departments.add(e.working_area || 'GD');
        if (TPS_BASIC_ROLES.has(e.hierarchy_role)) zdata.eligible_basic += 1;
        if (TPS_ADVANCE_ROLES.has(e.hierarchy_role)) zdata.eligible_advance += 1;
        if (isEmpBasicCertified(e)) zdata.basic_certified += 1;
        if (isEmpAdvanceCertified(e)) zdata.advance_certified += 1;
      }

      const plantMapStats = PLANT_MAP_ZONES.map((z) => {
        const zd = zoneAgg[z.zone_id];
        return {
          zone_id: zd.zone_id,
          label: zd.label,
          sub_label: zd.sub_label,
          total_employees: zd.total_employees,
          eligible_basic: zd.eligible_basic,
          eligible_advance: zd.eligible_advance,
          basic_certified: zd.basic_certified,
          advance_certified: zd.advance_certified,
          department_count: zd.departments.size,
        };
      });

      const deptStats = plantMapStats.map((zm) => {
        const tot = zm.total_employees;
        const cert = zm.basic_certified + zm.advance_certified;
        return {
          department: zm.label,
          total: tot,
          basic_certified: zm.basic_certified,
          advance_certified: zm.advance_certified,
          certified: cert,
          percentage: tot > 0 ? round1((cert / tot) * 100) : 0.0,
        };
      });

      // Monthly certifications isolated by category
      const basicMonthCounts = {};
      const advMonthCounts = {};
      const allMonthCounts = {};
      for (let i = 1; i <= 12; i += 1) {
        const mk = String(i).padStart(2, '0');
        basicMonthCounts[mk] = 0;
        advMonthCounts[mk] = 0;
        allMonthCounts[mk] = 0;
      }

      let certSql = `
        SELECT c.issue_date, c.level_name, e.hierarchy_role
        FROM certifications c
        JOIN employees e ON c.emp_id = e.id
        WHERE c.issue_date LIKE '2026-%'
      `;
      const certParams = [];
      if (scope.allowedEmpNos !== null) {
        certSql += ' AND e.emp_no = ANY($1::text[])';
        certParams.push(scope.allowedEmpNos);
      }
      const certRes = await queryFn(certSql, certParams);
      for (const r of certRes.rows || []) {
        const dStr = String(r.issue_date || '');
        const lvlStr = String(r.level_name || '');
        const rRole = String(r.hierarchy_role || '');
        if (dStr.length >= 7) {
          const mk = dStr.slice(5, 7);
          if (mk in allMonthCounts) {
            allMonthCounts[mk] += 1;
            if (TPS_ADVANCE_ROLES.has(rRole) || lvlStr.includes('Advance') || lvlStr.includes('Level 3')) {
              advMonthCounts[mk] += 1;
            } else if (TPS_BASIC_ROLES.has(rRole) || lvlStr.includes('Basic') || lvlStr.includes('Level 2')) {
              basicMonthCounts[mk] += 1;
            }
          }
        }
      }

      const hasQ1 = ['01', '02', '03'].some((m) => allMonthCounts[m] > 0);
      const startM = hasQ1 ? 1 : 4;
      const activeMonthKeys = [];
      for (let i = startM; i <= 12; i += 1) activeMonthKeys.push(String(i).padStart(2, '0'));
      const activeMonthLabels = activeMonthKeys.map((m) => MONTH_NAMES[Number.parseInt(m, 10) - 1]);

      const monthlyBasic = activeMonthKeys.map((m) => basicMonthCounts[m]);
      const monthlyAdv = activeMonthKeys.map((m) => advMonthCounts[m]);
      const monthlyCertified = activeMonthKeys.map((m) => allMonthCounts[m]);
      let cum = 0;
      const cumulativeCertified = monthlyCertified.map((v) => {
        cum += v;
        return cum;
      });

      const monthStats = {
        months: activeMonthLabels,
        certified_each_month: monthlyCertified,
        cumulative_certified: cumulativeCertified,
      };

      const tpsBasicStats = {
        total_eligible: basicPool.length,
        certified: basicCertifiedCount,
        pending: basicPool.length - basicCertifiedCount,
        percentage: basicPct,
        roles: [
          {
            role: 'AE',
            label: 'Associate Engineer (AE)',
            short: 'AE Certification',
            total: aeEmps.length,
            certified: aeCert,
            pending: aeEmps.length - aeCert,
            percentage: aeEmps.length ? round1((aeCert / aeEmps.length) * 100) : 0.0,
          },
          {
            role: 'TL',
            label: 'Team Leader (TL)',
            short: 'TL Certification',
            total: tlEmps.length,
            certified: tlCert,
            pending: tlEmps.length - tlCert,
            percentage: tlEmps.length ? round1((tlCert / tlEmps.length) * 100) : 0.0,
          },
        ],
        dept_breakdown: basicDeptList,
        totals_row: basicTotalsRow,
        monthly: { months: activeMonthLabels, certified: monthlyBasic },
      };

      const tpsAdvanceStats = {
        total_eligible: advancePool.length,
        certified: advanceCertifiedCount,
        pending: advancePool.length - advanceCertifiedCount,
        percentage: advancePct,
        roles: [
          {
            role: 'GL',
            label: 'Group Leader (GL)',
            short: 'GL Certification',
            total: glEmps.length,
            certified: glAdvCert,
            pending: glEmps.length - glAdvCert,
            percentage: glEmps.length ? round1((glAdvCert / glEmps.length) * 100) : 0.0,
          },
          {
            role: 'AM',
            label: 'Assistant Manager (AM)',
            short: 'AM Certification',
            total: amEmps.length,
            certified: amAdvCert,
            pending: amEmps.length - amAdvCert,
            percentage: amEmps.length ? round1((amAdvCert / amEmps.length) * 100) : 0.0,
          },
          {
            role: 'DM',
            label: 'Deputy Manager (DM)',
            short: 'DM Certification',
            total: dmEmps.length,
            certified: dmAdvCert,
            pending: dmEmps.length - dmAdvCert,
            percentage: dmEmps.length ? round1((dmAdvCert / dmEmps.length) * 100) : 0.0,
          },
        ],
        dept_breakdown: advDeptList,
        totals_row: advTotalsRow,
        monthly: { months: activeMonthLabels, certified: monthlyAdv },
      };

      res.json({
        can_view_graphs: scope.canViewGraphs,
        is_admin: scope.isAdmin,
        scope: scope.allowedEmpNos === null ? 'ALL' : 'SUBORDINATES',
        scoped_count: scope.allowedEmpNos ? scope.allowedEmpNos.length : totalEmps,
        viewer_name: scope.viewerName,
        viewer_role: scope.viewerRole,
        total_employees: totalEmps,
        trained_employees: trainedEmps,
        assignments_submitted: assignmentsSub,
        basic_certified_count: basicCertifiedCount,
        advance_certified_count: advanceCertifiedCount,
        total_certified: totalCertified,
        active_batches_count: activeBatchesCount,
        practitioners_certified: practitionerCerts,
        champions_certified: championCerts,
        total_kaizens_submitted: totalKaizensSub,
        total_kaizens_approved: totalKaizensApp,
        total_cost_savings_inr: totalSavings,
        avg_kpi_score: avgKpi,
        area_stats: areaStats,
        level_stats: levelStats,
        role_stats: roleStats,
        tps_basic_stats: tpsBasicStats,
        tps_advance_stats: tpsAdvanceStats,
        plant_map_stats: plantMapStats,
        dept_stats: deptStats,
        month_stats: monthStats,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/plant_map/zone/:zoneId', async (req, res, next) => {
    try {
      const zoneKey = String(req.params.zoneId || '').trim().toUpperCase();
      const zoneMeta = PLANT_MAP_ZONES.find((z) => z.zone_id === zoneKey);
      if (!zoneMeta) {
        return res.status(404).json({ error: `Plant zone '${req.params.zoneId}' not found` });
      }

      const categoryFilter = String(req.query.category || 'all').trim().toLowerCase();
      const supervisor = req.query.supervisor || req.query.emp_no;
      const scope = await resolveViewerScope(supervisor, queryFn);

      let empSql = `
        SELECT id, emp_no, name, working_area, designation, boss_name, hierarchy_role, hierarchy_rank,
               current_level, practitioner_certified, champion_certified,
               COALESCE(tps_basic_certified, 0) AS tps_basic_certified,
               COALESCE(tps_advance_certified, 0) AS tps_advance_certified
        FROM employees
      `;
      const empParams = [];
      if (scope.allowedEmpNos !== null) {
        empSql += ' WHERE emp_no = ANY($1::text[])';
        empParams.push(scope.allowedEmpNos);
      }
      const empRes = await queryFn(empSql, empParams);

      const certRes = await queryFn(
        'SELECT emp_id, cert_no, level_name, issue_date, batch_code FROM certifications ORDER BY id DESC'
      );
      const certByEmp = {};
      for (const cr of certRes.rows || []) {
        if (!certByEmp[cr.emp_id]) certByEmp[cr.emp_id] = cr;
      }

      const areaMap = {};
      const certifiedAssociates = [];
      let totalEmployees = 0;
      let eligibleBasic = 0;
      let eligibleAdvance = 0;
      let basicCount = 0;
      let advanceCount = 0;

      for (const e of empRes.rows || []) {
        if (mapWorkingAreaToZone(e.working_area) !== zoneKey) continue;
        totalEmployees += 1;
        const wa = e.working_area || 'GD';
        if (!areaMap[wa]) {
          areaMap[wa] = {
            working_area: wa,
            total: 0,
            eligible_basic: 0,
            eligible_advance: 0,
            basic_certified: 0,
            advance_certified: 0,
          };
        }
        areaMap[wa].total += 1;

        if (TPS_BASIC_ROLES.has(e.hierarchy_role)) {
          eligibleBasic += 1;
          areaMap[wa].eligible_basic += 1;
        }
        if (TPS_ADVANCE_ROLES.has(e.hierarchy_role)) {
          eligibleAdvance += 1;
          areaMap[wa].eligible_advance += 1;
        }

        const isB = isEmpBasicCertified(e);
        const isA = isEmpAdvanceCertified(e);
        if (isB) {
          basicCount += 1;
          areaMap[wa].basic_certified += 1;
        }
        if (isA) {
          advanceCount += 1;
          areaMap[wa].advance_certified += 1;
        }

        let include = false;
        let tpsCat = null;
        if (categoryFilter === 'basic' && isB) {
          include = true;
          tpsCat = 'TPS Basics';
        } else if (categoryFilter === 'advance' && isA) {
          include = true;
          tpsCat = 'TPS Advance';
        } else if (categoryFilter === 'all' && (isB || isA)) {
          include = true;
          tpsCat = isA ? 'TPS Advance' : 'TPS Basics';
        }

        if (include) {
          const cinfo = certByEmp[e.id] || {};
          certifiedAssociates.push({
            id: e.id,
            emp_no: e.emp_no,
            name: e.name,
            hierarchy_role: e.hierarchy_role,
            designation: e.designation,
            working_area: wa,
            boss_name: e.boss_name || '-',
            tps_category: tpsCat,
            cert_no: cinfo.cert_no || `TIEI/TPS/${e.emp_no}`,
            issue_date: cinfo.issue_date || '-',
            batch_code: cinfo.batch_code || '-',
          });
        }
      }

      const areaSummary = Object.values(areaMap).sort(
        (a, b) =>
          b.basic_certified + b.advance_certified - (a.basic_certified + a.advance_certified) ||
          b.total - a.total
      );

      res.json({
        zone: zoneMeta,
        category_filter: categoryFilter,
        total_employees: totalEmployees,
        eligible_basic: eligibleBasic,
        eligible_advance: eligibleAdvance,
        basic_certified: basicCount,
        advance_certified: advanceCount,
        area_summary: areaSummary,
        certified_associates: certifiedAssociates,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
