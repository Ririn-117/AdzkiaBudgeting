import { elapsedDays, visibleToWr2, wr2Stage, executeReviewBatch } from '../utils/reviewSubmission';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { useLocation } from 'react-router-dom';
import { api } from '../services/api';
import { formatShortDate } from '../services/unitService';
import {
  deleteNotificationRequest,
  fetchNotifications,
  mapNotificationRow,
  markAllNotificationsReadRequest,
  markNotificationReadRequest,
} from '../services/notificationService';

function mapWr2Notification(n, i) {
  const base = mapNotificationRow(n, i);
  const rawTone = String(n.tag_tone || n.accent || 'sky').toLowerCase();
  const tone = rawTone === 'maroon' || rawTone === 'red' ? 'maroon'
    : rawTone === 'navy' || rawTone === 'blue' ? 'blue'
    : rawTone === 'gray' || rawTone === 'slate' ? 'gray'
    : 'sky';
  const tagUpper = String(base.tag || '').toUpperCase();
  const cat = tagUpper.includes('REVISI') ? 'revisi'
    : base.cat === 'tindakan' ? 'menunggu'
    : 'status';
  return {
    ...base,
    cat,
    tone,
    foot: base.footnote || base.time,
    actions: Array.isArray(base.actions) ? base.actions : [],
  };
}

const Ctx = createContext(null);

function mapDbSubmissionToWr2(s) {
  const stage=wr2Stage(s);
  const result={disetujui:'setuju',revisi:'revisi',ditolak:'tolak'}[stage];

  const dt = formatShortDate(s.submitted_at || s.created_at);

  return {
    id: s.code,
    unit: s.unit_name || 'Unit tidak diketahui',
    faculty: s.parent_faculty || '—',
    fc: s.unit_code || '',
    title: s.title,
    pic: s.pic,
    amount: Number(s.total_amount || 0),
    mak: '',
    fund: s.source || '—',
    date: dt,
    time: s.submitted_at ? String(s.submitted_at).replace('T',' ').slice(11,16) : '—',
    entry: s.wr2_received_at ? formatShortDate(s.wr2_received_at) : '—',
    entryTime: s.wr2_received_at ? String(s.wr2_received_at).replace('T',' ').slice(11,16) : '—',
    wait: elapsedDays(s.wr2_received_at),
    period:s.ta,
    review_version:s.review_version,
    workflow:s.workflow_stage,
    receivedAt:s.wr2_received_at,
    category: s.category || '—',
    stage,
    result,
    sk: s.sk_number || null,
    decidedAt: s.approved_at
      ? formatShortDate(s.approved_at)
      : undefined,
    note: s.last_note || s.revision_note || '',
  };
}

function mapDbActivityToLog(a, i) {
  return {
    id: `log-${a.id || i}`,
    tone: a.tone || 'slate',
    title: a.title || a.action || 'Aktivitas',
    time: formatShortDate(a.created_at),
    text: [a.user_name, a.detail].filter(Boolean).join(' — ') || '',
  };
}

export function Wr2Provider({ children }) {
  const { pathname } = useLocation();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notifs, setNotifs] = useState([]);
  const [notifsLoading, setNotifsLoading] = useState(true);
  const [notifsError, setNotifsError] = useState(null);
  const [logs, setLogs] = useState([]);

  const loadSubmissions = useCallback(() => {
    setLoading(true);
    return api.get('/submissions?size=1000000')
      .then((res) => {
        if (!Array.isArray(res?.submissions)) return;
        setSubmissions(
          res.submissions
            .filter(visibleToWr2)
            .map(mapDbSubmissionToWr2)
        );
        setError(null);
      })
      .catch((e) => setError(e))
      .finally(() => setLoading(false));
  }, []);

  const loadLogs = useCallback(() => {
    api.get('/dashboard')
      .then((res) => {
        if (Array.isArray(res?.activities)) setLogs(res.activities.map(mapDbActivityToLog));
      })
      .catch(() => {});
  }, []);

  const refreshNotifs = useCallback(async () => {
    setNotifsLoading(true);
    try {
      const list = await fetchNotifications();
      setNotifs(list.map(mapWr2Notification));
      setNotifsError(null);
    } catch (e) {
      setNotifsError(e);
    } finally {
      setNotifsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setNotifsLoading(true);
    fetchNotifications()
      .then((list) => {
        if (!active) return;
        setNotifs(list.map(mapWr2Notification));
        setNotifsError(null);
      })
      .catch((e) => {
        if (active) setNotifsError(e);
      })
      .finally(() => {
        if (active) setNotifsLoading(false);
      });
    return () => { active = false; };
  }, [pathname]);

  // Ambil data pengajuan & log aktual dari API
  useEffect(() => {
    loadSubmissions();
    loadLogs();
  }, [loadSubmissions, loadLogs, pathname]);

  const decide = useCallback(async (subs,type,note) => {
    const decision={setuju:'approve',revisi:'revisi',tolak:'reject'}[type];
    if(!decision)throw new Error('Jenis keputusan tidak valid.');
    const results=await executeReviewBatch(api,subs,decision,note||'');
    await loadSubmissions();loadLogs();return results;
  }, [loadSubmissions,loadLogs]);

  const setRead = useCallback(async (id, read = true) => {
    await markNotificationReadRequest(id, read);
    setNotifs((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: !read } : n))
    );
  }, []);

  const markAll = useCallback(async () => {
    await markAllNotificationsReadRequest();
    setNotifs((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  const removeNotif = useCallback(async (id) => {
    await deleteNotificationRequest(id);
    setNotifs((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const value = useMemo(
    () => ({
      submissions,
      notifs,
      notifsLoading,
      notifsError,
      refreshNotifs,
      logs,
      loading,
      error,
      decide,
      setRead,
      markAll,
      removeNotif,

      queue: submissions.filter(
        (s) => s.stage === 'menunggu'
      ),

      unreadCount: notifs.filter(
        (n) => n.unread
      ).length,
    }),
    [
      submissions,
      notifs,
      notifsLoading,
      notifsError,
      refreshNotifs,
      logs,
      loading,
      error,
      decide,
      setRead,
      markAll,
      removeNotif,
    ]
  );

  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}

export function useWr2() {
  const ctx = useContext(Ctx);

  if (!ctx) {
    throw new Error(
      'useWr2 harus dipakai di dalam Wr2Provider'
    );
  }

  return ctx;
}
