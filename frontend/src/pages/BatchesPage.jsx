import React, { useEffect, useState } from 'react';
import { Calendar, Plus, Trash2, Users } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../components/AuthContext.jsx';
import { ManageBatchModal, ScheduleBatchModal } from '../components/BatchModals.jsx';

export default function BatchesPage() {
  const { user, isAdmin } = useAuth();
  const [batches, setBatches] = useState([]);
  const [catFilter, setCatFilter] = useState('ALL');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [activeBatch, setActiveBatch] = useState(null);

  async function loadBatches() {
    const list = await api.getTrainingBatches(user?.emp_no);
    setBatches(Array.isArray(list) ? list : []);
  }

  useEffect(() => {
    loadBatches();
  }, [user?.emp_no]);

  async function handleDelete(batchCode) {
    if (!window.confirm(`Delete training batch ${batchCode} and its attendance sheets?`)) return;
    await api.deleteTrainingBatch(batchCode);
    await loadBatches();
  }

  const visibleBatches = batches.filter(
    (b) => catFilter === 'ALL' || b.category === catFilter
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ent-page-header">
        <div>
          <h1 className="ent-page-title">TPS Training Batches</h1>
          <p className="ent-page-sub">
            Schedule &amp; manage role-isolated cohorts: TPS Basics (Green: AE &amp; TL) and TPS
            Advance (Orange: GL, AM &amp; DM)
          </p>
        </div>

        <div className="filter-bar">
          <div className="pill-tabs">
            {['ALL', 'TPS Basics', 'TPS Advance'].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`pill-tab ${
                  catFilter === cat
                    ? cat === 'TPS Basics'
                      ? 'active-basics'
                      : cat === 'TPS Advance'
                      ? 'active-advance'
                      : 'active-blue'
                    : ''
                }`}
                onClick={() => setCatFilter(cat)}
              >
                {cat === 'ALL' ? 'All Cohorts' : cat}
              </button>
            ))}
          </div>

          {isAdmin && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setScheduleOpen(true)}
            >
              <Plus size={16} /> Schedule Training Batch
            </button>
          )}
        </div>
      </div>

      <div className="grid-3col">
        {visibleBatches.map((b) => {
          const isAdv = b.category === 'TPS Advance';
          return (
            <div
              key={b.batch_code}
              className="ent-card ent-card-pad"
              style={{
                borderTop: `4px solid ${isAdv ? '#F58220' : '#10B981'}`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className={`badge ${isAdv ? 'badge-orange' : 'badge-green'}`}>
                    {b.category || 'TPS Basics'}
                  </span>
                  <span className="badge badge-slate">{b.status || 'Scheduled'}</span>
                </div>

                <h3 className="ent-card-title" style={{ marginTop: 10 }}>
                  {b.batch_name || b.module_name}
                </h3>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                  Code: <strong className="tabular-nums">{b.batch_code}</strong> &middot; Venue:{' '}
                  {b.venue || 'TBA'}
                </div>

                <div
                  style={{
                    marginTop: 10,
                    display: 'grid',
                    gap: 4,
                    fontSize: 12,
                    color: '#334155',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={13} color="#0072CE" />
                    <span>
                      {b.start_date} to {b.end_date || b.start_date} ({b.start_time} - {b.end_time})
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Users size={13} color="#0072CE" />
                    <span>
                      Enrolled: <strong>{b.enrolled_count || 0}</strong> / {b.capacity || 25}{' '}
                      &middot; Certified: <strong>{b.certified_count || 0}</strong>
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, paddingTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  style={{ flex: 1 }}
                  onClick={() => setActiveBatch(b)}
                >
                  {isAdmin ? 'Manage Cohort & Certify' : 'View Trainees'}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    style={{ color: '#dc2626' }}
                    onClick={() => handleDelete(b.batch_code)}
                    title="Delete Batch"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {visibleBatches.length === 0 && (
          <div
            className="ent-card ent-card-pad"
            style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 36, color: '#64748b' }}
          >
            No training batches scheduled yet for the selected filter.
          </div>
        )}
      </div>

      <ScheduleBatchModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        onCreated={loadBatches}
      />

      <ManageBatchModal
        batch={activeBatch}
        onClose={() => setActiveBatch(null)}
        onUpdated={loadBatches}
      />
    </div>
  );
}
