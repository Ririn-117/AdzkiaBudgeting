import RupiahInput from '../../components/ui/RupiahInput';
import { useFinance } from '../../components/finance/shared';
import { useAuth } from '../../context/AuthContext';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Banknote, CalendarDays, CheckCircle2, CloudUpload, Eye, FilePlus2,
  FileText, GraduationCap, ListChecks, PlusCircle, Save, Send, Trash2, UserRound, X, ClipboardList, Calculator, FileUp,
} from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { draftForm } from '../../utils/submissionDraft';
import { formatBytes } from '../../utils/csv';
import { BASE, CATEGORY_OPTIONS, SPEND_CATEGORIES } from '../../data/unitData';
import { createSubmission, fetchSubmissionDetail, saveExistingSubmission, submitSubmission, updateSubmission } from '../../services/unitService';
import { api } from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import RenstraIndicatorPicker from './RenstraIndicatorPicker';

const DRAFT_KEY = 'ebudgeting_draft_pengajuan';
const EMPTY_FORM = {
  name: '', category: '', pic: 'Dr. Rahmat Hidayat, M.Pd (081267890123)', start: '', end: '', background: '',
};
const EMPTY_ITEM = { name: '', spec: '', cat: SPEND_CATEGORIES[0], qty: '', unit: '', price: '' };

const SBM_ROWS = [
  ['Honorarium narasumber eksternal', 'per jam', 1500000],
  ['Honorarium moderator', 'per sesi', 750000],
  ['Konsumsi makan siang', 'per kotak', 45000],
  ['Snack / coffee break', 'per kotak', 25000],
  ['Sewa ruang pertemuan', 'per hari', 1500000],
  ['Transport lokal panitia', 'per orang', 150000],
];

function loadDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function PengajuanCreate() {
  const [params] = useSearchParams();
  const draftId = params.get('draft') || '';
  return <PengajuanForm key={draftId || 'new'} draftId={draftId} />;
}

function PengajuanForm({ draftId }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit') || '';
  const {user}=useAuth();
  const meta=useFinance('/dashboard');
  const [editing, setEditing] = useState(null);
  const [existing, setExisting] = useState(null);
  const [loadingDraft, setLoadingDraft] = useState(Boolean(draftId || editId));
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const baseAvailable=Math.max(0, Number(meta.data?.budget?.sisa ?? user?.pagu_allocated ?? 0));
  const available=baseAvailable + Number(editing?.total || (['draft','revisi'].includes(existing?.status) ? existing.total : 0) || 0);
  const toast = useToast();

  const [initial] = useState(() => (editId || draftId) ? null : loadDraft());
  const [form, setForm] = useState(initial?.form ? {...initial.form, category: CATEGORY_OPTIONS.includes(initial.form.category)?initial.form.category:initial.form.category==='Akademik & Kurikulum'?'Akademik':initial.form.category?'Non Akademik':''} : {...EMPTY_FORM,pic:user?.name||''});
  const [items, setItems] = useState(initial?.items ?? []);
  const [errors, setErrors] = useState({});
  const [savedAt, setSavedAt] = useState(null);
  const [itemOpen, setItemOpen] = useState(false);
  const [sbmOpen, setSbmOpen] = useState(false);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [itemErr, setItemErr] = useState({});
  const [strategic, setStrategic] = useState({ goals: [], strategies: [], programs: [], targets: [], indicators: [] });
  const [selProgram, setSelProgram] = useState(initial?.selProgram || '');
  const [selIndicators, setSelIndicators] = useState(initial?.selIndicators || []);
  const [indicatorSearch,setIndicatorSearch] = useState('');
  const [strategicError,setStrategicError] = useState('');
  const [strategicLoading,setStrategicLoading] = useState(true);

  useEffect(() => {
    api.get('/master/strategic').then(setStrategic).catch(e=>setStrategicError(e.message || 'Gagal memuat indikator Renstra.')).finally(()=>setStrategicLoading(false));
  }, []);

  // Mode edit (?edit=): muat data pengajuan lama dari database
  useEffect(() => {
    if (!editId) return;
    let active = true;
    fetchSubmissionDetail(editId)
      .then((res) => {
        if (!active || !res?.submission) return;
        const s = res.submission;
        if (!['draft', 'revisi'].includes(s.status)) {
          setLoadError('Hanya draft atau usulan berstatus revisi yang dapat diubah.');
          return;
        }
        setEditing({ id: s.id, total: s.total });
        setSelProgram(s.program_id ? String(s.program_id) : '');
        setSelIndicators((s.indicators || []).map(i=>String(i.id))); 
        setForm({
          name: s.title || '',
          category: CATEGORY_OPTIONS.includes(s.category) ? s.category : (s.category === 'Akademik & Kurikulum' ? 'Akademik' : s.category || ''),
          pic: s.pic || user?.name || '',
          start: s.start_date || '',
          end: s.end_date || '',
          background: s.background || '',
        });
        setItems((res.items || []).map((it) => ({
          id: it.id,
          name: it.name,
          spec: it.spec || '',
          cat: it.cat || SPEND_CATEGORIES[0],
          qty: Number(it.qty || 0),
          unit: it.unit || '',
          price: Number(it.price || 0),
        })));
      })
      .catch((e) => { if (active) setLoadError(e?.message || 'Gagal memuat data pengajuan.'); })
      .finally(() => { if (active) setLoadingDraft(false); });
    return () => { active = false; };
  }, [editId, user?.name]);

  // Mode draft (?draft=): muat draft tersimpan dari database
  useEffect(() => {
    if (!draftId) return;
    let active = true;
    fetchSubmissionDetail(draftId).then(({ submission, items: storedItems }) => {
      if (!active) return;
      if (submission.locked || !['draft', 'revisi'].includes(submission.status)) {
        throw new Error('Pengajuan ini tidak dapat diedit karena sudah terkunci.');
      }
      setExisting(submission);
      setSelProgram(submission.program_id ? String(submission.program_id) : '');
      setSelIndicators((submission.indicators || []).map(i=>String(i.id))); 
      setForm(draftForm(submission));
      setItems(storedItems);
    }).catch(err => { if (active) setLoadError(err.message || 'Gagal memuat draft.'); })
      .finally(() => { if (active) setLoadingDraft(false); });
    return () => { active = false; };
  }, [draftId]);

  useEffect(() => {
    if (editing || editId || draftId) return;
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ form, items, selProgram, selIndicators }));
        setSavedAt(new Date());
      } catch {
        /* abaikan jika penyimpanan tidak tersedia */
      }
    }, 600);
    return () => clearTimeout(t);
  }, [form, items, editing, editId, draftId, selProgram, selIndicators]);

  const total = useMemo(() => items.reduce((a, i) => a + i.qty * i.price, 0), [items]);
  const remaining = available - total;
  const enough = remaining >= 0;
  const usedPercent = Math.min(100, Math.round((total / (available||1)) * 100));

  const setField = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));
  const timeLabel = savedAt
    ? savedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':')
    : '--:--';

  const submitItem = () => {
    const e = {};
    if (!itemForm.name.trim()) e.name = 'Nama item wajib diisi.';
    if (!(Number(itemForm.qty) > 0)) e.qty = 'Volume harus lebih dari 0.';
    if (!itemForm.unit.trim()) e.unit = 'Satuan wajib diisi.';
    if (!(Number(itemForm.price) > 0)) e.price = 'Harga satuan harus lebih dari 0.';
    setItemErr(e);
    if (Object.keys(e).length) return;
    setItems((prev) => [
      ...prev,
      { id: Date.now(), ...itemForm, name: itemForm.name.trim(), spec: itemForm.spec.trim(), unit: itemForm.unit.trim(), qty: Number(itemForm.qty), price: Number(itemForm.price) },
    ]);
    setItemForm(EMPTY_ITEM);
    setItemOpen(false);
    toast.push('Item anggaran ditambahkan.');
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Nama kegiatan wajib diisi.';
    if (!form.category) e.category = 'Pilih kategori anggaran.';
    if (!form.pic.trim()) e.pic = 'Penanggung jawab wajib diisi.';
    if (!form.start || !form.end) e.date = 'Tanggal mulai dan selesai wajib diisi.';
    else if (form.end < form.start) e.date = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
    if (form.background.trim().length < 30) e.background = 'Uraikan latar belakang dan output minimal 30 karakter.';
    if (items.length === 0) e.items = 'Tambahkan minimal satu item anggaran.';
    else if (!enough) e.items = 'Total usulan melebihi pagu yang tersedia.';
    return e;
  };

  const indicatorOptions = useMemo(() => {
    const targets = new Map(strategic.targets.map(t=>[String(t.id),t]));
    const programs = new Map(strategic.programs.map(p=>[String(p.id),p]));
    const search=indicatorSearch.trim().toLowerCase();
    return strategic.indicators.filter(i=>i.status==='aktif'||selIndicators.includes(String(i.id))).filter(i=>{
      const program=programs.get(String(targets.get(String(i.target_id))?.program_id));
      return (!selProgram||String(program?.id)===selProgram)&&(!search||`${i.code} ${i.name} ${i.description||''} ${program?.name||''}`.toLowerCase().includes(search));
    });
  }, [strategic, selProgram, selIndicators, indicatorSearch]);
  const toggleIndicator=id=>setSelIndicators(old=>old.includes(id)?old.filter(v=>v!==id):[...old,id]);

  const buildPayload = () => ({
    title: form.name.trim() || 'Draft Usulan Kegiatan RKAT',
    program_id: selProgram ? Number(selProgram) : null,
    indicator_ids: selIndicators.map(Number),
    category: form.category || CATEGORY_OPTIONS[0],
    pic: form.pic.trim() || user?.name || 'Unit',
    start_date: form.start,
    end_date: form.end,
    background: form.background,
    items: items.map((it) => ({
      account_code: it.code || '',
      name: it.name,
      spec: it.spec || '',
      spend_category: it.cat || 'Lain-lain',
      qty: Number(it.qty || 0),
      unit: it.unit || 'Paket',
      price: Number(it.price || 0),
    })),
  });

  const persist = async (send) => {
    if (saving.current || ((draftId || editId) && !existing && !editing)) return;
    if (send) {
      const e = validate();
      setErrors(e);
      if (Object.keys(e).length) {
        toast.push('Periksa kembali isian yang ditandai merah.', 'error');
        return;
      }
    }
    saving.current = true;
    setBusy(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim() || 'Draft Usulan Kegiatan RKAT',
        category: form.category || CATEGORY_OPTIONS[0],
        pic: form.pic.trim() || user?.name || 'Unit',
        items,
        submit: send,
        program_id: selProgram ? Number(selProgram) : null,
        indicator_ids: selIndicators.map(Number),
      };
      const created = draftId
        ? await saveExistingSubmission(draftId, payload)
        : await createSubmission(payload);
      if (!draftId) {
        try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* abaikan */ }
      }
      toast.push(send ? `Pengajuan ${created.id} berhasil dikirim ke BKPU dan tersimpan di database.` : `Draft ${created.id} berhasil disimpan ke database.`);
      navigate(`${BASE}/pengajuan`);
    } catch (err) {
      toast.push(err?.message || 'Gagal menyimpan pengajuan ke server.', 'error');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const saveDraft = () => (editing ? saveEdit(false) : persist(false));
  const submit = () => (editing ? saveEdit(true) : persist(true));

  const saveEdit = async (send) => {
    if (send) {
      const e = validate();
      setErrors(e);
      if (Object.keys(e).length) {
        toast.push('Periksa kembali isian yang ditandai merah.', 'error');
        return;
      }
    }
    try {
      await updateSubmission(editing.id, buildPayload());
      if (send) {
        const sent = await submitSubmission(editing.id);
        toast.push(`Pengajuan ${sent.id || editing.id} berhasil dikirim ulang ke BKPU.`);
      } else {
        toast.push(`Draft ${editing.id} berhasil diperbarui.`);
      }
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* abaikan */ }
      navigate(`${BASE}/pengajuan`);
    } catch (err) {
      toast.push(err?.message || 'Gagal menyimpan pengajuan ke server.', 'error');
    }
  };
  if (loadingDraft || loadError) return (
    <div className="upage"><section className="card u-empty" role={loadError ? 'alert' : 'status'}>
      <strong>{loadError || 'Memuat pengajuan dari database...'}</strong>
      <Link className="u-btn u-btn-outline" to={`${BASE}/pengajuan`}>Kembali ke Daftar Pengajuan</Link>
    </section></div>
  );

  return (
    <div className="upage">
      <PageHeader
        crumbs={[{ label: 'Dashboard', to: BASE }, { label: 'Pengajuan Anggaran' }, { label: 'Form Pengajuan' }]}
        title={editing ? `Perbaiki Pengajuan ${editing.id}` : draftId ? `Lanjutkan Pengajuan ${draftId}` : 'Buat Pengajuan Anggaran Baru'}
        subtitle={editing ? 'Perbarui data usulan lama lalu kirim ulang ke BKPU.' : 'Lengkapi 2 bagian pengusulan anggaran kegiatan sesuai panduan RKAT Universitas Adzkia Padang.'}        accent
        actions={
          <div className="u-pagu-box">
            <span>Pagu tersedia unit</span>
            <strong>{formatRupiah(available)}</strong>
            <em>Tersedia</em>
          </div>
        }
      />

      {loadError && <div className="u-note" role="alert"><div><b>{loadError}</b></div></div>}
      {/* Bagian 1 */}
      <section className="card u-section u-section-navy">
        <div className="u-section-head">
          <span className="u-section-icon navy"><ClipboardList size={20} /></span>
          <div>
            <h2>Bagian 1: Informasi Umum Kegiatan</h2>
            <p>Parameter administratif usulan RKAT unit akademik semester berjalan</p>
          </div>
        </div>

        <div className="u-grid-2">
          <div className="u-field">
            <label className="u-label" htmlFor="periode">Periode Anggaran <small>Terkunci otomatis</small></label>
            <div className="u-iwrap">
              <CalendarDays size={17} className="ic" />
              <input id="periode" className="u-input has-ic" readOnly value={existing?.ta || meta.data?.period?.label || 'Tidak ada periode aktif'} />
            </div>
          </div>
          <div className="u-field">
            <label className="u-label" htmlFor="unit">Unit / Program Studi</label>
            <div className="u-iwrap">
              <GraduationCap size={17} className="ic" />
              <input id="unit" className="u-input has-ic" readOnly value={user?.unit_name||'Unit belum terhubung'} />
            </div>
          </div>
        </div>

        <div className="u-field">
          <label className="u-label" htmlFor="name">Nama Kegiatan / Program Kerja <span className="u-req">*</span></label>
          <input id="name" className={`u-input ${errors.name ? 'invalid' : ''}`} value={form.name} onChange={setField('name')} placeholder="Contoh: Workshop Pengembangan Modul Digital untuk Guru Madrasah" />
          {errors.name ? <p className="u-err">{errors.name}</p> : <p className="u-hint">Gunakan judul formal yang terdaftar pada Rencana Operasional (RENOP) prodi tahun 2025.</p>}
        </div>

        <div className="u-grid-2">
          <div className="u-field">
            <label className="u-label" htmlFor="category">Kategori Anggaran <span className="u-req">*</span></label>
            <select id="category" className={`u-select ${errors.category ? 'invalid' : ''}`} value={form.category} onChange={setField('category')}>
              <option value="">Pilih kategori</option>
              {CATEGORY_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
            {errors.category && <p className="u-err">{errors.category}</p>}
          </div>
          <div className="u-field">
            <label className="u-label" htmlFor="pic">Penanggung Jawab Kegiatan <span className="u-req">*</span></label>
            <div className="u-iwrap">
              <UserRound size={17} className="ic" />
              <input id="pic" className={`u-input has-ic ${errors.pic ? 'invalid' : ''}`} value={form.pic} onChange={setField('pic')} />
            </div>
            {errors.pic && <p className="u-err">{errors.pic}</p>}
          </div>
        </div>

        <div className="u-grid-2">
          <div className="u-field">
            <label className="u-label" htmlFor="program">Program Kinerja <small>(opsional)</small></label>
            <select id="program" className="u-select" value={selProgram} onChange={(e) => { if(e.target.value){const targets=new Set(strategic.targets.filter(t=>String(t.program_id)===e.target.value).map(t=>String(t.id)));const keep=selIndicators.filter(id=>strategic.indicators.some(i=>String(i.id)===id&&targets.has(String(i.target_id))));if(keep.length!==selIndicators.length){toast.push('Lepaskan indikator di luar program terlebih dahulu, atau gunakan pilihan semua program.', 'error');return;}} setSelProgram(e.target.value); }}>
              <option value="">Semua program / tidak terikat program</option>
              {(strategic.programs || []).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
            <p className="u-hint">Opsional, untuk menyaring indikator sesuai program.</p>
          </div>
          <RenstraIndicatorPicker
            indicators={strategic.indicators}
            options={indicatorOptions}
            selected={selIndicators}
            onToggle={toggleIndicator}
            search={indicatorSearch}
            onSearch={setIndicatorSearch}
            loading={strategicLoading}
            error={strategicError}
          />
        </div>

        <div className="u-field">
          <span className="u-label">Estimasi Rentang Waktu Pelaksanaan <span className="u-req">*</span></span>
          <div className="u-grid-2">
            <input type="date" className={`u-input ${errors.date ? 'invalid' : ''}`} value={form.start} onChange={setField('start')} aria-label="Tanggal mulai" />
            <input type="date" className={`u-input ${errors.date ? 'invalid' : ''}`} value={form.end} onChange={setField('end')} min={form.start} aria-label="Tanggal selesai" />
          </div>
          {errors.date && <p className="u-err">{errors.date}</p>}
        </div>

        <div className="u-field">
          <label className="u-label" htmlFor="background">Latar Belakang, Urgensi & Capaian Output <span className="u-req">*</span><small>Standar Instrumen Akreditasi LAMDIK</small></label>
          <textarea id="background" className={`u-textarea ${errors.background ? 'invalid' : ''}`} value={form.background} onChange={setField('background')} placeholder="Jelaskan tujuan kegiatan, alasan pentingnya, dan luaran yang diharapkan." />
          {errors.background && <p className="u-err">{errors.background}</p>}
        </div>
      </section>

      <section className="card u-section u-section-maroon">
        <div className="u-section-head">
          <span className="u-section-icon maroon"><Calculator size={20} /></span>
          <div>
            <h2>Bagian 2: Rincian Rencana Anggaran Biaya (RAB)</h2>
            <p>Standar Biaya Masukan (SBM) Yayasan & Universitas Adzkia 2024</p>
          </div>
          <div className="u-section-actions">
            <button type="button" className="u-btn u-btn-soft" onClick={() => setSbmOpen(true)}><ListChecks size={15} /> Cek Tarif SBM</button>
            <button type="button" className="u-btn u-btn-primary" onClick={() => setItemOpen(true)}><PlusCircle size={15} /> Tambah Item Anggaran</button>
          </div>
        </div>

        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th>No</th><th>Nama Item & Spesifikasi Detail</th><th>Kategori Belanja</th>
                <th className="num">Volume</th><th>Satuan</th><th className="num">Harga Satuan (Rp)</th>
                <th className="num">Subtotal (Rp)</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={it.id}>
                  <td>{i + 1}</td>
                  <td>
                    <span className="u-cell-title">{it.name}</span>
                    {it.spec && <span className="u-cell-sub">{it.spec}</span>}
                  </td>
                  <td><span className="u-badge u-badge-sky">{it.cat}</span></td>
                  <td className="num strong">{it.qty}</td>
                  <td>{it.unit}</td>
                  <td className="num">{new Intl.NumberFormat('id-ID').format(it.price)}</td>
                  <td className="num strong" style={{ color: '#161a77' }}>{new Intl.NumberFormat('id-ID').format(it.qty * it.price)}</td>
                  <td>
                    <button type="button" className="u-iconbtn danger" aria-label={`Hapus ${it.name}`} onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items.length === 0 && (
            <div className="u-empty">
              <strong>Belum ada item anggaran</strong>
              Klik "Tambah Item Anggaran" untuk menyusun rincian biaya kegiatan.
            </div>
          )}
        </div>
        {errors.items && <p className="u-err">{errors.items}</p>}

        <div className="u-total-grid">
          <div className="u-total-box">
            <span>Total Estimasi Usulan</span>
            <strong>{formatRupiah(total)}</strong>
            <small>{items.length} Komponen Anggaran Terinput</small>
            <Banknote size={22} />
          </div>
          <div className="u-total-box">
            <span>Validasi Ketersediaan Pagu</span>
            <span className={`u-badge ${enough ? 'u-badge-green' : 'u-badge-red'} corner`}>{enough ? 'Mencukupi' : 'Melebihi Pagu'}</span>
            <strong className={enough ? '' : 'neg'}>{formatRupiah(Math.abs(remaining))}</strong>
            <small>{enough ? 'Tersisa setelah usulan ini' : 'Kekurangan dari pagu tersedia'}</small>
            <div className={`u-bar ${enough ? 'maroon' : ''}`} style={{ marginTop: '0.6rem' }}><i style={{ width: `${usedPercent}%` }} /></div>
          </div>
        </div>
      </section>

      <section className="card u-form-foot">
        <p className="u-autosave">
          <i /> {draftId ? 'Perubahan tersimpan ke database setelah menekan Simpan atau Ajukan.' : <>Perubahan draft otomatis tersimpan pada <b>{timeLabel} WIB</b></>}
        </p>
        <div className="u-foot-actions">
          <Link to={BASE} className="u-btn u-btn-soft"><ArrowLeft size={15} /> Kembali ke Dashboard</Link>
          <button type="button" className="u-btn u-btn-outline" disabled={busy} onClick={saveDraft}><Save size={15} /> Simpan sebagai Draft</button>
          <button type="button" className="u-btn u-btn-primary" disabled={busy} onClick={submit}><Send size={15} /> Ajukan Anggaran ke BKPU</button>
        </div>
      </section>

      <Modal
        open={itemOpen}
        title="Tambah Item Anggaran"
        onClose={() => setItemOpen(false)}
        footer={
          <>
            <button type="button" className="u-btn u-btn-outline" onClick={() => setItemOpen(false)}>Batal</button>
            <button type="button" className="u-btn u-btn-primary" onClick={submitItem}><FilePlus2 size={15} /> Simpan Item</button>
          </>
        }
      >
        <div className="u-field">
          <label className="u-label" htmlFor="i-name">Nama item <span className="u-req">*</span></label>
          <input id="i-name" className={`u-input ${itemErr.name ? 'invalid' : ''}`} value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} />
          {itemErr.name && <p className="u-err">{itemErr.name}</p>}
        </div>
        <div className="u-field">
          <label className="u-label" htmlFor="i-spec">Spesifikasi detail</label>
          <input id="i-spec" className="u-input" value={itemForm.spec} onChange={(e) => setItemForm({ ...itemForm, spec: e.target.value })} />
        </div>
        <div className="u-field">
          <label className="u-label" htmlFor="i-cat">Kategori belanja</label>
          <select id="i-cat" className="u-select" value={itemForm.cat} onChange={(e) => setItemForm({ ...itemForm, cat: e.target.value })}>
            {SPEND_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="u-grid-3">
          <div className="u-field">
            <label className="u-label" htmlFor="i-qty">Volume</label>
            <input id="i-qty" type="number" min="0" className={`u-input ${itemErr.qty ? 'invalid' : ''}`} value={itemForm.qty} onChange={(e) => setItemForm({ ...itemForm, qty: e.target.value })} />
            {itemErr.qty && <p className="u-err">{itemErr.qty}</p>}
          </div>
          <div className="u-field">
            <label className="u-label" htmlFor="i-unit">Satuan</label>
            <input id="i-unit" className={`u-input ${itemErr.unit ? 'invalid' : ''}`} value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} placeholder="Orang/Sesi" />
            {itemErr.unit && <p className="u-err">{itemErr.unit}</p>}
          </div>
          <div className="u-field">
            <label className="u-label" htmlFor="i-price">Harga satuan (Rp)</label>
            <RupiahInput id="i-price" min="0" className={`u-input ${itemErr.price ? 'invalid' : ''}`} value={itemForm.price} onValueChange={(value) => setItemForm({ ...itemForm, price: value })} />
            {itemErr.price && <p className="u-err">{itemErr.price}</p>}
          </div>
        </div>
        <p className="u-hint">
          Subtotal: <b>{formatRupiah((Number(itemForm.qty) || 0) * (Number(itemForm.price) || 0))}</b>
        </p>
      </Modal>

      <Modal open={sbmOpen} wide title="Tarif Standar Biaya Masukan (SBM)" onClose={() => setSbmOpen(false)} footer={<button type="button" className="u-btn u-btn-primary" onClick={() => setSbmOpen(false)}>Tutup</button>}>
        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 420 }}>
            <thead><tr><th>Komponen</th><th>Satuan</th><th className="num">Batas Tarif</th></tr></thead>
            <tbody>
              {SBM_ROWS.map(([n, u, p]) => (
                <tr key={n}><td className="u-cell-title">{n}</td><td>{u}</td><td className="num strong">{formatRupiah(p)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="u-hint">Tarif di atas adalah data contoh. Gunakan dokumen SBM resmi Universitas Adzkia sebagai acuan.</p>
      </Modal>
    </div>
  );
}
