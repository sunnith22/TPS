import React from 'react';
import { useLocation } from 'react-router-dom';
import { Camera, LogOut, Menu, ShieldCheck } from 'lucide-react';
import { useAuth } from './AuthContext.jsx';

const ROUTE_TITLES = {
  '/dashboard': 'Executive Competency Dashboard',
  '/attendance': 'Session-Wise Training Attendance',
  '/nominations': 'Department Training Proposals',
  '/batches': 'TPS Training Batch Scheduler',
  '/presentation': 'One-Slide TPS A3 Review Board',
  '/matrix': 'TPS Skill Competency Matrix',
  '/kaizens': 'Kaizen Amrut & Shop-Floor Suggestions',
  '/promotion': 'Promotion Eligibility & Readiness Audit',
  '/certificates': 'Certified Associate Directory',
};

export default function Header({ onOpenMobileSidebar, onOpenPhotoModal }) {
  const { user, isAdmin, logout } = useAuth();
  const location = useLocation();
  const pageTitle = ROUTE_TITLES[location.pathname] || 'TIEI TPS Competency Portal';

  const initials = String(user?.name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="sidebar-icon-btn"
          style={{ display: 'inline-flex' }}
          onClick={onOpenMobileSidebar}
          title="Menu"
        >
          <Menu size={18} />
        </button>
        <div>
          <div className="header-title">{pageTitle}</div>
          <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.72)' }}>
            Toyota Industries Engine India (TIEI) &middot; GD Engine Plant
          </div>
        </div>
      </div>

      <div className="header-right">
        {isAdmin && (
          <span
            className="badge"
            style={{
              background: 'rgba(245, 130, 32, 0.2)',
              color: '#fed7aa',
              border: '1px solid rgba(245, 130, 32, 0.5)',
            }}
          >
            <ShieldCheck size={12} /> TPS Coordinator
          </span>
        )}

        <div
          className="header-user-pill"
          onClick={onOpenPhotoModal}
          title="Update Profile Photo"
        >
          <div className="header-avatar">
            {user?.avatar ? (
              <img src={user.avatar} alt={user.name} />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <div style={{ lineHeight: 1.2 }}>
            <div style={{ fontSize: 12, fontWeight: 600 }}>{user?.name}</div>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.75)' }}>
              #{user?.emp_no} &middot; {user?.hierarchy_role || user?.designation}
            </div>
          </div>
          <Camera size={13} style={{ opacity: 0.75 }} />
        </div>

        <button
          type="button"
          onClick={logout}
          className="btn btn-sm"
          style={{
            background: 'rgba(255,255,255,0.12)',
            color: '#fff',
            border: '1px solid rgba(255,255,255,0.2)',
          }}
        >
          <LogOut size={14} /> Sign Out
        </button>
      </div>
    </header>
  );
}
