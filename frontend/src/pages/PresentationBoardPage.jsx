import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../components/AuthContext.jsx';

export default function PresentationBoardPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);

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
    api.getEmployeeDetail(selectedId).then(setDetail).catch(() => setDetail(null));
  }, [selectedId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ent-page-header no-print">
        <div>
          <h1 className="ent-page-title">One-Slide TPS A3 Presentation Board</h1>
          <p className="ent-page-sub">
            Standardized 1-page review sheet for Manager, VP, and DMD evaluation
          </p>
        </div>

        <div className="filter-bar">
          <select
            className="form-select"
            style={{ minWidth: 260 }}
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {employees.slice(0, 120).map((e) => (
              <option key={e.id} value={e.id}>
                #{e.emp_no} &mdash; {e.name} ({e.hierarchy_role})
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} /> Print A3 Board / PDF
          </button>
        </div>
      </div>

      {detail && (
        <div className="a3-board">
          <div className="a3-banner">
            <div>
              <div style={{ fontSize: 11, letterSpacing: '0.1em', color: '#93c5fd', fontWeight: 700 }}>
                TOYOTA INDUSTRIES ENGINE INDIA &middot; TPS COMPETENCY A3 BOARD
              </div>
              <div style={{ fontSize: 19, fontWeight: 800, marginTop: 2 }}>
                {detail.name} (#{detail.emp_no}) &mdash; Action Learning Review
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: 12 }}>
              <div>Area: {detail.working_area}</div>
              <div>
                Role: {detail.hierarchy_role} &middot; Level {detail.current_level}
              </div>
            </div>
          </div>

          <div className="grid-kpis-4" style={{ marginBottom: 14 }}>
            <div className="ent-card ent-card-pad">
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>PRE / POST SCORE</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#002D62' }}>
                {detail.pre_test_score || 0}% &rarr; {detail.post_test_score || 0}%
              </div>
            </div>
            <div className="ent-card ent-card-pad">
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>KAIZENS APPROVED</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#059669' }}>
                {detail.kaizens_approved || 0} / {detail.kaizens_submitted || 0}
              </div>
            </div>
            <div className="ent-card ent-card-pad">
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>COST SAVINGS</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#0072CE' }}>
                &#8377;{Number(detail.cost_savings_inr || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="ent-card ent-card-pad">
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>LEADERSHIP GATES</div>
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 4 }}>
                MGR: {detail.presentation_mgr >= 2 ? 'Pass' : 'Pending'} &middot; VP:{' '}
                {detail.presentation_vp >= 2 ? 'Pass' : 'Pending'}
              </div>
            </div>
          </div>

          <div className="grid-2col">
            <div className="ent-card ent-card-pad">
              <h4 className="ent-card-title" style={{ marginBottom: 8 }}>
                1. Shop-Floor Komarigoto (Problem Statement &amp; Viewpoints)
              </h4>
              {(detail.challenges || []).length > 0 ? (
                detail.challenges.map((c) => (
                  <div key={c.id} style={{ padding: '6px 0', borderBottom: '1px solid #eef2f6', fontSize: 12.5 }}>
                    <span className="badge badge-blue" style={{ marginRight: 6 }}>{c.category}</span>
                    <strong>{c.challenge}</strong>
                    {c.countermeasures && <div style={{ color: '#475569' }}>Countermeasure: {c.countermeasures}</div>}
                  </div>
                ))
              ) : (
                <div style={{ color: '#64748b', fontSize: 12.5 }}>
                  No Komarigoto assignments recorded for this associate yet.
                </div>
              )}
            </div>

            <div className="ent-card ent-card-pad">
              <h4 className="ent-card-title" style={{ marginBottom: 8 }}>
                2. Executed Kaizen / Suggestion Highlights
              </h4>
              {(detail.kaizen_history || []).length > 0 ? (
                detail.kaizen_history.slice(0, 5).map((k) => (
                  <div key={k.id} style={{ padding: '6px 0', borderBottom: '1px solid #eef2f6', fontSize: 12.5 }}>
                    <strong>{k.control_no}:</strong> {k.work_name}{' '}
                    <span className="badge badge-green">{k.status}</span>
                  </div>
                ))
              ) : (
                <div style={{ color: '#64748b', fontSize: 12.5 }}>
                  No Kaizen records linked to this associate yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
