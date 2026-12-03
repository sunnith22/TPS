import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Award,
  CalendarCheck,
  ChevronsLeft,
  ChevronsRight,
  FileCheck2,
  LayoutDashboard,
  LayoutGrid,
  Lightbulb,
  Presentation,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from './AuthContext.jsx';

export default function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const { canViewAttendance } = useAuth();

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { path: '/attendance', label: 'Attendance', icon: CalendarCheck, show: canViewAttendance },
    { path: '/nominations', label: 'Proposals', icon: FileCheck2, show: true },
    { path: '/batches', label: 'Training Batches', icon: Users, show: true },
    { path: '/presentation', label: 'One-Slide Board', icon: Presentation, show: true },
    { path: '/matrix', label: 'Skill Matrix', icon: LayoutGrid, show: true },
    { path: '/kaizens', label: 'Kaizens', icon: Lightbulb, show: true },
    { path: '/promotion', label: 'Promotion Audit', icon: ShieldCheck, show: true },
    { path: '/certificates', label: 'Certificates', icon: Award, show: true },
  ];

  return (
    <aside className="app-sidebar">
      <div className="sidebar-logo-box">
        <div className="sidebar-brand-full" style={{ display: 'flex', alignItems: 'center' }}>
          <img src="/static/img/tiei_logo_dark.png" alt="TIEI Logo" />
        </div>
        <button
          type="button"
          className="sidebar-icon-btn"
          onClick={mobileOpen ? onCloseMobile : onToggleCollapse}
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {mobileOpen ? (
            <X size={16} />
          ) : collapsed ? (
            <ChevronsRight size={16} />
          ) : (
            <ChevronsLeft size={16} />
          )}
        </button>
      </div>

      <div className="sidebar-brand-sub">TPS Competency Portal</div>

      <nav className="sidebar-nav">
        {navItems
          .filter((item) => item.show)
          .map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onCloseMobile}
                title={item.label}
                className={({ isActive }) =>
                  `sidebar-nav-link ${isActive ? 'active' : ''}`
                }
              >
                <Icon size={17} style={{ flexShrink: 0 }} />
                <span className="sidebar-label">{item.label}</span>
              </NavLink>
            );
          })}
      </nav>

      {/* Authentic Navy Factory Silhouette Graphic */}
      <div className="sidebar-factory-art" aria-hidden="true">
        <svg
          viewBox="0 0 220 124"
          style={{ width: '100%', height: 'auto', color: '#76A1D3' }}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.95"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polygon
            points="80,88.5 123,80.5 154,62.5 154,67.5 125,83 80,90.5"
            fill="currentColor"
            fillOpacity="0.38"
            stroke="none"
          />
          <path d="M 91 83.5 L 95 23 Q 95.3 21 97.5 21 L 101.5 21 Q 103.7 21 104 23 L 108 79.5" />
          <line x1="95.2" y1="33" x2="98" y2="33" />
          <line x1="101.5" y1="33" x2="104.3" y2="33" />
          <line x1="94.6" y1="42" x2="97.8" y2="42" />
          <line x1="101.8" y1="42" x2="105" y2="42" />
          <line x1="94" y1="51" x2="97.5" y2="51" />
          <line x1="102" y1="51" x2="105.6" y2="51" />
          <line x1="93.4" y1="60" x2="97.2" y2="60" />
          <line x1="102.4" y1="60" x2="106.2" y2="60" />
          <line x1="92.8" y1="69" x2="96.8" y2="69" />
          <line x1="102.8" y1="69" x2="106.8" y2="69" />
          <path d="M 68.5 80 L 69.5 59 Q 69.7 57 71.5 57 L 74.5 57 Q 76.3 57 76.5 59 L 77.5 80" />
          <line x1="69.5" y1="66.5" x2="73" y2="66.5" />
          <line x1="69.1" y1="73.5" x2="72.5" y2="73.5" />
          <path d="M 24 111.5 L 24 91 L 55 79.5 L 80 89.5 L 80 111.5" />
          <rect x="33" y="98.5" width="5.5" height="5.5" rx="0.5" strokeWidth="1.6" />
          <circle cx="45" cy="101.2" r="2.6" strokeWidth="1.6" />
          <path d="M 54 111.5 L 54 94.5 L 75 94.5" strokeWidth="1.8" />
          <path d="M 63.5 111.5 L 63.5 103.5 Q 63.5 101.5 65.5 101.5" strokeWidth="1.7" />
          <path d="M 80 88.5 L 123 80.5 L 154 62.5 L 187 80.5 L 187 111.5" />
          <rect x="92" y="96" width="9" height="6.5" rx="0.7" strokeWidth="1.6" />
          <line x1="96.5" y1="96" x2="96.5" y2="111.5" strokeWidth="1.6" />
          <path
            d="M 106.5 111.5 L 106.5 96 L 113.5 96 L 113.5 102.5 L 117.5 102.5 L 117.5 111.5"
            strokeWidth="1.6"
          />
          <line x1="106.5" y1="102.5" x2="113.5" y2="102.5" strokeWidth="1.5" />
          <path d="M 142 111.5 L 142 92 L 163 92 L 163 111.5" strokeWidth="1.8" />
          <line x1="152.5" y1="92" x2="152.5" y2="111.5" strokeWidth="1.8" />
          <line x1="18" y1="111.5" x2="196" y2="111.5" strokeWidth="2.1" />
        </svg>
      </div>
    </aside>
  );
}
