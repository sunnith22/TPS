import React, { useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2, Save, XCircle } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../components/AuthContext.jsx';

export default function AttendancePage() {
  const { user, isAdmin, canViewAttendance } = useAuth();
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState('');
  const [sessions, setSessions] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.getTrainingBatches(user?.emp_no).then((list) => {
      const valid = Array.isArray(list) ? list : [];
      setBatches(valid);
      if (valid.length > 0 && !selectedBatch) {
        setSelectedBatch(valid[0].batch_code);
      }
    });
  }, [user?.emp_no]);

  async function loadBatchAttendance() {
    if (!selectedBatch) return;
    setError('');
    try {
      const [sumRes, attRes] = await Promise.all([
        api.getAttendanceSummary({
          batch_id: selectedBatch,
          viewer_emp_no: user?.emp_no,
          viewer_role: user?.hierarchy_role,
        }),
        api.getAttendance({
          batch_id: selectedBatch,
          session_date: selectedDate || undefined,
          viewer_emp_no: user?.emp_no,
          viewer_role: user?.hierarchy_role,
        }),
      ]);
      setSummary(sumRes);
      setSessions(sumRes?.sessions || []);
      setRecords(Array.isArray(attRes) ? attRes : []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load attendance logs'));
    }
  }

  useEffect(() => {
    loadBatchAttendance();
  }, [selectedBatch, selectedDate]);

  if (!canViewAttendance) {
    return (
      <div className="ent-card ent-card-pad" style={{ textAlign: 'center', padding: 36 }}>
        <h2 className="ent-card-title">Attendance Access Restricted</h2>
        <p className="ent-page-sub">
          Session attendance logs are available to TPS Coordinators and associates enrolled in active
          training batches.
        </p>
      </div>
    );
  }

  function updateLocalStatus(attId, nextStatus) {
    setRecords((prev) =>
      prev.map((r) => (r.id === attId ? { ...r, status: nextStatus } : r))
    );
  }

  async function saveChanges() {
    setSaving(true);
    setStatusMsg('');
    setError('');
    try {
      await api.saveAttendance(
        records.map((r) => ({
          id: r.id,
          status: r.status,
          remarks: r.remarks || '',
        }))
      );
      setStatusMsg('Attendance sheet saved to PostgreSQL.');
      await loadBatchAttendance();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save attendance'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ent-page-header">
        <div>
          <h1 className="ent-page-title">Session-Wise Training Attendance</h1>
          <p className="ent-page-sub">
            Minimum 80% attendance required across batch sessions for certification eligibility
          </p>
        </div>

        <div className="filter-bar">
          <select
            className="form-select"
            style={{ minWidth: 230 }}
            value={selectedBatch}
            onChange={(e) => {
              setSelectedBatch(e.target.value);
              setSelectedDate('');
            }}
          >
            <option value="">Select Training Batch...</option>
            {batches.map((b) => (
              <option key={b.batch_code} value={b.batch_code}>
                {b.batch_code} &mdash; {b.batch_name || b.module_name} ({b.category})
              </option>
            ))}
          </select>

          <select
            className="form-select"
            style={{ width: 180 }}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          >
            <option value="">All Session Dates</option>
            {sessions.map((s) => (
              <option key={s.session_date} value={s.session_date}>
                {s.session_date}
              </option>
            ))}
          </select>

          {isAdmin && records.length > 0 && (
            <button
              type="button"
              disabled={saving}
              className="btn btn-primary"
              onClick={saveChanges}
            >
              <Save size={15} /> {saving ? 'Saving...' : 'Save Attendance'}
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div style={{ background: '#ecfdf5', color: '#065f46', padding: '10px 14px', borderRadius: 8 }}>
          {statusMsg}
        </div>
      )}
      {error && (
        <div style={{ background: '#fff1f2', color: '#be123c', padding: '10px 14px', borderRadius: 8 }}>
          {error}
        </div>
      )}

      {/* Batch Summary Metrics */}
      {summary && (
        <div className="grid-kpis-3">
          <div className="ent-card ent-card-pad">
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>OVERALL ATTENDANCE</div>
            <div className="ent-kpi-val" style={{ color: '#002D62', marginTop: 6 }}>
              {summary.overall_attendance_pct}%
            </div>
          </div>
          <div className="ent-card ent-card-pad">
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>ENROLLED TRAINEES</div>
            <div className="ent-kpi-val" style={{ marginTop: 6 }}>{summary.total_enrolled}</div>
          </div>
          <div className="ent-card ent-card-pad">
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>ELIGIBLE (&ge; 80%)</div>
            <div className="ent-kpi-val" style={{ color: '#059669', marginTop: 6 }}>
              {summary.eligible_count}
            </div>
          </div>
        </div>
      )}

      {/* Candidate Compliance Table */}
      <div className="ent-card">
        <div className="ent-card-pad" style={{ borderBottom: '1px solid #e2e8f0' }}>
          <h3 className="ent-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarCheck size={17} color="#0072CE" /> Session Roll Call ({records.length} Entries)
          </h3>
        </div>
        <div className="table-wrap">
          <table className="ent-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Topic</th>
                <th>Emp #</th>
                <th>Trainee Name</th>
                <th>Department</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="tabular-nums">{r.session_date}</td>
                  <td>{r.session_topic}</td>
                  <td className="tabular-nums">{r.emp_no}</td>
                  <td style={{ fontWeight: 600 }}>{r.emp_name}</td>
                  <td>{r.department}</td>
                  <td>
                    {isAdmin ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        {['Present', 'Absent', 'Pending'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => updateLocalStatus(r.id, st)}
                            className={`btn btn-sm ${
                              r.status === st
                                ? st === 'Present'
                                  ? 'btn-emerald'
                                  : st === 'Absent'
                                  ? 'btn-danger'
                                  : 'btn-primary'
                                : 'btn-outline'
                            }`}
                          >
                            {st === 'Present' && <CheckCircle2 size={12} />}
                            {st === 'Absent' && <XCircle size={12} />}
                            {st}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span
                        className={`badge ${
                          r.status === 'Present'
                            ? 'badge-green'
                            : r.status === 'Absent'
                            ? 'badge-rose'
                            : 'badge-slate'
                        }`}
                      >
                        {r.status}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    Select a training batch to view session attendance records.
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
