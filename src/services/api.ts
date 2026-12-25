import axios from 'axios';
import { io, Socket } from 'socket.io-client';

export const socket: Socket = io();

// Keep admin session token strictly in memory (never stored in localStorage/sessionStorage)
let adminAuthToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAdminAuthToken(token: string | null) {
  adminAuthToken = token;
}

export function getAdminAuthToken(): string | null {
  return adminAuthToken;
}

export function setAdminUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

axios.interceptors.request.use((config) => {
  const url = config.url || '';
  if (adminAuthToken && (url.startsWith('/api/admin') || url.startsWith('/api/competition/result') || url.startsWith('/api/draw/winners'))) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${adminAuthToken}`;
    }
  }
  return config;
});

axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = String(error?.config?.url || '');
    const isAuthEndpoint =
      url.startsWith('/api/admin/login') ||
      url.startsWith('/api/admin/verify-path');
    if (status === 401 && url.startsWith('/api/admin/') && !isAuthEndpoint && adminAuthToken) {
      adminAuthToken = null;
      unauthorizedHandler?.();
    }
    return Promise.reject(error);
  }
);

export const api = {
  getSettings: async () => {
    const res = await axios.get('/api/settings');
    return res.data;
  },
  updateSettings: async (data: any) => {
    const res = await axios.put('/api/admin/settings', data);
    return res.data;
  },
  registerUser: async (data: { first_name: string; last_name: string; mobile: string; national_id: string; organization: string }) => {
    const res = await axios.post('/api/register', data);
    return res.data;
  },
  getTicket: async (token: string) => {
    const res = await axios.get(`/api/ticket/${encodeURIComponent(token)}`);
    return res.data;
  },
  adminLogin: async (credentials: { username: string; password: string }) => {
    const res = await axios.post('/api/admin/login', credentials);
    return res.data;
  },
  adminLogout: async () => {
    try {
      await axios.post('/api/admin/logout');
    } finally {
      adminAuthToken = null;
    }
  },
  changeAdminPassword: async (current_password: string, new_password: string) => {
    const res = await axios.put('/api/admin/password', { current_password, new_password });
    return res.data;
  },
  getAdminStats: async () => {
    const res = await axios.get('/api/admin/stats');
    return res.data;
  },
  getRegistrants: async () => {
    const res = await axios.get('/api/admin/registrants');
    return res.data;
  },
  deleteRegistrant: async (id: number) => {
    const res = await axios.delete(`/api/admin/registrants/${id}`);
    return res.data;
  },
  togglePresent: async (id: number, present: boolean) => {
    const res = await axios.patch(`/api/admin/registrants/${id}/present`, { present });
    return res.data;
  },
  getQuestions: async () => {
    const res = await axios.get('/api/admin/questions');
    return res.data;
  },
  saveQuestion: async (data: any, isEdit: boolean) => {
    if (isEdit) {
      const res = await axios.put(`/api/admin/questions/${data.id}`, data);
      return res.data;
    } else {
      const res = await axios.post('/api/admin/questions', data);
      return res.data;
    }
  },
  deleteQuestion: async (id: number) => {
    const res = await axios.delete(`/api/admin/questions/${id}`);
    return res.data;
  },
  competitionAuth: async (query: string) => {
    const res = await axios.post('/api/competition/auth', { query });
    return res.data;
  },
  getCompetitionStatus: async (sessionToken?: string) => {
    const headers: Record<string, string> = {};
    if (sessionToken) headers['X-Session-Token'] = sessionToken;
    const res = await axios.get('/api/competition/status', { headers });
    return res.data;
  },
  startCompetition: async () => {
    const res = await axios.post('/api/admin/competition/start');
    return res.data;
  },
  prepareLiveQuestion: async (index?: number) => {
    const res = await axios.post('/api/admin/competition/prepare-question', index !== undefined ? { index } : {});
    return res.data;
  },
  launchLiveQuestion: async () => {
    const res = await axios.post('/api/admin/competition/launch-question');
    return res.data;
  },
  nextCompetitionQuestion: async () => {
    const res = await axios.post('/api/admin/competition/next-question');
    return res.data;
  },
  closeCurrentQuestion: async () => {
    const res = await axios.post('/api/admin/competition/close-current');
    return res.data;
  },
  drawCurrentQuestionWinner: async () => {
    const res = await axios.post('/api/admin/competition/draw-current');
    return res.data;
  },
  getQuestionRespondents: async (questionId: number) => {
    const res = await axios.get(`/api/admin/competition/question/${questionId}/respondents`);
    return res.data;
  },
  resetCompetition: async () => {
    const res = await axios.post('/api/admin/competition/reset');
    return res.data;
  },
  finishCompetition: async () => {
    const res = await axios.post('/api/admin/competition/finish');
    return res.data;
  },
  submitAnswer: async (session_id: number, question_id: number, selected_answer: string, session_token?: string) => {
    const res = await axios.post('/api/competition/answer', {
      session_id,
      question_id,
      selected_answer,
      session_token
    });
    return res.data;
  },
  submitSession: async (session_id: number, session_token?: string) => {
    const res = await axios.post('/api/competition/submit-session', {
      session_id,
      session_token
    });
    return res.data;
  },
  getSessionResult: async (sessionId: number, sessionToken?: string) => {
    const headers: Record<string, string> = {};
    if (sessionToken) {
      headers['X-Session-Token'] = sessionToken;
    }
    const res = await axios.get(`/api/competition/result/${sessionId}`, { headers });
    return res.data;
  },
  getParticipants: async () => {
    const res = await axios.get('/api/admin/participants');
    return res.data;
  },
  activateDraw: async (active: boolean) => {
    const res = await axios.post('/api/admin/draw/activate', { active });
    return res.data;
  },
  getEligibleDraw: async () => {
    const res = await axios.get('/api/admin/draw/eligible');
    return res.data;
  },
  drawWinner: async () => {
    const res = await axios.post('/api/admin/draw/winner');
    return res.data;
  },
  getWinners: async () => {
    const res = await axios.get('/api/draw/winners');
    return res.data;
  },
  downloadBackup: async () => {
    const res = await axios.get('/api/admin/backup', { responseType: 'blob' });
    const disposition = String(res.headers['content-disposition'] || '');
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : `cyber_event_backup_${new Date().toISOString().slice(0, 10)}.json`;
    const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  },
  importBackup: async (backupPayload: any) => {
    const res = await axios.post('/api/admin/backup/import', backupPayload);
    return res.data;
  },
  importRegistrants: async (rows: any[]) => {
    const res = await axios.post('/api/admin/registrants/import', { rows });
    return res.data as { success: boolean; added: number; updated: number; skipped: number; errors: string[] };
  },
  importQuestions: async (rows: any[]) => {
    const res = await axios.post('/api/admin/questions/import', { rows });
    return res.data as { success: boolean; added: number; updated: number; skipped: number; errors: string[] };
  },
  importParticipants: async (rows: any[]) => {
    const res = await axios.post('/api/admin/participants/import', { rows });
    return res.data as { success: boolean; added: number; updated: number; skipped: number; errors: string[] };
  },
  importWinners: async (rows: any[]) => {
    const res = await axios.post('/api/admin/draw/winners/import', { rows });
    return res.data as { success: boolean; added: number; skipped: number; errors: string[] };
  },
  getAuditLogs: async (params?: { q?: string; action?: string; limit?: number }) => {
    const res = await axios.get('/api/admin/logs', { params });
    return res.data as { logs: any[]; total: number; filteredTotal: number; actions: string[] };
  },
  clearAuditLogs: async () => {
    const res = await axios.delete('/api/admin/logs');
    return res.data as { success: boolean; cleared: number };
  },
  bulkDeleteAuditLogs: async (payload: { ids?: number[]; all?: boolean }) => {
    const res = await axios.post('/api/admin/logs/bulk-delete', payload);
    return res.data as { success: boolean; deleted: number };
  },
  bulkDeleteRegistrants: async (payload: { ids?: number[]; all?: boolean }) => {
    const res = await axios.post('/api/admin/registrants/bulk-delete', payload);
    return res.data as { success: boolean; deleted: number };
  },
  bulkDeleteQuestions: async (payload: { ids?: number[]; all?: boolean }) => {
    const res = await axios.post('/api/admin/questions/bulk-delete', payload);
    return res.data as { success: boolean; deleted: number };
  },
  deleteParticipant: async (id: number) => {
    const res = await axios.delete(`/api/admin/participants/${id}`);
    return res.data as { success: boolean };
  },
  bulkDeleteParticipants: async (payload: { ids?: number[]; all?: boolean }) => {
    const res = await axios.post('/api/admin/participants/bulk-delete', payload);
    return res.data as { success: boolean; deleted: number };
  },
  deleteWinner: async (id: number) => {
    const res = await axios.delete(`/api/admin/draw/winners/${id}`);
    return res.data as { success: boolean };
  },
  bulkDeleteWinners: async (payload: { ids?: number[]; all?: boolean }) => {
    const res = await axios.post('/api/admin/draw/winners/bulk-delete', payload);
    return res.data as { success: boolean; deleted: number };
  },
  getPresentation: async () => {
    const res = await axios.get('/api/presentation');
    return res.data as {
      slides: any[];
      current_index: number;
      active: number;
      title: string;
      subtitle: string;
      source: 'builtin' | 'file';
      file_url: string;
      file_name: string;
      file_type: '' | 'pdf' | 'pptx';
      file_pages: number;
      file_uploaded_at: string | null;
    };
  },
  getAdminPresentationSlides: async () => {
    const res = await axios.get('/api/admin/presentation/slides');
    return res.data as {
      slides: any[];
      current_index: number;
      active: number;
      show_nav_presentation: number;
      nav_presentation_label: string;
      title: string;
      subtitle: string;
      source: 'builtin' | 'file';
      file_url: string;
      file_name: string;
      file_type: '' | 'pdf' | 'pptx';
      file_pages: number;
      file_uploaded_at: string | null;
      pptx_converter_available: boolean;
    };
  },
  setPresentationMode: async (source: 'builtin' | 'file') => {
    const res = await axios.post('/api/admin/presentation/mode', { source });
    return res.data;
  },
  uploadPresentationFile: async (file: File, onProgress?: (pct: number) => void) => {
    const arrayBuf = await file.arrayBuffer();
    const res = await axios.post('/api/admin/presentation/upload', arrayBuf, {
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name),
      },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      },
      timeout: 120000,
    });
    return res.data;
  },
  updatePresentationFileMeta: async (pages: number) => {
    const res = await axios.post('/api/admin/presentation/file/meta', { pages });
    return res.data as { success: boolean; file_pages: number };
  },
  deletePresentationFile: async () => {
    const res = await axios.delete('/api/admin/presentation/file');
    return res.data;
  },
  createPresentationSlide: async (payload: any) => {
    const res = await axios.post('/api/admin/presentation/slides', payload);
    return res.data as { success: boolean; slide: any };
  },
  updatePresentationSlide: async (id: number, payload: any) => {
    const res = await axios.put(`/api/admin/presentation/slides/${id}`, payload);
    return res.data as { success: boolean; slide: any };
  },
  deletePresentationSlide: async (id: number) => {
    const res = await axios.delete(`/api/admin/presentation/slides/${id}`);
    return res.data as { success: boolean };
  },
  reorderPresentationSlides: async (ordered_ids: number[]) => {
    const res = await axios.post('/api/admin/presentation/slides/reorder', { ordered_ids });
    return res.data as { success: boolean; slides: any[] };
  },
  resetDefaultPresentationSlides: async () => {
    const res = await axios.post('/api/admin/presentation/slides/reset-default');
    return res.data as { success: boolean; slides: any[]; current_index: number };
  },
  navigatePresentationSlide: async (payload: { index?: number; direction?: 'next' | 'prev' | 'first' | 'last'; slide_id?: number }) => {
    const res = await axios.post('/api/admin/presentation/navigate', payload);
    return res.data as { success: boolean; current_index: number; total: number; slide_id: number | null; updated_at: number };
  }
};
