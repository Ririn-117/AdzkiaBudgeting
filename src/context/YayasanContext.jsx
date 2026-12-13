import { createContext, useCallback, useContext, useEffect, useState, useMemo } from 'react';
import {
  INITIAL_SUMMARY,
  CATEGORIES_3_PILAR,
  CHART_DATA,
  REKENING_KAS,
  YAYASAN,
} from '../data/yayasanData';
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

const YayasanContext = createContext(null);

function mapYayasanNotification(n, i) {
  const base = mapNotificationRow(n, i);
  const tagUpper = String(base.tag || '').toUpperCase();
  const type = base.cat === 'keuangan' || tagUpper.includes('PENCAIRAN') || tagUpper.includes('SP2D')
    ? 'pencairan'
    : base.cat === 'tindakan' || base.critical
      ? 'peringatan'
      : 'info';
  const rawTone = String(n.tag_tone || n.accent || 'blue').toLowerCase();
  const tagTone = rawTone === 'red' || rawTone === 'maroon' ? 'red'
    : rawTone === 'amber' ? 'amber'
    : rawTone === 'green' ? 'green'
    : 'blue';
  return {
    ...base,
    type,
    tagTone,
    description: base.body,
    accentBorder: Boolean(base.critical),
    refId: base.ref,
  };
}

export function YayasanProvider({ children }) {
  const { pathname } = useLocation();
  const [pending, setPending] = useState([]);
  const [pendingError,setPendingError]=useState('');
  const [pendingLoading,setPendingLoading]=useState(true);
  const [logs, setLogs] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [notifsLoading, setNotifsLoading] = useState(true);
  const [notifsError, setNotifsError] = useState(null);
  const [categories] = useState(CATEGORIES_3_PILAR);
  const [summary, setSummary] = useState(INITIAL_SUMMARY);
  const [selectedItem, setSelectedItem] = useState(null);

  const refreshNotifs = useCallback(async () => {
    setNotifsLoading(true);
    try {
      const list = await fetchNotifications();
      setNotifs(list.map(mapYayasanNotification));
      setNotifsError(null);
    } catch (e) {
      setNotifsError(e);
    } finally {
      setNotifsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setPendingLoading(true);
    setPendingError('');
    api.get('/disbursements?size=1000000')
      .then((res) => {
        if (!active || !Array.isArray(res?.disbursements)) return;
        const dbPending = res.disbursements
          .filter((d) => d.status === 'menunggu_yayasan')
          .map((d) => ({
            id: d.code,
            ref: d.ref || d.code,
            unit: d.unit_name || 'Unit',
            fakultas: d.parent_faculty || '—',
            faculty: d.parent_faculty || '—',
            pilar: d.yayasan_category || '-',
            kategoriPilar: d.yayasan_category || d.submission_category || '-',
            program: d.activity || 'Kegiatan RKAT',
            pic: d.activity_pic || '—',
            skWr2: d.submission_sk || '—',
            rsk: d.ref || '—',
            paguDisetujui: Number(d.approved || 0),
            pencairanLalu: Number(d.paid_amount || 0),
            pencairanLaluLabel: 'Rp '+Number(d.paid_amount || 0).toLocaleString('id-ID'),
            sisaPagu: Math.max(0,Number(d.approved||0)-Number(d.paid_amount||0)-Number(d.amount||0)),
            paguTotal: Number(d.approved || 0),
            nilaiDiminta: Number(d.amount || 0),
            termin: d.termin || 'Termin 1',
            rekening: `${d.bank_name || '—'} (${d.bank_account || '—'})`,
            tglMasuk: formatShortDate(d.requested_at || d.created_at),
            date: formatShortDate(d.requested_at || d.created_at),
            time: d.requested_at ? String(d.requested_at).replace('T',' ').slice(11,16) : '—',
            rekeningTujuan: `${d.bank_name || '—'} (${d.bank_account || '—'})`,
            prioritas: 'Normal',
            status: 'Menunggu ACC Yayasan',
          }));
        setPending(dbPending);
      })
      .catch(e => {if(active){setPending([]);setPendingError(e.message);}})
      .finally(()=>{if(active)setPendingLoading(false);});
    return () => { active = false; };
  }, [pathname]);

  useEffect(() => {
    let active = true;
    setNotifsLoading(true);
    fetchNotifications()
      .then((list) => {
        if (!active) return;
        setNotifs(list.map(mapYayasanNotification));
        setNotifsError(null);
      })
      .catch((e) => {
        if (active) setNotifsError(e);
      })
      .finally(() => {
        if (active) setNotifsLoading(false);
      });
    return () => { active = false; };
  }, []);

  const approveRequest = async (id, note = 'Di-ACC Yayasan via TTE Digital.') => {
    const item = pending.find((p) => p.id === id);
    if (!item) return false;

    try {
      await api.post(`/disbursements/${encodeURIComponent(id)}/process`, {
        decision: 'cair',
        note: note || '',
      });
    } catch {
      return false;
    }

    setPending((prev) => prev.filter((p) => p.id !== id));
    setLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        status: 'Disetujui Ketua',
        tone: 'green',
        time: 'Baru saja',
        title: item.program,
        ref: item.ref,
        nominal: item.nilaiDiminta,
        note: note || 'Disetujui untuk diteruskan ke kasir BSI Cash Management.',
      },
      ...prev,
    ]);

    setSummary((prev) => ({
      ...prev,
      menungguPersetujuan: Math.max(0, prev.menungguPersetujuan - 1),
      totalNilaiMenunggu: Math.max(0, prev.totalNilaiMenunggu - item.nilaiDiminta),
    }));
    return true;
  };

  const rejectRequest = async (id, note = 'Diminta perbaikan rincian anggaran.') => {
    const item = pending.find((p) => p.id === id);
    if (!item) return false;

    try {
      await api.post(`/disbursements/${encodeURIComponent(id)}/process`, {
        decision: 'ditolak',
        note: note || '',
      });
    } catch {
      return false;
    }

    setPending((prev) => prev.filter((p) => p.id !== id));
    setLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        status: 'Perlu Penyesuaian',
        tone: 'amber',
        time: 'Baru saja',
        title: item.program,
        ref: item.ref,
        nominal: item.nilaiDiminta,
        note: note,
      },
      ...prev,
    ]);

    setSummary((prev) => ({
      ...prev,
      menungguPersetujuan: Math.max(0, prev.menungguPersetujuan - 1),
      totalNilaiMenunggu: Math.max(0, prev.totalNilaiMenunggu - item.nilaiDiminta),
    }));
    return true;
  };

  // Minta Revisi — wajib catatan; unit dapat memperbaiki & mengirim ulang
  const reviseRequest = async (id, note = '') => {
    const item = pending.find((p) => p.id === id);
    if (!item || !String(note).trim()) return false;

    try {
      await api.post(`/disbursements/${encodeURIComponent(id)}/process`, {
        decision: 'revisi',
        note: note.trim(),
      });
    } catch {
      return false;
    }

    setPending((prev) => prev.filter((p) => p.id !== id));
    setLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        status: 'Perlu Revisi',
        tone: 'amber',
        time: 'Baru saja',
        title: item.program,
        ref: item.ref,
        nominal: item.nilaiDiminta,
        note: note.trim(),
      },
      ...prev,
    ]);
    setSummary((prev) => ({
      ...prev,
      menungguPersetujuan: Math.max(0, prev.menungguPersetujuan - 1),
      totalNilaiMenunggu: Math.max(0, prev.totalNilaiMenunggu - item.nilaiDiminta),
    }));
    return true;
  };

  // Tunda/Klarifikasi — wajib catatan; status tetap menunggu_yayasan,
  // item TIDAK keluar dari antrean karena Yayasan masih harus memutuskan.
  const clarifyRequest = async (id, note = '') => {
    const item = pending.find((p) => p.id === id);
    if (!item || !String(note).trim()) return false;

    try {
      await api.post(`/disbursements/${encodeURIComponent(id)}/process`, {
        decision: 'klarifikasi',
        note: note.trim(),
      });
    } catch {
      return false;
    }

    setLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        status: 'Klarifikasi',
        tone: 'amber',
        time: 'Baru saja',
        title: item.program,
        ref: item.ref,
        nominal: item.nilaiDiminta,
        note: note.trim(),
      },
      ...prev,
    ]);
    return true;
  };

  const markNotificationRead = useCallback(async (id, read = true) => {
    await markNotificationReadRequest(id, read);
    setNotifs((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: !read } : n))
    );
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await markAllNotificationsReadRequest();
    setNotifs((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  const removeNotification = useCallback(async (id) => {
    await deleteNotificationRequest(id);
    setNotifs((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const unreadNotifCount = useMemo(
    () => notifs.filter((n) => n.unread).length,
    [notifs]
  );

  const value = {
    yayasanInfo: YAYASAN,
    rekeningKas: REKENING_KAS,
    summary,
    categories,
    chartData: CHART_DATA,
    pending,
    pendingError, pendingLoading,
    logs,
    notifs,
    notifsLoading,
    notifsError,
    refreshNotifs,
    unreadNotifCount,
    selectedItem,
    setSelectedItem,
    approveRequest,
    rejectRequest,
    reviseRequest,
    clarifyRequest,
    markNotificationRead,
    markAllNotificationsRead,
    removeNotification,
  };

  return (
    <YayasanContext.Provider value={value}>
      {children}
    </YayasanContext.Provider>
  );
}

export function useYayasan() {
  const ctx = useContext(YayasanContext);
  if (!ctx) {
    throw new Error('useYayasan must be used within YayasanProvider');
  }
  return ctx;
}
