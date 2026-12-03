import React, { useEffect, useState } from 'react';
import { LayoutGrid, Search } from 'lucide-react';
import { api } from '../api/client.js';
import AssociateDossierModal from '../components/AssociateDossierModal.jsx';
import { useAuth } from '../components/AuthContext.jsx';

function StatusDot({ value }) {
  const v = Number(value || 0);
  if (v >= 2 || v === 1) {
    return (
      <span
        title="Completed / Certified"
        style={{
          display: 'inline-block',
          width: 11,
          height: 11,
          borderRadius: '50%',
          background: v >= 2 ? '#10B981' : '#0072CE',
        }}
      />
    );
  }
  return (
    <span
      title="Pending"
      style={{
        display: 'inline-block',
        width: 11,
        height: 11,
        borderRadius: '50%',
        background: '#E2E8F0',
      }}
    />
  );
}

export default function SkillMatrixPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [category, setCategory] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState(null);

  async function loadMatrix() {
    if (!user?.emp_no) return;
    const list = await api.getEmployees({
      supervisor: user.emp_no,
      category: category !== 'ALL' ? category : undefined,
      role: roleFilter !== 'ALL' ? roleFilter : undefined,
      search: search.trim() || undefined,
    });
    setEmployees(Array.isArray(list) ? list : []);
  }

  useEffect(() => {
    loadMatrix();
  }, [user?.emp_no, category, roleFilter, search]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ent-page-header">
        <div>
          <h1 className="ent-page-title">TPS Skill Competency Matrix</h1>
          <p className="ent-page-sub">
            Workforce milestone readiness grid across Training, Tests, Komarigoto, Board Review,
            and Certification
          </p>
        </div>

        <div className="filter-bar">
          <select
            className="form-select"
            style={{ width: 155 }}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="ALL">All Tracks</option>
            <option value="TPS Basics">TPS Basics (AE &amp; TL)</option>
            <option value="TPS Advance">TPS Advance (GL, AM &amp; DM)</option>
          </select>

          <select
            className="form-select"
            style={{ width: 140 }}
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="ALL">All Roles</option>
            {['AE', 'TL', 'GL', 'AM', 'DM'].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <div style={{ position: 'relative', width: 220 }}>
            <Search size={14} color="#64748b" style={{ position: 'absolute', left: 10, top: 10 }} />
            <input
              className="form-input"
              style={{ paddingLeft: 30 }}
              placeholder="Filter name, ID or area..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="ent-card">
        <div className="ent-card-pad" style={{ borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <h3 className="ent-card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <LayoutGrid size={17} color="#0072CE" /> Competency Grid ({employees.length})
          </h3>
          <div style={{ display: 'flex', gap: 12, fontSize: 11.5, color: '#64748b' }}>
            <span>&#9679; Green = Complete</span>
            <span style={{ color: '#0072CE' }}>&#9679; Blue = In Progress</span>
            <span>&#9675; Grey = Pending</span>
          </div>
        </div>

        <div className="table-wrap" style={{ maxHeight: 540 }}>
          <table className="ent-table">
            <thead>
              <tr>
                <th>Emp #</th>
                <th>Associate</th>
                <th>Role</th>
                <th>Area</th>
                <th>Lvl</th>
                <th>Training</th>
                <th>Post Score</th>
                <th>Komarigoto</th>
                <th>MGR Review</th>
                <th>VP Review</th>
                <th>Basics</th>
                <th>Advance</th>
                <th>Dossier</th>
              </tr>
            </thead>
            <tbody>
              {employees.slice(0, 120).map((e) => (
                <tr key={e.id}>
                  <td className="tabular-nums">{e.emp_no}</td>
                  <td style={{ fontWeight: 600 }}>{e.name}</td>
                  <td>{e.hierarchy_role}</td>
                  <td>{e.working_area}</td>
                  <td className="tabular-nums">L{e.current_level || 1}</td>
                  <td>
                    <StatusDot value={e.training_status} />
                  </td>
                  <td className="tabular-nums">{e.post_test_score || 0}%</td>
                  <td>
                    <StatusDot value={e.assignment_status} />
                  </td>
                  <td>
                    <StatusDot value={e.presentation_mgr} />
                  </td>
                  <td>
                    <StatusDot value={e.presentation_vp} />
                  </td>
                  <td>
                    <StatusDot value={e.tps_basic_certified || e.practitioner_certified ? 2 : 0} />
                  </td>
                  <td>
                    <StatusDot value={e.tps_advance_certified || e.champion_certified ? 2 : 0} />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => setSelectedEmpId(e.id)}
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))}
              {employees.length === 0 && (
                <tr>
                  <td colSpan={13} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    No records match the selected filters.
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
        onUpdated={loadMatrix}
      />
    </div>
  );
}
