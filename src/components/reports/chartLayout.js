// Presentation-only: use a single unit on the monetary axis and keep exact values for tooltips.
export const chartNumber = value => { const n=Number(value); return Number.isFinite(n)&&n>0?n:0; };
const fmt = (n, digits=2) => n.toLocaleString('id-ID',{maximumFractionDigits:digits});
export function chartScale(groups) {
  const peak = Math.max(0,...groups.flatMap(g=>g.values.map(chartNumber)));
  const raw = Math.max(1,peak/4);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = ([1,2,2.5,5,10].find(n=>n*magnitude>=raw)||10)*magnitude;
  const max=step*4;
  const [divisor,unit] = max>=1e12?[1e12,'triliun']:max>=1e9?[1e9,'miliar']:max>=1e6?[1e6,'juta']:max>=1e3?[1e3,'ribu']:[1,'rupiah'];
  return { max,unit,ticks:[4,3,2,1,0].map(i=>({value:i*step,label:fmt(i*step/divisor,6)})) };
}
export const barPercent=(value,max)=>max>0?Math.min(100,chartNumber(value)/max*100):0;
export function compactChartMoney(value) {
  const n=chartNumber(value);
  const [d,s]=n>=1e12?[1e12,' T']:n>=1e9?[1e9,' M']:n>=1e6?[1e6,' Jt']:n>=1e3?[1e3,' Rb']:[1,''];
  return fmt(n/d,1)+s;
}
