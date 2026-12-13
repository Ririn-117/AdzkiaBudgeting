import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock, ArrowRight, BadgeCheck, BellRing, CalendarDays, CheckCircle2, CircleDollarSign, Download,
  FileText, FileCheck2, Landmark, Printer, Receipt, ShieldCheck, TrendingUp, Wallet, Workflow, PiggyBank, ScrollText, Info,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatRupiah, formatRupiahCompact } from '../../utils/format';
import RevealAmount from '../../components/ui/RevealAmount';
import { downloadExcel } from '../../utils/exportFile';
import { exportReportPdf } from '../../utils/rektorExport';

import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/Toast';
import { DonutChart, Legend, ReadOnlyTag } from '../../components/rektor/RektorParts';
import { api } from '../../services/api';

import { REKTOR_BASE } from '../../data/rektorData';
const EWS_ICON = { warn: AlarmClock, danger: Receipt, success: CheckCircle2 };
const pct = (n) => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });

export default function RektorDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const name = user?.name || 'Rektor';
  const live=useOriginalReport();
  const r=live.report, active=(live.data?.periods||[]).find(p=>p.status==='aktif');
  const PERIOD={ta:'Semua periode',semester:''};
  const dashData={stats:{totalPagu:r.stats.pagu,totalDiajukan:r.stats.requested,totalDisetujui:r.stats.approved,totalDicairkan:r.stats.paid,totalRealisasiLpj:r.stats.real,serapanPersen:ratio(r.stats.paid,r.stats.pagu)},unitSummary:r.units.map(u=>({id:u.id,name:u.name,code:u.code,pagu_allocated:u.pagu,disetujui:u.approved}))};
  const stats=dashData.stats, dashError=live.error,loadDashboard=live.reload;
  const KPI={usulanProgram:r.subs.length};
  const PILLARS=segments(r.ledger.filter(s=>s.approved>0),'category','approved');
  const FLOW=[['Usulan RKAT',r.stats.requested,'navy'],['Disetujui WR II',r.stats.approved,'slate'],['Dana cair',r.stats.paid,'maroon'],['LPJ final sah',r.stats.real,'green']].map(([label,n,tone],i)=>({key:i,label,text:money(n),percent:ratio(n,Math.max(1,r.stats.requested,r.stats.approved,r.stats.paid,r.stats.real)),tone}));
  const EWS=r.ledger.filter(s=>s.paid>0&&s.lpjStatus!=='Final disahkan').map(s=>({id:s.id,tone:'warn',tag:'LPJ belum final',unit:s.unit_name,title:s.title,text:'Dana cair '+money(s.paid)+' • LPJ final belum disahkan',to:'/dashboard/rektor/laporan-lpj',action:'Tinjau LPJ'}));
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
    <div className="upage"><ReportFeedback state={live}/>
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

      <section className="card rk-hero">
        <div>
          <div className="hero-chips" style={{ marginBottom: '0.9rem' }}>
            <span className="chip"><CalendarDays size={14} /> {dashData?.period?.name || `${PERIOD.ta} ${PERIOD.semester}`}</span>
            <span className="chip"><ShieldCheck size={14} /> Data transaksi sistem</span>
          </div>
          <h1>Selamat Datang,<br /><span>{name}</span></h1>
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
          <em className="pill">Serapan kas {pct(stats?.serapanPersen || 0)}%</em>
        </aside>
      </section>

      <section className="u-sum-grid">
        <SummaryCard tone="navy" label="1. Total Usulan RKAT" icon={FileText} value={<RevealAmount value={totalDiajukan} />} sub={<>Dari Pagu <RevealAmount value={totalPagu} /></>} />
        <SummaryCard tone="slate" label="2. Anggaran Disetujui" icon={FileCheck2} value={<RevealAmount value={totalDisetujui} />} sub={`Lolos Verifikasi: ${disetujuiPct.replace('.', ',')}%`} />
        <SummaryCard tone="blue" label="3. Kas Dicairkan (SP2D)" icon={Wallet} value={<RevealAmount value={totalDicairkan} />} sub={`${kasPct.replace('.', ',')}% dari Pagu Disetujui`} />
        <SummaryCard tone="green" label="4. Realisasi Sah (LPJ)" icon={CircleDollarSign} value={<RevealAmount value={totalRealisasiLpj} />} sub={`${lpjPct.replace('.', ',')}% dari Kas Dicairkan`} />
        <SummaryCard tone="maroon" label="5. Sisa Pagu Disetujui" icon={PiggyBank} value={<RevealAmount value={sisaPagu} />} sub={`${sisaPct.replace('.', ',')}% Belum Dicairkan`} />
      </section>

      <section className="rk-grid-2">
        <div className="card">
          <div className="rk-sec-title">
            <div>
              <h2 className="u-h2" style={{ marginBottom: 0 }}><TrendingUp size={18} /> Progresi Arus Finansial Institusi</h2>
            </div>
            <span className="u-badge u-badge-sky">Data sistem</span>
          </div>
          <div className="rk-flow">
            {FLOW.map((f) => (
              <div key={f.key} className={`rk-flow-row rk-flow-${f.tone}`}>
                <div className="rk-flow-head"><span>{f.label}</span><em>{f.text}</em></div>
                <div className="rk-flow-track"><i style={{ width: `${f.percent}%` }} /></div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="rk-sec-title">
            <div>
              <h2 className="u-h2" style={{ marginBottom: 0 }}><Workflow size={18} /> Distribusi Anggaran per Kategori</h2>
              <p>Alokasi proporsional pagu SK per kategori kegiatan</p>
            </div>
            <span className="u-badge u-badge-sky">Data sistem</span>
          </div>
          <div className="rk-donut-wrap">
            <DonutChart
              label={String(r.ledger.filter(s=>s.approved>0).length)}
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
                    <small>Disetujui: {formatRupiah(p.pagu)} • {p.proker} Proker</small>
                  </span>
                ),
              }))}
            />
          </div>
        </div>
      </section>

      <section className="card">
        <div className="rk-sec-title">
          <div>
            <h2 className="u-h2" style={{ marginBottom: 0 }}>Panel Serapan per Fakultas & Satuan Kerja</h2>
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
                  <td className="num" title={formatRupiah(u.pagu)}>{formatRupiahCompact(u.pagu)}</td>
                  <td className="num strong" title={formatRupiah(u.disetujui)}>{formatRupiahCompact(u.disetujui)}</td>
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
                <td className="num" title={formatRupiah(totalPagu)}>{formatRupiahCompact(totalPagu)}</td>
                <td className="num" title={formatRupiah(totalDisetujui)}>{formatRupiahCompact(totalDisetujui)}</td>
                <td>Serapan kas {pct(stats?.serapanPersen || 0)}%</td>
                <td><StatusBadge tone="green">Terkonsolidasi</StatusBadge></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="rk-sec-title">
          <div>
            <h2 className="u-h2" style={{ marginBottom: 0 }}><BellRing size={18} /> Early Warning System (EWS)</h2>
          </div>
          <span className="u-badge u-badge-sky">Data sistem</span>
        </div>
        <div className="rk-ews">
          {!EWS.length && <p className="u-hint">Tidak ada kegiatan dengan dana cair dan LPJ final belum disahkan.</p>}{EWS.map((e) => {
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
        <p className="rk-ews-foot"><ScrollText size={13} style={{ verticalAlign: '-2px' }} /> Sistem Pelaporan Adzkia • Mode Pengawasan Eksekutif</p>
      </section>

      <p className="rk-count-line"><Link to={`${REKTOR_BASE}/monitoring-anggaran`} className="u-link">Buka Monitoring Anggaran multidimensi <ArrowRight size={13} style={{ verticalAlign: '-2px' }} /></Link></p>
    </div>
  );
}
