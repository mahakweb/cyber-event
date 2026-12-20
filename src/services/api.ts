import axios from 'axios';
import { io, Socket } from 'socket.io-client';

export const socket: Socket = io();

export const api = {
  getSettings: async () => {
    const res = await axios.get('/api/settings');
    return res.data;
  },
  updateSettings: async (data: any, adminToken: string) => {
    const res = await axios.put('/api/admin/settings', data, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    return res.data;
  },
  registerUser: async (data: { first_name: string; last_name: string; mobile: string; national_id: string; organization: string }) => {
    const res = await axios.post('/api/register', data);
    return res.data;
  },
  getTicket: async (token: string) => {
    const res = await axios.get(`/api/ticket/${token}`);
    return res.data;
  },
  adminLogin: async (credentials: { username: string; password: string }) => {
    const res = await axios.post('/api/admin/login', credentials);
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
  getCompetitionStatus: async () => {
    const res = await axios.get('/api/competition/status');
    return res.data;
  },
  startCompetition: async () => {
    const res = await axios.post('/api/admin/competition/start');
    return res.data;
  },
  finishCompetition: async () => {
    const res = await axios.post('/api/admin/competition/finish');
    return res.data;
  },
  submitAnswer: async (session_id: number, question_id: number, selected_answer: string) => {
    const res = await axios.post('/api/competition/answer', { session_id, question_id, selected_answer });
    return res.data;
  },
  submitSession: async (session_id: number) => {
    const res = await axios.post('/api/competition/submit-session', { session_id });
    return res.data;
  },
  getSessionResult: async (sessionId: number) => {
    const res = await axios.get(`/api/competition/result/${sessionId}`);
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
  importBackup: async (backupPayload: any) => {
    const res = await axios.post('/api/admin/backup/import', backupPayload);
    return res.data;
  }
};
