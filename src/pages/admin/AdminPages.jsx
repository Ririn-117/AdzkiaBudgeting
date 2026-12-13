import RupiahInput from '../../components/ui/RupiahInput';
import LiveAudit from "../../components/reports/LiveAudit";
import { useEffect, useState } from 'react';
import {
  Activity, Building2, CheckCircle2, CircleDollarSign, Clock3, Download,
  KeyRound, Laptop, LockKeyhole, Pencil, Plus, Save, Search, Server,
  Settings, ShieldCheck, Trash2, UserPlus, UsersRound, UserCheck, UserX,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { fetchSessionsRequest, getMeRequest, revokeSessionRequest } from '../../services/authService';
import { deleteNotificationRequest, fetchNotifications, markAllNotificationsReadRequest, markNotificationReadRequest } from '../../services/notificationService';
import { formatRupiah } from '../../utils/format';
import RevealAmount from '../../components/ui/RevealAmount';
import { downloadExcel, downloadPdf } from '../../utils/exportFile';

function EmptyState({ title = 'Belum ada data', text = 'Tambahkan data pertama untuk mulai mengelola entri ini.' }) {
  return <div className="admin-empty"><div className="admin-empty-icon"><Building2 size={28} /></div><strong>{title}</strong><p>{text}</p></div>;
}

function Field({ label, required, children, hint }) {
  return <label className="u-field"><span className="u-label">{label}{required && <b className="u-req">*</b>}</span>{children}{hint && <small className="u-hint">{hint}</small>}</label>;
}

function FormActions({ onCancel, onSubmit, submitLabel = 'Simpan' }) {
  return <><button type="button" className="u-btn u-btn-outline" onClick={onCancel}>Batal</button><button type="button" className="u-btn u-btn-primary" onClick={onSubmit || onCancel}><Save size={15} /> {submitLabel}</button></>;
}

function Stat({ icon: Icon, label, value, sub, tone = 'maroon' }) {
  return <div className={`admin-stat admin-stat-${tone}`}><div><span>{label}</span><p>{value}</p><small>{sub}</small></div><Icon size={22} /></div>;
}

const ROLE_UI_TO_KEY = {
  'Unit / Prodi': 'unit_prodi',
  BKPU: 'bkpu',
  'WR II': 'wakil_rektor_2',
  Yayasan: 'yayasan',
  'Bendahara Kampus': 'bendahara_kampus',
  Rektor: 'rektor',
  Administrator: 'administrator',
};

const ROLE_KEY_TO_UI = {
  unit_prodi: 'Unit / Prodi',
  bkpu: 'BKPU',
  wakil_rektor_2: 'WR II',
  yayasan: 'Yayasan',
  bendahara_kampus: 'Bendahara Kampus',
  rektor: 'Rektor',
  administrator: 'Administrator',
};

export function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    api.get('/dashboard')
      .then((res) => { setData(res); setError(''); })
      .catch((err) => setError(err?.message || 'Gagal memuat ringkasan dashboard.'));
  };

  useEffect(() => { load(); }, []);

  const stats = data?.stats || { totalUsers: 0, activeUsers: 0, activePercent: 0, systemRoles: 6, logs24h: 0 };
  const dist = data?.roleDistribution || [];
  const activePct = stats.activePercent ?? (stats.totalUsers > 0 ? Math.round((stats.activeUsers / stats.totalUsers) * 100) : 0);

  return (
    <div className="upage">
      <PageHeader
        title="Dashboard Administrator"
        subtitle="Tata kelola sistem terpusat dan pemantauan kepatuhan E-Budgeting."
        accent
        badge={<span className="u-tag">Root Admin</span>}
      />
      {error && (
        <div className="card" style={{ borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{error}</span>
          <button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={load}>Muat Ulang</button>
        </div>
      )}
      <section className="admin-welcome card">
        <div><span className="admin-status-dot">AKTIF</span><h2>Infrastruktur & Akun Terpusat</h2><p>Ringkasan operasional sistem Universitas Adzkia Padang.</p></div>
        <div className="admin-server"><Server size={18} /><div><span>NODE</span><strong>SRV-CORE-ADZ.01</strong></div></div>
      </section>
      <section className="admin-stat-grid">
        <Stat icon={UsersRound} label="Total Akun Terdaftar" value={String(stats.totalUsers)} sub={stats.totalUsers ? 'Terhubung ke MySQL' : 'Belum ada data pengguna'} />
        <Stat icon={CheckCircle2} label="Akun Aktif" value={String(stats.activeUsers)} sub={`${activePct}% terverifikasi`} tone="green" />
        <Stat icon={ShieldCheck} label="Role Sistem" value={String(stats.systemRoles || 6)} sub="RBAC institusional" tone="navy" />
        <Stat icon={Activity} label="Aktivitas 24 Jam" value={String(stats.logs24h)} sub={stats.logs24h ? 'Log tercatat' : 'Belum ada kejadian'} tone="slate" />
      </section>
      <section className="card">
        <div>
          <h3 className="u-h2"><UsersRound size={18} /> Distribusi Akun</h3>
          {dist.length === 0 ? (
            <EmptyState title="Belum ada distribusi akun" text="Data distribusi akan muncul setelah pengguna ditambahkan." />
          ) : (
            <div className="u-scroll">
              <table className="u-table">
                <thead><tr><th>Role</th><th>Jumlah Akun</th></tr></thead>
                <tbody>{dist.map((r) => <tr key={r.role}><td><b>{ROLE_KEY_TO_UI[r.role] || r.role}</b></td><td>{r.count}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export function AdminUsers() {
  const toast = useToast();
  const [modal, setModal] = useState(false);
  const [roleModalUser, setRoleModalUser] = useState(null);
  const [editRoles, setEditRoles] = useState([]);
  const [statusTarget,setStatusTarget]=useState(null);
  const [statusBusy,setStatusBusy]=useState(false);
  const [userStatusFilter,setUserStatusFilter]=useState('');
  const [userRoleFilter,setUserRoleFilter]=useState('');
  const [users, setUsers] = useState([]);
  const [units, setUnits] = useState([]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState({ name: '', nidn: '', nip: '', email: '', username: '', password: '', roles: ['unit_prodi'], unit_id: '', twofa_enabled: true });

  const allRoleEntries = Object.entries(ROLE_KEY_TO_UI);

  const load = () => {
    api.get('/admin/users').then((res) => setUsers(res?.users || [])).catch(() => {});
    api.get('/master/units').then((res) => setUnits(res?.units || [])).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const toggleFormRole = (rKey) => {
    setForm((prev) => {
      const exists = prev.roles.includes(rKey);
      const next = exists ? prev.roles.filter((r) => r !== rKey) : [...prev.roles, rKey];
      return { ...prev, roles: next };
    });
  };

  const handleCreate = async () => {
    if (!form.name.trim() || !form.email.trim() || !form.username.trim() || !form.password || form.roles.length === 0) {
      toast.push('Nama, email, username, kata sandi, dan minimal satu role wajib diisi.', 'error');
      return;
    }
    if (form.password.length < 6) {
      toast.push('Kata sandi minimal 6 karakter.', 'error');
      return;
    }
    try {
      await api.post('/admin/users', {
        name: form.name.trim(),
        nidn: form.nidn.trim(),
        nip: form.nip.trim(),
        email: form.email.trim(),
        username: form.username.trim(),
        password: form.password,
        role: form.roles[0],
        roles: form.roles,
        unit_id: form.unit_id ? Number(form.unit_id) : null,
        twofa_enabled: form.twofa_enabled,
        status: 'aktif',
      });
      setModal(false);
      setForm({ name: '', nidn: '', nip: '', email: '', username: '', password: '', roles: ['unit_prodi'], unit_id: '', twofa_enabled: true });
      toast.push('Pengguna baru berhasil ditambahkan ke database.');
      load();
    } catch (err) {
      toast.push(err?.message || 'Gagal menambah pengguna.', 'error');
    }
  };

  const openRoleModal = (u) => {
    const currentRoles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role];
    setEditRoles(currentRoles);
    setRoleModalUser(u);
  };

  const toggleEditRole = (rKey) => {
    setEditRoles((prev) => (prev.includes(rKey) ? prev.filter((r) => r !== rKey) : [...prev, rKey]));
  };

  const saveUserRoles = async () => {
    if (!roleModalUser || editRoles.length === 0) {
      toast.push('Pilih minimal satu peran untuk pengguna ini.', 'error');
      return;
    }
    try {
      await api.put(`/admin/users/${roleModalUser.id}`, { roles: editRoles, role: editRoles[0] });
      toast.push(`Peran akses untuk ${roleModalUser.name} berhasil diperbarui.`);
      setRoleModalUser(null);
      load();
    } catch (err) {
      toast.push(err?.message || 'Gagal memperbarui peran pengguna.', 'error');
    }
  };

  const statusLabel = status => ({aktif:'Aktif',pending:'Menunggu Persetujuan',nonaktif:'Nonaktif'}[status]||status);
  const actionLabel = status => status==='pending'?'Setujui Akun':status==='aktif'?'Nonaktifkan':'Aktifkan';
  const roleLabel = (u,r) => r==='yayasan'&&u.yayasan_category?`Yayasan - ${u.yayasan_category}`:ROLE_KEY_TO_UI[r]||r;
  const toggleStatus = async () => {
    if (!statusTarget || statusBusy) return;
    const u=statusTarget;
    const nextStatus = u.status === 'aktif' ? 'nonaktif' : 'aktif';
    setStatusBusy(true);
    try {
      const res=await api.put(`/admin/users/${u.id}`, { status: nextStatus });
      setUsers(current=>current.map(row=>row.id===u.id?{...row,...res.user,status:nextStatus}:row));
      toast.push(u.status==='pending'?`Akun ${u.name} berhasil disetujui.`:`Akun ${u.name} berhasil ${nextStatus==='aktif'?'diaktifkan':'dinonaktifkan'}.`);
      setStatusTarget(null);
      load();
    } catch (err) {
      toast.push(err?.message || 'Gagal mengubah status.', 'error');
    } finally {setStatusBusy(false);}
  };

  const filtered = users.filter(u => (!q.trim() || `${u.name} ${u.nidn||''} ${u.nip||''} ${u.username} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase())) && (!userStatusFilter||u.status===userStatusFilter) && (!userRoleFilter||(u.roles||[u.role]).includes(userRoleFilter)));
  const activeCount = users.filter((u) => u.status === 'aktif').length;
  const inactiveCount = users.length - activeCount;
  const twofaCount = users.filter((u) => u.twofa_enabled).length;

  const exportUsersExcel = () => {
    downloadExcel('Daftar_Pengguna_EBudgeting.xlsx', [
      ['Nama', 'Username', 'Email', 'NIP/NIDN', 'Peran Akses', 'Unit', 'Status'],
      ...filtered.map((u) => [
        u.name,
        u.username,
        u.email,
        [u.nip, u.nidn].filter(Boolean).join(' / ') || '-',
        (u.roles || [u.role]).map((r) => roleLabel(u,r)).join(', '),
        u.unit_name || '-',
        statusLabel(u.status),
      ]),
    ], 'Pengguna');
    toast.push('Data pengguna diekspor ke Excel (.xlsx).');
  };

  const exportUsersPdf = () => {
    downloadPdf('Daftar_Pengguna_EBudgeting.pdf', [
      ['Nama', 'Username', 'Email', 'Peran Akses', 'Unit', 'Status'],
      ...filtered.map((u) => [
        u.name,
        u.username,
        u.email,
        (u.roles || [u.role]).map((r) => roleLabel(u,r)).join(', '),
        u.unit_name || '-',
        statusLabel(u.status),
      ]),
    ], { title: 'Daftar Pengguna Sistem E-Budgeting' });
    toast.push('Data pengguna diekspor ke PDF (.pdf).');
  };

  return (
    <div className="upage">
      <PageHeader title="Manajemen Pengguna" subtitle="Kelola identitas, role yang diizinkan untuk dipilih pengguna, status akun, dan otoritas sivitas akademika." accent
        actions={<>
          <button type="button" className="u-btn u-btn-outline" onClick={exportUsersExcel}><Download size={15} /> Excel</button>
          <button type="button" className="u-btn u-btn-outline" onClick={exportUsersPdf}><Download size={15} /> PDF</button>
          <button type="button" className="u-btn u-btn-primary" onClick={() => setModal(true)}><UserPlus size={15} /> Tambah Pengguna Baru</button>
        </>} />
      <section className="admin-stat-grid admin-stat-grid-4">
        <Stat icon={UsersRound} label="Terdaftar" value={users.length} sub="Semua pengguna" />
        <Stat icon={CheckCircle2} label="Aktif" value={String(activeCount)} sub="Akun terverifikasi" tone="green" />
        <Stat icon={LockKeyhole} label="Nonaktif / Pending" value={String(inactiveCount)} sub="Menunggu / nonaktif" tone="slate" />
        <Stat icon={ShieldCheck} label="Terkunci 2FA" value={String(twofaCount)} sub="Proteksi 2FA aktif" tone="navy" />
      </section>
      <section className="card">
        <div className="u-filters">
          <label className="u-iwrap grow"><Search size={16} className="ic" /><input className="u-input has-ic" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama lengkap, NIP, atau username..." /></label>
          <select className="u-select" value={userRoleFilter} onChange={e=>setUserRoleFilter(e.target.value)}><option value="">Semua Role</option>{allRoleEntries.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
          <select className="u-select" value={userStatusFilter} onChange={e=>setUserStatusFilter(e.target.value)}><option value="">Semua Status</option>{['pending','aktif','nonaktif'].map(status=><option key={status} value={status}>{statusLabel(status)}</option>)}</select>
        </div>
        {filtered.length === 0 ? <EmptyState title="Tidak ada pengguna yang cocok" text="Ubah filter atau tambah pengguna baru." /> :
          <div className="u-scroll"><table className="u-table" style={{minWidth:950}}><thead><tr><th>Nama</th><th>NIP / NIPY</th><th>Role Diizinkan</th><th>Unit</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{filtered.map((u) => {
            const uRoles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role];
            return (
              <tr key={u.id}>
                <td><b>{u.name}</b><div style={{ fontSize: '0.78rem', color: '#64748b' }}>{u.email} ({u.username})</div></td>
                <td>{[u.nip, u.nidn].filter(Boolean).join(' / ') || '-'}</td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {uRoles.map((r) => <span key={r} className="u-badge u-badge-sky">{roleLabel(u,r)}</span>)}
                  </div>
                </td>
                <td>{u.unit_name || '-'}</td>
                <td style={{minWidth:145}}><span style={{whiteSpace:'normal',wordBreak:'normal',overflowWrap:'normal'}} className={`u-badge ${u.status==='aktif'?'u-badge-green':u.status==='pending'?'u-badge-amber':'u-badge-red'}`}>{statusLabel(u.status)}</span></td>
                <td>
                  <div style={{ display: 'flex', flexWrap:'wrap', gap: 6, alignItems: 'center', minWidth:155 }}>
                    <button type="button" className="u-btn u-btn-sm u-btn-soft" onClick={() => openRoleModal(u)}><ShieldCheck size={14} /> Atur Role</button>
                    <button type="button" className={`u-btn u-btn-sm ${u.status==='aktif'?'u-btn-danger':'u-btn-primary'}`} disabled={statusBusy} onClick={()=>setStatusTarget(u)}>{u.status==='aktif'?<UserX size={14}/>:<UserCheck size={14}/>} {actionLabel(u.status)}</button>
                  </div>
                </td>
              </tr>
            );
          })}</tbody></table></div>}
      </section>
      <Modal open={Boolean(statusTarget)} title={statusTarget?actionLabel(statusTarget.status):'Konfirmasi akun'} onClose={()=>{if(!statusBusy)setStatusTarget(null);}} footer={<><button type="button" className="u-btn u-btn-outline" disabled={statusBusy} onClick={()=>setStatusTarget(null)}>Batal</button><button type="button" className={`u-btn ${statusTarget?.status==='aktif'?'u-btn-danger':'u-btn-primary'}`} disabled={statusBusy} onClick={toggleStatus}>{statusBusy?'Memproses...':statusTarget?actionLabel(statusTarget.status):'Konfirmasi'}</button></>}>
        {statusTarget&&<><p>{statusTarget.status==='aktif'?'Nonaktifkan akses akun ini?':statusTarget.status==='pending'?'Setujui pendaftaran dan aktifkan akses akun ini?':'Aktifkan kembali akses akun ini?'}</p><div className="u-note"><div><b>{statusTarget.name}</b><p>{statusTarget.email}</p><p>{(statusTarget.roles||[statusTarget.role]).map(r=>roleLabel(statusTarget,r)).join(', ')}</p><p>Status saat ini: {statusLabel(statusTarget.status)}</p></div></div></>}
      </Modal>
      <Modal open={modal} onClose={() => setModal(false)} title="Tambah Pengguna & Akun Baru" wide footer={<FormActions onCancel={() => setModal(false)} onSubmit={handleCreate} submitLabel="Simpan & Terbitkan Akun" />}>
        <div className="u-grid-2">
          <Field label="Nama Lengkap & Gelar" required><input className="u-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Contoh: Dr. Rahmat Hidayat, M.Kom." /></Field>
          <Field label="NIP (opsional)"><input className="u-input" value={form.nip} onChange={(e) => setForm({ ...form, nip: e.target.value })} placeholder="Contoh: 198705122014021003" /></Field>
          <Field label="NIDN / NIPY (opsional)"><input className="u-input" value={form.nidn} onChange={(e) => setForm({ ...form, nidn: e.target.value })} placeholder="Contoh: 1024088501" /></Field>
          <Field label="Email Resmi Kampus" required><input className="u-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="nama.pegawai@adzkia.ac.id" /></Field>
          <Field label="Username SSO" required><input className="u-input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="bkpu.nama" /></Field>
          <Field label="Kata Sandi" required><input className="u-input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Minimal 6 karakter" /></Field>
          <Field label="Satuan Kerja / Unit / Prodi"><select className="u-select" value={form.unit_id} onChange={(e) => setForm({ ...form, unit_id: e.target.value })}><option value="">Pilih satuan kerja</option>{units.map((un) => <option key={un.id} value={un.id}>{un.name}</option>)}</select></Field>
        </div>
        <div className="u-field" style={{ marginTop: '0.75rem' }}>
          <span className="u-label">Role yang Diizinkan untuk Pengguna Ini <b className="u-req">*</b></span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem', marginTop: '0.35rem' }}>
            {allRoleEntries.map(([rKey, rLabel]) => (
              <label key={rKey} className="admin-check" style={{ margin: 0 }}>
                <input type="checkbox" checked={form.roles.includes(rKey)} onChange={() => toggleFormRole(rKey)} /> {rLabel}
              </label>
            ))}
          </div>
          <small className="u-hint">Setelah login, pengguna hanya dapat memilih peran yang dicentang di sini.</small>
        </div>
        <label className="admin-check"><input type="checkbox" checked={form.twofa_enabled} onChange={(e) => setForm({ ...form, twofa_enabled: e.target.checked })} /> Wajibkan autentikasi dua faktor (2FA)</label>
        <label className="admin-check"><input type="checkbox" defaultChecked /> Kirim tembusan akun ke Biro Kepegawaian</label>
      </Modal>

      <Modal
        open={Boolean(roleModalUser)}
        onClose={() => setRoleModalUser(null)}
        title={`Atur Peran Akses: ${roleModalUser?.name || ''}`}
        footer={<FormActions onCancel={() => setRoleModalUser(null)} onSubmit={saveUserRoles} submitLabel="Simpan Peran Akses" />}
      >
        <p style={{ marginTop: 0, color: '#475569', fontSize: '0.9rem' }}>
          Centang satu atau lebih peran yang boleh dipilih oleh <b>{roleModalUser?.name}</b> ({roleModalUser?.email}) pada halaman pemilihan peran setelah login.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.6rem' }}>
          {allRoleEntries.map(([rKey, rLabel]) => (
            <label key={rKey} className="admin-check" style={{ margin: 0, padding: '0.55rem 0.75rem', border: '1px solid #e2e8f0', borderRadius: 8 }}>
              <input type="checkbox" checked={editRoles.includes(rKey)} onChange={() => toggleEditRole(rKey)} /> {rLabel}
            </label>
          ))}
        </div>
      </Modal>
    </div>
  );
}

export function AdminRoles() {
  const roles = [
    ['Unit / Prodi', 'Submitter', 'Menginput pengajuan dan bukti realisasi', 'unit_prodi'],
    ['BKPU', 'Verifikator', 'Menelaah administrasi dan kepatuhan SBM', 'bkpu'],
    ['Wakil Rektor II', 'Otorisator', 'Menyetujui usulan dan pencairan', 'wakil_rektor_2'],
    ['Yayasan', 'Otorisator Kas', 'Mengontrol pencairan dan likuiditas (Akademik, Non Akademik, Internal)', 'yayasan'],
    ['Bendahara Kampus', 'Rekap & ACC Pencairan', 'Merekap pencairan anggaran kampus dan memberikan ACC pencairan dana', 'bendahara_kampus'],
    ['Rektor', 'Executive View', 'Memantau laporan secara konsolidasi', 'rektor'],
    ['Administrator', 'System Access', 'Mengelola akun, referensi, dan audit log', 'administrator'],
  ];
  const modules = ['Usulan RKAT', 'Verifikasi Dokumen', 'Persetujuan SK', 'Permintaan Pencairan', 'LPJ & Pajak', 'Manajemen Akun'];
  const roleKeys = roles.map((r) => r[3]);
  const [matrix, setMatrix] = useState({});

  useEffect(() => {
    api.get('/admin/roles').then((res) => {
      const m = {};
      for (const p of res?.permissions || []) {
        m[`${p.module}::${p.role}`] = Boolean(p.can_view || p.can_create || p.can_edit || p.can_verify || p.can_approve);
      }
      setMatrix(m);
    }).catch(() => {});
  }, []);

  const toggleCell = (mod, rKey) => {
    const k = `${mod}::${rKey}`;
    setMatrix((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const saveMatrix = async () => {
    const permissions = [];
    for (const mod of modules) {
      for (const rKey of roleKeys) {
        const on = Boolean(matrix[`${mod}::${rKey}`]);
        permissions.push({
          role: rKey,
          module: mod,
          can_view: on ? 1 : 0,
          can_create: on ? 1 : 0,
          can_edit: on ? 1 : 0,
          can_delete: 0,
          can_verify: on ? 1 : 0,
          can_approve: on ? 1 : 0,
        });
      }
    }
    try {
      await api.put('/admin/roles', { permissions });
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="upage">
      <PageHeader title="Role dan Matriks Hak Akses" subtitle="Kelola klasifikasi role, wewenang, dan pemisahan kewenangan sistem." accent
        actions={<button className="u-btn u-btn-primary" onClick={saveMatrix}><Save size={15} /> Simpan Matriks</button>} />
      <section className="admin-role-grid">{roles.map(([name, type, desc]) => <article className="card admin-role-card" key={name}><div className="admin-role-icon"><ShieldCheck size={20} /></div><span className="u-badge u-badge-navy">{type}</span><h3>{name}</h3><p>{desc}</p></article>)}</section>
      <section className="card"><h3 className="u-h2">Matriks Granular Hak Akses</h3><div className="u-scroll"><table className="u-table"><thead><tr><th>Modul Sistem</th><th>Unit / Prodi</th><th>BKPU</th><th>WR II</th><th>Yayasan</th><th>Bendahara</th><th>Rektor</th><th>Admin</th></tr></thead><tbody>{modules.map((mod) => <tr key={mod}><td><b>{mod}</b></td>{roleKeys.map((rk) => <td key={rk}><input type="checkbox" checked={Boolean(matrix[`${mod}::${rk}`])} onChange={() => toggleCell(mod, rk)} /></td>)}</tr>)}</tbody></table></div></section>
    </div>
  );
}

const DEFAULT_MANDATORY_EXPENSES = [
  { name: 'Listrik', percentage: 10 },
  { name: 'Air', percentage: 5 },
  { name: 'Gaji & Tunjangan', percentage: 20 },
  { name: 'Internet & Operasional Wajib', percentage: 5 },
];

export function AdminPeriods() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [units, setUnits] = useState([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [saving, setSaving] = useState(false);

  const emptyForm = {
    code: '',
    academic_year: '',
    semester: 'Genap',
    status: 'aktif',
    start_date: '',
    end_date: '',
    submission_start_date: '',
    submission_end_date: '',
    disbursement_start_date: '',
    disbursement_end_date: '',
    rkat_deadline: '',
    lpj_deadline: '',
    total_pagu: '',
  };
  const [form, setForm] = useState(emptyForm);
  const [mandatoryItems, setMandatoryItems] = useState(DEFAULT_MANDATORY_EXPENSES);
  const [unitPercents, setUnitPercents] = useState({});

  const load = () => {
    api.get('/master/periods').then((res) => setPeriods(res?.periods || [])).catch(err => toast.push(err?.message || 'Gagal memuat periode anggaran.', 'error'));
    api.get('/master/units').then((res) => setUnits(res?.units || [])).catch(err => toast.push(err?.message || 'Gagal memuat daftar unit.', 'error'));
  };
  useEffect(() => { load(); }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setMandatoryItems(DEFAULT_MANDATORY_EXPENSES.map((m) => ({ ...m })));
    const initPercents = {};
    units.forEach((u) => { initPercents[u.id] = ''; });
    setUnitPercents(initPercents);
    setOpen(true);
  };

  const openEditModal = (p) => {
    setEditingId(p.id);
    setForm({
      code: p.code || '',
      academic_year: p.academic_year || '',
      semester: p.semester || 'Genap',
      status: String(p.status || 'aktif').toLowerCase(),
      start_date: p.start_date || '',
      end_date: p.end_date || '',
      submission_start_date: p.submission_start_date || p.start_date || '',
      submission_end_date: p.submission_end_date || p.rkat_deadline || '',
      disbursement_start_date: p.disbursement_start_date || p.start_date || '',
      disbursement_end_date: p.disbursement_end_date || p.lpj_deadline || '',
      rkat_deadline: p.rkat_deadline || '',
      lpj_deadline: p.lpj_deadline || '',
      total_pagu: p.total_pagu ? String(p.total_pagu) : '',
    });
    const mList = Array.isArray(p.mandatory_expenses) && p.mandatory_expenses.length > 0
      ? p.mandatory_expenses.map((m) => ({ name: m.name, percentage: m.percentage }))
      : DEFAULT_MANDATORY_EXPENSES.map((m) => ({ ...m }));
    setMandatoryItems(mList);

    const mapP = {};
    units.forEach((u) => { mapP[u.id] = ''; });
    for (const a of p.unit_allocations || []) {
      mapP[a.unit_id] = String(a.percentage ?? '');
    }
    setUnitPercents(mapP);
    setOpen(true);
  };

  const totalPaguNum = Math.max(0, Number(form.total_pagu || 0));
  const mandatoryTotalPct = Number(
    mandatoryItems.reduce((acc, m) => acc + Math.max(0, Number(m.percentage || 0)), 0).toFixed(2)
  );
  const mandatoryTotalAmt = mandatoryItems.reduce(
    (acc, m) => acc + Math.round((totalPaguNum * Math.max(0, Number(m.percentage || 0))) / 100),
    0
  );
  const distributableAmt = Math.max(0, totalPaguNum - mandatoryTotalAmt);

  const unitTotalPct = Number(
    units.reduce((acc, u) => acc + Math.max(0, Number(unitPercents[u.id] || 0)), 0).toFixed(2)
  );
  const unitTotalDistributedAmt = units.reduce(
    (acc, u) => acc + Math.round((distributableAmt * Math.max(0, Number(unitPercents[u.id] || 0))) / 100),
    0
  );
  const remainingUndistributedAmt = Math.max(0, distributableAmt - unitTotalDistributedAmt);

  const addMandatoryRow = () => {
    setMandatoryItems((prev) => [...prev, { name: '', percentage: 0 }]);
  };

  const updateMandatoryRow = (idx, field, val) => {
    setMandatoryItems((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
  };

  const removeMandatoryRow = (idx) => {
    setMandatoryItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const distributeEvenly = () => {
    if (!units.length) return;
    const base = Math.floor((100 / units.length) * 100) / 100;
    const next = {};
    let running = 0;
    units.forEach((u, idx) => {
      if (idx === units.length - 1) {
        next[u.id] = String(Number(Math.max(0, 100 - running).toFixed(2)));
      } else {
        next[u.id] = String(base);
        running += base;
      }
    });
    setUnitPercents(next);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!form.code.trim() || !form.academic_year.trim() || !form.start_date || !form.end_date) {
      toast.push('Kode periode, tahun akademik, tanggal mulai, dan tanggal selesai wajib diisi.', 'error');
      return;
    }
    if (totalPaguNum <= 0) {
      toast.push('Jumlah anggaran / total pagu wajib diisi lebih dari 0.', 'error');
      return;
    }
    if (!form.submission_start_date || !form.submission_end_date) {
      toast.push('Periode pengajuan (tanggal mulai & selesai) wajib diisi.', 'error');
      return;
    }
    if (mandatoryTotalPct > 100) {
      toast.push(`Total persentase belanja wajib (${mandatoryTotalPct}%) melebihi 100%.`, 'error');
      return;
    }
    if (unitTotalPct > 100) {
      toast.push(`Total persentase distribusi unit (${unitTotalPct}%) melebihi 100%.`, 'error');
      return;
    }

    const payload = {
      ...form,
      status: String(form.status || 'aktif').toLowerCase(),
      total_pagu: totalPaguNum,
      rkat_deadline: form.rkat_deadline || form.submission_end_date || form.end_date,
      lpj_deadline: form.end_date,
      mandatory_expenses: mandatoryItems
        .map((m) => ({ name: String(m.name || '').trim(), percentage: Number(m.percentage || 0) }))
        .filter((m) => m.name && m.percentage > 0),
      unit_allocations: units.map((u) => ({
        unit_id: u.id,
        percentage: Math.max(0, Number(unitPercents[u.id] || 0)),
      })),
    };

    setSaving(true);
    try {
      const res = editingId
        ? await api.put(`/master/periods/${editingId}`, payload)
        : await api.post('/master/periods', payload);
      toast.push(editingId ? 'Periode anggaran dan distribusi pagu unit berhasil diperbarui.' : 'Periode anggaran berhasil disimpan dan pagu tiap unit telah disinkronkan.');
      const warns = Array.isArray(res?.warnings) ? res.warnings : [];
      for (const w of warns) toast.push(String(w), 'error');
      setOpen(false);
      load();
    } catch (err) {
      toast.push(err?.message || 'Gagal menyimpan periode anggaran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filteredPeriods = periods.filter((p) => {
    const matchQ = !q || `${p.code} ${p.academic_year} ${p.label}`.toLowerCase().includes(q.toLowerCase());
    const matchSt = !statusFilter || String(p.status).toLowerCase() === statusFilter;
    return matchQ && matchSt;
  });

  const activePeriod = periods.find((p) => p.status === 'aktif');

  return (
    <div className="upage">
      <PageHeader
        title="Pengelolaan Periode Anggaran"
        subtitle="Atur siklus fiskal, total pagu, periode pengajuan & pencairan, potongan belanja wajib, serta distribusi persentase ke tiap unit."
        accent
        actions={<button className="u-btn u-btn-primary" onClick={openCreateModal}><Plus size={15} /> Tambah Periode Anggaran</button>}
      />
      <section className="admin-stat-grid admin-stat-grid-4">
        <Stat icon={CalendarRangeIcon} label="Periode Terdaftar" value={String(periods.length)} />
        <Stat icon={CircleDollarSign} label="Periode Aktif" value={activePeriod?.label || '-'} sub={activePeriod?.total_pagu ? formatRupiah(activePeriod.total_pagu) : 'Belum ada pagu'} />
        <Stat icon={Building2} label="Pagu Distribusi Unit" value={activePeriod?.distributable_amount ? formatRupiah(activePeriod.distributable_amount) : '-'} sub={activePeriod?.mandatory_total_percent ? `Setelah belanja wajib ${activePeriod.mandatory_total_percent}%` : 'Periode aktif'} tone="navy" />
        <Stat icon={Activity} label="Status" value={activePeriod ? 'Aktif' : 'Belum aktif'} sub={activePeriod?.submission_end_date ? `Pengajuan s/d ${activePeriod.submission_end_date}` : ''} tone="green" />
      </section>
      <section className="card">
        <div className="u-filters">
          <label className="u-iwrap grow"><Search size={16} className="ic" /><input className="u-input has-ic" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode atau tahun periode..." /></label>
          <select className="u-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="draf">Draf</option>
            <option value="terkunci">Terkunci</option>
            <option value="diarsipkan">Diarsipkan</option>
          </select>
        </div>
        {filteredPeriods.length === 0 ? <EmptyState title="Belum ada periode anggaran" text="Tambahkan periode anggaran untuk menentukan siklus fiskal dan distribusi pagu." /> :
          <div className="u-scroll">
            <table className="u-table">
              <thead>
                <tr>
                  <th>Kode & Tahun</th>
                  <th className="num">Total Pagu</th>
                  <th>Belanja Wajib</th>
                  <th>Pagu Unit</th>
                  <th>Periode Pengajuan</th>
                  <th>Periode Pencairan</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredPeriods.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <b>{p.code}</b>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{p.academic_year} • {p.semester}</div>
                    </td>
                    <td className="num"><b>{formatRupiah(p.total_pagu || 0)}</b></td>
                    <td>
                      <b>{p.mandatory_total_percent || 0}%</b>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{formatRupiah(p.mandatory_total_amount || 0)}</div>
                    </td>
                    <td>
                      <b>{formatRupiah(p.distributable_amount || 0)}</b>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{(p.unit_allocations || []).filter((a) => Number(a.percentage) > 0).length} unit teralokasi</div>
                    </td>
                    <td style={{ fontSize: '0.84rem' }}>{p.submission_start_date || p.start_date} s/d {p.submission_end_date || p.rkat_deadline}</td>
                    <td style={{ fontSize: '0.84rem' }}>Termin 1/Tunggal: mulai H-15 sampai H-1 sebelum tanggal mulai kegiatan (hari kalender); Termin 2: maksimal satu bulan setelah selesai atau akhir periode; substitusi: selama periode aktif</td>
                    <td><span className={`u-badge ${p.status === 'aktif' ? 'u-badge-green' : 'u-badge-sky'}`}>{p.status}</span></td>
                    <td>
                      <button type="button" className="u-btn u-btn-sm u-btn-soft" onClick={() => openEditModal(p)}>
                        <Pencil size={13} /> Kelola
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
      </section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingId ? 'Edit Periode Anggaran & Distribusi Pagu' : 'Tambah Periode Anggaran & Distribusi Pagu'}
        wide
        footer={
          <FormActions
            onCancel={() => setOpen(false)}
            onSubmit={handleSave}
            submitLabel={saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Periode & Distribusikan'}
          />
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <div>
            <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.95rem', color: '#0f172a', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.35rem' }}>
              1. Informasi Periode, Total Pagu, Jadwal Pengajuan & Pencairan
            </h4>
            <div className="u-grid-2">
              <Field label="Kode Periode" required>
                <input className="u-input" value={form.code} disabled={Boolean(editingId)} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="TA-2025-2-GENAP" />
              </Field>
              <Field label="Tahun Akademik" required>
                <input className="u-input" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} placeholder="2025/2026" />
              </Field>
              <Field label="Semester Fiskal" required>
                <select className="u-select" value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })}>
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </Field>
              <Field label="Status Periode" required hint="Status Aktif otomatis menerapkan pagu hasil distribusi ke seluruh unit.">
                <select className="u-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="aktif">Aktif</option>
                  <option value="draf">Draf</option>
                  <option value="terkunci">Terkunci</option>
                  <option value="diarsipkan">Diarsipkan</option>
                </select>
              </Field>
              <Field label="Tanggal Mulai Periode" required>
                <input className="u-input" type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </Field>
              <Field label="Tanggal Selesai Periode" required>
                <input className="u-input" type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
              </Field>
              <Field label="Jumlah Anggaran / Total Pagu (Rp)" required hint={totalPaguNum > 0 ? `Terbaca: ${formatRupiah(totalPaguNum)}` : 'Masukkan total anggaran periode dalam Rupiah'}>
                <RupiahInput
                  className="u-input"
                  min="0"
                  value={form.total_pagu}
                  onValueChange={(value) => setForm({ ...form, total_pagu: value })}
                  placeholder="Contoh: 5.000.000.000"
                />
              </Field>
              <Field label="Batas Akhir LPJ">
                <input className="u-input" type="date" value={form.end_date} readOnly /><small>Otomatis mengikuti tanggal akhir periode.</small>
              </Field>
              <Field label="Mulai Periode Pengajuan" required>
                <input className="u-input" type="date" value={form.submission_start_date} onChange={(e) => setForm({ ...form, submission_start_date: e.target.value })} />
              </Field>
              <Field label="Selesai Periode Pengajuan" required>
                <input className="u-input" type="date" value={form.submission_end_date} onChange={(e) => setForm({ ...form, submission_end_date: e.target.value, rkat_deadline: form.rkat_deadline || e.target.value })} />
              </Field>
              <Field label="Jadwal Pencairan (Otomatis)"><p className="u-hint">Termin 1/Tunggal: mulai H-15 sampai H-1 sebelum tanggal mulai kegiatan (hari kalender) yang disetujui. Termin 2: maksimal satu bulan kalender setelah tanggal selesai kegiatan atau akhir periode, mana yang lebih dahulu. Substitusi: selama periode aktif. Tidak perlu diatur manual.</p></Field>
            </div>
          </div>

          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', gap: '0.5rem' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.95rem', color: '#0f172a' }}>2. Pemotongan Belanja Wajib (% dari Total Pagu)</h4>
                <small style={{ color: '#64748b' }}>Anggaran dipotong terlebih dahulu untuk kebutuhan wajib (listrik, air, gaji, dll) sebelum dibagikan ke unit.</small>
              </div>
              <button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={addMandatoryRow}>
                <Plus size={14} /> Tambah Pos
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {mandatoryItems.map((item, idx) => {
                const itemAmt = Math.round((totalPaguNum * Math.max(0, Number(item.percentage || 0))) / 100);
                return (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 150px 36px', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      className="u-input"
                      value={item.name}
                      onChange={(e) => updateMandatoryRow(idx, 'name', e.target.value)}
                      placeholder="Nama belanja wajib (mis. Listrik)"
                    />
                    <div style={{ position: 'relative' }}>
                      <input
                        className="u-input"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={item.percentage}
                        onChange={(e) => updateMandatoryRow(idx, 'percentage', e.target.value)}
                        style={{ paddingRight: '1.7rem' }}
                      />
                      <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#64748b', fontSize: '0.85rem' }}>%</span>
                    </div>
                    <div style={{ textAlign: 'right', fontWeight: 600, fontSize: '0.86rem', color: '#334155' }}>
                      {formatRupiah(itemAmt)}
                    </div>
                    <button type="button" className="u-iconbtn" title="Hapus pos" onClick={() => removeMandatoryRow(idx)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px dashed #cbd5e1', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem', fontSize: '0.85rem' }}>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Total Pagu Awal</span>
                <strong>{formatRupiah(totalPaguNum)}</strong>
              </div>
              <div>
                <span style={{ color: mandatoryTotalPct > 100 ? '#b4121f' : '#64748b', display: 'block' }}>
                  Potongan Belanja Wajib ({mandatoryTotalPct}%)
                </span>
                <strong style={{ color: mandatoryTotalPct > 100 ? '#b4121f' : '#b45309' }}>- {formatRupiah(mandatoryTotalAmt)}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Sisa untuk Distribusi Unit ({Number(Math.max(0, 100 - mandatoryTotalPct).toFixed(2))}%)</span>
                <strong style={{ color: '#15803d' }}>{formatRupiah(distributableAmt)}</strong>
              </div>
            </div>
          </div>

          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', gap: '0.5rem' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.95rem', color: '#0f172a' }}>3. Distribusi Anggaran ke Unit / Prodi (% dari Sisa Anggaran Unit)</h4>
                <small style={{ color: '#64748b' }}>Tentukan persentase tiap unit dari sisa pagu ({formatRupiah(distributableAmt)}). Nilai ini akan otomatis tampil di masing-masing unit.</small>
              </div>
              <button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={distributeEvenly}>
                Bagi Rata ({units.length} Unit)
              </button>
            </div>

            <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.45rem', paddingRight: 4 }}>
              {units.map((u) => {
                const pct = Math.max(0, Number(unitPercents[u.id] || 0));
                const uAmt = Math.round((distributableAmt * pct) / 100);
                return (
                  <div key={u.id} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 160px', gap: '0.5rem', alignItems: 'center', background: '#fff', padding: '0.45rem 0.65rem', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem', color: '#0f172a' }}>{u.name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{u.code} • {u.type}</div>
                    </div>
                    <div style={{ position: 'relative' }}>
                      <input
                        className="u-input"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={unitPercents[u.id] ?? ''}
                        onChange={(e) => setUnitPercents((prev) => ({ ...prev, [u.id]: e.target.value }))}
                        placeholder="0"
                        style={{ paddingRight: '1.7rem' }}
                      />
                      <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#64748b', fontSize: '0.85rem' }}>%</span>
                    </div>
                    <div style={{ textAlign: 'right', fontWeight: 700, fontSize: '0.86rem', color: '#1e3a8a' }}>
                      {formatRupiah(uAmt)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px dashed #cbd5e1', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem', fontSize: '0.85rem' }}>
              <div>
                <span style={{ color: unitTotalPct > 100 ? '#b4121f' : '#64748b', display: 'block' }}>Total Persentase Unit</span>
                <strong style={{ color: unitTotalPct > 100 ? '#b4121f' : unitTotalPct === 100 ? '#15803d' : '#0f172a' }}>
                  {unitTotalPct}% / 100%
                </strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Total Terdistribusi ke Unit</span>
                <strong style={{ color: '#1e3a8a' }}>{formatRupiah(unitTotalDistributedAmt)}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block' }}>Sisa Belum Terdistribusi</span>
                <strong>{formatRupiah(remainingUndistributedAmt)}</strong>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function CalendarRangeIcon(props) { return <Clock3 {...props} />; }

export function AdminCategories() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState({ code: '', name: '', pillar: 'Pilar Pendidikan', status: 'aktif', plafon: '' });

  const load = () => {
    api.get('/master/categories').then((res) => setCats(res?.categories || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const openEdit = (c) => {
    setEditId(c.id);
    setForm({ code: c.code, name: c.name, pillar: c.pillar || 'Pilar Pendidikan', status: c.status || 'aktif', plafon: c.plafon ?? '' });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.code || !form.name) return;
    try {
      const payload = { ...form, plafon: Number(form.plafon || 0) };
      if (editId) {
        await api.put(`/master/categories/${editId}`, payload);
        toast.push('Kategori diperbarui.');
      } else {
        await api.post('/master/categories', payload);
        toast.push('Kategori ditambahkan.');
      }
      setOpen(false); setEditId(null); load();
    } catch (err) {
      toast.push(err?.message || 'Gagal menyimpan kategori.', 'error');
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Hapus kategori "${c.name}"?`)) return;
    try {
      await api.del(`/master/categories/${c.id}`);
      toast.push('Kategori dihapus.');
      load();
    } catch (err) {
      toast.push(err?.message || 'Gagal menghapus kategori.', 'error');
    }
  };

  const sumPillar = (p) => cats.filter((c) => c.pillar === p);

  return (
    <div className="upage"><PageHeader title="Kategori Anggaran & Akun Belanja" subtitle="Kelola master data klasifikasi belanja dan kode akun." accent actions={<><button className="u-btn u-btn-outline"><Download size={15} /> Unduh Struktur</button><button className="u-btn u-btn-primary" onClick={() => setOpen(true)}><Plus size={15} /> Tambah Sub-Akun</button></>} />
      <section className="admin-pillar-grid">
        {['Pilar Pendidikan', 'Sekretariat / BSDM', 'Sosial & Kemaslahatan'].map((p) => {
          const list = sumPillar(p);
          return <article className="card" key={p}><span>{p}</span><strong><RevealAmount value={list.reduce((a, x) => a + Number(x.plafon || 0), 0)} /></strong><small>{list.length} sub-akun belanja</small></article>;
        })}
      </section>
      <section className="card">
        <div className="u-filters"><label className="u-iwrap grow"><Search size={16} className="ic" /><input className="u-input has-ic" placeholder="Cari kode akun atau uraian belanja..." /></label><select className="u-select"><option>Semua Pilar</option></select></div>
        {cats.length === 0 ? <EmptyState title="Belum ada kategori anggaran" text="Tambahkan sub-akun belanja untuk membentuk struktur kategori." /> :
          <div className="u-scroll"><table className="u-table"><thead><tr><th>Kode Akun</th><th>Nama Kategori</th><th>Pilar</th><th>Kategori Belanja</th><th className="num">Plafon</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{cats.map((c) => <tr key={c.id}><td><b>{c.code}</b></td><td>{c.name}</td><td>{c.pillar}</td><td>{c.spend_category}</td><td className="num">{formatRupiah(c.plafon)}</td><td><span className="u-badge u-badge-green">{c.status}</span></td><td><div style={{ display: 'flex', gap: '0.35rem' }}><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => openEdit(c)}>Ubah</button><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => handleDelete(c)}>Hapus</button></div></td></tr>)}</tbody></table></div>}
      </section>
      <Modal open={open} onClose={() => { setOpen(false); setEditId(null); }} title={editId ? 'Ubah Sub-Akun Belanja' : 'Tambah Sub-Akun Belanja'} wide footer={<FormActions onCancel={() => { setOpen(false); setEditId(null); }} onSubmit={handleSave} />}>
        <div className="u-grid-2"><Field label="Kode Akun / MAK" required><input className="u-input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="5.1.xx.xx" /></Field><Field label="Nama Kategori" required><select className="u-select" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}><option value="">Pilih kategori</option><option>Akademik</option><option>Non Akademik</option><option>Internal</option></select></Field><Field label="Pilar Yayasan" required><select className="u-select" value={form.pillar} onChange={(e) => setForm({ ...form, pillar: e.target.value })}><option>Pilar Pendidikan</option><option>Sekretariat / BSDM</option><option>Sosial & Kemaslahatan</option></select></Field><Field label="Status" required><select className="u-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></Field><div className="u-grid-2"><Field label="Plafon" required><RupiahInput className="u-input" value={form.plafon} onValueChange={(value) => setForm({ ...form, plafon: value })} placeholder="0" /></Field></div></div>
      </Modal>
    </div>
  );
}

export function AdminUnits() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [units, setUnits] = useState([]);
  const [form, setForm] = useState({ name: '', code: '', parent_faculty: 'Fakultas Tarbiyah & Keguruan', type: 'Program Studi', head_name: '', bsi_account: '', pagu_allocated: 300000000, status: 'aktif' });

  const load = () => {
    api.get('/master/units').then((res) => setUnits(res?.units || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const openEdit = (u) => {
    setEditId(u.id);
    setForm({ name: u.name, code: u.code, parent_faculty: u.parent_faculty || '', type: u.type || 'Program Studi', head_name: u.head_name || '', bsi_account: u.bsi_account || '', pagu_allocated: u.pagu_allocated ?? 0, status: u.status || 'aktif' });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.code) return;
    try {
      if (editId) {
        await api.put(`/master/units/${editId}`, form);
        toast.push('Satuan kerja diperbarui.');
      } else {
        await api.post('/master/units', form);
        toast.push('Satuan kerja ditambahkan.');
      }
      setOpen(false); setEditId(null); load();
    } catch (err) {
      toast.push(err?.message || 'Gagal menyimpan satuan kerja.', 'error');
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Hapus satuan kerja "${u.name}"?`)) return;
    try {
      await api.del(`/master/units/${u.id}`);
      toast.push('Satuan kerja dihapus.');
      load();
    } catch (err) {
      toast.push(err?.message || 'Gagal menghapus satuan kerja.', 'error');
    }
  };

  const totalPagu = units.reduce((a, u) => a + Number(u.pagu_allocated || 0), 0);

  return <div className="upage"><PageHeader title="Master Data Unit Kerja & Program Studi" subtitle="Kelola satuan kerja, pejabat penanggung jawab, dan rekening operasional." accent actions={<><button className="u-btn u-btn-outline"><Download size={15} /> Ekspor</button><button className="u-btn u-btn-primary" onClick={() => setOpen(true)}><Plus size={15} /> Tambah Satuan Kerja</button></>} />
    <section className="admin-stat-grid admin-stat-grid-4"><Stat icon={Building2} label="Total Satuan Kerja" value={String(units.length)} /><Stat icon={CheckCircle2} label="Unit Aktif" value={String(units.filter((u) => u.status === 'aktif').length)} tone="green" /><Stat icon={CircleDollarSign} label="Alokasi Plafon" value={<RevealAmount value={totalPagu} />} tone="navy" /><Stat icon={UsersRound} label="Program Studi" value={String(units.filter((u) => u.type === 'Program Studi').length)} tone="slate" /></section>
    <section className="card">
      <div className="u-filters"><label className="u-iwrap grow"><Search size={16} className="ic" /><input className="u-input has-ic" placeholder="Cari kode unit, prodi, atau pejabat..." /></label><select className="u-select"><option>Semua Induk</option></select><select className="u-select"><option>Semua Status</option></select></div>
      {units.length === 0 ? <EmptyState title="Belum ada satuan kerja" text="Tambahkan unit kerja atau program studi pertama." /> :
        <div className="u-scroll"><table className="u-table"><thead><tr><th>Kode</th><th>Nama Satuan Kerja</th><th>Induk / Fakultas</th><th>Jenis</th><th>Penanggung Jawab</th><th>Rekening BSI</th><th className="num">Pagu</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{units.map((u) => <tr key={u.id}><td><b>{u.code}</b></td><td>{u.name}</td><td>{u.parent_faculty}</td><td>{u.type}</td><td>{u.head_name}</td><td>{u.bsi_account}</td><td className="num">{formatRupiah(u.pagu_allocated)}</td><td><span className={`u-badge ${u.status === 'aktif' ? 'u-badge-green' : 'u-badge-slate'}`}>{u.status}</span></td><td><div style={{ display: 'flex', gap: '0.35rem' }}><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => openEdit(u)}>Ubah</button><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => handleDelete(u)}>Hapus</button></div></td></tr>)}</tbody></table></div>}
    </section>
    <Modal open={open} onClose={() => { setOpen(false); setEditId(null); }} title={editId ? 'Ubah Satuan Kerja' : 'Tambah Satuan Kerja Baru'} wide footer={<FormActions onCancel={() => { setOpen(false); setEditId(null); }} onSubmit={handleSave} />}>
      <div className="u-grid-2"><Field label="Nama Satuan Kerja" required><input className="u-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field><Field label="Kode Unit" required><input className="u-input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="prodi-baru" /></Field><Field label="Induk / Fakultas" required><input className="u-input" value={form.parent_faculty} onChange={(e) => setForm({ ...form, parent_faculty: e.target.value })} /></Field><Field label="Jenis" required><select className="u-select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option>Program Studi</option><option>Fakultas</option><option>Biro</option><option>Lembaga</option></select></Field><Field label="Pejabat Penanggung Jawab" required><input className="u-input" value={form.head_name} onChange={(e) => setForm({ ...form, head_name: e.target.value })} /></Field><Field label="Nomor Rekening BSI" required><input className="u-input" value={form.bsi_account} onChange={(e) => setForm({ ...form, bsi_account: e.target.value })} /></Field></div>
    </Modal>
  </div>;
}

export function AdminConfig() {
  const [tab, setTab] = useState('Umum & Institusi');
  const tabs = ['Umum & Institusi', 'Keamanan & Password', 'Integrasi Gateway', 'Notifikasi & Scheduler'];
  const [configs, setConfigs] = useState([]);

  useEffect(() => {
    api.get('/admin/configs').then((res) => setConfigs(res?.configs || [])).catch(() => {});
  }, []);

  const updateVal = (key, val) => {
    setConfigs((prev) => prev.map((c) => (c.key === key ? { ...c, value: val } : c)));
  };

  const saveCfg = async () => {
    try {
      await api.put('/admin/configs', { configs });
    } catch {
      /* ignore */
    }
  };

  const currentTabConfigs = configs.filter((c) => c.tab === tab);

  return <div className="upage"><PageHeader title="Konfigurasi Sistem & Parameter Teknis" subtitle="Kelola parameter identitas, keamanan, integrasi, dan penjadwalan ERP." accent badge={<span className="u-tag">Tier-1 Root</span>} actions={<><button className="u-btn u-btn-outline">Kembalikan Default</button><button className="u-btn u-btn-primary" onClick={saveCfg}><Save size={15} /> Simpan Konfigurasi</button></>} />
    <section className="admin-config-status card"><span><b>Versi ERP</b> v2.4.0-ERP</span><span><b>Status Dokumen</b> Security Hardened</span><span><b>Database</b> MySQL (3NF)</span></section>
    <div className="u-tabs">{tabs.map((x) => <button key={x} className={`u-tab ${tab === x ? 'on' : ''}`} onClick={() => setTab(x)}>{x}</button>)}</div>
    <section className="card"><h3 className="u-h2"><Settings size={18} /> {tab}</h3>{currentTabConfigs.length > 0 ? <div className="u-grid-2">{currentTabConfigs.map((c) => <Field key={c.key} label={c.label}>{c.key === 'require_2fa_high_value' ? <RupiahInput className="u-input" min="0" value={c.value} onValueChange={(value) => updateVal(c.key, value)} /> : <input className="u-input" value={c.value} onChange={(e) => updateVal(c.key, e.target.value)} />}</Field>)}</div> : <EmptyState title={`Konfigurasi ${tab}`} text="Parameter ini siap dihubungkan dengan konfigurasi backend." />}</section>
  </div>;
}

export function AdminAudit(){return <LiveAudit/>;}

export function AdminNotifications() {
  const toast = useToast();
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchNotifications();
      setNotifs(list);
      setError('');
    } catch (err) {
      setError(err?.message || 'Gagal memuat notifikasi dari server.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const markAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await markAllNotificationsReadRequest();
      setNotifs((prev) => prev.map((n) => ({ ...n, is_read: 1, unread: false })));
      toast.push('Semua notifikasi ditandai telah dibaca.');
    } catch (err) {
      toast.push(err?.message || 'Gagal menandai semua notifikasi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleRead = async (n) => {
    const nextRead = Boolean(n.unread);
    try {
      await markNotificationReadRequest(n.id, nextRead);
      setNotifs((prev) => prev.map((x) => (x.id === n.id ? { ...x, unread: !nextRead, is_read: nextRead ? 1 : 0 } : x)));
    } catch (err) {
      toast.push(err?.message || 'Gagal memperbarui status notifikasi.', 'error');
    }
  };

  const removeNotif = async (id) => {
    try {
      await deleteNotificationRequest(id);
      setNotifs((prev) => prev.filter((x) => x.id !== id));
      toast.push('Notifikasi dihapus.');
    } catch (err) {
      toast.push(err?.message || 'Gagal menghapus notifikasi.', 'error');
    }
  };

  return <div className="upage"><PageHeader title="Notifikasi" subtitle="Informasi aktivitas keamanan dan kebutuhan pemeriksaan sistem." accent actions={<button type="button" className="u-btn u-btn-outline" disabled={busy || notifs.length === 0} onClick={markAll}><CheckCircle2 size={15} /> Tandai Semua Dibaca</button>} />
    {error && <div className="card" style={{ borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span>{error}</span><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={load}>Muat Ulang</button></div>}
    <section className="card">
      {loading && notifs.length === 0 ? <EmptyState title="Memuat notifikasi..." text="Mengambil daftar notifikasi terbaru dari server." /> :
        notifs.length === 0 ? <EmptyState title="Tidak ada notifikasi" text="Notifikasi baru akan muncul pada area ini." /> :
        <div className="u-scroll"><table className="u-table"><thead><tr><th>Waktu</th><th>Tag</th><th>Judul</th><th>Pesan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{notifs.map((n) => <tr key={n.id}><td>{n.created_at}</td><td><span className="u-badge u-badge-navy">{n.tag}</span></td><td><b>{n.title}</b></td><td>{n.body}</td><td><span className={`u-badge ${n.unread ? 'u-badge-maroon' : 'u-badge-sky'}`}>{n.unread ? 'Baru' : 'Dibaca'}</span></td><td><div style={{ display: 'flex', gap: '0.4rem' }}><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => toggleRead(n)}>{n.unread ? 'Tandai Dibaca' : 'Belum Dibaca'}</button><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => removeNotif(n.id)}>Hapus</button></div></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}

export function AdminProfile() {
  const toast = useToast();
  const [me, setMe] = useState(null);
  const [profileErr, setProfileErr] = useState('');
  const [sessions, setSessions] = useState([]);
  const [sessionsErr, setSessionsErr] = useState('');
  const [revokingId, setRevokingId] = useState(null);

  useEffect(() => {
    getMeRequest()
      .then((res) => { setMe(res?.user || null); setProfileErr(''); })
      .catch((err) => setProfileErr(err?.message || 'Gagal memuat profil administrator.'));
    fetchSessionsRequest()
      .then((list) => { setSessions(list); setSessionsErr(''); })
      .catch((err) => setSessionsErr(err?.message || 'Gagal memuat daftar sesi perangkat.'));
  }, []);

  const revokeSession = async (s) => {
    if (revokingId) return;
    setRevokingId(s.id);
    try {
      await revokeSessionRequest(s.id);
      setSessions((prev) => prev.filter((x) => x.id !== s.id));
      toast.push(`Perangkat "${s.device}" dikeluarkan.`);
    } catch (err) {
      toast.push(err?.message || 'Gagal mengeluarkan perangkat.', 'error');
    } finally {
      setRevokingId(null);
    }
  };

  return <div className="upage"><PageHeader title="Profil Saya" subtitle="Identitas, kredensial keamanan, dan pengaturan sesi administrator." accent />
    {profileErr && <div className="card" style={{ borderLeft: '4px solid #b4121f', color: '#991b1b' }}>{profileErr}</div>}
    <section className="card admin-profile-head"><div className="admin-profile-avatar">A</div><div><h2>{me?.name || 'Administrator Sistem'}</h2><p>{me?.rank || 'Super Admin Tier 1'} • {me?.email || 'admin@adzkia.ac.id'}</p><span className="u-badge u-badge-green">2FA Aktif</span></div></section>
    <section className="admin-profile-grid">
      <div className="card"><h3 className="u-h2"><KeyRound size={18} /> Kredensial & Keamanan</h3>{me ? <div className="u-grid-2"><Field label="Username"><input className="u-input" readOnly value={me.username || ''} /></Field><Field label="Email"><input className="u-input" readOnly value={me.email || ''} /></Field><Field label="NIP"><input className="u-input" readOnly value={me.nip || ''} /></Field><Field label="NIDN / NIP"><input className="u-input" readOnly value={me.nidn || ''} /></Field><Field label="Telepon"><input className="u-input" readOnly value={me.phone || ''} /></Field></div> : <EmptyState title="Belum ada preferensi profil" text="Data profil dan perangkat 2FA dapat ditampilkan setelah akun dilengkapi." />}</div>
      <div className="card"><h3 className="u-h2"><Laptop size={18} /> Sesi Perangkat Aktif</h3>{sessionsErr && <p className="u-err">{sessionsErr}</p>}{sessions.length === 0 ? <EmptyState title="Belum ada sesi" text="Perangkat yang telah masuk akan muncul di sini." /> : <div className="u-scroll"><table className="u-table"><thead><tr><th>Perangkat</th><th>IP</th><th>Terakhir Aktif</th><th>Aksi</th></tr></thead><tbody>{sessions.map((s) => <tr key={s.id}><td><b>{s.device}</b> {Boolean(s.current) && <span className="u-badge u-badge-green">Sesi Ini</span>}</td><td>{s.ip_address}</td><td>{s.last_active_at}</td><td>{!s.current && <button type="button" className="u-btn u-btn-sm u-btn-outline" disabled={revokingId === s.id} onClick={() => revokeSession(s)}>{revokingId === s.id ? 'Mengeluarkan...' : 'Keluarkan'}</button>}</td></tr>)}</tbody></table></div>}</div>
    </section>
  </div>;
}

export function AdminSbm() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({ component: '', unit: '', max_rate: '', spend_category: 'Lain-lain', year: '2024' });

  const load = () => api.get('/master/sbm').then((res) => setRows(res?.tariffs || [])).catch(() => {});
  useEffect(() => { load(); }, []);

  const openEdit = (t) => { setEditId(t.id); setForm({ component: t.component, unit: t.unit, max_rate: t.max_rate, spend_category: t.spend_category || 'Lain-lain', year: t.year || '2024' }); setOpen(true); };
  const handleSave = async () => {
    if (!form.component || !form.unit || !(Number(form.max_rate) > 0)) { toast.push('Lengkapi komponen, satuan, dan batas tarif (> 0).', 'error'); return; }
    try {
      if (editId) await api.put(`/master/sbm/${editId}`, form);
      else await api.post('/master/sbm', form);
      setOpen(false); setEditId(null); load(); toast.push(editId ? 'Tarif SBB diperbarui.' : 'Tarif SBB ditambahkan.');
    } catch (err) { toast.push(err?.message || 'Gagal menyimpan tarif SBB.', 'error'); }
  };
  const handleDelete = async (t) => {
    if (!window.confirm(`Hapus tarif SBB "${t.component}"?`)) return;
    try { await api.del(`/master/sbm/${t.id}`); toast.push('Tarif SBB dihapus.'); load(); }
    catch (err) { toast.push(err?.message || 'Gagal menghapus tarif SBB.', 'error'); }
  };

  return <div className="upage"><PageHeader title="Master Tarif Satuan Biaya (SBB)" subtitle="Kelola komponen belanja, satuan, dan batas tarif standar." accent actions={<button className="u-btn u-btn-primary" onClick={() => { setEditId(null); setForm({ component: '', unit: '', max_rate: '', spend_category: 'Lain-lain', year: '2024' }); setOpen(true); }}><Plus size={15} /> Tambah Tarif</button>} />
    <section className="card">
      {rows.length === 0 ? <EmptyState title="Belum ada tarif SBB" text="Tambahkan komponen belanja standar beserta batas tarifnya." /> :
        <div className="u-scroll"><table className="u-table"><thead><tr><th>Komponen</th><th>Satuan</th><th className="num">Batas Tarif</th><th>Kategori Belanja</th><th>Tahun</th><th>Aksi</th></tr></thead><tbody>{rows.map((t) => <tr key={t.id}><td><b>{t.component}</b></td><td>{t.unit}</td><td className="num">{formatRupiah(t.max_rate)}</td><td>{t.spend_category}</td><td>{t.year}</td><td><div style={{ display: 'flex', gap: '0.35rem' }}><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => openEdit(t)}>Ubah</button><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => handleDelete(t)}>Hapus</button></div></td></tr>)}</tbody></table></div>}
    </section>
    <Modal open={open} onClose={() => { setOpen(false); setEditId(null); }} title={editId ? 'Ubah Tarif SBB' : 'Tambah Tarif SBB'} footer={<FormActions onCancel={() => { setOpen(false); setEditId(null); }} onSubmit={handleSave} />}>
      <div className="u-grid-2"><Field label="Komponen Belanja" required><input className="u-input" value={form.component} onChange={(e) => setForm({ ...form, component: e.target.value })} placeholder="Honorarium narasumber" /></Field><Field label="Satuan" required><input className="u-input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="per jam" /></Field><Field label="Batas Tarif (Rp)" required><input className="u-input" type="number" min="0" value={form.max_rate} onChange={(e) => setForm({ ...form, max_rate: e.target.value })} /></Field><Field label="Kategori Belanja"><input className="u-input" value={form.spend_category} onChange={(e) => setForm({ ...form, spend_category: e.target.value })} /></Field><Field label="Tahun"><input className="u-input" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} /></Field></div>
    </Modal>
  </div>;
}

const STRATEGIC_LEVELS = [
  { key: 'goals', label: 'Tujuan', parent: null },
  { key: 'strategies', label: 'Strategi', parent: 'goals' },
  { key: 'programs', label: 'Program', parent: 'strategies' },
  { key: 'targets', label: 'Sasaran', parent: 'programs' },
  { key: 'indicators', label: 'Indikator', parent: 'targets' },
];

export function AdminStrategic() {
  const toast = useToast();
  const [data, setData] = useState({ goals: [], strategies: [], programs: [], targets: [], indicators: [] });
  const [modal, setModal] = useState(null); // {level, edit}
  const [strategicSearch,setStrategicSearch]=useState('');
  const [form, setForm] = useState({ code: '', name: '', parent_id: '', description: '', unit: '', target_value: '', status: 'aktif' });

  const load = () => api.get('/master/strategic').then(setData).catch(() => {});
  useEffect(() => { load(); }, []);

  const parentOptions = (level) => {
    const p = STRATEGIC_LEVELS.find((l) => l.key === level)?.parent;
    if (!p) return [];
    return (data[p] || []).map((x) => ({ id: x.id, label: `${x.code} — ${x.name}` }));
  };

  const openAdd = (level) => { setModal({ level }); setForm({ code: '', name: '', parent_id: '', description: '', unit: '', target_value: '', status: 'aktif' }); };
  const openEdit = (level, item) => {
    setModal({ level, edit: item });
    const parentKey = STRATEGIC_LEVELS.find((l) => l.key === level)?.parent;
    const parentId = parentKey ? item[parentKey === 'goals' ? 'goal_id' : parentKey === 'strategies' ? 'strategy_id' : parentKey === 'programs' ? 'program_id' : 'target_id'] : '';
    setForm({ code: item.code, name: item.name, parent_id: parentId ? String(parentId) : '', description: item.description || '', unit: item.unit || '', target_value: item.target_value ?? '', status: item.status || 'aktif' });
  };

  const handleSave = async () => {
    if (!form.code.trim() || !form.name.trim()) { toast.push('Kode dan nama wajib diisi.', 'error'); return; }
    const lv = STRATEGIC_LEVELS.find((l) => l.key === modal.level);
    const parentKey = lv.parent ? lv.parent.replace(/s$/, '_id') : null;
    const payload = { code: form.code.trim(), name: form.name.trim(), description: form.description, status: form.status };
    if (lv.key === 'indicators') { payload.unit = form.unit; payload.target_value = form.target_value === '' ? null : Number(form.target_value); }
    if (parentKey) {
      if (!form.parent_id) { toast.push(`Pilih ${STRATEGIC_LEVELS.find((l) => l.key === lv.parent).label} induk.`, 'error'); return; }
      payload[parentKey] = Number(form.parent_id);
    }
    try {
      if (modal.edit) await api.put(`/master/strategic/${modal.level}/${modal.edit.id}`, payload);
      else await api.post(`/master/strategic/${modal.level}`, payload);
      setModal(null); load(); toast.push(`${lv.label} disimpan.`);
    } catch (err) { toast.push(err?.message || `Gagal menyimpan ${lv.label}.`, 'error'); }
  };

  const handleDelete = async (level, item) => {
    if (!window.confirm(`Hapus ${STRATEGIC_LEVELS.find((l) => l.key === level).label} "${item.name}"?`)) return;
    try { await api.del(`/master/strategic/${level}/${item.id}`); toast.push('Data dihapus.'); load(); }
    catch (err) { toast.push(err?.message || 'Gagal menghapus.', 'error'); }
  };

  const activeModal = modal ? STRATEGIC_LEVELS.find((l) => l.key === modal.level) : null;

  return <div className="upage"><PageHeader title="Master Tujuan, Strategi, Program, Sasaran & Indikator" subtitle="Kelola hierarki perencanaan strategis yang menjadi acuan formulir pengajuan." accent />
    <div className="card" style={{marginBottom:16}}><label className="u-label" htmlFor="strategic-search">Cari data master strategis</label><input id="strategic-search" className="u-input" type="search" placeholder="Kode, nama, deskripsi, atau leading sektor…" value={strategicSearch} onChange={e=>setStrategicSearch(e.target.value)} /></div>
    {STRATEGIC_LEVELS.map((lv) => (
      <section className="card" key={lv.key} style={{ marginBottom: '1rem' }}>
        <div className="u-section-head"><div><h2>{lv.label}</h2><p>{(data[lv.key] || []).length} entri</p></div><button type="button" className="u-btn u-btn-primary u-btn-sm" onClick={() => openAdd(lv.key)}><Plus size={14} /> Tambah {lv.label}</button></div>
        {(data[lv.key] || []).length === 0 ? <EmptyState title={`Belum ada ${lv.label.toLowerCase()}`} text={lv.parent ? `Tambahkan ${STRATEGIC_LEVELS.find((l) => l.key === lv.parent).label.toLowerCase()} terlebih dahulu.` : 'Tambahkan entri pertama.'} /> :
          <div className="u-scroll"><table className="u-table"><thead><tr><th>Kode</th><th>Nama</th>{lv.key === 'indicators' && <><th>Satuan</th><th className="num">Target</th></>}<th>Status</th><th>Aksi</th></tr></thead><tbody>{(data[lv.key] || []).filter(item=>`${item.code} ${item.name} ${item.description||''}`.toLowerCase().includes(strategicSearch.trim().toLowerCase())).map((item) => <tr key={item.id}><td><b>{item.code}</b></td><td>{item.name}{lv.key==='indicators'&&item.description&&<small style={{display:'block',whiteSpace:'pre-line',color:'#64748b'}}>{item.description}</small>}</td>{lv.key === 'indicators' && <><td>{item.unit}</td><td className="num">{item.target_value ?? '-'}</td></>}<td><span className={`u-badge ${item.status === 'aktif' ? 'u-badge-green' : 'u-badge-slate'}`}>{item.status}</span></td><td><div style={{ display: 'flex', gap: '0.35rem' }}><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => openEdit(lv.key, item)}>Ubah</button><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => handleDelete(lv.key, item)}>Hapus</button></div></td></tr>)}</tbody></table></div>}
      </section>
    ))}
    <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.edit ? `Ubah ${activeModal?.label}` : `Tambah ${activeModal?.label}`} wide footer={<FormActions onCancel={() => setModal(null)} onSubmit={handleSave} />}>
      <div className="u-grid-2">
        {activeModal?.parent && <Field label={`${STRATEGIC_LEVELS.find((l) => l.key === activeModal.parent).label} Induk`} required><select className="u-select" value={form.parent_id} onChange={(e) => setForm({ ...form, parent_id: e.target.value })}><option value="">Pilih induk...</option>{parentOptions(activeModal.key).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field>}
        <Field label="Kode" required><input className="u-input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
        <Field label="Nama" required><input className="u-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        {activeModal?.key === 'indicators' && <><Field label="Satuan"><input className="u-input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="%, orang, dokumen" /></Field><Field label="Nilai Target"><input className="u-input" type="number" value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} /></Field></>}
        <Field label="Status"><select className="u-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></Field>
        <Field label="Deskripsi"><textarea className="u-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      </div>
    </Modal>
  </div>;
}
