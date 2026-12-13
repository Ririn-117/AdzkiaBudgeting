import {useOriginalReport,ReportFeedback} from '../../components/reports/useOriginalReport';
import {ALL,ratio,date,money,periods,project} from '../../components/reports/originalReportData';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BellRing, CheckCircle2, ClipboardCheck, Printer, RotateCcw, ShieldCheck, SlidersHorizontal, Wallet } from 'lucide-react';
import { useWr2 } from '../../context/Wr2Context';
import { formatRupiah, formatRupiahCompact } from '../../utils/format';
import RevealAmount from '../../components/ui/RevealAmount';
import { BASE, OTP_THRESHOLD, WR2 } from '../../data/wr2Data';
import { sum } from '../../components/wr2/shared';
import SummaryCard from '../../components/ui/SummaryCard';
import Modal from '../../components/ui/Modal';
import { api } from '../../services/api';

export default function Wr2Dashboard() {
  const { submissions, queue } = useWr2();
  const live=useOriginalReport(),r=live.report;
  const TA='semua periode';
  const FAC_PAGU=r.units.map(u=>[u.name,ratio(u.paid,u.pagu),u.paid,u.pagu]);
  const logs=r.history.filter(h=>h.role==='wakil_rektor_2').map(h=>({id:h.key,title:h.sub.title,ref:h.code,text:h.note,note:h.note,date:date(h.date),time:date(h.date),status:h.action==='approve'?'Disetujui':h.action==='reject'?'Ditolak':'Revisi',tone:h.action==='approve'?'green':h.action==='reject'?'red':'amber',result:h.action==='approve'?'setuju':h.action==='reject'?'tolak':'revisi'}));
  const [ambang, setAmbang] = useState(false);
  const [dashStats, setDashStats] = useState(null);
  const [dashError, setDashError] = useState('');

  const loadDashboard = () => {
    api.get('/dashboard')
      .then((res) => {
        if (res?.stats) setDashStats(res.stats);
        setDashError('');
      })
      .catch((err) => {
        setDashError(err?.message || 'Gagal memuat ringkasan dashboard WR2.');
      });
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const by = (s) => submissions.filter((x) => x.stage === s);
  const ok = by('disetujui'), fix = by('revisi'), rej = by('ditolak');
  const late = queue.filter((s) => s.wait >= 2).length;
  const total = submissions.length || 1;
  const pct = (n) => Math.round((n / total) * 100);
  const prio = [...queue].sort((a, b) => b.wait - a.wait).slice(0, 2);
  const stack = [['#3f5a8a', ok.length], ['#7a0c16', queue.length], ['#9bb5ee', fix.length], ['#b4121f', rej.length]];

  const menungguCount = dashStats ? Number(dashStats.menungguPersetujuan || 0) : queue.length;
  const menungguNilai = dashStats ? Number(dashStats.nilaiMenunggu || 0) : sum(queue, 'amount');
  const disetujuiCount = dashStats ? Number(dashStats.jumlahDisetujui || 0) : ok.length;
  const disetujuiNilai = dashStats ? Number(dashStats.totalDisetujui || 0) : sum(ok, 'amount');
  const totalPagu = dashStats ? Number(dashStats.totalPaguUniversitas || 0) : 0;
  const totalDicairkan = dashStats ? Number(dashStats.totalDicairkan || 0) : 0;
  const serapanPct = totalPagu > 0 ? Math.min(100, Number(((totalDicairkan / totalPagu) * 100).toFixed(1))) : 0;
  const sisaPagu = Math.max(0, totalPagu - totalDicairkan);

  return (
    <div className="upage"><ReportFeedback state={live}/>
      {dashError && (
        <div className="card" style={{ borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <span>{dashError}</span>
          <button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={loadDashboard}>Muat Ulang</button>
        </div>
      )}

      <section className="card bk-hero">
        <div>
          <div className="bk-chips">
            <span className="bk-pill"><ShieldCheck size={14} /> Portal Otorisator Utama</span>
            <span className="bk-pill ghost">SK Rektorat No. 001/SK-PIMP/UA/2024</span>
          </div>
          <p className="u-hint" style={{ margin: '0.6rem 0 0' }}>Batas Otorisasi: &gt; Rp {new Intl.NumberFormat('id-ID').format(OTP_THRESHOLD)}</p>
          <h1>Selamat Datang, {WR2.name}</h1>
          <p style={{ margin: 0, color: '#475569', maxWidth: 640 }}>Pusat Otorisasi & Disposisi Anggaran Operasional & Investasi {TA}. Evaluasi keselarasan pagu SBM, telaah BKPU, serta validasi likuiditas yayasan secara akuntabel.</p>
        </div>
        <div className="u-ph-actions">
          <button type="button" className="u-btn u-btn-soft" onClick={() => window.print()}><Printer size={15} /> Cetak Ringkasan Eksekutif</button>
          <button type="button" className="u-btn u-btn-navy" onClick={() => setAmbang(true)}><SlidersHorizontal size={15} /> Ambang Otorisasi</button>
        </div>
      </section>

      <div className="u-sum-grid cols-4">
        <SummaryCard tone="maroon" label="Menunggu Keputusan" icon={ClipboardCheck} value={`${menungguCount} Pengajuan Unit`} sub={<>Nominal tertahan: <RevealAmount value={menungguNilai} /></>}>
          <p className="u-sum-sub"><b style={{ color: '#b4121f' }}>{late} Usulan &gt; 48 Jam</b> • <Link to={`${BASE}/menunggu`} className="u-link">Periksa List <ArrowRight size={12} /></Link></p>
        </SummaryCard>
        <SummaryCard tone="blue" label="Disetujui Periode Ini" icon={CheckCircle2} value={`${disetujuiCount} Kegiatan Lolos`} sub={<RevealAmount value={disetujuiNilai} />}>
          <p className="u-sum-sub">SK Terbit / Siap Kasir</p>
        </SummaryCard>
        <SummaryCard tone="slate" label="Perlu Revisi / Retur" icon={RotateCcw} value={`${fix.length} Pengajuan`} sub={<RevealAmount value={sum(fix, 'amount')} />}>
          <p className="u-sum-sub">Koreksi Volume & KAK • Tenggat 7 Hari</p>
        </SummaryCard>
        <SummaryCard tone="navy" label="Serapan Pagu RKAT" icon={Wallet} value={<RevealAmount value={totalDicairkan} />} sub="terealisasi">
          <div className="u-bar"><i style={{ width: `${serapanPct}%` }} /></div>
          <p className="u-sum-sub">{serapanPct}% • Pagu Total <RevealAmount value={totalPagu} /> • Sisa <RevealAmount value={sisaPagu} /></p>
        </SummaryCard>
      </div>

      {prio.length > 0 && (
        <section className="bk-alert">
          <span className="bk-alert-icon"><BellRing size={22} /></span>
          <div>
            <p><span className="u-badge u-badge-maroon">PRIORITAS EKSEKUTIF SEGERA</span> <b>{prio.length} Pengajuan Melampaui SLA Standar WR2</b></p>
            <p className="bk-alert-text">{prio.map((s) => s.id).join(' & ')} Siap Otorisasi Final</p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {prio.map((s, i) => (
              <Link
                key={s.id}
                to={`${BASE}/pengajuan/${s.id}`}
                className={`u-btn u-btn-sm ${i === 0 ? 'u-btn-primary' : 'u-btn-navy'}`}
                title={`${s.unit} • ${formatRupiah(s.amount)}`}
              >
                {s.unit} • {formatRupiahCompact(s.amount)} — {i === 0 ? 'Disposisi' : 'Tinjau'}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="bk-sec-head tight">
          <div><h2><ClipboardCheck size={20} /> Daftar Pengajuan Menunggu Keputusan WR2</h2></div>
          <span className="u-badge u-badge-sky">Total {queue.length} Usulan Tertunda</span>
        </div>
        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 760 }}>
            <thead><tr><th>No. Usulan & Unit</th><th>Nama Kegiatan & Kategori</th><th className="num">Total Anggaran</th><th>Verifikasi BKPU</th><th className="center">Lama Tunggu</th><th className="center">Aksi</th></tr></thead>
            <tbody>
              {[...queue].sort((a, b) => b.wait - a.wait).map((s) => (
                <tr key={s.id}>
                  <td><span className="u-id">{s.id}</span><span className="u-cell-sub">{s.unit} - {s.fc}</span><span className="u-badge u-badge-sky">{s.category}</span></td>
                  <td style={{ maxWidth: 260 }}><span className="u-cell-title">{s.title}</span><span className="u-cell-sub">Pelaksanaan: {s.entry}</span></td>
                  <td className="num strong" title={formatRupiah(s.amount)}>{formatRupiahCompact(s.amount)}<span className="u-cell-sub">{s.mak.replace('MAK: ', 'Pos Akun ')}</span></td>
                  <td><span className="u-badge u-badge-green"><CheckCircle2 size={12} /> SBM Sesuai</span></td>
                  <td className="center"><span className={`u-badge ${s.wait >= 2 ? 'u-badge-red' : 'u-badge-sky'}`}>{s.wait} Hari</span></td>
                  <td className="center"><Link to={`${BASE}/pengajuan/${s.id}`} className="u-btn u-btn-primary u-btn-sm">Tinjau Usulan</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {queue.length === 0 && <div className="u-empty"><strong>Tidak ada antrean</strong>Semua usulan telah diputuskan.</div>}
        </div>
        <div className="u-tfoot-bar">
          <span>Total Anggaran Tertahan: <b title={formatRupiah(sum(queue, 'amount'))}>{formatRupiahCompact(sum(queue, 'amount'))}</b> • {queue.length} Kegiatan</span>
          <Link to={`${BASE}/menunggu`} className="u-link">Buka Konsol Disposisi Multi-Pengajuan <ArrowRight size={13} /></Link>
        </div>
      </section>

      <div className="wr2-three">
        <section className="card">
          <div className="bk-sec-head tight"><h2>Serapan Pagu Fakultas</h2><span className="u-badge u-badge-sky">Contoh</span></div>
          {FAC_PAGU.map(([name, p, real, pagu]) => (
            <div key={name} className="wr2-fac">
              <p><b>{name}</b><b>{p}%</b></p>
              <div className="u-bar"><i style={{ width: `${p}%` }} /></div>
              <small>Terserap: {real} <span>Pagu: {pagu}</span></small>
            </div>
          ))}
          <Link to={`${BASE}/laporan`} className="u-btn u-btn-soft u-btn-block">Lihat Analitik Ledger Lengkap</Link>
        </section>

        <section className="card">
          <h2 className="u-h2">Komposisi Pengajuan</h2>
          <div className="wr2-stack">{stack.map(([c, n]) => <i key={c} style={{ background: c, width: `${pct(n)}%` }} />)}</div>
          <ul className="wr2-legend">
            <li><i style={{ background: '#3f5a8a' }} /> Disetujui <b>{ok.length} ({pct(ok.length)}%)</b></li>
            <li><i style={{ background: '#1e3a8a' }} /> Menunggu <b>{queue.length} ({pct(queue.length)}%)</b></li>
            <li><i style={{ background: '#9bb5ee' }} /> Revisi <b>{fix.length} ({pct(fix.length)}%)</b></li>
            <li><i style={{ background: '#dc2626' }} /> Ditolak <b>{rej.length} ({pct(rej.length)}%)</b></li>
          </ul>
        </section>

        <section className="card">
          <div className="bk-sec-head tight"><h2>Log Disposisi WR2</h2><span className="u-hint"><i className="bk-live-dot" /> Real-time</span></div>
          <ul className="u-timeline">
            {logs.slice(0, 3).map((l) => (
              <li key={l.id} className={l.tone === 'maroon' ? 'tl-maroon' : ''}>
                <i />
                <div><div className="u-tl-head"><strong>{l.title}</strong><time>{l.time}</time></div><p>{l.text}</p></div>
              </li>
            ))}
          </ul>
          <Link to={`${BASE}/riwayat`} className="u-btn u-btn-soft u-btn-block">Buka Seluruh Riwayat Disposisi</Link>
        </section>
      </div>

      <Modal open={ambang} title="Ambang Otorisasi" onClose={() => setAmbang(false)} footer={<button type="button" className="u-btn u-btn-primary" onClick={() => setAmbang(false)}>Tutup</button>}>
        <table className="u-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Nilai Usulan</th><th>Ketentuan</th></tr></thead>
          <tbody>
            <tr><td>Sampai Rp20 juta</td><td>Diputuskan WR II (TTE)</td></tr>
            <tr><td>&gt; Rp20 juta</td><td>WR II + verifikasi OTP</td></tr>
            <tr><td>&gt; Rp100 juta</td><td>Paraf pengantar WR II + keputusan Rektor</td></tr>
          </tbody>
        </table>
      </Modal>
    </div>
  );
}
