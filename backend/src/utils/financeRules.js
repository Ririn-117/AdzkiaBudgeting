export const CATEGORIES = ['Akademik', 'Non Akademik', 'Internal'];
export function fail(message, status=400) { throw Object.assign(new Error(message), {status}); }
export function rupiah(value, label='Nominal') {
  if (!['string','number'].includes(typeof value) || (typeof value==='string'&&!value.trim()) || value === '' || value === null || value === undefined || !Number.isSafeInteger(Number(value)) || Number(value)<0) fail(`${label} harus berupa rupiah bulat nonnegatif.`);
  return Number(value);
}
export function today() { return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
export function activePeriod(p, date=today()) { return !!p && p.status==='aktif' && p.start_date<=date && p.end_date>=date; }
export function calculateRealizations(items, values, paid) {
  if (!Array.isArray(values) || !items.length || values.length!==items.length) fail('Isi realisasi untuk seluruh item.');
  const byId=new Map(values.map(v=>[Number(v.item_id),rupiah(v.amount,'Realisasi')]));
  if(byId.size!==items.length || items.some(i=>!byId.has(i.id))) fail('Item realisasi tidak sesuai RAB.');
  const total=[...byId.values()].reduce((a,b)=>a+b,0);
  if(!Number.isSafeInteger(total)||total>paid) fail('Total realisasi tidak boleh melebihi dana cair.');
  return {byId,total,remainder:paid-total};
}
export function balance(credits, used, reserved) { return {credits,used,reserved,available:credits-used-reserved}; }
