import { chartScale, barPercent, chartNumber, compactChartMoney } from './chartLayout.js';
import { formatRupiah } from '../../utils/format';

// Each category has its own label row below the plot; no absolutely positioned long labels.
export default function ReportBars({groups, series, label, showValues=false, height=220}) {
  if (!groups.length) return <div className="u-empty report-chart-empty"><strong>Belum ada data grafik</strong>Data akan muncul sesuai filter yang dipilih.</div>;
  const scale=chartScale(groups);
  const groupWidth=showValues&&series.length>1?184:series.length>1?82:88;
  return <div className="report-bars" role="group" aria-label={label}>
    <div className="report-bars-unit">Nominal ({scale.unit==='rupiah'?'Rp':`Rp ${scale.unit}`})</div>
    <div className="report-bars-scroll" tabIndex={0} aria-label={`${label} — gulir horizontal untuk melihat semua kategori`}>
      <div className="report-bars-inner" style={{minWidth: 64+groupWidth*groups.length, '--plot-height':`${height}px`}}>
        <div className="report-bars-axis" aria-hidden="true">{scale.ticks.map(t=><span key={t.value}>{t.label}</span>)}</div>
        <div className="report-bars-grid" style={{gridTemplateColumns:`repeat(${groups.length}, minmax(0, 1fr))`}}>
          {groups.map((g,i)=><div key={g.key??i} className="report-bars-group">
            <div className="report-bars-columns">
              {series.map((s,j)=>{const v=chartNumber(g.values[j]), tip=`${g.name||g.label} • ${s.label}: ${formatRupiah(v)}`;return <div key={s.label} className="report-bars-column" title={tip} aria-label={tip}>
                {showValues&&<span className="report-bars-value" style={{bottom:`${barPercent(v,scale.max)}%`}}>{compactChartMoney(v)}</span>}
                <i className="report-bars-fill" style={{height:`${barPercent(v,scale.max)}%`,background:s.color}}/>
              </div>})}
            </div>
            <div className="report-bars-label" title={g.name||g.label}>{g.label}</div>
          </div>)}
        </div>
      </div>
    </div>
    <p className="u-hint report-chart-note">Arahkan kursor ke batang untuk melihat nominal lengkap. Geser grafik jika kategori tidak muat.</p>
    {groups.every(g=>g.values.every(v=>chartNumber(v)===0))&&<p className="u-hint report-chart-note">Seluruh nominal pada grafik bernilai Rp 0.</p>}
  </div>;
}
