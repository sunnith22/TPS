import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../components/AuthContext.jsx';

export default function PromotionPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [audit, setAudit] = useState(null);

  useEffect(() => {
    if (!user?.emp_no) return;
    api.getEmployees({ supervisor: user.emp_no }).then((list) => {
      const emps = Array.isArray(list) ? list : [];
      setEmployees(emps);
      if (emps.length > 0 && !selectedId) {
        setSelectedId(String(emps[0].id));
      }
    });
  }, [user?.emp_no]);

  useEffect(() => {
    if (!selectedId) return;
    api.getPromotionReadiness(selectedId).then(setAudit).catch(() => setAudit(null));
  }, [selectedId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ent-page-header">
        <div>
          <h1 className="ent-page-title">Promotion &amp; Level Upgrade Readiness Audit</h1>
          <p className="ent-page-sub">
            Automated eligibility check across training, post-tests, Komarigoto, board review, and
            approved Kaizens
          </p>
        </div>

        <select
          className="form-select"
          style={{ width: 280 }}
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          {employees.slice(0, 120).map((e) => (
            <option key={e.id} value={e.id}>
              #{e.emp_no} &mdash; {e.name} ({e.hierarchy_role})
            </option>
          ))}
        </select>
      </div>

      {audit && (
        <div className="ent-card ent-card-pad" style={{ display: 'grid', gap: 16 }}>
          <div className="ent-page-header" style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={24} color="#002D62" />
              <div>
                <h2 className="ent-card-title" style={{ fontSize: 17 }}>
                  {audit.emp_name} (#{audit.emp_no})
                </h2>
                <p className="ent-page-sub">
                  Level {audit.current_level} &rarr; Target Level {audit.target_level}
                </p>
              </div>
            </div>

            <span
              className={`badge ${
                audit.status_color === 'emerald'
                  ? 'badge-green'
                  : audit.status_color === 'amber'
                  ? 'badge-orange'
                  : 'badge-rose'
              }`}
              style={{ fontSize: 12.5, padding: '5px 14px' }}
            >
              {audit.eligibility_status}
            </span>
          </div>

          <div className="table-wrap">
            <table className="ent-table">
              <thead>
                <tr>
                  <th>Requirement / Qualification Gate</th>
                  <th>Target Benchmark</th>
                  <th>Current Actual</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {(audit.gaps || []).map((g) => (
                  <tr key={g.item}>
                    <td style={{ fontWeight: 600 }}>{g.item}</td>
                    <td>{g.required}</td>
                    <td style={{ fontWeight: 600 }}>{g.actual}</td>
                    <td>
                      {g.met ? (
                        <span className="badge badge-green">
                          <CheckCircle2 size={13} /> Met
                        </span>
                      ) : (
                        <span className="badge badge-rose">
                          <XCircle size={13} /> Gap
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
