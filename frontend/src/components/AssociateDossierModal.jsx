import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, FileUp, PlusCircle, Upload, User, X } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

export default function AssociateDossierModal({ empId, onClose, onUpdated }) {
  const { isAdmin } = useAuth();
  const [emp, setEmp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stepNum, setStepNum] = useState(1);
  const [stepFile, setStepFile] = useState(null);
  const [stepRemarks, setStepRemarks] = useState('');
  const [challengeText, setChallengeText] = useState('');
  const [challengeCat, setChallengeCat] = useState('P');
  const [countermeasure, setCountermeasure] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadDetail() {
    if (!empId) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.getEmployeeDetail(empId);
      setEmp(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load associate profile'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [empId]);

  if (!empId) return null;

  async function toggleJourneyField(field, value) {
    setBusy(true);
    try {
      await api.updateJourneyField(empId, field, value);
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Update failed'));
    } finally {
      setBusy(false);
    }
  }

  async function handleEvidenceSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('step_num', String(stepNum));
      fd.append('step_title', `Step ${stepNum} Action Evidence`);
      fd.append('remarks', stepRemarks);
      if (stepFile) {
        fd.append('file', stepFile);
      } else {
        fd.append('filename', `Step_${stepNum}_Submission.pdf`);
      }
      await api.uploadStepEvidence(empId, fd);
      setStepFile(null);
      setStepRemarks('');
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Evidence upload failed'));
    } finally {
      setBusy(false);
    }
  }

  async function handleKomarigotoSubmit(e) {
    e.preventDefault();
    if (!challengeText.trim()) return;
    setBusy(true);
    try {
      await api.addKomarigoto({
        emp_id: empId,
        challenge: challengeText.trim(),
        category: challengeCat,
        countermeasures: countermeasure.trim(),
        status: 'Identified',
      });
      setChallengeText('');
      setCountermeasure('');
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save Komarigoto challenge'));
    } finally {
      setBusy(false);
    }
  }

  async function handleDirectCertify() {
    setBusy(true);
    try {
      await api.issueCertification({ emp_id: empId });
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Certification failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel modal-panel-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <User size={19} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                {emp ? `${emp.name} (#${emp.emp_no})` : 'Associate Competency Dossier'}
              </div>
              {emp && (
                <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.78)' }}>
                  {emp.hierarchy_role} &middot; {emp.working_area} &middot; Reports to:{' '}
                  {emp.boss_name || 'TIEI Management'}
                </div>
              )}
            </div>
          </div>
          <button type="button" className="sidebar-icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'grid', gap: 16 }}>
          {error && (
            <div style={{ background: '#fff1f2', color: '#be123c', padding: 10, borderRadius: 8 }}>
              {error}
            </div>
          )}

          {loading ? (
            <div style={{ padding: 24, color: '#64748b' }}>Loading associate competency dossier...</div>
          ) : (
            emp && (
              <>
                {/* Top Summary */}
                <div className="grid-kpis-4">
                  <div className="ent-card ent-card-pad">
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>CURRENT LEVEL</div>
                    <div className="ent-kpi-val" style={{ color: '#002D62' }}>
                      Level {emp.current_level || 1}
                    </div>
                  </div>
                  <div className="ent-card ent-card-pad">
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>POST-TEST SCORE</div>
                    <div className="ent-kpi-val" style={{ color: '#0072CE' }}>
                      {emp.post_test_score || 0}%
                    </div>
                  </div>
                  <div className="ent-card ent-card-pad">
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>KAIZENS APPROVED</div>
                    <div className="ent-kpi-val" style={{ color: '#059669' }}>
                      {emp.kaizens_approved || 0} / {emp.kaizens_submitted || 0}
                    </div>
                  </div>
                  <div className="ent-card ent-card-pad">
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>CERTIFICATION STATUS</div>
                    <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {emp.tps_basic_certified || emp.practitioner_certified ? (
                        <span className="badge badge-green">TPS Basics Certified</span>
                      ) : null}
                      {emp.tps_advance_certified || emp.champion_certified ? (
                        <span className="badge badge-orange">TPS Advance Certified</span>
                      ) : null}
                      {!emp.tps_basic_certified &&
                        !emp.practitioner_certified &&
                        !emp.tps_advance_certified &&
                        !emp.champion_certified && <span className="badge badge-slate">In Progress</span>}
                    </div>
                  </div>
                </div>

                {/* Admin Journey Actions */}
                {isAdmin && (
                  <div className="ent-card ent-card-pad">
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
                      Coordinator Milestone Controls
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <button
                        type="button"
                        disabled={busy}
                        className={`btn btn-sm ${
                          emp.training_status >= 2 ? 'btn-emerald' : 'btn-outline'
                        }`}
                        onClick={() =>
                          toggleJourneyField('training_status', emp.training_status >= 2 ? 1 : 2)
                        }
                      >
                        <CheckCircle2 size={14} />{' '}
                        {emp.training_status >= 2 ? 'Training Completed' : 'Mark Training Complete'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className={`btn btn-sm ${
                          emp.presentation_mgr >= 2 ? 'btn-emerald' : 'btn-outline'
                        }`}
                        onClick={() =>
                          toggleJourneyField('presentation_mgr', emp.presentation_mgr >= 2 ? 0 : 2)
                        }
                      >
                        Mgr Review: {emp.presentation_mgr >= 2 ? 'Approved' : 'Pending'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className={`btn btn-sm ${
                          emp.presentation_vp >= 2 ? 'btn-emerald' : 'btn-outline'
                        }`}
                        onClick={() =>
                          toggleJourneyField('presentation_vp', emp.presentation_vp >= 2 ? 0 : 2)
                        }
                      >
                        VP Review: {emp.presentation_vp >= 2 ? 'Approved' : 'Pending'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="btn btn-sm btn-primary"
                        onClick={handleDirectCertify}
                      >
                        <Award size={14} /> Issue Official TPS Certificate
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid-2col">
                  {/* Step Evidence Upload & List */}
                  <div className="ent-card ent-card-pad" style={{ display: 'grid', gap: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <FileUp size={16} color="#0072CE" /> Action Learning Evidence (Steps 1-8)
                    </div>
                    <form onSubmit={handleEvidenceSubmit} style={{ display: 'grid', gap: 8 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: 8 }}>
                        <select
                          className="form-select"
                          value={stepNum}
                          onChange={(e) => setStepNum(Number(e.target.value))}
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                            <option key={n} value={n}>
                              Step {n}
                            </option>
                          ))}
                        </select>
                        <input
                          type="file"
                          className="form-input"
                          onChange={(e) => setStepFile(e.target.files?.[0] || null)}
                        />
                      </div>
                      <input
                        className="form-input"
                        placeholder="Remarks / validation notes..."
                        value={stepRemarks}
                        onChange={(e) => setStepRemarks(e.target.value)}
                      />
                      <button type="submit" disabled={busy} className="btn btn-cyan btn-sm">
                        <Upload size={14} /> Upload Step Evidence
                      </button>
                    </form>

                    <div style={{ maxHeight: 160, overflowY: 'auto', display: 'grid', gap: 6 }}>
                      {(emp.evidence || []).map((ev) => (
                        <div
                          key={ev.id}
                          style={{
                            padding: '7px 10px',
                            border: '1px solid #e2e8f0',
                            borderRadius: 6,
                            fontSize: 12,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <strong>Step {ev.step_num}:</strong> {ev.filename}
                          </div>
                          {ev.file_url && (
                            <a
                              href={ev.file_url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: '#0072CE', fontWeight: 600 }}
                            >
                              View
                            </a>
                          )}
                        </div>
                      ))}
                      {(emp.evidence || []).length === 0 && (
                        <div style={{ color: '#64748b', fontSize: 12 }}>No step evidence uploaded yet.</div>
                      )}
                    </div>
                  </div>

                  {/* Komarigoto Problem / Viewpoints */}
                  <div className="ent-card ent-card-pad" style={{ display: 'grid', gap: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <PlusCircle size={16} color="#F58220" /> Komarigoto Action Assignment
                    </div>
                    <form onSubmit={handleKomarigotoSubmit} style={{ display: 'grid', gap: 8 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 8 }}>
                        <select
                          className="form-select"
                          value={challengeCat}
                          onChange={(e) => setChallengeCat(e.target.value)}
                        >
                          {['S', 'Q', 'D', 'C', 'P', 'H'].map((c) => (
                            <option key={c} value={c}>
                              KPI: {c}
                            </option>
                          ))}
                        </select>
                        <input
                          className="form-input"
                          placeholder="Workplace challenge (Komarigoto)..."
                          value={challengeText}
                          onChange={(e) => setChallengeText(e.target.value)}
                        />
                      </div>
                      <input
                        className="form-input"
                        placeholder="Planned TPS countermeasure..."
                        value={countermeasure}
                        onChange={(e) => setCountermeasure(e.target.value)}
                      />
                      <button type="submit" disabled={busy} className="btn btn-orange btn-sm">
                        Add Komarigoto Assignment
                      </button>
                    </form>

                    <div style={{ maxHeight: 160, overflowY: 'auto', display: 'grid', gap: 6 }}>
                      {(emp.challenges || []).map((c) => (
                        <div
                          key={c.id}
                          style={{
                            padding: '7px 10px',
                            border: '1px solid #e2e8f0',
                            borderRadius: 6,
                            fontSize: 12,
                          }}
                        >
                          <span className="badge badge-blue" style={{ marginRight: 6 }}>
                            {c.category}
                          </span>
                          <strong>{c.challenge}</strong>
                          {c.countermeasures && (
                            <div style={{ color: '#64748b', marginTop: 2 }}>{c.countermeasures}</div>
                          )}
                        </div>
                      ))}
                      {(emp.challenges || []).length === 0 && (
                        <div style={{ color: '#64748b', fontSize: 12 }}>
                          No Komarigoto challenges recorded yet.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )
          )}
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
