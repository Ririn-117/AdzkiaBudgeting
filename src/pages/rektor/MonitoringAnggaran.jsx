import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { useMemo, useState } from 'react';
import ReportBars from '../../components/reports/ReportBars';
import { AlertTriangle, Banknote, CheckCircle2, ClipboardList, Download, Eye, FileCheck2, FileText, PiggyBank, Printer, RotateCcw, Scissors, Wallet } from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { downloadExcel } from '../../utils/exportFile';
import { exportReportPdf } from '../../utils/rektorExport';

import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';
import Modal from '../../components/ui/Modal';
import Pagination from '../../components/ui/Pagination';
import { useToast } from '../../components/ui/Toast';
import { DonutChart, FilterSelect, Legend, ReadOnlyTag } from '../../components/rektor/RektorParts';

const DEFAULTS = { satker: 'Semua unit', pilar: 'Semua kategori', status: 'Semua status', periode: ALL };

export default function MonitoringAnggaran() {
  const toast = useToast();
  const [f, setF] = useState(DEFAULTS);
  const [detail, setDetail] = useState(null);
  const [page, setPage] = useState(1);

  const live=useOriginalReport(f.periode);
  const LEDGER=ledgerRows(live.report);
  const MON_FILTERS={periode:periods(live.data),satker:[DEFAULTS.satker,...new Set(LEDGER.map(r=>r.unitKey))],pilar:[DEFAULTS.pilar,...new Set(LEDGER.map(r=>r.pilar))],status:[DEFAULTS.status,...new Set(LEDGER.map(r=>r.statusKey))]};
  const rows=LEDGER.filter(r=>(f.satker===DEFAULTS.satker||r.unitKey===f.satker)&&(f.pilar===DEFAULTS.pilar||r.pilar===f.pilar)&&(f.status===DEFAULTS.status||r.statusKey===f.status));
  const set=k=>v=>{setF(p=>({...p,[k]:v}));setPage(1);};
  const filtered=JSON.stringify(f)!==JSON.stringify(DEFAULTS);
  const KPI={usulan:sum(rows,'diajukan'),disetujui:sum(rows,'disetujui'),kas:sum(rows,'kas'),lpj:sum(rows,'lpj'),sisaPagu:sum(rows,'sisa')}; KPI.sisaLpj=Math.max(0,KPI.kas-KPI.lpj);
  const MON_BY_UNIT=[...new Set(rows.map(x=>x.unit))].map(unit=>{const a=rows.filter(x=>x.unit===unit);return {unit,disetujui:sum(a,'disetujui'),kas:sum(a,'kas'),lpj:sum(a,'lpj')};});
  const STATUS_DOCS=segments(rows,'status');
  const pageCount=Math.max(1,Math.ceil(rows.length/10)),cur=Math.min(page,pageCount);
  const exportExcel = () => {
    downloadExcel('Monitoring_Anggaran_Konsolidasi.xlsx', [
      ['Kode', 'Unit', 'Kegiatan', 'Ketua', 'Pilar', 'Diajukan', 'Disetujui WR II', 'Kas Dicairkan', 'LPJ Sah', 'Sisa Anggaran', 'Status'],
      ...rows.map((r) => [r.id, r.unit, r.title, r.ketua, r.pilar, r.diajukan, r.disetujui, r.kas, r.lpj, r.sisa, r.status]),
    ], 'Monitoring_Anggaran');
    toast.push('Laporan konsolidasi diekspor ke Excel (.xlsx).');
  };
  const printRecap = () => {
    exportReportPdf({
      filename: 'Rekap_Audit_Monitoring_Anggaran.pdf',
      title: 'Rekap Audit Monitoring Anggaran & Realisasi',
      subtitle: 'Universitas Adzkia Padang • Mode pengawasan eksekutif (read-only)',
      head: ['Kode', 'Unit', 'Kegiatan', 'Diajukan', 'Disetujui WR II', 'Kas Dicairkan', 'LPJ Sah', 'Sisa', 'Status'],
      body: rows.map((r) => [r.id, r.unit, r.title, formatRupiah(r.diajukan), formatRupiah(r.disetujui), formatRupiah(r.kas), formatRupiah(r.lpj), formatRupiah(r.sisa), r.status]),
    });
    toast.push('Rekap audit dicetak sebagai PDF.');
  };

  const d = detail?.detail;

  return (
    <div className="upage"><ReportFeedback state={live}/>
      <PageHeader
        crumbs={[{ label: 'Pengawasan' }, { label: 'Monitoring Anggaran' }]}
        title="Monitoring Anggaran & Realisasi Multidimensi"
        accent
        badge={<ReadOnlyTag>Audit & Oversight Dashboard • Rektorat</ReadOnlyTag>}
        actions={
          <>
            <button type="button" className="u-btn u-btn-outline" onClick={exportExcel}><Download size={15} /> Unduh Laporan Konsolidasi (.xlsx)</button>
            <button type="button" className="u-btn u-btn-primary" onClick={printRecap}><Printer size={15} /> Cetak Rekap Audit</button>
          </>
        }
      />

      <section className="card">
        <div className="rk-filters">
          <FilterSelect label="Periode Anggaran" value={f.periode} onChange={set('periode')} options={MON_FILTERS.periode} />
          <FilterSelect label="Satuan Kerja" value={f.satker} onChange={set('satker')} options={MON_FILTERS.satker} />
          <FilterSelect label="Kategori Pilar" value={f.pilar} onChange={set('pilar')} options={MON_FILTERS.pilar} />
          <FilterSelect label="Status Verifikasi" value={f.status} onChange={set('status')} options={MON_FILTERS.status} />
          <button type="button" className="u-btn u-btn-soft" onClick={() => { setF(DEFAULTS); setPage(1); }} disabled={!filtered}><RotateCcw size={14} /> Reset Filter</button>
        </div>
        <div className="u-chips">
          <span className="u-chip">{LEDGER.length} Usulan</span>
          <span>Menampilkan {rows.length} dari {LEDGER.length} program kerja.</span>
        </div>
      </section>

      <section className="rk-grid-kpi-6">
        <SummaryCard tone="navy" label="Total Usulan Pagu" icon={ClipboardList} value={formatRupiah(KPI.usulan)} sub={`${rows.length} Program Kerja Diajukan`}>
          <p className="u-sum-sub">Fakultas & Unit • Data tercatat</p>
        </SummaryCard>
        <SummaryCard tone="slate" label="Disetujui WR II" icon={FileCheck2} value={formatRupiah(KPI.disetujui)} sub={`${ratio(KPI.disetujui,KPI.usulan)}% dari usulan`}>
          <p className="u-sum-sub">Nilai persetujuan tercatat</p>
        </SummaryCard>
        <SummaryCard tone="blue" label="Kas Dicairkan (SP2D)" icon={Wallet} value={formatRupiah(KPI.kas)} sub={`${ratio(KPI.kas,KPI.disetujui)}% dari Total Disetujui`}>
          <p className="u-sum-sub">Transaksi berstatus cair</p>
        </SummaryCard>
        <SummaryCard tone="green" label="Faktual LPJ Sah" icon={CheckCircle2} value={formatRupiah(KPI.lpj)} sub={`${ratio(KPI.lpj,KPI.kas)}% dari dana cair`} />
        <SummaryCard tone="rose" label="Sisa LPJ Berjalan" icon={Banknote} value={formatRupiah(KPI.sisaLpj)} sub="Selisih cair dan realisasi final" />
        <SummaryCard tone="maroon" label="Saldo Komitmen Cair" icon={PiggyBank} value={formatRupiah(KPI.sisaPagu)} sub="Termin Lanjutan Menanti SP2D" />
      </section>

      <section className="rk-grid-2">
        <div className="card">
          <div className="rk-sec-title">
            <div>
              <h2>Komparasi Realisasi per Satuan Kerja Institusi</h2>
              <p>Pagu Otorisasi WR II vs Kas Dicairkan vs Berkas LPJ Tervalidasi</p>
            </div>
          </div>
          <ReportBars label="Komparasi realisasi per satuan kerja" groups={MON_BY_UNIT.map(u=>({key:u.unit,name:u.unit,label:rows.find(r=>r.unit===u.unit)?.raw?.unit_code||u.unit,values:[u.disetujui,u.kas,u.lpj]}))} series={[{label:'Disetujui WR II',color:'#161a77'},{label:'Kas Dicairkan',color:'#3b6fd4'},{label:'LPJ Faktual Sah',color:'#7a0c16'}]} />
          <div className="rk-chart-legend">
            <span><i style={{ background: '#161a77' }} /> Disetujui WR II</span>
            <span><i style={{ background: '#3b6fd4' }} /> Kas Dicairkan</span>
            <span><i style={{ background: '#7a0c16' }} /> LPJ Faktual Sah</span>
          </div>
          <div className="rk-callout">
            <AlertTriangle size={18} />
            <div><strong>Catatan Auditor:</strong> Grafik mengikuti filter dan hanya menghitung LPJ final yang disahkan.</div>
          </div>
        </div>

        <div className="card">
          <div className="rk-sec-title">
            <div>
              <h2>Distribusi Status Berkas</h2>
              <p>Posisi siklus penganggaran {rows.length} program</p>
            </div>
          </div>
          <div className="rk-donut-wrap">
            <DonutChart label={String(rows.length)} sub="Program" segments={STATUS_DOCS.map((s) => ({ key: s.key, percent: s.percent, color: s.color }))} />
            <Legend items={STATUS_DOCS.map((s) => ({ key: s.key, color: s.color, label: s.label, value: `${s.count} Dokumen (${String(s.percent).replace('.', ',')}%)` }))} />
          </div>
          <div className="rk-mutu"><span>Konsolidasi</span><span>Data tercatat</span></div>
        </div>
      </section>

      <section className="card">
        <div className="rk-sec-title">
          <div>
            <h2>Ledger Monitoring Anggaran & Realisasi Faktual</h2>
            <p>Daftar kegiatan dengan rincian serapan kas, persentase LPJ, dan status akuntabilitas.</p>
          </div>
          <span className="u-badge u-badge-navy">Akses Peninjauan: Rektorat (Membaca Saja)</span>
        </div>
        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 1180 }}>
            <thead>
              <tr>
                <th>Unit & Kode</th>
                <th>Program Kerja / Kegiatan</th>
                <th>Kategori Pilar</th>
                <th className="num">Diajukan</th>
                <th className="num">Disetujui WR II</th>
                <th className="num">Kas Dicairkan</th>
                <th className="num">LPJ Sah</th>
                <th className="num">Sisa Anggaran</th>
                <th>Status Alur</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={10}><div className="u-empty"><strong>Tidak ada program kerja</strong>Tidak ada data yang cocok dengan filter ini.</div></td></tr>
              )}
              {rows.slice((cur-1)*10,cur*10).map((r) => (
                <tr key={r.id}>
                  <td><span className="u-cell-title">{r.unit}</span><span className="u-cell-sub u-id">{r.id}</span></td>
                  <td className="rk-act"><strong>{r.title}</strong><span>Ketua: {r.ketua}</span></td>
                  <td><StatusBadge tone="navy">{r.pilar}</StatusBadge></td>
                  <td className="num">{formatRupiah(r.diajukan)}</td>
                  <td className="num">{formatRupiah(r.disetujui)}</td>
                  <td className="num">{formatRupiah(r.kas)}<span className="rk-sub-pct">{r.kasLabel}</span></td>
                  <td className="num strong">{formatRupiah(r.lpj)}<span className="rk-sub-pct">{r.lpjLabel}</span>{r.note && <span className="rk-note-inline">{r.note}</span>}</td>
                  <td className="num">{formatRupiah(r.sisa)}</td>
                  <td><StatusBadge tone={r.statusTone} dot>{r.status}</StatusBadge></td>
                  <td><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => setDetail(r)}><Eye size={13} /> Detail Audit</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="rk-total-label">Total Konsolidasi Terpilih</td>
                <td className="num">{formatRupiah(KPI.usulan)}</td>
                <td className="num">{formatRupiah(KPI.disetujui)}</td>
                <td className="num">{formatRupiah(KPI.kas)}</td>
                <td className="num">{formatRupiah(KPI.lpj)}</td>
                <td className="num">{formatRupiah(KPI.sisaPagu)}</td>
                <td colSpan={2}><span className="u-hint">Data transaksi sistem</span></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="u-tfoot-bar">
          <span>Menampilkan <b>{rows.length ? `${(cur-1)*10+1}–${Math.min(cur*10,rows.length)}` : '0'}</b> dari <b>{rows.length}</b> program kerja</span>
          <Pagination page={cur} pageCount={pageCount} onChange={setPage} />
        </div>
      </section>

      <Modal
        open={Boolean(detail)}
        wide
        title={detail ? `Audit Rektorat • ${detail.id}` : ''}
        onClose={() => setDetail(null)}
        footer={<button type="button" className="u-btn u-btn-navy" onClick={() => setDetail(null)}>Tutup</button>}
      >
        {detail && (
          <>
            <div>
              <h3 style={{ fontSize: '1.05rem', lineHeight: 1.35 }}>{detail.title}</h3>
              <p className="rk-doc-meta" style={{ margin: '0.25rem 0 0' }}>{d?.prodi ?? detail.unit} • Ketua: {detail.ketua}</p>
            </div>
            <div className="rk-detail-head">
              <div><span>Pagu Disetujui</span><strong>{formatRupiah(detail.disetujui)}</strong><small>Usulan: {formatRupiah(detail.diajukan)}</small></div>
              <div><span>Kas Cair (SP2D)</span><strong>{formatRupiah(detail.kas)}</strong><small>{d?.termin ?? detail.kasLabel}</small></div>
              <div><span>Status LPJ Berkas</span><strong>{formatRupiah(detail.lpj)}</strong><small>{d ? `Sisa kas: ${formatRupiah(detail.sisa)}` : detail.lpjLabel}</small></div>
            </div>
            {d && (
              <div className="u-note u-note-info">
                <FileText size={18} />
                <div><strong>Tingkat Pertanggungjawaban Fiskal: {d.tingkat} • {d.statusLpj}</strong><p>{d.catatan}</p></div>
              </div>
            )}
            {detail.note && <div className="u-note u-note-warn"><AlertTriangle size={18} /><div><strong>Perhatian</strong><p>{detail.note}</p></div></div>}
            {!d && <p className="u-hint">Rincian dokumen tidak dimuat pada ringkasan ini.</p>}
            {d && (
              <>
                <div>
                  <p className="rk-sub-h">Ringkasan 7 Item RAB Hasil Otorisasi WR II (Sesuai SBM 2024)</p>
                  <div className="u-scroll">
                    <table className="u-table" style={{ minWidth: 520 }}>
                      <thead><tr><th>Item Kegiatan</th><th>Vol / Sat</th><th className="num">Harga SBM</th><th className="num">Realisasi</th></tr></thead>
                      <tbody>
                        {d.rab.map((i) => (
                          <tr key={i.item}><td>{i.item}</td><td>{i.vol}</td><td className="num">{formatRupiah(i.sbm)}</td><td className="num strong">{formatRupiah(i.real)}</td></tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr><td colSpan={2}>Total</td><td className="num">{formatRupiah(d.rab.reduce((a, i) => a + i.sbm, 0))}</td><td className="num">{formatRupiah(d.rab.reduce((a, i) => a + i.real, 0))}</td></tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
                <div>
                  <p className="rk-sub-h">Jejak Kronologi Audit Berkas</p>
                  <ul className="u-timeline">
                    {d.timeline.map((t) => (
                      <li key={t.title} className={`tl-${t.tone}`}>
                        <i />
                        <div>
                          <div className="u-tl-head"><strong>{t.title}</strong><time>{t.time}</time></div>
                          <p>{t.text}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="rk-sub-h">Dokumen Berkas Digital (Pratinjau Khusus Rektorat)</p>
                  <div className="rk-docs">{d.docs.map((x) => <span key={x} className="rk-doc"><FileText size={14} /> {x}</span>)}</div>
                  <p className="rk-doc-meta" style={{ marginTop: '0.5rem' }}>Akses terbaca sah • Log ditandatangani Rektor</p>
                </div>
              </>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
