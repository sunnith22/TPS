import React, { useEffect, useState } from 'react';
import { Lightbulb, Search } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../components/AuthContext.jsx';

export default function KaizensPage() {
  const { user } = useAuth();
  const [kaizens, setKaizens] = useState([]);
  const [syncStatus, setSyncStatus] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.getKaizenSyncStatus().then(setSyncStatus).catch(() => setSyncStatus(null));
  }, []);

  useEffect(() => {
    if (!user?.emp_no) return;
    api
      .getKaizenRequests({
        supervisor: user.emp_no,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: search.trim() || undefined,
      })
      .then((list) => setKaizens(Array.isArray(list) ? list : []))
      .catch(() => setKaizens([]));
  }, [user?.emp_no, statusFilter, search]);

  const approvedSet = new Set(['APPROVED', 'IMPLEMENTED', 'CLOSED', 'COMPLETED', 'ACCEPTED']);
  const approvedCount = kaizens.filter((k) => approvedSet.has(String(k.status || '').toUpperCase())).length;
  const totalSavings = kaizens.reduce((s, k) => s + Number(k.total_cost || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Hourly background auto-sync via node-cron (no manual Sync button) */}
      <div className="ent-page-header">
        <div>
          <h1 className="ent-page-title">Kaizen Amrut &amp; Shop-Floor Suggestions</h1>
          <p className="ent-page-sub">
            Automatically synchronized hourly from TIEI Suggestions API{' '}
            {syncStatus?.last_synced_at ? `(Last sync: ${syncStatus.last_synced_at.slice(0, 16)})` : ''}
          </p>
        </div>

        <span className="badge badge-teal">Hourly Auto-Sync Active</span>
      </div>

      <div className="grid-kpis-3">
        <div className="ent-card ent-card-pad">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>SCOPED SUGGESTIONS</div>
          <div className="ent-kpi-val" style={{ color: '#002D62', marginTop: 6 }}>
            {kaizens.length}
          </div>
        </div>
        <div className="ent-card ent-card-pad">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>APPROVED / IMPLEMENTED</div>
          <div className="ent-kpi-val" style={{ color: '#059669', marginTop: 6 }}>
            {approvedCount}
          </div>
        </div>
        <div className="ent-card ent-card-pad">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>VERIFIED COST SAVINGS</div>
          <div className="ent-kpi-val" style={{ color: '#0072CE', marginTop: 6 }}>
            &#8377;{totalSavings.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      <div className="ent-card">
        <div className="ent-card-pad ent-page-header" style={{ borderBottom: '1px solid #e2e8f0' }}>
          <h3 className="ent-card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Lightbulb size={17} color="#F58220" /> Shop-Floor Kaizen Ledger ({kaizens.length})
          </h3>

          <div className="filter-bar">
            <select
              className="form-select"
              style={{ width: 160 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="IMPLEMENTED">Implemented</option>
              <option value="APPROVED">Approved</option>
              <option value="SUBMITTED">Submitted</option>
            </select>

            <div style={{ position: 'relative', width: 240 }}>
              <Search size={14} color="#64748b" style={{ position: 'absolute', left: 10, top: 10 }} />
              <input
                className="form-input"
                style={{ paddingLeft: 30 }}
                placeholder="Search control no, associate..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="table-wrap" style={{ maxHeight: 540 }}>
          <table className="ent-table">
            <thead>
              <tr>
                <th>Control No.</th>
                <th>Associate</th>
                <th>Line / Dept</th>
                <th>Suggestion / Kaizen Title</th>
                <th>Date</th>
                <th>Points</th>
                <th>Savings</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {kaizens.slice(0, 150).map((k) => {
                const isApp = approvedSet.has(String(k.status || '').toUpperCase());
                return (
                  <tr key={k.control_no || k.id}>
                    <td className="tabular-nums" style={{ fontWeight: 600 }}>{k.control_no}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{k.emp_name || '-'}</div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>#{k.emp_no}</div>
                    </td>
                    <td>{k.department_name || k.line}</td>
                    <td style={{ maxWidth: 320 }}>
                      <div style={{ fontWeight: 500 }}>{k.work_name}</div>
                      {k.actions && (
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                          {k.actions.slice(0, 120)}
                        </div>
                      )}
                    </td>
                    <td className="tabular-nums">{k.request_date || k.month_year}</td>
                    <td className="tabular-nums">{k.points || 0}</td>
                    <td className="tabular-nums">
                      &#8377;{Number(k.total_cost || 0).toLocaleString('en-IN')}
                    </td>
                    <td>
                      <span className={`badge ${isApp ? 'badge-green' : 'badge-blue'}`}>
                        {k.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {kaizens.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    No Kaizen suggestions found for the current scope/filters.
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
