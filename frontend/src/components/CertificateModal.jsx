import React from 'react';
import { Award, Printer, X } from 'lucide-react';

export default function CertificateModal({ cert, onClose }) {
  if (!cert) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <Award size={18} /> Official TIEI TPS Competency Certificate
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-sm btn-cyan" onClick={() => window.print()}>
              <Printer size={14} /> Print / PDF
            </button>
            <button type="button" className="sidebar-icon-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div className="cert-sheet">
            <img
              src="/static/img/tiei_logo.png"
              alt="TIEI Logo"
              style={{ height: 42, marginBottom: 10 }}
            />
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#0072CE' }}>
              TOYOTA INDUSTRIES ENGINE INDIA PVT. LTD.
            </div>
            <h2 style={{ margin: '10px 0 4px', fontSize: 26, color: '#002D62' }}>
              CERTIFICATE OF COMPETENCY
            </h2>
            <p style={{ margin: 0, color: '#64748b', fontSize: 13 }}>
              Toyota Production System (TPS) Qualification Framework
            </p>

            <div style={{ margin: '26px 0 10px', fontSize: 13, color: '#475569' }}>
              This is to proudly certify that
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#002D62' }}>
              {cert.emp_name}
            </div>
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
              Employee #{cert.emp_no || cert.emp_id} &middot; {cert.working_area || 'GD Plant'} (
              {cert.hierarchy_role || cert.designation || 'Associate'})
            </div>

            <div style={{ margin: '22px auto', maxWidth: 520, fontSize: 13.5, color: '#334155' }}>
              has successfully completed practical training, action-learning evaluation, and
              TPS certification assessments for:
            </div>

            <div
              style={{
                display: 'inline-block',
                background: '#002D62',
                color: '#ffffff',
                padding: '9px 22px',
                borderRadius: 8,
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              {cert.level_name}
            </div>

            <div
              style={{
                marginTop: 34,
                paddingTop: 18,
                borderTop: '1px solid #cbd5e1',
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 12,
                fontSize: 12,
                color: '#475569',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, color: '#002D62' }}>{cert.cert_no}</div>
                <div>Certificate No.</div>
              </div>
              <div>
                <div style={{ fontWeight: 700, color: '#002D62' }}>{cert.issue_date}</div>
                <div>Date of Issue</div>
              </div>
              <div>
                <div style={{ fontWeight: 700, color: '#002D62' }}>
                  {cert.signatory || 'TPS Coordinator'}
                </div>
                <div>Authorized Signatory</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
