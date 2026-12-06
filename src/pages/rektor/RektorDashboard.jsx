/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock, ArrowRight, BadgeCheck, BellRing, CalendarDays, CheckCircle2, CircleDollarSign, Download,
  FileText, FileCheck2, Landmark, Printer, Receipt, ShieldCheck, TrendingUp, Wallet, Workflow, PiggyBank, ScrollText, Info,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatRupiah } from '../../utils/format';
import RevealAmount from '../../components/ui/RevealAmount';
import { downloadExcel } from '../../utils/exportFile';
import { exportReportPdf } from '../../utils/rektorExport';
import {
  EWS, FLOW, KPI, PERIOD, PILLARS, REKTOR_BASE, REKTOR_PROFILE,
} from '../../data/rektorData';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/Toast';
import { DonutChart, Legend, ReadOnlyTag } from '../../components/rektor/RektorParts';
import { api } from '../../services/api';

const EWS_ICON = { warn: AlarmClock, danger: Receipt, success: CheckCircle2 };
const pct = (n) => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });

export default function RektorDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const name = user?.name && user.name !== 'Rektor' ? user.name : REKTOR_PROFILE.name;
  const [dashData, setDashData] = useState(null);
  const [dashError, setDashError] = useState('');

  const loadDashboard = () => {
    api.get('/dashboard')
      .then((res) => {
        setDashData(res || null);
        setDashError('');
      })
      .catch((err) => {
        setDashError(err?.message || 'Gagal memuat ringkasan dashboard Rektor.');
      });
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const stats = dashData?.stats;
  const totalPagu = stats ? Number(stats.totalPagu || 0) : 0;
  const totalDiajukan = stats ? Number(stats.totalDiajukan || 0) : 0;
  const totalDisetujui = stats ? Number(stats.totalDisetujui || 0) : 0;
  const totalDicairkan = stats ? Number(stats.totalDicairkan || 0) : 0;
  const totalRealisasiLpj = stats ? Number(stats.totalRealisasiLpj || 0) : 0;
  const sisaPagu = Math.max(0, totalDisetujui - totalDicairkan);
  const disetujuiPct = totalDiajukan > 0 ? ((totalDisetujui / totalDiajukan) * 100).toFixed(1) : '0.0';
  const kasPct = totalDisetujui > 0 ? ((totalDicairkan / totalDisetujui) * 100).toFixed(1) : '0.0';
  const lpjPct = totalDicairkan > 0 ? ((totalRealisasiLpj / totalDicairkan) * 100).toFixed(1) : '0.0';
  const sisaPct = totalDisetujui > 0 ? ((sisaPagu / totalDisetujui) * 100).toFixed(1) : '0.0';

  const unitRows = Array.isArray(dashData?.unitSummary)
    ? dashData.unitSummary.map((u) => {
      const pagu = Number(u.pagu_allocated || 0);
      const disetujui = Number(u.disetujui || 0);
      const daya = pagu > 0 ? Number(((disetujui / pagu) * 100).toFixed(1)) : 0;
      return {
        id: u.id,
        name: u.name,
        note: u.code,
        pagu,
        disetujui,
        daya,
        tone: daya >= 50 ? 'green' : 'amber',
        status: daya >= 50 ? 'Aktif Terserap' : 'Dalam Proses',
      };
    })
    : [];

  const exportPdf = () => {
    exportReportPdf({
      filename: 'Ringkasan_Eksekutif_E-Budgeting.pdf',
      title: `Ringkasan Eksekutif E-Budgeting • ${PERIOD.ta} ${PERIOD.semester}`,
      subtitle: 'Universitas Adzkia Padang • Mode pengawasan eksekutif (read-only)',
      head: ['Unit / Satker', 'Pagu Dialokasikan', 'Anggaran Disetujui', 'Rasio Disetujui', 'Status'],
      body: [
        ...unitRows.map((u) => [u.name, formatRupiah(u.pagu), formatRupiah(u.disetujui), `${pct(u.daya)}%`, u.status]),
        ['Total Universitas', formatRupiah(totalPagu), formatRupiah(totalDisetujui), `${pct(stats?.serapanPersen || 0)}%`, 'Terkonsolidasi'],
      ],
    });
    toast.push('Ringkasan eksekutif diunduh sebagai PDF.');
  };

  const exportData = () => {
    downloadExcel('Data_Konsolidasi_E-Budgeting.xlsx', [
      ['Unit / Satker', 'Kode', 'Pagu Dialokasikan', 'Anggaran Disetujui', 'Rasio (%)', 'Status'],
      ...unitRows.map((u) => [u.name, u.note, u.pagu, u.disetujui, u.daya, u.status]),
      ['Total Universitas', '-', totalPagu, totalDisetujui, stats?.serapanPersen || 0, 'Terkonsolidasi'],
    ], 'Konsolidasi');
    toast.push('Data konsolidasi diekspor ke Excel (.xlsx).');
  };

  return (
    <div className="upage">
      <PageHeader
        crumbs={[{ label: 'Pengawasan' }, { label: 'Dashboard Eksekutif' }]}
        title="Dashboard Eksekutif"
        accent
        badge={<ReadOnlyTag />}
        subtitle="Konsol pemantauan strategis & realisasi anggaran institusional."
      />

      {dashError && (
        <div className="card" style={{ borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <span>{dashError}</span>
          <button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={loadDashboard}>Muat Ulang</button>
        </div>
      )}

      {/* Hero */}
      <section className="card rk-hero">
        <div>
          <div className="hero-chips" style={{ marginBottom: '0.9rem' }}>
            <span className="chip"><CalendarDays size={14} /> {dashData?.period?.name || `${PERIOD.ta} ${PERIOD.semester}`}</span>
            <span className="chip"><ShieldCheck size={14} /> Sinkronisasi API SIMKEU & Database</span>
          </div>
          <h1>Selamat Datang,<br /><span>{name}</span></h1>
          <p>
            Evaluasi komprehensif aliran fiskal, ketepatan realisasi belanja, dan akuntabilitas pelaporan antar-satker.
            Seluruh agregasi rincian program kerja mengacu pada Rencana Strategis (RENSTRA) Adzkia 2020–2025 dengan fokus
            penguatan Tri Dharma Perguruan Tinggi, akreditasi, dan transformasi <i>Good University Governance</i>.
          </p>
          <div className="rk-hero-actions">
            <button type="button" className="u-btn u-btn-primary" onClick={exportPdf}><Printer size={15} /> Cetak Ringkasan Eksekutif (PDF)</button>
            <button type="button" className="u-btn u-btn-outline" onClick={exportData}><Download size={15} /> Ekspor Data Konsolidasi (.xlsx)</button>
          </div>
          <div className="rk-hero-meta">
            <span><Landmark size={13} /> Total Unit Terdata: {unitRows.length} Satuan Kerja</span>
            <span>Serapan Kas Terhadap Pagu: {pct(stats?.serapanPersen || 0)}%</span>
            <span><BadgeCheck size={13} /> Mode Read-Only Eksekutif</span>
          </div>
        </div>
        <aside className="rk-hero-card">
          <span>Total Pagu Universitas</span>
          <strong><RevealAmount value={totalPagu} /></strong>
          <small>Akumulasi pagu dialokasikan pada seluruh unit kerja aktif dari backend.</small>
          <em className="pill">Serapan kas {pct(stats?.serapanPersen || 0)}%</em>
        </aside>
      </section>

      {/* KPI */}
      <section className="u-sum-grid">
        <SummaryCard tone="navy" label="1. Total Usulan RKAT" icon={FileText} value={<RevealAmount value={totalDiajukan} />} sub={<>Dari Pagu <RevealAmount value={totalPagu} /></>}>
          <p className="rk-kpi-def">Total nilai usulan non-draft yang diajukan seluruh unit kerja di sistem.</p>
        </SummaryCard>
        <SummaryCard tone="slate" label="2. Anggaran Disetujui" icon={FileCheck2} value={<RevealAmount value={totalDisetujui} />} sub={`Lolos Verifikasi: ${disetujuiPct.replace('.', ',')}%`}>
          <p className="rk-kpi-def">Pagu resmi yang disahkan WR II sebagai batas maksimal plafon pengeluaran.</p>
        </SummaryCard>
        <SummaryCard tone="blue" label="3. Kas Dicairkan (SP2D)" icon={Wallet} value={<RevealAmount value={totalDicairkan} />} sub={`${kasPct.replace('.', ',')}% dari Pagu Disetujui`}>
          <p className="rk-kpi-def">Likuiditas kas riil yang telah dicairkan Yayasan melalui proses pencairan.</p>
        </SummaryCard>
        <SummaryCard tone="green" label="4. Realisasi Sah (LPJ)" icon={CircleDollarSign} value={<RevealAmount value={totalRealisasiLpj} />} sub={`${lpjPct.replace('.', ',')}% dari Kas Dicairkan`}>
          <p className="rk-kpi-def">Nilai realisasi belanja pada LPJ yang telah disahkan BKPU.</p>
        </SummaryCard>
        <SummaryCard tone="maroon" label="5. Sisa Pagu Disetujui" icon={PiggyBank} value={<RevealAmount value={sisaPagu} />} sub={`${sisaPct.replace('.', ',')}% Belum Dicairkan`}>
          <p className="rk-kpi-def">Selisih pagu disetujui yang belum dicairkan ke unit kerja.</p>
        </SummaryCard>
      </section>

      {/* Arus finansial + Pilar */}
      <section className="rk-grid-2">
        <div className="card">
          <div className="rk-sec-title">
            <div>
              <h2 className="u-h2" style={{ marginBottom: 0 }}><TrendingUp size={18} /> Progresi Arus Finansial Tri Fasilitator Institusi</h2>
              <p>Komparasi komprehensif antara Pagu Disahkan, Aliran Likuiditas Kas, dan Kuitansi Sah</p>
            </div>
            <span className="u-badge u-badge-sky">Contoh</span>
          </div>
          <div className="rk-flow">
            {FLOW.map((f) => (
              <div key={f.key} className={`rk-flow-row rk-flow-${f.tone}`}>
                <div className="rk-flow-head"><span>{f.label}</span><em>{f.text}</em></div>
                <div className="rk-flow-track"><i style={{ width: `${f.percent}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="rk-callout">
            <Info size={18} />
            <div>
              <strong>Catatan Evaluasi Akuntabilitas Fiskal:</strong>
              Selisih dana dicairkan terhadap realisasi LPJ sah saat ini sebesar {formatRupiah(Math.max(0, totalDicairkan - totalRealisasiLpj))} (dihitung dari ringkasan backend).
              <br /><span className="rk-pill-ok">Kepatuhan Mandat Yayasan: Renstra Sesuai Target</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="rk-sec-title">
            <div>
              <h2 className="u-h2" style={{ marginBottom: 0 }}><Workflow size={18} /> Distribusi Anggaran Pilar Renstra</h2>
              <p>Alokasi proporsional pagu SK per rumpun strategis</p>
            </div>
            <span className="u-badge u-badge-sky">Contoh</span>
          </div>
          <div className="rk-donut-wrap">
            <DonutChart
              label={String(KPI.usulanProgram)}
              sub="Program"
              segments={PILLARS.map((p) => ({ key: p.key, percent: p.percent, color: p.color }))}
            />
            <Legend
              items={PILLARS.map((p) => ({
                key: p.key,
                color: p.color,
                label: (
                  <span className="rk-pillar">
                    <span>{p.label} • {String(p.percent).replace('.', ',')}%</span>
                    <small>Pagu: {formatRupiah(p.pagu)} • {p.proker} Proker</small>
                  </span>
                ),
              }))}
            />
          </div>
        </div>
      </section>

      {/* Panel serapan */}
      <section className="card">
        <div className="rk-sec-title">
          <div>
            <h2 className="u-h2" style={{ marginBottom: 0 }}>Panel Serapan per Fakultas & Satuan Kerja</h2>
            <p>Data pagu dialokasikan dan anggaran disetujui per unit kerja dari backend</p>
          </div>
          <span className="u-badge u-badge-navy">{unitRows.length} Unit Kerja</span>
        </div>
        <div className="u-scroll">
          <table className="u-table">
            <thead>
              <tr>
                <th>Fakultas / Satuan Kerja</th>
                <th className="num">Pagu Dialokasikan</th>
                <th className="num">Anggaran Disetujui</th>
                <th>Rasio Disetujui</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {unitRows.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>Belum ada data unit dari server.</td></tr>
              ) : unitRows.map((u) => (
                <tr key={u.id}>
                  <td className="rk-unit-cell"><strong>{u.name}</strong><span>Kode: {u.note}</span></td>
                  <td className="num">{formatRupiah(u.pagu)}</td>
                  <td className="num strong">{formatRupiah(u.disetujui)}</td>
                  <td>
                    <div className="rk-daya">
                      <div className={`u-bar ${u.daya < 50 ? 'maroon' : 'green'}`}><i style={{ width: `${Math.min(100, u.daya)}%` }} /></div>
                      <b>{pct(u.daya)}%</b>
                    </div>
                  </td>
                  <td><StatusBadge tone={u.tone} dot>{u.status}</StatusBadge></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="rk-total-label">Konsolidasi Universitas ({unitRows.length} Unit)</td>
                <td className="num">{formatRupiah(totalPagu)}</td>
                <td className="num">{formatRupiah(totalDisetujui)}</td>
                <td>Serapan kas {pct(stats?.serapanPersen || 0)}%</td>
                <td><StatusBadge tone="green">Terkonsolidasi</StatusBadge></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* EWS */}
      <section className="card">
        <div className="rk-sec-title">
          <div>
            <h2 className="u-h2" style={{ marginBottom: 0 }}><BellRing size={18} /> Early Warning System (EWS) • Perhatian Rektor</h2>
            <p>Notifikasi anomali, keterlambatan pelaporan SPJ, atau usulan strategis berskala besar yang butuh perhatian supervisi pimpinan.</p>
          </div>
          <span className="u-badge u-badge-sky">Contoh</span>
        </div>
        <div className="rk-ews">
          {EWS.map((e) => {
            const Icon = EWS_ICON[e.tone];
            return (
              <article key={e.id} className={`rk-ews-item ${e.tone}`}>
                <span className="rk-ews-icon"><Icon size={20} /></span>
                <div className="rk-ews-body">
                  <div className="rk-ews-tags">
                    <StatusBadge tone={e.tone === 'warn' ? 'amber' : e.tone === 'danger' ? 'red' : 'green'}>{e.tag}</StatusBadge>
                    <span className="u-ref">{e.unit}</span>
                  </div>
                  <h3>{e.title}</h3>
                  <p>{e.text}</p>
                  <Link to={e.to} className="u-link">{e.action} <ArrowRight size={13} style={{ verticalAlign: '-2px' }} /></Link>
                </div>
              </article>
            );
          })}
        </div>
        <p className="rk-ews-foot"><ScrollText size={13} style={{ verticalAlign: '-2px' }} /> Sistem Pelaporan Terintegrasi SIMKEU v4.2 Adzkia • Mode Pengawasan Eksekutif</p>
      </section>

      <p className="rk-count-line"><Link to={`${REKTOR_BASE}/monitoring-anggaran`} className="u-link">Buka Monitoring Anggaran multidimensi <ArrowRight size={13} style={{ verticalAlign: '-2px' }} /></Link></p>
    </div>
  );
}
