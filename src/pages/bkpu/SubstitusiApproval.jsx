import { useState } from 'react';
import { SubstitutionRabDetails } from '../../components/finance/SubstitutionRab';
import PageHeader from '../../components/ui/PageHeader';
import { api } from '../../services/api';
import { useFinance, Feedback, Empty, Table, Status, Field, Totals, money } from '../../components/finance/shared';

const YAYASAN_CATEGORIES = ['Akademik', 'Non Akademik', 'Internal'];

export default function SubstitusiApproval() {
  const { data, error, loading, reload } = useFinance('/finance/substitusi/queue');
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('Internal');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const rows = data?.rows || [];

  async function decide(decision) {
    if (!window.confirm('Simpan keputusan pencairan ini?')) return;
    setBusy(true);
    setMessage('');
    try {
      await api.post(`/finance/substitusi/${selected.id}/decision`, {
        decision,
        note,
        yayasan_category: category,
      });
      setSelected(null);
      reload();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="upage">
      <PageHeader
        title="Persetujuan Pencairan Substitusi"
        subtitle="Telaah kebutuhan baru unit, tentukan kategori Yayasan, lalu teruskan ke ACC Yayasan dan Bendahara Kampus."
        accent
      />
      <Feedback {...{ error, loading, reload }} />
      <Totals entries={[
        ['Menunggu BKPU', rows.filter((r) => r.status === 'menunggu_bkpu').length],
        ['Menunggu ACC Yayasan', rows.filter((r) => r.status === 'menunggu_yayasan').length],
        ['Menunggu ACC Bendahara', rows.filter((r) => ['menunggu_bendahara', 'proses'].includes(r.status)).length],
        ['Telah dicairkan', money(rows.filter((r) => r.status === 'cair').reduce((a, r) => a + Number(r.amount), 0))],
        ['Ditolak', rows.filter((r) => r.status === 'ditolak').length],
      ]} />
      <section className="card u-section">
        <Table headers={['Kode / Kebutuhan', 'Unit', 'Periode', 'Nominal', 'Status', 'Aksi']}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><b>{r.code}</b><span className="u-cell-sub">{r.activity}</span></td>
              <td>{r.unit_name}</td>
              <td>{r.period_label}</td>
              <td>{money(r.amount)}</td>
              <td><Status value={r.status} /></td>
              <td><button className="u-btn u-btn-primary u-btn-sm" onClick={() => { setSelected(r); setNote(r.bkpu_note || ''); setCategory(r.yayasan_category || 'Internal'); setMessage(''); }}>Telaah</button></td>
            </tr>
          ))}
        </Table>
        {!loading && !rows.length && <Empty />}
      </section>
      {selected && (
        <section className="card u-section u-section-navy">
          <div className="u-section-head">
            <div><h2>{selected.activity}</h2><p>{selected.code} · {selected.unit_name} · {selected.start_date} – {selected.end_date}</p></div>
            <button className="u-btn u-btn-outline" onClick={() => setSelected(null)}>Tutup</button>
          </div>
          <SubstitutionRabDetails activity={selected} items={selected.items} documents={selected.documents}/>
          <Field label="Kategori Yayasan (untuk ACC)">
            <select className="u-select" value={category} onChange={(e) => setCategory(e.target.value)} disabled={selected.status !== 'menunggu_bkpu'}>
              {YAYASAN_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Catatan BKPU">
            <textarea className="u-input" value={note} onChange={(e) => setNote(e.target.value)} readOnly={selected.status !== 'menunggu_bkpu'} />
          </Field>
          {message && <p className="u-err">{message}</p>}
          {selected.status === 'menunggu_bkpu' && (
            <div className="u-actions">
              <button className="u-btn u-btn-outline" disabled={busy || !note.trim()} onClick={() => decide('reject')}>Tolak</button>
              <button className="u-btn u-btn-primary" disabled={busy} onClick={() => decide('approve')}>Setujui & Teruskan ke Yayasan {category}</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
