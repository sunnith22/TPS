import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setAuthContext } from '../api/client.js';

const STORAGE_KEY = 'tiei_tps_session_v2';
const ADMIN_ROLES = new Set(['TPS_COORDINATOR', 'TPS_OFFICE', 'TRAINER', 'ADMIN']);
const ADMIN_EMP_NOS = new Set(['TPS001', 'ADMIN01', '25308', '25145']);

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore storage errors
    }
    return null;
  });

  useEffect(() => {
    if (session?.user) {
      setAuthContext({
        token: session.token || null,
        empNo: session.user.emp_no,
        role: session.user.hierarchy_role,
      });
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } catch {
        // Ignore storage quota errors
      }
    } else {
      setAuthContext({});
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, [session]);

  const login = useCallback(async (empNo, password = '') => {
    const data = await api.login(empNo, password);
    if (!data?.success || !data.user) {
      throw new Error(data?.error || 'Login failed');
    }
    const nextSession = {
      token: data.token || null,
      user: data.user,
      isEnrolled: Boolean(data.is_enrolled),
      boss: data.boss || null,
      subordinateEmpNos: data.subordinate_emp_nos || [],
    };
    setSession(nextSession);
    return nextSession;
  }, []);

  const logout = useCallback(() => {
    setSession(null);
  }, []);

  const updateAvatar = useCallback((avatarUrl) => {
    setSession((prev) =>
      prev ? { ...prev, user: { ...prev.user, avatar: avatarUrl } } : prev
    );
  }, []);

  const refreshUser = useCallback(async () => {
    if (!session?.user?.id) return;
    try {
      const fresh = await api.getEmployeeDetail(session.user.id);
      setSession((prev) => (prev ? { ...prev, user: { ...prev.user, ...fresh } } : prev));
    } catch {
      // Ignore transient refresh failure
    }
  }, [session?.user?.id]);

  const user = session?.user || null;
  const isAdmin = Boolean(
    user &&
      (ADMIN_ROLES.has(String(user.hierarchy_role || '').toUpperCase()) ||
        ADMIN_EMP_NOS.has(String(user.emp_no || '').toUpperCase()))
  );
  const canViewAttendance = Boolean(isAdmin || session?.isEnrolled);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        isAdmin,
        canViewAttendance,
        boss: session?.boss || null,
        subordinateEmpNos: session?.subordinateEmpNos || [],
        login,
        logout,
        updateAvatar,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
