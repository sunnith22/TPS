import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, CheckCircle2, Clock, Layers, Search, Users } from 'lucide-react';
import { api } from '../api/client.js';
import AssociateDossierModal from '../components/AssociateDossierModal.jsx';
import { useAuth } from '../components/AuthContext.jsx';
import PlantMapSection from '../components/PlantMapSection.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const [category, setCategory] = useState('basics'); // 'basics' | 'advance'
  const [stats, setStats] = useState(null);
  const [roster, setRoster] = useState([]);
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [selectedEmpId, setSelectedEmpId] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadDashboard() {
    if (!user?.emp_no) return;
    setLoading(true);
    try {
      const catLabel = category === 'basics' ? 'TPS Basics' : 'TPS Advance';
      const [statsRes, rosterRes] = await Promise.all([
        api.getStats(user.emp_no),
        api.getEmployees({
          supervisor: user.emp_no,
          category: catLabel,
          area: areaFilter !== 'ALL' ? areaFilter : undefined,
          search: search.trim() || undefined,
        }),
      ]);
      setStats(statsRes);
      setRoster(Array.isArray(rosterRes) ? rosterRes : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [user?.emp_no, category, areaFilter, search]);

  const isBasics = category === 'basics';
  const track = isBasics ? stats?.tps_basic_stats : stats?.tps_advance_stats;
  const accentColor = isBasics ? '#10B981' : '#F58220';
  const trackTitle = isBasics ? 'TPS Basics (AE & TL)' : 'TPS Advance (GL, AM & DM)';

  const deptChartData = (track?.dept_breakdown || []).map((d) => ({
    name: d.department.replace(' / ', '/'),
    Certified: d.certified,
    Pending: d.pending,
  }));

  const monthChartData = (track?.monthly?.months || []).map((m, i) => ({
    month: m,
    Certified: track?.monthly?.certified?.[i] || 0,
  }));

  const areas = [...new Set((stats?.area_stats || []).map((a) => a.working_area))];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header & Strict Track Isolation Switcher */}
      <div className="ent-page-header">
        <div>
          <h1 className="ent-page-title">
            {trackTitle} Competency Overview
          </h1>
          <p className="ent-page-sub">
            Scope:{' '}
            <strong>
              {stats?.scope === 'ALL'
                ? 'Entire TIEI Plant'
                : `Reporting Team (${stats?.scoped_count ?? roster.length} Associates)`}
            </strong>{' '}
            &middot; Viewer: {stats?.viewer_name || user?.name} ({user?.hierarchy_role})
          </p>
        </div>

        <div className="pill-tabs">
          <button
            type="button"
            className={`pill-tab ${isBasics ? 'active-basics' : ''}`}
            onClick={() => setCategory('basics')}
          >
            <Users size={15} /> TPS Basics (AE &amp; TL)
          </button>
          <button
            type="button"
            className={`pill-tab ${!isBasics ? 'active-advance' : ''}`}
            onClick={() => setCategory('advance')}
          >
            <Award size={15} /> TPS Advance (GL, AM &amp; DM)
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid-kpis-4">
        <div className="ent-card ent-card-pad" style={{ borderTop: `3px solid ${accentColor}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>ELIGIBLE HEADCOUNT</span>
            <Users size={16} color={accentColor} />
          </div>
          <div className="ent-kpi-val" style={{ marginTop: 8 }}>
            {track?.total_eligible ?? 0}
          </div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>{trackTitle}</div>
        </div>

        <div className="ent-card ent-card-pad" style={{ borderTop: '3px solid #10B981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>CERTIFIED</span>
            <CheckCircle2 size={16} color="#10B981" />
          </div>
          <div className="ent-kpi-val" style={{ marginTop: 8, color: '#065f46' }}>
            {track?.certified ?? 0}
            <span style={{ fontSize: 15, fontWeight: 600, color: '#10B981', marginLeft: 8 }}>
              ({track?.percentage ?? 0}%)
            </span>
          </div>
          <div className="progress-track" style={{ marginTop: 8 }}>
            <div
              className="progress-fill"
              style={{ width: `${Math.min(100, track?.percentage ?? 0)}%`, background: '#10B981' }}
            />
          </div>
        </div>

        <div className="ent-card ent-card-pad" style={{ borderTop: '3px solid #94A3B8' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>PENDING CERTIFICATION</span>
            <Clock size={16} color="#64748b" />
          </div>
          <div className="ent-kpi-val" style={{ marginTop: 8 }}>
            {track?.pending ?? 0}
          </div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>Awaiting batch / board clearance</div>
        </div>

        <div className="ent-card ent-card-pad" style={{ borderTop: '3px solid #002D62' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>KAIZENS &amp; BATCHES</span>
            <Layers size={16} color="#002D62" />
          </div>
          <div className="ent-kpi-val" style={{ marginTop: 8, color: '#002D62' }}>
            {stats?.total_kaizens_approved ?? 0}
          </div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
            Approved Kaizens &middot; {stats?.active_batches_count ?? 0} Training Batches
          </div>
        </div>
      </div>

      {/* Role-Gated Analytics & Charts (TPS Coordinator + Manager/DM/AM only) */}
      {stats?.can_view_graphs && track && (
        <>
          {/* Role Breakdown Donut Cards (Recharts) */}
          <div className={isBasics ? 'grid-2col' : 'grid-3col'}>
            {(track.roles || []).map((roleItem) => {
              const pieData = [
                { name: 'Certified', value: roleItem.certified || 0 },
                { name: 'Pending', value: Math.max(0, roleItem.pending || 0) },
              ];
              return (
                <div key={roleItem.role} className="ent-card ent-card-pad">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div className="ent-card-title">{roleItem.label}</div>
                      <div className="ent-page-sub">{roleItem.short}</div>
                    </div>
                    <span className={`badge ${isBasics ? 'badge-green' : 'badge-orange'}`}>
                      {roleItem.percentage}%
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, height: 150, marginTop: 8 }}>
                    <div style={{ width: 140, height: 140 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            dataKey="value"
                            innerRadius={42}
                            outerRadius={62}
                            startAngle={90}
                            endAngle={-270}
                            stroke="none"
                          >
                            <Cell fill={accentColor} />
                            <Cell fill="#E2E8F0" />
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div style={{ display: 'grid', gap: 6, fontSize: 12.5 }}>
                      <div>
                        Total Eligible: <strong className="tabular-nums">{roleItem.total}</strong>
                      </div>
                      <div style={{ color: isBasics ? '#065f46' : '#9a3412' }}>
                        Certified: <strong className="tabular-nums">{roleItem.certified}</strong>
                      </div>
                      <div style={{ color: '#64748b' }}>
                        Pending: <strong className="tabular-nums">{roleItem.pending}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Departmental BarChart + Monthly Column BarChart (Recharts) */}
          <div className="grid-2col">
            <div className="ent-card ent-card-pad">
              <h3 className="ent-card-title" style={{ marginBottom: 4 }}>
                Department-Wise {trackTitle} Status
              </h3>
              <p className="ent-page-sub" style={{ marginBottom: 14 }}>
                Certified vs pending associates by department group
              </p>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Certified" stackId="a" fill={accentColor} radius={[0, 0, 0, 0]} />
                    <Bar dataKey="Pending" stackId="a" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="ent-card ent-card-pad">
              <h3 className="ent-card-title" style={{ marginBottom: 4 }}>
                FY26 Monthly {trackTitle} Certifications
              </h3>
              <p className="ent-page-sub" style={{ marginBottom: 14 }}>
                Monthly certification volume across plant zones
              </p>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="Certified" fill="#0072CE" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Reporting Team Overview Table with Total Row */}
          <div className="ent-card">
            <div className="ent-card-pad" style={{ borderBottom: '1px solid #e2e8f0' }}>
              <h3 className="ent-card-title">Reporting Team Overview &mdash; {trackTitle}</h3>
              <p className="ent-page-sub">Isolated headcount and completion metrics per department</p>
            </div>
            <div className="table-wrap">
              <table className="ent-table">
                <thead>
                  <tr>
                    <th>Department Group</th>
                    <th>Eligible Total</th>
                    <th>Training Done</th>
                    <th>Certified</th>
                    <th>Pending</th>
                    <th>Completion %</th>
                    {isBasics ? (
                      <>
                        <th>AE (Cert/Tot)</th>
                        <th>TL (Cert/Tot)</th>
                      </>
                    ) : (
                      <>
                        <th>GL (Cert/Tot)</th>
                        <th>AM (Cert/Tot)</th>
                        <th>DM (Cert/Tot)</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {(track.dept_breakdown || []).map((row) => (
                    <tr key={row.key}>
                      <td style={{ fontWeight: 600 }}>{row.department}</td>
                      <td className="tabular-nums">{row.total}</td>
                      <td className="tabular-nums">{row.training_completed}</td>
                      <td className="tabular-nums" style={{ fontWeight: 700, color: accentColor }}>
                        {row.certified}
                      </td>
                      <td className="tabular-nums">{row.pending}</td>
                      <td className="tabular-nums">{row.percentage}%</td>
                      {isBasics ? (
                        <>
                          <td className="tabular-nums">
                            {row.ae_certified} / {row.ae_total}
                          </td>
                          <td className="tabular-nums">
                            {row.tl_certified} / {row.tl_total}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="tabular-nums">
                            {row.gl_certified} / {row.gl_total}
                          </td>
                          <td className="tabular-nums">
                            {row.am_certified} / {row.am_total}
                          </td>
                          <td className="tabular-nums">
                            {row.dm_certified} / {row.dm_total}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                  {track.totals_row && (
                    <tr className="totals-row">
                      <td>{track.totals_row.department}</td>
                      <td className="tabular-nums">{track.totals_row.total}</td>
                      <td className="tabular-nums">{track.totals_row.training_completed}</td>
                      <td className="tabular-nums">{track.totals_row.certified}</td>
                      <td className="tabular-nums">{track.totals_row.pending}</td>
                      <td className="tabular-nums">{track.totals_row.percentage}%</td>
                      {isBasics ? (
                        <>
                          <td className="tabular-nums">
                            {track.totals_row.ae_certified} / {track.totals_row.ae_total}
                          </td>
                          <td className="tabular-nums">
                            {track.totals_row.tl_certified} / {track.totals_row.tl_total}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="tabular-nums">
                            {track.totals_row.gl_certified} / {track.totals_row.gl_total}
                          </td>
                          <td className="tabular-nums">
                            {track.totals_row.am_certified} / {track.totals_row.am_total}
                          </td>
                          <td className="tabular-nums">
                            {track.totals_row.dm_certified} / {track.totals_row.dm_total}
                          </td>
                        </>
                      )}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 7-Zone Interactive Shop-Floor Plant Map */}
          <PlantMapSection plantMapStats={stats?.plant_map_stats || []} viewerEmpNo={user?.emp_no} />
        </>
      )}

      {/* Scoped Workforce Roster (Always Visible) */}
      <div className="ent-card">
        <div
          className="ent-card-pad ent-page-header"
          style={{ borderBottom: '1px solid #e2e8f0' }}
        >
          <div>
            <h3 className="ent-card-title">
              Scoped {trackTitle} Associate Directory ({roster.length})
            </h3>
            <p className="ent-page-sub">Click any row to open full TPS dossier, evidence &amp; evaluations</p>
          </div>

          <div className="filter-bar">
            <select
              className="form-select"
              style={{ width: 190 }}
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
            >
              <option value="ALL">All Working Areas</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <div style={{ position: 'relative', width: 240 }}>
              <Search
                size={14}
                color="#64748b"
                style={{ position: 'absolute', left: 10, top: 10 }}
              />
              <input
                className="form-input"
                style={{ paddingLeft: 30 }}
                placeholder="Search ID, name or boss..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="table-wrap" style={{ maxHeight: 420 }}>
          <table className="ent-table">
            <thead>
              <tr>
                <th>Emp #</th>
                <th>Name</th>
                <th>Role</th>
                <th>Working Area</th>
                <th>Reports To</th>
                <th>Kaizens</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && roster.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                    Loading dashboard telemetry...
                  </td>
                </tr>
              ) : (
                roster.slice(0, 100).map((e) => {
                  const cert = isBasics
                    ? e.tps_basic_certified || e.practitioner_certified
                    : e.tps_advance_certified || e.champion_certified;
                  return (
                    <tr key={e.id}>
                      <td className="tabular-nums">{e.emp_no}</td>
                      <td style={{ fontWeight: 600 }}>{e.name}</td>
                      <td>
                        <span className={`badge ${isBasics ? 'badge-green' : 'badge-orange'}`}>
                          {e.hierarchy_role}
                        </span>
                      </td>
                      <td>{e.working_area}</td>
                      <td style={{ fontSize: 12, color: '#475569' }}>{e.boss_name || '-'}</td>
                      <td className="tabular-nums">
                        {e.kaizens_approved || 0} / {e.kaizens_submitted || 0}
                      </td>
                      <td>
                        {cert ? (
                          <span className="badge badge-green">Certified</span>
                        ) : (
                          <span className="badge badge-slate">In Progress</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => setSelectedEmpId(e.id)}
                        >
                          Dossier
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
              {!loading && roster.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                    No associates found matching current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AssociateDossierModal
        empId={selectedEmpId}
        onClose={() => setSelectedEmpId(null)}
        onUpdated={loadDashboard}
      />
    </div>
  );
}
