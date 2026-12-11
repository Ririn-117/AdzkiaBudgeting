/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock,
  AlertCircle,
  ArrowRight,
  BellRing,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  GraduationCap,
  Headset,
  History,
  Mail,
  MapPin,
  MessageSquare,
  PiggyBank,
  Send,
  ShieldCheck,
  Wallet,
  Workflow,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatRupiah } from '../../utils/format';
import RevealAmount from '../../components/ui/RevealAmount';
import { ALERTS, DEADLINE, HELPDESK, PIPELINE, PROFILE } from '../../data/unitDummy';
import { api } from '../../services/api';
import { formatDateTimeLabel } from '../../services/unitService';
import './unit.css';

function StatCard({ tone, label, icon: Icon, value, footIcon: FootIcon, foot, children }) {
  return (
    <div className={`stat-card tone-${tone}`}>
      <div className="stat-top">
        <span>{label}</span>
        <Icon size={20} />
      </div>
      <p className="stat-value">{value}</p>
      {children ?? (
        <p className="stat-foot">
          <FootIcon size={15} /> {foot}
        </p>
      )}
    </div>
  );
}

export default function UnitDashboard() {
  const { user } = useAuth();
  const fullName = user?.name ?? PROFILE.fullName;

  const [budget, setBudget] = useState({ pagu: 0, allocationPercent: null, diajukan: 0, disetujui: 0, dicairkan: 0, sisa: 0 });
  const [activePeriod, setActivePeriod] = useState(null);
  const [pipeline, setPipeline] = useState(PIPELINE.map((p) => ({ ...p, amount: 0, countLabel: '0 Pengajuan' })));
  const [totalUsulan, setTotalUsulan] = useState(0);
  const [activities, setActivities] = useState([]);
  const [dashError, setDashError] = useState('');

  const loadDashboard = () => {
    api.get('/dashboard')
      .then((data) => {
        if (!data) return;
        if (data.period) setActivePeriod(data.period);
        if (data.budget) {
          setBudget({
            pagu: Number(data.budget.pagu ?? 0),
            allocationPercent: data.budget.allocationPercent ?? null,
            diajukan: Number(data.budget.diajukan ?? 0),
            disetujui: Number(data.budget.disetujui ?? 0),
            dicairkan: Number(data.budget.dicairkan ?? 0),
            sisa: Number(data.budget.sisa ?? Math.max(0, Number(data.budget.pagu ?? 0) - Number(data.budget.diajukan ?? 0))),
          });
        }
        if (Array.isArray(data.pipeline) && data.pipeline.length > 0) {
          setPipeline(
            data.pipeline.map((p) => ({
              ...p,
              countLabel: p.countLabel || `${p.count ?? 0} Pengajuan`,
            }))
          );
          setTotalUsulan(
            data.totalUsulan ?? data.pipeline.reduce((acc, p) => acc + Number(p.count || 0), 0)
          );
        }
        if (Array.isArray(data.activities)) {
          setActivities(data.activities);
        }
        setDashError('');
      })
      .catch((err) => {
        setDashError(err?.message || 'Gagal memuat ringkasan dashboard dari server.');
      });
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const sisa = Math.max(0, budget.sisa);
  const sisaPersen = budget.pagu > 0 ? Math.max(0, Math.min(100, (sisa / budget.pagu) * 100)) : 0;
  const sisaPersenLabel = sisaPersen.toLocaleString('id-ID', { maximumFractionDigits: 1 });

  return (
    <div className="dash">
      {dashError && (
        <section className="card" style={{ borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <span>{dashError}</span>
          <button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={loadDashboard}>Muat Ulang</button>
        </section>
      )}

      {/* Hero */}
      <section className="card hero">
        <div className="hero-chips">
          <span className="chip"><GraduationCap size={14} /> {user?.unit_name || PROFILE.prodiLong}</span>
          <span className="chip"><CalendarDays size={14} /> Periode Aktif: {activePeriod?.label || 'TA 2024/2025 Genap'}</span>
        </div>
        <h1>
          Selamat Datang kembali,
          <br />
          <span className="accent">{fullName}</span>
        </h1>
        <p className="hero-deadline">
          <AlarmClock size={16} />{' '}
          {activePeriod?.submission_start_date && activePeriod?.submission_end_date
            ? `Periode Pengajuan: ${activePeriod.submission_start_date} s/d ${activePeriod.submission_end_date}`
            : `Tenggat Pengajuan: Sisa ${DEADLINE.daysLeft} Hari (${activePeriod?.rkat_deadline || DEADLINE.date})`}
          {activePeriod?.disbursement_start_date && activePeriod?.disbursement_end_date
            ? ` • Periode Pencairan: ${activePeriod.disbursement_start_date} s/d ${activePeriod.disbursement_end_date}`
            : ''}
        </p>
        <p className="hero-sub">
          Kelola usulan program studi, pantau realisasi belanja, dan lengkapi laporan LPJ tepat waktu.
        </p>
      </section>

      {/* Kartu angka */}
      <section className="stat-grid">
        <StatCard
          tone="navy" label="Total Pagu Anggaran" icon={Wallet}
          value={<RevealAmount value={budget.pagu} />} footIcon={ShieldCheck}
          foot={
            budget.allocationPercent !== null
              ? `Alokasi ${budget.allocationPercent}% Pagu Unit • ${activePeriod?.label || 'RKAT Aktif'}`
              : `Alokasi Resmi ${activePeriod?.label || 'RKAT 2025'}`
          }
        />
        <StatCard
          tone="slate" label="Total Diajukan" icon={Send}
          value={<RevealAmount value={budget.diajukan} />} footIcon={ShieldCheck} foot={`${totalUsulan} usulan kegiatan terdaftar`}
        />
        <StatCard
          tone="green" label="Anggaran Disetujui" icon={CheckCircle2}
          value={<RevealAmount value={budget.disetujui} />} footIcon={ShieldCheck} foot="Kegiatan BKPU & WR2"
        />
        <StatCard
          tone="indigo" label="Telah Dicairkan" icon={CircleDollarSign}
          value={<RevealAmount value={budget.dicairkan} />} footIcon={CheckCircle2} foot="Termin terealisasi"
        />
        <StatCard tone="maroon" label="Sisa Pagu Anggaran" icon={PiggyBank} value={<RevealAmount value={sisa} />}>
          <div className="stat-progress">
            <span>{sisaPersenLabel}% pagu tersisa</span>
            <div className="bar"><i style={{ width: `${sisaPersen}%` }} /></div>
          </div>
        </StatCard>
      </section>

      {/* Pipeline */}
      <section className="card">
        <div className="section-head">
          <h2><Workflow size={20} /> Status Pipeline Usulan Anggaran</h2>
          <span className="muted">Total {totalUsulan} Pengajuan Terdata</span>
        </div>
        <div className="pipeline">
          {pipeline.map((p) => (
            <div key={p.key} className={`pipe pipe-${p.tone}`}>
              <div>
                <span className="pipe-label">{p.label}</span>
                <strong className="pipe-amount"><RevealAmount value={p.amount} /></strong>
              </div>
              <span className="pipe-count">{p.countLabel}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Peringatan */}
      <section className="card">
        <div className="section-head">
          <h2 className="warn-title"><BellRing size={20} /> Peringatan & Tenggat Kritis <span className="u-badge u-badge-sky" style={{ marginLeft: 8 }}>Contoh</span></h2>
          <span className="live-dot" />
        </div>
        <div className="alert-list">
          {ALERTS.map((a) => (
            <div key={a.id} className={`alert-box alert-${a.tone}`}>
              <strong><AlertCircle size={15} /> {a.title}</strong>
              <p>
                {a.before}
                {a.highlight && <mark>{a.highlight}</mark>}
                {a.after}
              </p>
              <Link to={a.to}>
                {a.linkLabel} <ArrowRight size={14} />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Log aktivitas */}
      <section className="card">
        <div className="section-head">
          <h2><History size={20} /> Log Aktivitas Keuangan</h2>
          <span className="muted strong">Terbaru</span>
        </div>
        {activities.length === 0 ? (
          <p className="muted">Belum ada aktivitas tercatat dari server.</p>
        ) : (
          <ul className="timeline">
            {activities.map((a) => (
              <li key={a.id} className={`tl-${a.tone || 'sky'}`}>
                <span className="tl-dot" />
                <div className="tl-body">
                  <div className="tl-head">
                    <strong>{a.title}</strong>
                    <time>{formatDateTimeLabel(a.created_at)}</time>
                  </div>
                  <p>{a.detail || a.module}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Helpdesk */}
      <section className="card">
        <div className="help-head">
          <div className="help-icon"><Headset size={22} /></div>
          <div>
            <h2>Helpdesk & Bantuan Anggaran</h2>
            <p className="muted">{HELPDESK.office}</p>
          </div>
        </div>
        <p className="help-text">
          Butuh konsultasi terkait nomenklatur akun belanja, format RAB, atau kendala pencairan dana termin?
        </p>
        <div className="help-row help-wa">
          <MessageSquare size={18} />
          <span>WhatsApp Hotline BKPU</span>
          <strong>{HELPDESK.whatsapp}</strong>
        </div>
        <div className="help-row help-mail">
          <Mail size={18} />
          <span>Email Layanan Anggaran</span>
          <strong className="mono">{HELPDESK.email}</strong>
        </div>
        <div className="help-foot">
          <span><MapPin size={14} /> {HELPDESK.address}</span>
          <span><Clock size={14} /> {HELPDESK.hours}</span>
        </div>
      </section>
    </div>
  );
}
