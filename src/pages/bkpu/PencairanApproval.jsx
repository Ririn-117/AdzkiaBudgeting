import { useState } from 'react';
import { api } from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import { useFinance, Feedback, Empty, Table, Status, Field, Totals, money } from '../../components/finance/shared';

const YAYASAN_CATEGORIES = ['Akademik', 'Non Akademik', 'Internal'];

export default function PencairanApproval() {
  const { data, error, loading, reload } = useFinance('/disbursements?funding_source=pagu&size=10000');
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('Akademik');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const rows = data?.disbursements || [];
  const queue = rows.filter((r) => r.status === 'menunggu_bkpu');

  function open(row) {
    setSelected(row);
    setNote(row.bkpu_note || '');
    setCategory(row.submission_category || row.yayasan_category || 'Akademik');
    setMessage('');
  }

  async function decide(decision) {
    if (!window.confirm(decision === 'approve' ? 'Setujui dan teruskan ke Yayasan sesuai kategori?' : decision === 'revisi' ? 'Kembalikan pengajuan ini untuk revisi unit?' : 'Tolak pengajuan pencairan ini?')) return;
    setBusy(true);
    setMessage('');
    try {
      await api.post(`/disbursements/${selected.id}/verify`, {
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
        title="Verifikasi Pencairan Pagu"
        subtitle="Periksa permohonan pencairan dari Unit/Prodi, lalu teruskan ke akun Yayasan sesuai kategori kegiatan."
        accent
      />
      <Feedback {...{ error, loading, reload }} />
      <Totals entries={[
        ['Menunggu BKPU', queue.length],
        ['Menunggu ACC Yayasan', rows.filter((r) => r.status === 'menunggu_yayasan').length],
        ['Menunggu ACC Bendahara', rows.filter((r) => r.status === 'menunggu_bendahara').length],
        ['Telah Dicairkan', money(rows.filter((r) => r.status === 'cair').reduce((a, r) => a + Number(r.amount), 0))],
      ]} />
      <section className="card u-section">
        <Table headers={['Kode / Kegiatan', 'Unit', 'Termin', 'Kategori Kegiatan', 'Nominal', 'Status', 'Aksi']}>
          {queue.map((r) => (
            <tr key={r.id}>
              <td><b>{r.code}</b><span className="u-cell-sub">{r.activity} · Ref {r.ref}</span></td>
              <td>{r.unit_name || '-'}</td>
              <td>{r.termin}</td>
              <td>{r.submission_category || '-'}</td>
              <td>{money(r.amount)}</td>
              <td><Status value={r.status} /></td>
              <td><button className="u-btn u-btn-primary u-btn-sm" onClick={() => open(r)}>Telaah</button></td>
            </tr>
          ))}
        </Table>
        {!loading && !queue.length && <Empty>Tidak ada permohonan pencairan menunggu verifikasi BKPU.</Empty>}
      </section>
      {selected && (
        <section className="card u-section u-section-navy">
          <div className="u-section-head">
            <div>
              <h2>{selected.activity}</h2>
              <p>{selected.code} · {selected.unit_name} · Ref {selected.ref} · {selected.termin}</p>
            </div>
            <button className="u-btn u-btn-outline" onClick={() => setSelected(null)}>Tutup</button>
          </div>
          <p><b>Nominal:</b> {money(selected.amount)} · <b>Rekening tujuan:</b> {selected.bank_name} ({selected.bank_account})</p>
          <div className="u-grid-2">
            <Field label="Kategori Yayasan Penanggung Jawab">
              <select className="u-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                {YAYASAN_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Catatan BKPU">
              <input className="u-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan verifikasi (wajib jika menolak)" />
            </Field>
          </div>
          {message && <p className="u-err">{message}</p>}
          <div className="u-actions">
            <button className="u-btn u-btn-outline" disabled={busy || !note.trim()} onClick={() => decide('reject')}>Tolak</button>
            <button className="u-btn u-btn-soft" disabled={busy || !note.trim()} onClick={() => decide('revisi')}>Minta Revisi</button>
            <button className="u-btn u-btn-primary" disabled={busy} onClick={() => decide('approve')}>Setujui & Teruskan ke Yayasan ({category})</button>
          </div>
        </section>
      )}
    </div>
  );
}
