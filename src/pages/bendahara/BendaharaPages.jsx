import { SubstitutionRabDetails } from '../../components/finance/SubstitutionRab';
import { sourceLabel } from '../../components/finance/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Download,
  FilePen,
  FileSpreadsheet,
  Search,
  Wallet,
  XCircle,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import RevealAmount from '../../components/ui/RevealAmount';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { getMeRequest } from '../../services/authService';
import {
  deleteNotificationRequest,
  fetchNotifications,
  markAllNotificationsReadRequest,
  markNotificationReadRequest,
} from '../../services/notificationService';
import { formatRupiah } from '../../utils/format';
import { downloadExcel, downloadPdf } from '../../utils/exportFile';

function Stat({ icon: Icon, label, value, sub, tone = 'maroon' }) {
  return (
    <div className={`admin-stat admin-stat-${tone}`}>
      <div>
        <span>{label}</span>
        <p>{value}</p>
        <small>{sub}</small>
      </div>
      <Icon size={22} />
    </div>
  );
}

function EmptyState({ title = 'Belum ada data', text = 'Belum ada transaksi pencairan untuk ditampilkan.' }) {
  return (
    <div className="admin-empty">
      <div className="admin-empty-icon"><Wallet size={28} /></div>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}

function StatusBadge({ status }) {
  if (status === 'cair') return <span className="u-badge u-badge-green">ACC / Dicairkan</span>;
  if (status === 'menunggu_bkpu') return <span className="u-badge u-badge-sky">Menunggu BKPU</span>;
  if (status === 'menunggu_yayasan') return <span className="u-badge u-badge-sky">Menunggu ACC Yayasan</span>;
  if (status === 'menunggu_bendahara') return <span className="u-badge u-badge-amber">Menunggu ACC Akhir</span>;
  if (status === 'ditolak') return <span className="u-badge u-badge-red">Ditolak</span>;
  return <span className="u-badge u-badge-amber">Menunggu ACC</span>;
}

export function BendaharaDashboard() {
  const [data, setData] = useState(null);

  const load = () => {
    api.get('/dashboard').then((res) => setData(res)).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const stats = data?.stats || {};
  const pending = data?.pendingDisbursements || [];
  const unitRecap = data?.unitRecap || [];

  return (
    <div className="upage">
      <PageHeader
        title="Dashboard Bendahara Kampus"
        subtitle="Pusat rekapitulasi pencairan anggaran kampus dan otorisasi ACC pencairan dana unit/prodi."
        accent
        actions={
          <>
            <Link to="/dashboard/bendahara/rekap" className="u-btn u-btn-outline">
              <FileSpreadsheet size={15} /> Rekap Pencairan
            </Link>
            <Link to="/dashboard/bendahara/acc" className="u-btn u-btn-primary">
              <CheckCircle2 size={15} /> ACC Pencairan ({stats.menungguAcc ?? 0})
            </Link>
          </>
        }
      />

      <section className="admin-stat-grid admin-stat-grid-4">
        <Stat
          icon={CircleDollarSign}
          label="Anggaran Disetujui"
          value={<RevealAmount value={stats.anggaranDisetujui ?? 0} />}
          sub={data?.period?.label || 'Periode Aktif'}
          tone="navy"
        />
        <Stat
          icon={Clock3}
          label="Menunggu ACC"
          value={<RevealAmount value={stats.nilaiMenungguAcc ?? 0} />}
          sub={`${stats.menungguAcc ?? 0} pengajuan pencairan`}
          tone="maroon"
        />
        <Stat
          icon={CheckCircle2}
          label="Telah Dicairkan"
          value={<RevealAmount value={stats.totalDicairkan ?? 0} />}
          sub={`${stats.jumlahDicairkan ?? 0} transaksi selesai`}
          tone="green"
        />
        <Stat
          icon={Wallet}
          label="Sisa Kewajiban Cair"
          value={<RevealAmount value={stats.sisaKewajibanCair ?? 0} />}
          sub="Belum direalisasikan"
          tone="slate"
        />
      </section>

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <h3 className="u-h2" style={{ margin: 0 }}>Antrean Pencairan Menunggu ACC</h3>
          <Link to="/dashboard/bendahara/acc" className="u-btn u-btn-sm u-btn-soft">
            Kelola Semua ACC <ArrowRight size={14} />
          </Link>
        </div>
        {pending.length === 0 ? (
          <EmptyState title="Tidak ada antrean ACC" text="Seluruh permohonan pencairan anggaran sudah diproses." />
        ) : (
          <div className="u-scroll">
            <table className="u-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Unit / Prodi</th>
                  <th>Kegiatan</th>
                  <th>Termin</th><th>Sumber Anggaran</th>
                  <th className="num">Nominal</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {pending.slice(0, 6).map((d) => (
                  <tr key={d.id}>
                    <td><b>{d.code}</b><div style={{ fontSize: '0.78rem', color: '#64748b' }}>{d.ref}</div></td>
                    <td>{d.unit_name || '-'}</td>
                    <td>{d.activity}</td>
                    <td>{d.termin}</td><td>{sourceLabel(d.funding_source)}</td>
                    <td className="num"><b>{formatRupiah(d.amount)}</b></td>
                    <td><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <h3 className="u-h2" style={{ margin: 0 }}>Rekap Pencairan per Unit / Prodi</h3>
          <Link to="/dashboard/bendahara/rekap" className="u-btn u-btn-sm u-btn-outline">
            Buka Rekap Lengkap <ArrowRight size={14} />
          </Link>
        </div>
        <div className="u-scroll">
          <table className="u-table">
            <thead>
              <tr>
                <th>Unit / Prodi</th>
                <th className="num">Pagu Unit</th>
                <th className="num">Menunggu ACC</th>
                <th className="num">Telah Dicairkan</th>
                <th className="num">Transaksi</th>
              </tr>
            </thead>
            <tbody>
              {unitRecap.map((u) => (
                <tr key={u.unit_id}>
                  <td><b>{u.unit_name}</b><div style={{ fontSize: '0.78rem', color: '#64748b' }}>{u.unit_code}</div></td>
                  <td className="num">{formatRupiah(u.pagu_allocated)}</td>
                  <td className="num" style={{ color: '#b45309', fontWeight: 600 }}>{formatRupiah(u.total_proses)}</td>
                  <td className="num" style={{ color: '#15803d', fontWeight: 700 }}>{formatRupiah(u.total_cair)}</td>
                  <td className="num">{u.jumlah_transaksi}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function BendaharaAccPencairan() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState('cair');
  const [sp2d, setSp2d] = useState('');
  const [receiptNo, setReceiptNo] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [rabDetail,setRabDetail]=useState(null), [rabError,setRabError]=useState('');
  useEffect(()=>{
    if(selected?.funding_source!=='substitusi') return;
    let current=true;
    api.get(`/disbursements/${selected.id}`).then(data=>{if(current)setRabDetail(data);}).catch(e=>{if(current)setRabError(e.message);});
    return ()=>{current=false;};
  },[selected]);

  const load = () => {
    // Antrean ACC akhir Bendahara: pagu yang sudah di-ACC Yayasan
    // (menunggu_bendahara) dan substitusi yang sudah di-ACC Yayasan kategori
    // (menunggu_bendahara; 'proses' untuk data lama yang sudah lolos BKPU).
    api.get('/disbursements?size=10000')
      .then((res) => {
        const all = res?.disbursements || [];
        setRows(all.filter((r) =>
          ['menunggu_bendahara', 'proses'].includes(r.status) &&
          (r.funding_source === 'pagu' || r.funding_source === 'substitusi')
        ));
      })
      .catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const openModal = (item, dec) => {
    setRabDetail(null); setRabError('');
    setSelected(item);
    setDecision(dec);
    setSp2d(item.sp2d_number && item.sp2d_number !== 'Belum terbit' ? item.sp2d_number : '');
    setReceiptNo(item.receipt_no && item.receipt_no !== 'Kuitansi menunggu nomor' ? item.receipt_no : '');
    setNote(dec === 'cair' ? 'ACC Bendahara Kampus - Siap/Telah Dicairkan' : '');
  };

  const handleConfirm = async () => {
    if (!selected || submitting || (selected.funding_source==='substitusi'&&decision==='cair'&&!rabDetail)) return;
    setSubmitting(true);
    try {
      await api.post(`/disbursements/${selected.id}/process`, {
        decision,
        sp2d_number: sp2d.trim() || undefined,
        receipt_no: receiptNo.trim() || undefined,
        note: note.trim() || undefined,
      });
      setRows((current) => current.filter((row) => row.id !== selected.id));
      setSelected(null);
      toast.push(
        decision === 'cair'
          ? `Pencairan ${selected.code} berhasil di-ACC dan dicairkan.`
          : `Pencairan ${selected.code} telah ditolak.`
      );
      load();
    } catch (err) {
      toast.push(err?.message || 'Gagal memproses ACC pencairan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = rows.filter((r) => {
    if (!q) return true;
    return `${r.code} ${r.ref} ${r.activity} ${r.unit_name}`.toLowerCase().includes(q.toLowerCase());
  });

  const totalNominal = filtered.reduce((acc, r) => acc + Number(r.amount || 0), 0);

  return (
    <div className="upage">
      <PageHeader
        title="ACC Akhir Pencairan Anggaran"
        subtitle="Periksa dan berikan ACC akhir pencairan dana pagu (setelah ACC Yayasan) serta pencairan substitusi (setelah ACC Yayasan sesuai kategori) untuk setiap permohonan dari Unit/Prodi."
        accent
      />

      <section className="admin-stat-grid admin-stat-grid-4">
        <Stat icon={Clock3} label="Antrean ACC" value={String(filtered.length)} sub="Menunggu keputusan Bendahara" tone="maroon" />
        <Stat icon={CircleDollarSign} label="Total Nominal Antrean" value={formatRupiah(totalNominal)} sub="Siap diproses" tone="navy" />
      </section>

      <section className="card">
        <div className="u-filters">
          <label className="u-iwrap grow">
            <Search size={16} className="ic" />
            <input
              className="u-input has-ic"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari kode pencairan, kegiatan, atau nama unit..."
            />
          </label>
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="Tidak ada permohonan menunggu ACC" text="Semua pengajuan pencairan telah di-ACC atau diproses." />
        ) : (
          <div className="u-scroll">
            <table className="u-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Unit / Prodi</th>
                  <th>Kegiatan & Rekening</th>
                  <th>Termin</th><th>Sumber Anggaran</th>
                  <th className="num">Nominal</th>
                  <th>Aksi Bendahara</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((d) => (
                  <tr key={d.id}>
                    <td><b>{d.code}</b><div style={{ fontSize: '0.78rem', color: '#64748b' }}>Ref: {d.ref}</div></td>
                    <td>{d.unit_name || '-'}</td>
                    <td>
                      <b>{d.activity}</b>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{d.bank_name} • {d.bank_account}</div>
                    </td>
                    <td>{d.termin}</td><td>{sourceLabel(d.funding_source)}</td>
                    <td className="num"><b>{formatRupiah(d.amount)}</b></td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="u-btn u-btn-sm u-btn-primary" onClick={() => openModal(d, 'cair')}>
                          <CheckCircle2 size={14} /> ACC
                        </button>
                        <button type="button" className="u-btn u-btn-sm u-btn-soft" onClick={() => openModal(d, 'revisi')}>
                          <FilePen size={14} /> Revisi
                        </button>
                        <button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => openModal(d, 'ditolak')}>
                          <XCircle size={14} /> Tolak
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(selected)}
        maxWidth={selected?.funding_source==='substitusi'?900:undefined}
        onClose={() => setSelected(null)}
        title={decision === 'cair' ? `ACC Pencairan: ${selected?.code}` : decision === 'revisi' ? `Revisi Pencairan: ${selected?.code}` : `Tolak Pencairan: ${selected?.code}`}
        footer={
          <>
            <button type="button" className="u-btn u-btn-outline" onClick={() => setSelected(null)}>Batal</button>
            <button type="button" className="u-btn u-btn-primary" disabled={submitting || ((decision === 'ditolak' || decision === 'revisi') && !note.trim()) || (selected?.funding_source==='substitusi'&&decision==='cair'&&!rabDetail)} onClick={handleConfirm}>
              {submitting ? 'Memproses...' : decision === 'cair' ? 'Konfirmasi ACC & Cairkan' : decision === 'revisi' ? 'Konfirmasi Revisi' : 'Konfirmasi Tolak'}
            </button>
          </>
        }
      >
        {selected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '0.88rem' }}>
              <div><b>Kegiatan:</b> {selected.activity}</div>
              <div><b>Unit:</b> {selected.unit_name || '-'}</div>
              <div><b>Nominal:</b> <strong style={{ color: '#7a0c16' }}>{formatRupiah(selected.amount)}</strong> ({selected.termin})</div>
              <div><b>Rekening Tujuan:</b> {selected.bank_name} ({selected.bank_account})</div>
            </div>
            {selected.funding_source==='substitusi'&&(rabError?<p className="u-err" role="alert">{rabError}</p>:rabDetail?<SubstitutionRabDetails activity={rabDetail.activity} items={rabDetail.items} documents={rabDetail.documents}/>:<p role="status">Memuat rincian RAB...</p>)}
            {decision === 'cair' && (
              <div className="u-grid-2">
                <label className="u-field">
                  <span className="u-label">Nomor SP2D (Opsional)</span>
                  <input className="u-input" value={sp2d} onChange={(e) => setSp2d(e.target.value)} placeholder="Otomatis jika dikosongkan" />
                </label>
                <label className="u-field">
                  <span className="u-label">Nomor Kuitansi (Opsional)</span>
                  <input className="u-input" value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} placeholder="Otomatis jika dikosongkan" />
                </label>
              </div>
            )}
            <label className="u-field">
              <span className="u-label">Catatan Bendahara Kampus</span>
              <textarea
                className="u-input"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={decision === 'cair' ? 'Catatan persetujuan / transfer...' : 'Alasan penolakan pencairan...'}
              />
            </label>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function BendaharaRekapPencairan() {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [month, setMonth] = useState('');
  const [unit, setUnit] = useState('');

  const load = () => {
    const qs = new URLSearchParams({ size: '10000' });
    if (status) qs.set('status', status);
    api.get(`/disbursements?${qs.toString()}`)
      .then((res) => setRows(res?.disbursements || []))
      .catch(() => {});
  };
  useEffect(() => { load(); }, [status]);

  const monthOf = (r) => String(r.disbursed_at || r.requested_at || r.created_at || '').slice(0, 7);
  const months = [...new Set(rows.map(monthOf).filter(Boolean))].sort().reverse();
  const units = [...new Set(rows.map((r) => r.unit_name).filter(Boolean))].sort();

  const filtered = rows.filter((r) => {
    if (month && monthOf(r) !== month) return false;
    if (unit && r.unit_name !== unit) return false;
    if (!q) return true;
    return `${r.code} ${r.ref} ${r.activity} ${r.unit_name} ${r.sp2d_number}`.toLowerCase().includes(q.toLowerCase());
  });

  const totalCair = filtered.filter((r) => r.status === 'cair').reduce((a, r) => a + Number(r.amount || 0), 0);
  const totalProses = filtered.filter((r) => ['proses','menunggu_bendahara'].includes(r.status)).reduce((a, r) => a + Number(r.amount || 0), 0);

  const exportRows = () =>
    filtered.map((r) => ({
      Kode: r.code,
      Referensi: r.ref,
      Unit: r.unit_name || '-',
      Kegiatan: r.activity,
      Termin: r.termin,
      Sumber_Anggaran: sourceLabel(r.funding_source),
      Nominal: Number(r.amount || 0),
      SP2D: r.sp2d_number || '-',
      Kuitansi: r.receipt_no || '-',
      Status: r.status === 'cair' ? 'ACC / Dicairkan' : r.status === 'ditolak' ? 'Ditolak' : r.status === 'menunggu_bkpu' ? 'Menunggu BKPU' : r.status === 'menunggu_yayasan' ? 'Menunggu ACC Yayasan' : r.status === 'menunggu_bendahara' ? 'Menunggu ACC Akhir' : 'Proses (Substitusi)',
    }));

  const columns = ['Kode','Referensi','Unit','Kegiatan','Termin','Sumber Anggaran','Nominal','SP2D','Kuitansi','Status'];
  const exportData = () => [columns, ...exportRows().map(r=>[r.Kode,r.Referensi,r.Unit,r.Kegiatan,r.Termin,r.Sumber_Anggaran,r.Nominal,r.SP2D,r.Kuitansi,r.Status])];
  const handleExportExcel = () => downloadExcel('rekap-pencairan-bendahara.xlsx',exportData(),'Rekap Pencairan');
  const handleExportPdf = () => downloadPdf('rekap-pencairan-bendahara.pdf',exportData(),{title:'Rekap Pencairan Anggaran — Bendahara Kampus',subtitle:`Total ${filtered.length} transaksi • Dicairkan: ${formatRupiah(totalCair)} • Menunggu ACC: ${formatRupiah(totalProses)}`});

  return (
    <div className="upage">
      <PageHeader
        title="Rekap Pencairan Anggaran"
        subtitle="Rekapitulasi menyeluruh seluruh transaksi pencairan anggaran lintas unit/prodi lengkap dengan ekspor Excel dan PDF."
        accent
        actions={
          <>
            <button type="button" className="u-btn u-btn-outline" onClick={handleExportExcel}>
              <Download size={15} /> Export Excel
            </button>
            <button type="button" className="u-btn u-btn-primary" onClick={handleExportPdf}>
              <Download size={15} /> Export PDF
            </button>
          </>
        }
      />

      <section className="admin-stat-grid admin-stat-grid-4">
        <Stat icon={Building2} label="Total Transaksi" value={String(filtered.length)} sub="Sesuai filter aktif" tone="slate" />
        <Stat icon={CheckCircle2} label="Total Dicairkan" value={formatRupiah(totalCair)} sub="Sudah di-ACC" tone="green" />
        <Stat icon={Clock3} label="Menunggu ACC" value={formatRupiah(totalProses)} sub="Dalam antrean" tone="maroon" />
      </section>

      <section className="card">
        <div className="u-filters">
          <label className="u-iwrap grow">
            <Search size={16} className="ic" />
            <input
              className="u-input has-ic"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari kode, kegiatan, unit, atau nomor SP2D..."
            />
          </label>
          <select className="u-select" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">Semua Bulan</option>
            {months.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <select className="u-select" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="">Semua Unit</option>
            {units.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
          <select className="u-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua Status</option>
            <option value="menunggu_bkpu">Menunggu BKPU</option>
            <option value="menunggu_yayasan">Menunggu ACC Yayasan</option>
            <option value="menunggu_bendahara">Menunggu ACC Akhir</option>
            <option value="proses">Proses (Substitusi)</option>
            <option value="cair">ACC / Dicairkan</option>
            <option value="ditolak">Ditolak</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="Data rekap kosong" text="Tidak ditemukan transaksi pencairan untuk filter yang dipilih." />
        ) : (
          <div className="u-scroll">
            <table className="u-table">
              <thead>
                <tr>
                  <th>Kode & Ref</th>
                  <th>Unit / Prodi</th>
                  <th>Kegiatan</th>
                  <th>Termin</th><th>Sumber Anggaran</th>
                  <th className="num">Nominal</th>
                  <th>SP2D & Kuitansi</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.code}</b><div style={{ fontSize: '0.78rem', color: '#64748b' }}>{r.ref}</div></td>
                    <td>{r.unit_name || '-'}</td>
                    <td>{r.activity}</td>
                    <td>{r.termin}</td><td>{sourceLabel(r.funding_source)}</td>
                    <td className="num"><b>{formatRupiah(r.amount)}</b></td>
                    <td>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{r.sp2d_number || 'Belum terbit'}</div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{r.receipt_no || '-'}</div>
                    </td>
                    <td><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function BendaharaNotifikasi() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchNotifications();
      setItems(list);
      setError('');
    } catch (err) {
      setError(err?.message || 'Gagal memuat notifikasi.');
    } finally {
      setLoading(false);
    }
  };
  const act = async (request) => {
    setBusy(true);
    try {
      await request();
      await load();
    } catch (err) {
      setError(err?.message || 'Gagal memperbarui notifikasi.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="upage">
      <PageHeader
        title="Notifikasi Bendahara Kampus"
        subtitle="Pemberitahuan permohonan pencairan baru dan pembaruan status pencairan anggaran."
        accent
        actions={
          <button
            type="button"
            className="u-btn u-btn-outline"
            disabled={busy || loading || !items.some(n => !n.is_read)}
            onClick={() => act(markAllNotificationsReadRequest)}
          >
            Tandai Semua Dibaca
          </button>
        }
      />
      {error && <div className="card" style={{ borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span>{error}</span><button type="button" className="u-btn u-btn-sm u-btn-outline" disabled={busy || loading} onClick={load}>Muat Ulang</button></div>}
      <section className="card">
        {loading ? (
          <EmptyState title="Memuat notifikasi..." text="Mengambil daftar notifikasi terbaru." />
        ) : error && items.length === 0 ? null : items.length === 0 ? (
          <EmptyState title="Belum ada notifikasi" text="Notifikasi pencairan baru akan muncul di sini." />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {items.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                  background: n.is_read ? '#fff' : '#f8fafc',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                    <span className="u-badge u-badge-navy">{n.tag || 'INFO'}</span>
                    <small style={{ color: '#64748b' }}>{n.ref_code}</small>
                  </div>
                  <strong>{n.title}</strong>
                  <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: '#475569' }}>{n.body}</p>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {!n.is_read && (
                    <button
                      type="button"
                      className="u-btn u-btn-sm u-btn-soft"
                      disabled={busy || loading}
                      onClick={() => act(() => markNotificationReadRequest(n.id))}
                    >
                      Dibaca
                    </button>
                  )}
                  <button
                    type="button"
                    className="u-btn u-btn-sm u-btn-outline"
                    disabled={busy || loading}
                    onClick={() => act(() => deleteNotificationRequest(n.id))}
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function BendaharaProfil() {
  const [me, setMe] = useState(null);
  useEffect(() => {
    getMeRequest().then((res) => setMe(res?.user || res)).catch(() => {});
  }, []);

  return (
    <div className="upage">
      <PageHeader title="Profil Bendahara Kampus" subtitle="Informasi akun dan otoritas Bendahara Kampus Universitas Adzkia." accent />
      <section className="card">
        <div className="u-grid-2">
          <div><small style={{ color: '#64748b' }}>Nama Lengkap</small><p style={{ fontWeight: 700, marginTop: 4 }}>{me?.name || '-'}</p></div>
          <div><small style={{ color: '#64748b' }}>Email</small><p style={{ fontWeight: 600, marginTop: 4 }}>{me?.email || '-'}</p></div>
          <div><small style={{ color: '#64748b' }}>Username</small><p style={{ fontWeight: 600, marginTop: 4 }}>{me?.username || '-'}</p></div>
          <div><small style={{ color: '#64748b' }}>Jabatan</small><p style={{ fontWeight: 600, marginTop: 4 }}>{me?.rank || 'Bendahara Umum Kampus'}</p></div>
          <div><small style={{ color: '#64748b' }}>NIP / NIPY</small><p style={{ fontWeight: 600, marginTop: 4 }}>{me?.nidn || '-'}</p></div>
          <div><small style={{ color: '#64748b' }}>Telepon</small><p style={{ fontWeight: 600, marginTop: 4 }}>{me?.phone || '-'}</p></div>
        </div>
      </section>
    </div>
  );
}
