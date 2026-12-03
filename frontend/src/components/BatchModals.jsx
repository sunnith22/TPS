import React, { useEffect, useState } from 'react';
import { Award, CalendarPlus, CheckCircle2, Trash2, UserPlus, X } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

export function ScheduleBatchModal({ open, onClose, onCreated }) {
  const { user } = useAuth();
  const [category, setCategory] = useState('TPS Basics');
  const [batchName, setBatchName] = useState('');
  const [venue, setVenue] = useState('DOJO Training Hall 1');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [trainerName, setTrainerName] = useState(user?.name || 'TPS Coordinator');
  const [capacity, setCapacity] = useState(25);
  const [eligibleEmps, setEligibleEmps] = useState([]);
  const [empSearch, setEmpSearch] = useState('');
  const [selectedNos, setSelectedNos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSelectedNos([]);
    api
      .getEmployees({ category, search: empSearch || undefined })
      .then((list) => setEligibleEmps(Array.isArray(list) ? list : []))
      .catch(() => setEligibleEmps([]));
  }, [open, category, empSearch]);

  if (!open) return null;

  function toggleEmp(eno) {
    setSelectedNos((prev) =>
      prev.includes(eno) ? prev.filter((x) => x !== eno) : [...prev, eno]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.createTrainingBatch({
        category,
        batch_name: batchName || `${category} Batch`,
        module_name: batchName || `${category} Training Module`,
        venue,
        trainer_name: trainerName,
        start_date: startDate,
        end_date: endDate || startDate,
        start_time: startTime,
        end_time: endTime,
        capacity: Number(capacity) || 25,
        emp_nos: selectedNos,
        user_emp_no: user?.emp_no,
        user_role: user?.hierarchy_role,
      });
      onCreated?.();
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to schedule batch'));
    } finally {
      setBusy(false);
    }
  }

  const isBasics = category === 'TPS Basics';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel modal-panel-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ fontWeight: 700, fontSize: 15 }}>Schedule New TPS Training Batch</div>
          <button type="button" className="sidebar-icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body" style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="form-label" style={{ margin: 0 }}>Training Track:</span>
            <div className="pill-tabs">
              <button
                type="button"
                className={`pill-tab ${isBasics ? 'active-basics' : ''}`}
                onClick={() => setCategory('TPS Basics')}
              >
                TPS Basics (AE &amp; TL Only)
              </button>
              <button
                type="button"
                className={`pill-tab ${!isBasics ? 'active-advance' : ''}`}
                onClick={() => setCategory('TPS Advance')}
              >
                TPS Advance (GL, AM &amp; DM Only)
              </button>
            </div>
          </div>

          <div className="grid-3col">
            <div>
              <label className="form-label">Batch Name / Module</label>
              <input
                className="form-input"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder={`${category} Cohort`}
              />
            </div>
            <div>
              <label className="form-label">Venue / Classroom *</label>
              <input
                className="form-input"
                required
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Lead Trainer</label>
              <input
                className="form-input"
                value={trainerName}
                onChange={(e) => setTrainerName(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10 }}>
            <div>
              <label className="form-label">Start Date *</label>
              <input
                type="date"
                required
                className="form-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">End Date</label>
              <input
                type="date"
                className="form-input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Start Time</label>
              <input
                type="time"
                className="form-input"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">End Time</label>
              <input
                type="time"
                className="form-input"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Max Capacity</label>
              <input
                type="number"
                className="form-input"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </div>
          </div>

          {/* Eligible Associate Picker */}
          <div className="ent-card ent-card-pad" style={{ display: 'grid', gap: 10 }}>
            <div className="ent-page-header">
              <div style={{ fontWeight: 600, fontSize: 13 }}>
                Select Eligible Associates ({selectedNos.length} selected) &middot;{' '}
                <span className={`badge ${isBasics ? 'badge-green' : 'badge-orange'}`}>
                  {isBasics ? 'AE & TL Only' : 'GL, AM & DM Only'}
                </span>
              </div>
              <input
                className="form-input"
                style={{ maxWidth: 260 }}
                placeholder="Search eligible associates..."
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
              />
            </div>

            <div className="table-wrap" style={{ maxHeight: 200 }}>
              <table className="ent-table">
                <thead>
                  <tr>
                    <th style={{ width: 38 }}>Pick</th>
                    <th>Emp #</th>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Area</th>
                  </tr>
                </thead>
                <tbody>
                  {eligibleEmps.slice(0, 60).map((e) => (
                    <tr key={e.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedNos.includes(e.emp_no)}
                          onChange={() => toggleEmp(e.emp_no)}
                        />
                      </td>
                      <td className="tabular-nums">{e.emp_no}</td>
                      <td style={{ fontWeight: 600 }}>{e.name}</td>
                      <td>
                        <span className={`badge ${isBasics ? 'badge-green' : 'badge-orange'}`}>
                          {e.hierarchy_role}
                        </span>
                      </td>
                      <td>{e.working_area}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {error && (
            <div style={{ background: '#fff1f2', color: '#be123c', padding: 10, borderRadius: 8 }}>
              {error}
            </div>
          )}

          <div className="modal-footer" style={{ padding: 0, background: 'transparent', borderTop: 'none' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`btn btn-sm ${isBasics ? 'btn-emerald' : 'btn-orange'}`}
            >
              {busy ? 'Scheduling...' : `Create ${category} Batch`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ManageBatchModal({ batch, onClose, onUpdated }) {
  const { isAdmin } = useAuth();
  const [members, setMembers] = useState([]);
  const [addSearch, setAddSearch] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [newSessionDate, setNewSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newSessionTopic, setNewSessionTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function refreshMembers() {
    if (!batch) return;
    const list = await api.getBatchMembers(batch.batch_code);
    setMembers(Array.isArray(list) ? list : []);
  }

  useEffect(() => {
    if (!batch) return;
    refreshMembers();
  }, [batch?.batch_code]);

  useEffect(() => {
    if (!batch || !isAdmin) return;
    api
      .getEmployees({ category: batch.category || 'TPS Basics', search: addSearch || undefined })
      .then((list) => setCandidates(Array.isArray(list) ? list.slice(0, 12) : []))
      .catch(() => setCandidates([]));
  }, [batch?.category, addSearch, isAdmin]);

  if (!batch) return null;

  async function handleAddMember(empNo) {
    setBusy(true);
    setError('');
    try {
      await api.addBatchMembers(batch.batch_code, { emp_nos: [empNo] });
      await refreshMembers();
      onUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to add member'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveMember(empNo) {
    setBusy(true);
    try {
      await api.removeBatchMember(batch.batch_code, empNo);
      await refreshMembers();
      onUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to remove member'));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSession() {
    if (!newSessionDate) return;
    setBusy(true);
    setMsg('');
    try {
      const res = await api.addBatchSession(batch.batch_code, {
        session_date: newSessionDate,
        session_topic: newSessionTopic || batch.module_name,
      });
      setMsg(`Added session on ${res.session_date} (${res.created_attendance_rows} rows)`);
      await refreshMembers();
      onUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to add session'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCertifyAll() {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await api.certifyBatch(batch.batch_code, {});
      setMsg(`Certified ${res.certified_count} associate(s) in ${batch.batch_code}`);
      await refreshMembers();
      onUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Certification failed'));
    } finally {
      setBusy(false);
    }
  }

  const isAdv = batch.category === 'TPS Advance';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel modal-panel-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>
              {batch.batch_code} &middot; {batch.batch_name || batch.module_name}
            </div>
            <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.8)' }}>
              {batch.category} &middot; Venue: {batch.venue} &middot; {batch.start_date} to{' '}
              {batch.end_date}
            </div>
          </div>
          <button type="button" className="sidebar-icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'grid', gap: 14 }}>
          {error && (
            <div style={{ background: '#fff1f2', color: '#be123c', padding: 9, borderRadius: 8 }}>
              {error}
            </div>
          )}
          {msg && (
            <div style={{ background: '#ecfdf5', color: '#065f46', padding: 9, borderRadius: 8 }}>
              {msg}
            </div>
          )}

          {isAdmin && (
            <div className="grid-2col">
              <div className="ent-card ent-card-pad" style={{ display: 'grid', gap: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 12.5 }}>Add Eligible Trainee ({batch.category})</div>
                <input
                  className="form-input"
                  placeholder="Type name or emp ID to enroll..."
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                />
                <div style={{ maxHeight: 120, overflowY: 'auto', display: 'grid', gap: 4 }}>
                  {candidates.map((c) => (
                    <div
                      key={c.emp_no}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '4px 8px',
                        borderRadius: 6,
                        background: '#f8fafc',
                        fontSize: 12,
                      }}
                    >
                      <span>
                        <strong>#{c.emp_no}</strong> {c.name} ({c.hierarchy_role})
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        className="btn btn-sm btn-outline"
                        onClick={() => handleAddMember(c.emp_no)}
                      >
                        <UserPlus size={12} /> Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ent-card ent-card-pad" style={{ display: 'grid', gap: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 12.5 }}>Add Training Session Date</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="date"
                    className="form-input"
                    value={newSessionDate}
                    onChange={(e) => setNewSessionDate(e.target.value)}
                  />
                  <input
                    className="form-input"
                    placeholder="Topic..."
                    value={newSessionTopic}
                    onChange={(e) => setNewSessionTopic(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                  <button
                    type="button"
                    disabled={busy}
                    className="btn btn-sm btn-cyan"
                    onClick={handleAddSession}
                  >
                    <CalendarPlus size={14} /> Add Session
                  </button>
                  <button
                    type="button"
                    disabled={busy || members.length === 0}
                    className={`btn btn-sm ${isAdv ? 'btn-orange' : 'btn-emerald'}`}
                    onClick={handleCertifyAll}
                  >
                    <Award size={14} /> Certify Enrolled Trainees
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="ent-card">
            <div className="table-wrap">
              <table className="ent-table">
                <thead>
                  <tr>
                    <th>Emp #</th>
                    <th>Associate</th>
                    <th>Role</th>
                    <th>Area</th>
                    <th>Attendance</th>
                    <th>Status</th>
                    {isAdmin && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.emp_no}>
                      <td className="tabular-nums">{m.emp_no}</td>
                      <td style={{ fontWeight: 600 }}>{m.name}</td>
                      <td>{m.hierarchy_role}</td>
                      <td>{m.working_area}</td>
                      <td className="tabular-nums">
                        {m.attended_sessions} / {m.total_sessions} ({m.attendance_pct}%)
                      </td>
                      <td>
                        {m.completion_status === 'Certified' ? (
                          <span className="badge badge-green">
                            <CheckCircle2 size={12} /> Certified
                          </span>
                        ) : (
                          <span className="badge badge-blue">{m.completion_status}</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td>
                          <button
                            type="button"
                            disabled={busy}
                            className="btn btn-sm btn-outline"
                            style={{ color: '#dc2626' }}
                            onClick={() => handleRemoveMember(m.emp_no)}
                            title="Remove from batch"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {members.length === 0 && (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 6} style={{ textAlign: 'center', color: '#64748b' }}>
                        No trainees enrolled in this batch yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
