import axios from 'axios';

export const http = axios.create({
  baseURL: '/api',
  timeout: 45000,
});

let currentSession = {
  token: null,
  empNo: null,
  role: null,
};

export function setAuthContext({ token = null, empNo = null, role = null } = {}) {
  currentSession = { token, empNo, role };
}

http.interceptors.request.use((config) => {
  const next = { ...config, headers: { ...(config.headers || {}) } };
  if (currentSession.token) {
    next.headers.Authorization = `Bearer ${currentSession.token}`;
  }
  if (currentSession.empNo) {
    next.headers['X-User-Emp-No'] = currentSession.empNo;
  }
  if (currentSession.role) {
    next.headers['X-User-Role'] = currentSession.role;
  }
  return next;
});

export function extractErrorMessage(err, fallback = 'Request failed') {
  return err?.response?.data?.error || err?.message || fallback;
}

export const api = {
  getHierarchyRoles: () => http.get('/hierarchy_roles').then((r) => r.data),
  getViewpoints21: () => http.get('/viewpoints_21').then((r) => r.data),
  login: (empNo, password = '') =>
    http.post('/login', { emp_no: empNo, password }).then((r) => r.data),

  getStats: (supervisor) =>
    http.get('/stats', { params: { supervisor } }).then((r) => r.data),
  getPlantMapZone: (zoneId, { category = 'all', supervisor } = {}) =>
    http
      .get(`/plant_map/zone/${encodeURIComponent(zoneId)}`, {
        params: { category, supervisor },
      })
      .then((r) => r.data),

  getEmployees: (params = {}) =>
    http.get('/employees', { params }).then((r) => r.data),
  getEmployeeDetail: (empId) =>
    http.get(`/employees/${empId}`).then((r) => r.data),
  updateJourneyField: (empId, field, value) =>
    http.post(`/employees/${empId}/journey_update`, { field, value }).then((r) => r.data),

  uploadAvatar: (empIdentifier, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return http
      .post(`/employees/${encodeURIComponent(empIdentifier)}/avatar`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  deleteAvatar: (empIdentifier) =>
    http.delete(`/employees/${encodeURIComponent(empIdentifier)}/avatar`).then((r) => r.data),

  getStepEvidence: (empId) =>
    http.get(`/employees/${empId}/evidence`).then((r) => r.data),
  uploadStepEvidence: (empId, payload) => {
    if (payload instanceof FormData) {
      return http
        .post(`/employees/${empId}/evidence`, payload, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((r) => r.data);
    }
    return http.post(`/employees/${empId}/evidence`, payload).then((r) => r.data);
  },

  addKomarigoto: (payload) =>
    http.post('/komarigoto', payload).then((r) => r.data),

  getCertifications: (params = {}) =>
    http.get('/certifications', { params }).then((r) => r.data),
  issueCertification: (payload) =>
    http.post('/certifications/issue', payload).then((r) => r.data),

  getTrainingBatches: (viewerEmpNo) =>
    http.get('/training_batches', { params: { viewer_emp_no: viewerEmpNo } }).then((r) => r.data),
  createTrainingBatch: (payload) =>
    http.post('/training_batches', payload).then((r) => r.data),
  deleteTrainingBatch: (batchIdentifier) =>
    http.delete(`/training_batches/${encodeURIComponent(batchIdentifier)}`).then((r) => r.data),
  getBatchMembers: (batchIdentifier) =>
    http.get(`/training_batches/${encodeURIComponent(batchIdentifier)}/members`).then((r) => r.data),
  addBatchMembers: (batchIdentifier, payload) =>
    http
      .post(`/training_batches/${encodeURIComponent(batchIdentifier)}/members`, payload)
      .then((r) => r.data),
  removeBatchMember: (batchIdentifier, empNo) =>
    http
      .delete(
        `/training_batches/${encodeURIComponent(batchIdentifier)}/members/${encodeURIComponent(empNo)}`
      )
      .then((r) => r.data),
  addBatchSession: (batchIdentifier, payload) =>
    http
      .post(`/training_batches/${encodeURIComponent(batchIdentifier)}/sessions`, payload)
      .then((r) => r.data),
  certifyBatch: (batchIdentifier, payload) =>
    http
      .post(`/training_batches/${encodeURIComponent(batchIdentifier)}/certify`, payload)
      .then((r) => r.data),

  getAttendance: (params = {}) =>
    http.get('/attendance', { params }).then((r) => r.data),
  saveAttendance: (items) =>
    http.post('/attendance', items).then((r) => r.data),
  getAttendanceSummary: (params = {}) =>
    http.get('/attendance/summary', { params }).then((r) => r.data),

  getNominationStats: (params = {}) =>
    http.get('/department_nominations/stats', { params }).then((r) => r.data),
  getNominations: (params = {}) =>
    http.get('/department_nominations', { params }).then((r) => r.data),

  getKaizenRequests: (params = {}) =>
    http.get('/kaizen_requests', { params }).then((r) => r.data),
  getKaizenSyncStatus: () =>
    http.get('/kaizens/sync/status').then((r) => r.data),

  getPromotionReadiness: (empId) =>
    http.get(`/promotion_readiness/${empId}`).then((r) => r.data),
};
