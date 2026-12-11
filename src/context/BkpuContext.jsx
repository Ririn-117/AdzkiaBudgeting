/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BASE, INITIAL_LOGS, INITIAL_LPJS, INITIAL_SUBMISSIONS } from '../data/bkpuData';
import { useLocation } from 'react-router-dom';
import { api } from '../services/api';
import { updateLpj } from '../services/lpjService';
import { formatShortDate } from '../services/unitService';
import {
  deleteNotificationRequest,
  fetchNotifications,
  mapNotificationRow,
  markAllNotificationsReadRequest,
  markNotificationReadRequest,
} from '../services/notificationService';

function mapBkpuNotification(n, i) {
  const base = mapNotificationRow(n, i);
  const rawTone = String(n.tag_tone || n.accent || 'sky').toLowerCase();
  const tone = rawTone === 'maroon' || rawTone === 'red' ? 'red'
    : rawTone === 'navy' ? 'navy'
    : rawTone === 'gray' || rawTone === 'slate' ? 'gray'
    : 'sky';
  return {
    ...base,
    tone,
    refUnit: n.ref_unit || '',
    right: n.right_label || undefined,
    meta: Array.isArray(n.meta) ? n.meta : base.footnote ? [base.footnote] : [base.time],
    actions: Array.isArray(base.actions) ? base.actions : [],
  };
}

const BkpuContext = createContext(null);

const stamp = () => {
  const d = new Date();
  return {
    date: d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':'),
    month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
  };
};

function mapDbSubmissionToBkpu(s) {
  let stage = 'antrean';
  if (['wr2_review','yayasan_review'].includes(s.workflow_stage) || s.status === 'disetujui') stage = 'wr2';
  else if (s.status === 'revisi') stage = 'perbaikan';
  else if (s.status === 'ditolak') stage = 'ditolak';

  return {
    id: s.code,
    unit: s.unit_name || 'Prodi S1 PGMI',
    faculty: 'Fak. Tarbiyah & Keguruan',
    title: s.title,
    pic: s.pic,
    category: s.category || 'Non Akademik',
    amount: Number(s.total_amount || 0),
    date: formatShortDate(s.submitted_at || s.created_at),
    time: '09:30',
    stage,
    slaDay: 1,
    docs: [3, 3],
    note: s.revision_note || s.position_label || '',
  };
}

export function BkpuProvider({ children }) {
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lpjs, setLpjs] = useState([]);
  const { pathname } = useLocation();
  const [logs, setLogs] = useState(INITIAL_LOGS);
  const [notifs, setNotifs] = useState([]);
  const [notifsLoading, setNotifsLoading] = useState(true);
  const [notifsError, setNotifsError] = useState(null);

  const refreshNotifs = useCallback(async () => {
    setNotifsLoading(true);
    try {
      const list = await fetchNotifications();
      setNotifs(list.map(mapBkpuNotification));
      setNotifsError(null);
    } catch (e) {
      setNotifsError(e);
    } finally {
      setNotifsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get('/submissions?size=200')
      .then((res) => {
        if (!active || !Array.isArray(res?.submissions)) return;
        const dbList = res.submissions
          .filter((s) => s.status !== 'draft')
          .map(mapDbSubmissionToBkpu);
        setSubmissions(dbList);
        setError(null);
      })
      .catch((e) => {
        if (!active) return;
        setError(e);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    let active = true;
    setNotifsLoading(true);
    fetchNotifications()
      .then((list) => {
        if (!active) return;
        setNotifs(list.map(mapBkpuNotification));
        setNotifsError(null);
      })
      .catch((e) => {
        if (active) setNotifsError(e);
      })
      .finally(() => {
        if (active) setNotifsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  

  // type: 'forward' | 'revise' | 'reject'
  const decideSubmission = useCallback((sub, type, note) => {
    const stage = { forward: 'wr2', revise: 'perbaikan', reject: 'ditolak' }[type];
    const result = { forward: 'lolos', revise: 'revisi', reject: 'tolak' }[type];
    const decisionApi = { forward: 'approve', revise: 'revisi', reject: 'reject' }[type];
    const t = stamp();

    setLoading(true);
    api.post(`/submissions/${encodeURIComponent(sub.id)}/verify`, {
      decision: decisionApi,
      note: note || '',
      title: sub.title,
      unit: sub.unit,
      pic: sub.pic,
      category: sub.category,
      amount: sub.amount,
    })
      .then(() => {
        setError(null);
        setSubmissions((prev) => prev.map((s) => (s.id === sub.id ? { ...s, stage, decisionNote: note, resubmit: false } : s)));
        setLogs((prev) => [
          {
            id: `USUL-${sub.id}-${Date.now()}`,
            ref: sub.id,
            kind: 'ANGGARAN',
            month: t.month,
            date: `${t.date} • ${t.time}`,
            title: sub.title,
            sub: sub.category,
            unit: sub.unit,
            amount: sub.amount,
            result,
            note: note || 'Dokumen lengkap dan sesuai SBM. Diteruskan ke Wakil Rektor II.',
            flag: null,
            verifier: 'Ahmad Zaky, S.E.',
            role: 'BKPU Anggaran',
            to: `${BASE}/pengajuan/${sub.id}`,
          },
          ...prev,
        ]);
      })
      .catch((e) => {
        setError(e);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/finance/activities').then(({rows}) => {
      if (!active) return;
      setLpjs(rows.filter(r=>r.lpj).map(r=>({
        id:r.lpj.code, activityId:r.id, unit:r.unit_name, title:r.title, ref:r.code,
        cat:r.category, pagu:r.paid, real:Number(r.lpj.realisasi_belanja), silpa:Number(r.lpj.silpa_amount),
        date:formatShortDate(r.lpj.submitted_at||r.lpj.created_at),
        stage:({verifikasi:'antrean',revisi:'revisi',disetujui:'sah',draft:'draft'})[r.lpj.status]||'draft',
        fiscal:{tone:r.lpj.status==='revisi'?'warn':'pending',note:r.lpj.doc_note||''},
      })));
    }).catch(()=>{if(active)setLpjs([]);});
    return ()=>{active=false;};
  },[pathname]);
  const decideLpj = useCallback(async (lpj,type,note) => {
    await api.post(`/finance/activities/${lpj.activityId||encodeURIComponent(lpj.id)}/verify`,{decision:type==='approve'?'approve':'revisi',note:note||''});
  }, []);

  const setNotifRead = useCallback(async (id, read = true) => {
    await markNotificationReadRequest(id, read);
    setNotifs((p) => p.map((n) => (n.id === id ? { ...n, unread: !read } : n)));
  }, []);
  const markAllNotifs = useCallback(async () => {
    await markAllNotificationsReadRequest();
    setNotifs((p) => p.map((n) => ({ ...n, unread: false })));
  }, []);
  const removeNotif = useCallback(async (id) => {
    await deleteNotificationRequest(id);
    setNotifs((p) => p.filter((n) => n.id !== id));
  }, []);

  const value = useMemo(() => ({
    submissions,
    lpjs,
    logs,
    notifs,
    notifsLoading,
    notifsError,
    refreshNotifs,
    loading,
    error,
    queue: submissions.filter((s) => s.stage === 'antrean' || s.stage === 'ditelaah'),
    lpjQueue: lpjs.filter((l) => l.stage === 'antrean'),
    unreadCount: notifs.filter((n) => n.unread).length,
    decideSubmission,
    decideLpj,
    setNotifRead,
    markAllNotifs,
    removeNotif,
  }), [submissions, lpjs, logs, notifs, notifsLoading, notifsError, refreshNotifs, loading, error, decideSubmission, decideLpj, setNotifRead, markAllNotifs, removeNotif]);

  return <BkpuContext.Provider value={value}>{children}</BkpuContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useBkpu() {
  const ctx = useContext(BkpuContext);
  if (!ctx) throw new Error('useBkpu harus dipakai di dalam BkpuProvider');
  return ctx;
}
