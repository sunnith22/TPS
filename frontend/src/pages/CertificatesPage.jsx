import React, { useEffect, useState } from 'react';
import { Award, Printer, Search } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../components/AuthContext.jsx';
import CertificateModal from '../components/CertificateModal.jsx';

export default function CertificatesPage() {
  const { user } = useAuth();
  const [certs, setCerts] = useState([]);
  const [trackFilter, setTrackFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [activeCert, setActiveCert] = useState(null);

  useEffect(() => {
    if (!user?.emp_no) return;
    api
      .getCertifications({ supervisor: user.emp_no })
      .then((list) => setCerts(Array.isArray(list) ? list : []))
      .catch(() => setCerts([]));
  }, [user?.emp_no]);

  const filtered = certs.filter((c) => {
    const isAdv = String(c.level_name || '').includes('Advance') || c.tps_advance_certified;
    if (trackFilter === 'TPS Basics' && isAdv) return false;
    if (trackFilter === 'TPS Advance' && !isAdv) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        String(c.emp_name || '').toLowerCase().includes(q) ||
        String(c.emp_no || '').toLowerCase().includes(q) ||
        String(c.cert_no || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="ent-page-header">
        <div>
          <h1 className="ent-page-title">Certified Associate Directory</h1>
          <p className="ent-page-sub">
            Official TPS Basics &amp; TPS Advance certificates issued across TIEI batches
          </p>
        </div>

        <div className="filter-bar">
          <div className="pill-tabs">
            {['ALL', 'TPS Basics', 'TPS Advance'].map((t) => (
              <button
                key={t}
                type="button"
                className={`pill-tab ${
                  trackFilter === t
                    ? t === 'TPS Basics'
                      ? 'active-basics'
                      : t === 'TPS Advance'
                      ? 'active-advance'
                      : 'active-blue'
                    : ''
                }`}
                onClick={() => setTrackFilter(t)}
              >
                {t}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', width: 220 }}>
            <Search size={14} color="#64748b" style={{ position: 'absolute', left: 10, top: 10 }} />
            <input
              className="form-input"
              style={{ paddingLeft: 30 }}
              placeholder="Search associate or cert #..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="ent-card">
        <div className="ent-card-pad" style={{ borderBottom: '1px solid #e2e8f0' }}>
          <h3 className="ent-card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Award size={17} color="#10B981" /> Active TPS Certificates ({filtered.length})
          </h3>
        </div>
        <div className="table-wrap">
          <table className="ent-table">
            <thead>
              <tr>
                <th>Certificate No.</th>
                <th>Emp #</th>
                <th>Associate</th>
                <th>Role &amp; Area</th>
                <th>Track / Level</th>
                <th>Batch Code</th>
                <th>Issue Date</th>
                <th>Preview</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const isAdv = String(c.level_name || '').includes('Advance');
                return (
                  <tr key={c.cert_no || c.id}>
                    <td className="tabular-nums" style={{ fontWeight: 600 }}>{c.cert_no}</td>
                    <td className="tabular-nums">{c.emp_no}</td>
                    <td style={{ fontWeight: 600 }}>{c.emp_name}</td>
                    <td>
                      {c.hierarchy_role} &middot; {c.working_area}
                    </td>
                    <td>
                      <span className={`badge ${isAdv ? 'badge-orange' : 'badge-green'}`}>
                        {c.level_name}
                      </span>
                    </td>
                    <td className="tabular-nums">{c.batch_code || '-'}</td>
                    <td className="tabular-nums">{c.issue_date}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => setActiveCert(c)}
                      >
                        <Printer size={13} /> View / Print
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    No certificates issued matching the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CertificateModal cert={activeCert} onClose={() => setActiveCert(null)} />
    </div>
  );
}
