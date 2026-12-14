import { Link } from 'react-router-dom';
import { ArrowLeft, Timer } from 'lucide-react';
import { useBkpu } from '../../context/BkpuContext';
import { formatRupiah } from '../../utils/format';
import { BASE } from '../../data/bkpuData';
import { SlaChip } from '../../components/bkpu/shared';
import PageHeader from '../../components/ui/PageHeader';



export default function MatriksSla() {
  const { queue, lpjQueue } = useBkpu();
  const sorted = [...queue].sort((a, b) => b.slaDay - a.slaDay);

  return (
    <div className="upage">
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: BASE }, { label: 'Verifikasi Anggaran' }, { label: 'Matriks SLA' }]}
        title="Matriks SLA Telaah BKPU"
        subtitle="Usia antrean berdasarkan waktu masuk pengajuan (hari kalender). Target hari kerja belum dikonfigurasi."
        accent
        actions={<Link to={`${BASE}/verifikasi`} className="u-btn u-btn-outline"><ArrowLeft size={15} /> Kembali ke Antrean</Link>}
      />
      <div className="u-sum-grid cols-4">
        {[1, 2, 3].map((d) => (
          <div key={d} className={`u-sum u-sum-${d === 3 ? 'maroon' : d === 2 ? 'blue' : 'green'}`}>
            <div className="u-sum-top"><span>Hari ke-{d}{d===3?'+':''}</span><Timer size={19} /></div>
            <p className="u-sum-value">{queue.filter((s) => d===3?s.slaDay>=3:s.slaDay===d).length} <small>Usulan</small></p>
            <p className="u-sum-sub">{'Usia antrean'}</p>
          </div>
        ))}
        <div className="u-sum u-sum-navy"><div className="u-sum-top"><span>Antrean LPJ</span><Timer size={19} /></div><p className="u-sum-value">{lpjQueue.length} <small>Berkas</small></p><p className="u-sum-sub">LPJ menunggu telaah</p></div>
      </div>
      <section className="card">
        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 760 }}>
            <thead><tr><th>No. Usulan</th><th>Unit</th><th className="num">Nilai</th><th>Posisi SLA</th><th>Waktu masuk</th><th>Aksi</th></tr></thead>
            <tbody>
              {sorted.map((s) => (
                <tr key={s.id} className={s.slaDay >= 3 ? 'row-err' : ''}>
                  <td><span className="u-id">{s.id}</span></td><td>{s.unit}</td><td className="num strong">{formatRupiah(s.amount)}</td>
                  <td><SlaChip day={s.slaDay} /></td><td>{s.receivedAt||'—'}</td>
                  <td><Link to={`${BASE}/pengajuan/${s.id}`} className="u-btn u-btn-soft u-btn-sm">Telaah</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {sorted.length === 0 && <div className="u-empty"><strong>Antrean kosong</strong>Tidak ada berkas yang menunggu telaah.</div>}
        </div>
        <p className="u-hint" style={{ marginTop: '0.7rem' }}>Perhitungan memakai hari kalender, bukan kalender hari kerja atau hari libur.</p>
      </section>
    </div>
  );
}