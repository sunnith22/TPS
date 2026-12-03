import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileCheck2, Search } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../components/AuthContext.jsx';

export default function ProposalsPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!user?.emp_no) return;
    api
      .getNominationStats({ supervisor: user.emp_no })
      .then(setStats)
      .catch(() => setStats(null));
  }, [user?.emp_no]);

  useEffect(() => {
    if (!user?.emp_no) return;
    api
      .getNominations({
        supervisor: user.emp_no,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: search.trim() || undefined,
      })
      .then((list) => setRows(Array.isArray(list) ? list : []))
      .catch(() => setRows([]));
  }, [user?.emp_no, statusFilter, search]);

  const chartData = (stats?.departments || []).map((dept, i) => ({
    department: dept,
    Proposed: stats.proposed?.[i] || 0,
    Enrolled: stats.enrolled?.[i] || 0,
    Completed: stats.completed?.[i] || 0,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Note: View-Only API-Fed View (no manual "+ Propose Employee" button) */}
      <div className="ent-page-header">
        <div>
          <h1 className="ent-page-title">Department Training Proposals</h1>
          <p className="ent-page-sub">
            API-fed nomination funnel tracking departmental training requests across enrollment and
            completion
          </p>
        </div>
        <span className="badge badge-blue">Read-Only HRMS / Department Feed</span>
      </div>

      <div className="grid-kpis-3">
        <div className="ent-card ent-card-pad">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>TOTAL PROPOSED</div>
          <div className="ent-kpi-val" style={{ color: '#002D62', marginTop: 6 }}>
            {stats?.total_proposed ?? 0}
          </div>
        </div>
        <div className="ent-card ent-card-pad">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>ENROLLED IN BATCHES</div>
          <div className="ent-kpi-val" style={{ color: '#0072CE', marginTop: 6 }}>
            {stats?.total_enrolled ?? 0}
          </div>
        </div>
        <div className="ent-card ent-card-pad">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>TRAINING COMPLETED</div>
          <div className="ent-kpi-val" style={{ color: '#059669', marginTop: 6 }}>
            {stats?.total_completed ?? 0}
          </div>
        </div>
      </div>

      {stats?.can_view_graphs && chartData.length > 0 && (
        <div className="ent-card ent-card-pad">
          <h3 className="ent-card-title" style={{ marginBottom: 12 }}>
            Department Proposal Funnel Comparison
          </h3>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Proposed" fill="#F58220" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Enrolled" fill="#0072CE" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Completed" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="ent-card">
        <div className="ent-card-pad ent-page-header" style={{ borderBottom: '1px solid #e2e8f0' }}>
          <h3 className="ent-card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <FileCheck2 size={17} color="#0072CE" /> Department Proposals ({rows.length})
          </h3>

          <div className="filter-bar">
            <select
              className="form-select"
              style={{ width: 180 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="Proposed">Proposed</option>
              <option value="Enrolled in Batch">Enrolled in Batch</option>
              <option value="Training Completed">Training Completed</option>
            </select>

            <div style={{ position: 'relative', width: 230 }}>
              <Search size={14} color="#64748b" style={{ position: 'absolute', left: 10, top: 10 }} />
              <input
                className="form-input"
                style={{ paddingLeft: 30 }}
                placeholder="Search emp #, name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="ent-table">
            <thead>
              <tr>
                <th>Emp #</th>
                <th>Associate Name</th>
                <th>Department</th>
                <th>Proposed Track</th>
                <th>Nominated By</th>
                <th>Batch Code</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="tabular-nums">{r.emp_no}</td>
                  <td style={{ fontWeight: 600 }}>{r.emp_name}</td>
                  <td>{r.department}</td>
                  <td>
                    <span
                      className={`badge ${
                        String(r.proposed_level || '').includes('Advance')
                          ? 'badge-orange'
                          : 'badge-green'
                      }`}
                    >
                      {r.proposed_level}
                    </span>
                  </td>
                  <td>{r.nominated_by}</td>
                  <td className="tabular-nums">{r.batch_code || '-'}</td>
                  <td>
                    <span
                      className={`badge ${
                        r.status === 'Training Completed'
                          ? 'badge-green'
                          : r.status === 'Enrolled in Batch'
                          ? 'badge-blue'
                          : 'badge-orange'
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    No department proposals found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
