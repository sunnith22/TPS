import React, { useEffect, useState } from 'react';
import { ArrowRight, BarChart3, CheckCircle2, KeyRound, Shield, UserCheck } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

export default function LoginScreen() {
  const { login } = useAuth();
  const [empNo, setEmpNo] = useState('');
  const [password, setPassword] = useState('');
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getHierarchyRoles()
      .then((list) => setRoles(Array.isArray(list) ? list : []))
      .catch(() => setRoles([]));
  }, []);

  async function submitLogin(idToUse, pw = '') {
    setError('');
    setLoading(true);
    try {
      await login(idToUse, pw);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to sign in'));
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    if (!empNo.trim()) {
      setError('Please enter your Employee ID or Email');
      return;
    }
    submitLogin(empNo.trim(), password);
  }

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-hero">
          <div>
            <div className="login-brand-row">
              <img src="/static/img/tiei_logo_dark.png" alt="TIEI Logo" />
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', color: '#93c5fd' }}>
                  TOYOTA INDUSTRIES ENGINE INDIA
                </div>
                <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                  Toyota Production System Competency Management
                </div>
              </div>
            </div>

            <h1 className="login-hero-title">TPS Competency &amp; Kaizen Portal</h1>
            <p className="login-hero-sub">
              Real-time workforce certification tracking across TPS Basics (AE &amp; TL) and TPS
              Advance (GL, AM &amp; DM), batch scheduling, attendance compliance, and automated HRMS
              &amp; Kaizen synchronization.
            </p>

            <div className="login-feature-list">
              <div className="login-feature-item">
                <CheckCircle2 size={16} color="#34d399" />
                <span>Isolated TPS Basics (Green) &amp; TPS Advance (Orange) Certification Pipelines</span>
              </div>
              <div className="login-feature-item">
                <BarChart3 size={16} color="#38bdf8" />
                <span>Interactive 7-Zone Plant Map &amp; Role-Scoped Analytics</span>
              </div>
              <div className="login-feature-item">
                <Shield size={16} color="#fbbf24" />
                <span>Hourly HRMS Employee &amp; Kaizen Amrut PostgreSQL Synchronization</span>
              </div>
            </div>
          </div>

          <div style={{ fontSize: 11, color: 'rgba(203, 213, 225, 0.7)', marginTop: 28 }}>
            TIEI Jigani Industrial Area &middot; PostgreSQL Real-Time Telemetry
          </div>
        </div>

        <div className="login-form-pane">
          <h2 className="login-title">Sign In to Portal</h2>
          <p className="login-subtitle">
            Enter your Employee ID (e.g. TPS001, 25308) or TIEI Email address
          </p>

          <form onSubmit={handleFormSubmit} style={{ display: 'grid', gap: 14 }}>
            <div>
              <label className="form-label" htmlFor="login-emp-no">
                Employee ID / Email / Name
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-emp-no"
                  className="form-input"
                  value={empNo}
                  onChange={(e) => setEmpNo(e.target.value)}
                  placeholder="Enter Emp No (e.g. TPS001, 25308, 70201)"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="login-password">
                Password (Optional for SSO/ID Lookup)
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank or enter portal password"
                />
              </div>
            </div>

            {error && (
              <div
                style={{
                  background: '#fff1f2',
                  border: '1px solid #fecdd3',
                  color: '#be123c',
                  borderRadius: 8,
                  padding: '9px 12px',
                  fontSize: 12.5,
                  fontWeight: 500,
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ width: '100%', padding: '10px 16px', fontSize: 13.5 }}
            >
              <KeyRound size={16} />
              {loading ? 'Signing In...' : 'Sign In'}
              <ArrowRight size={15} />
            </button>
          </form>

          {roles.length > 0 && (
            <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  color: '#64748b',
                  letterSpacing: '0.05em',
                  marginBottom: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <UserCheck size={13} /> Quick Role Access (Plant Records)
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 8,
                  maxHeight: 190,
                  overflowY: 'auto',
                }}
              >
                {roles.map((r) => (
                  <button
                    key={r.role}
                    type="button"
                    disabled={loading}
                    onClick={() => submitLogin(r.demo_emp_no)}
                    className="btn btn-outline btn-sm"
                    style={{
                      justifyContent: 'flex-start',
                      textAlign: 'left',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 2,
                      padding: '8px 10px',
                    }}
                  >
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#002D62' }}>
                      {r.role} ({r.demo_emp_no})
                    </span>
                    <span
                      style={{
                        fontSize: 10.5,
                        color: '#64748b',
                        fontWeight: 400,
                        whiteSpace: 'normal',
                      }}
                    >
                      {r.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
