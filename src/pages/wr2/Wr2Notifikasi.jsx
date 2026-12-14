import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, Mail, MailOpen, MessageSquare, ShieldCheck, SlidersHorizontal, Trash2, KeyRound, Pencil, Lock, BellOff } from 'lucide-react';
import { useWr2 } from '../../context/Wr2Context';
import { OTP_THRESHOLD } from '../../data/wr2Data';
import { OtpModal, Toggle } from '../../components/wr2/shared';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { updateProfileRequest } from '../../services/authService';

const TABS = [['all', 'Semua Notifikasi'], ['menunggu', 'Menunggu Otorisasi'], ['revisi', 'Revisi Dikirim Ulang'], ['status', 'Status Keputusan']];
const TONE = { maroon: ['#7a0c16', '#fff'], blue: ['#dfe9ff', '#2447a3'], sky: ['#e0ecff', '#2447a3'], gray: ['#eef0f4', '#475569'] };
const PHONE_RE = /^\+?[0-9\s-]{8,20}$/;

function Rich({ text }) { return text.split('**').map((p, i) => (i % 2 ? <b key={i}>{p}</b> : <span key={i}>{p}</span>)); }

export default function Wr2Notifikasi() {
  const toast = useToast();
  const { submissions, notifs, notifsLoading, notifsError, refreshNotifs, setRead, markAll, removeNotif } = useWr2();
  const [tab, setTab] = useState('all');
  const [busy, setBusy] = useState(false);

  const count = (k) => (k === 'all' ? notifs.length : notifs.filter((n) => n.cat === k).length);
  const list = useMemo(() => notifs.filter((n) => tab === 'all' || n.cat === tab).sort((a, b) => b.order - a.order), [notifs, tab]);

  const handleMarkAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await markAll();
      toast.push('Semua notifikasi ditandai telah dibaca.');
    } catch (err) {
      toast.push(err?.message || 'Gagal menandai semua notifikasi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSetRead = async (id, read = true) => {
    try {
      await setRead(id, read);
    } catch (err) {
      toast.push(err?.message || 'Gagal memperbarui status notifikasi.', 'error');
    }
  };

  const handleRemove = async (id) => {
    try {
      await removeNotif(id);
      toast.push('Notifikasi dihapus.');
    } catch (err) {
      toast.push(err?.message || 'Gagal menghapus notifikasi.', 'error');
    }
  };

  return (
    <div className="upage">
      <header className="u-ph">
        <div>
          <p className="u-hint" style={{ margin: 0 }}>Sistem › <b>Notifikasi</b></p>
          <h1 style={{ fontSize: '1.7rem' }}>Pusat Notifikasi & Disposisi Pimpinan</h1>
          <p style={{ margin: '0.4rem 0 0', color: '#475569', maxWidth: 560, fontSize: '0.92rem' }}>Pemberitahuan real-time pengajuan baru masuk ke meja pimpinan, revisi yang telah dikirim ulang unit, dan pembaruan sistem anggaran.</p>
        </div>
        <div className="u-ph-actions">
          <button type="button" className="u-btn u-btn-outline" disabled={busy || notifs.length === 0} onClick={handleMarkAll}><CheckCheck size={15} /> Tandai Semua Dibaca</button>

        </div>
      </header>

      <div className="u-tabs" role="tablist">
        {TABS.map(([k, label]) => (<button key={k} type="button" role="tab" aria-selected={tab === k} className={`u-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label} <em className={k === 'menunggu' ? 'alert' : ''}>{count(k)}</em></button>))}
      </div>

      <div>
        <div className="bk-col">
          {notifsError && (
            <div className="card" style={{ borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <span>{notifsError?.message || 'Gagal memuat notifikasi dari server.'}</span>
              <button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={refreshNotifs}>Muat Ulang</button>
            </div>
          )}
          {notifsLoading && notifs.length === 0 && (
            <div className="card u-empty"><strong>Memuat notifikasi...</strong>Mengambil daftar notifikasi terbaru dari server.</div>
          )}
          {!notifsLoading && !notifsError && list.length === 0 && <div className="card u-empty"><BellOff size={30} /><strong>Tidak ada notifikasi</strong>Semua notifikasi sudah ditinjau.</div>}
          {list.map((n) => {
            const tonePair = TONE[n.tone] || TONE.sky;
            return (
              <article key={n.id} className={`u-notif ${n.tone === 'maroon' ? 'accent-maroon' : n.tone === 'blue' ? 'accent-navy' : 'accent-slate'} ${n.unread ? 'unread' : ''}`}>
                <div className="u-notif-main">
                  <div className="u-notif-top">
                    <div className="u-notif-tags">
                      <b className="bk-ntag" style={{ background: tonePair[0], color: tonePair[1] }}>{n.tag}</b>
                      <span style={{ fontWeight: 700, color: '#161a77' }}>{n.ref}</span>
                      {n.unread && <span className="u-new"><i /> Baru</span>}
                    </div>
                    <time>{n.time}</time>
                  </div>
                  <h3>{n.title}</h3>
                  <p><Rich text={n.body} /></p>
                  {n.bar && <div className="u-bar maroon" style={{ margin: '0.6rem 0' }}><i style={{ width: `${n.bar}%` }} /></div>}
                  <div className="u-notif-actions">
                    <div className="u-actions" style={{ flexWrap: 'wrap' }}>
                      <span className="u-footnote">{n.foot}</span>
                      {submissions.find(s=>n.ref===`Ref: ${s.id}`) && <Link className="u-btn u-btn-sm u-btn-outline" onClick={()=>handleSetRead(n.id,true)} to={`/dashboard/wakil-rektor-2/pengajuan/${encodeURIComponent(submissions.find(s=>n.ref===`Ref: ${s.id}`).id)}`}>Lihat pengajuan</Link>}
                      {(n.actions || []).map((a) => {
                        if (a.to) return <Link key={a.label} to={a.to} onClick={() => handleSetRead(n.id, true)} className={`u-btn u-btn-sm ${a.primary ? 'u-btn-primary' : 'u-btn-soft'}`}>{a.label}</Link>;
                        return null;
                      })}
                    </div>
                    <div className="u-actions">
                      <button type="button" className="u-iconbtn" aria-label={n.unread ? 'Tandai dibaca' : 'Tandai belum dibaca'} onClick={() => handleSetRead(n.id, n.unread)}>{n.unread ? <MailOpen size={17} /> : <Mail size={17} />}</button>
                      <button type="button" className="u-iconbtn danger" aria-label="Hapus" onClick={() => handleRemove(n.id)}><Trash2 size={17} /></button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>


    </div>
  );
}
