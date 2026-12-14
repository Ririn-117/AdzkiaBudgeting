import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { elapsedDays } from '../utils/reviewSubmission';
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

function mapDbSubmissionToBkpu(s) {
  let stage = 'antrean';
  if (['wr2_review','yayasan_review'].includes(s.workflow_stage) || s.status === 'disetujui') stage = 'wr2';
  else if (s.status === 'revisi') stage = 'perbaikan';
  else if (s.status === 'ditolak') stage = 'ditolak';

  return {
    id: s.code,
    unit: s.unit_name || 'Unit tidak diketahui',
    faculty: s.parent_faculty || '—',
    title: s.title,
    pic: s.pic,
    category: s.category || '—',
    amount: Number(s.total_amount || 0),
    date: formatShortDate(s.submitted_at || s.created_at),
    time: s.submitted_at ? String(s.submitted_at).replace('T',' ').slice(11,16) : '—',
    stage,
    slaDay: elapsedDays(s.bkpu_received_at || s.submitted_at) == null ? null : elapsedDays(s.bkpu_received_at || s.submitted_at)+1,
    documentCount: Number(s.document_count||0),
    itemCount: Number(s.item_count||0),
    resubmit: Number(s.revision_count)>0,
    period: s.ta,
    workflow: s.workflow_stage,
    sk: s.sk_number,
    actorRole: s.last_actor_role,
    receivedAt: s.bkpu_received_at||s.submitted_at,
    review_version:s.review_version,
    note: s.revision_note || s.position_label || '',
  };
}

export function BkpuProvider({ children }) {
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lpjs, setLpjs] = useState([]);
  const { pathname } = useLocation();
  const [logs] = useState([]);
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
    api.get('/submissions?size=1000000')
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
  }, [pathname]);
  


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
    decideLpj,
    setNotifRead,
    markAllNotifs,
    removeNotif,
  }), [submissions, lpjs, logs, notifs, notifsLoading, notifsError, refreshNotifs, loading, error, decideLpj, setNotifRead, markAllNotifs, removeNotif]);

  return <BkpuContext.Provider value={value}>{children}</BkpuContext.Provider>;
}

export function useBkpu() {
  const ctx = useContext(BkpuContext);
  if (!ctx) throw new Error('useBkpu harus dipakai di dalam BkpuProvider');
  return ctx;
}
