import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthContext.jsx';
import Header from './components/Header.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import ProfilePhotoModal from './components/ProfilePhotoModal.jsx';
import Sidebar from './components/Sidebar.jsx';
import AttendancePage from './pages/AttendancePage.jsx';
import BatchesPage from './pages/BatchesPage.jsx';
import CertificatesPage from './pages/CertificatesPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import KaizensPage from './pages/KaizensPage.jsx';
import PresentationBoardPage from './pages/PresentationBoardPage.jsx';
import PromotionPage from './pages/PromotionPage.jsx';
import ProposalsPage from './pages/ProposalsPage.jsx';
import SkillMatrixPage from './pages/SkillMatrixPage.jsx';

function PortalShell() {
  const { user } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div
      className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''} ${
        mobileSidebarOpen ? 'mobile-open' : ''
      }`}
    >
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="main-workspace">
        <Header
          onOpenMobileSidebar={() => setMobileSidebarOpen((v) => !v)}
          onOpenPhotoModal={() => setPhotoModalOpen(true)}
        />

        <main className="workspace-content">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/nominations" element={<ProposalsPage />} />
            <Route path="/batches" element={<BatchesPage />} />
            <Route path="/presentation" element={<PresentationBoardPage />} />
            <Route path="/matrix" element={<SkillMatrixPage />} />
            <Route path="/kaizens" element={<KaizensPage />} />
            <Route path="/promotion" element={<PromotionPage />} />
            <Route path="/certificates" element={<CertificatesPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>

      <ProfilePhotoModal open={photoModalOpen} onClose={() => setPhotoModalOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PortalShell />
      </AuthProvider>
    </BrowserRouter>
  );
}
