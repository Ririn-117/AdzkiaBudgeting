import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download, Search } from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { downloadExcel, downloadPdf } from '../../utils/exportFile';
import { BASE } from '../../data/bkpuData';
import PageHeader from '../../components/ui/PageHeader';
import { useFinance, Feedback } from '../../components/finance/shared';
import { useToast } from '../../components/ui/Toast';

export default function PanduanSbm() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const live=useFinance('/master/sbm');
  const SBM_ROWS=useMemo(()=>(live.data?.tariffs||[]).map(t=>[t.spend_category,t.component,t.unit,Number(t.max_rate),t.year]),[live.data]);
  const rows = useMemo(() => SBM_ROWS.filter((r) => r.join(' ').toLowerCase().includes(q.trim().toLowerCase())), [q,SBM_ROWS]);

  return (
    <div className="upage">
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: BASE }, { label: 'Rujukan' }, { label: 'Panduan SBM' }]}
        title="Panduan Standar Biaya Masukan (SBM)"
        subtitle="Tarif aktual dari master SBM. Gunakan tahun dan satuan yang sesuai."
        accent
        actions={<>
          <Link to={`${BASE}/verifikasi`} className="u-btn u-btn-outline"><ArrowLeft size={15} /> Kembali</Link>
          <button type="button" className="u-btn u-btn-navy" onClick={() => { downloadExcel('Plafon_SBM.xlsx', [['Kategori', 'Uraian', 'Satuan', 'Batas Tarif','Tahun'], ...SBM_ROWS], 'Plafon_SBM'); toast.push('Tabel plafon SBM diunduh (Excel .xlsx).'); }}><Download size={15} /> Excel (.xlsx)</button>
          <button type="button" className="u-btn u-btn-outline" onClick={() => { downloadPdf('Plafon_SBM.pdf', [['Kategori', 'Uraian', 'Satuan', 'Batas Tarif','Tahun'], ...SBM_ROWS.map((r) => [r[0], r[1], r[2], formatRupiah(r[3]),r[4]])], { title: 'Panduan Standar Biaya Masukan (SBM)' }); toast.push('Tabel plafon SBM diunduh (PDF).'); }}><Download size={15} /> PDF</button>
        </>}
      />
      <Feedback {...live}/>
      <section className="card">
        <div className="u-iwrap" style={{ maxWidth: 420 }}><Search size={17} className="ic" /><input className="u-input has-ic" placeholder="Cari kategori atau uraian..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari SBM" /></div>
        <div className="u-scroll" style={{ marginTop: '1rem' }}>
          <table className="u-table" style={{ minWidth: 560 }}>
            <thead><tr><th>Kategori</th><th>Uraian</th><th>Satuan</th><th className="num">Batas Tarif</th><th>Tahun</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.join('-')}><td><span className="u-badge u-badge-sky">{r[0]}</span></td><td className="u-cell-title">{r[1]}</td><td>{r[2]}</td><td className="num strong">{formatRupiah(r[3])}</td><td>{r[4]}</td></tr>)}</tbody>
          </table>
          {rows.length === 0 && <div className="u-empty"><strong>Tidak ditemukan</strong>Coba kata kunci lain.</div>}
        </div>
        <p className="u-hint" style={{ marginTop: '0.7rem' }}>Tarif berasal dari database master SBM.</p>
      </section>
    </div>
  );
}