import { assertPaguCeiling, getCommittedPagu } from './pagu.js';

export const REVIEW_CHECKS = [
  {id:'activity', label:'Informasi kegiatan, jadwal dan RAB telah diperiksa'},
  {id:'sbm', label:'Tarif telah ditelaah terhadap SBM yang berlaku; pengecualian dicatat'},
  {id:'budget', label:'Ketersediaan pagu periode telah diperiksa'},
  {id:'support', label:'Renstra, dokumen yang tersedia dan rekening unit telah ditinjau; kekurangan dicatat'},
];
export function reviewError(message, status=400) { throw Object.assign(new Error(message), {status}); }
export function validateDecision({decision,note='',checklist}, bkpu=false) {
  if (!['approve','revisi','reject'].includes(decision)) reviewError('Keputusan tidak valid.');
  if (typeof note !== 'string' || note.length>10000) reviewError('Catatan tidak valid.');
  if (decision!=='approve' && !note.trim()) reviewError('Alasan revisi atau penolakan wajib diisi.');
  if (bkpu && decision==='approve' && (!Array.isArray(checklist) || !REVIEW_CHECKS.every(c=>checklist.includes(c.id)))) reviewError('Lengkapi checklist pemeriksaan BKPU.');
}
export function assertReviewVersion(current, expected, stage) {
  if (!current || current.workflow_stage!==stage) reviewError('Tahap pengajuan telah berubah. Muat ulang halaman.',409);
  if (expected==null || !Number.isSafeInteger(Number(expected)) || Number(expected)!==Number(current.review_version)) reviewError('Versi pengajuan telah berubah atau belum dimuat. Muat ulang halaman.',409);
}
export function assertReviewBudget(tx, sub) {
  const alloc=tx.prepare('SELECT amount FROM period_unit_allocations WHERE period_id = ? AND unit_id = ?').get(sub.period_id,sub.unit_id);
  const amount=Number(sub.total_amount);
  if (!alloc || !Number.isFinite(Number(alloc.amount)) || Number(alloc.amount)<=0) reviewError('Unit tidak memiliki pagu positif pada periode pengajuan.');
  if (!Number.isFinite(amount)||amount<=0) reviewError('Total RAB harus lebih dari nol.');
  const items=tx.prepare('SELECT * FROM submission_items WHERE submission_id = ?').all(sub.id);
  if (!items.length || items.some(i=>!String(i.name||'').trim() || !Number.isFinite(Number(i.qty)) || Number(i.qty)<=0 || !Number.isFinite(Number(i.price)) || Number(i.price)<0)) reviewError('RAB kosong atau mengandung item tidak valid.');
  const sum=items.reduce((a,i)=>a+Number(i.subtotal),0);
  if (!Number.isFinite(sum)||Math.abs(sum-amount)>0.01) reviewError('Total RAB tidak konsisten.');
  assertPaguCeiling(tx,{unitId:sub.unit_id,periodId:sub.period_id,amount,excludeSubmissionId:sub.id});
}
export function reviewBudget(db,sub) {
  const alloc=db.prepare('SELECT amount FROM period_unit_allocations WHERE period_id = ? AND unit_id = ?').get(sub.period_id,sub.unit_id);
  const pagu=alloc?Number(alloc.amount):null;
  const committed=getCommittedPagu(db,{unitId:sub.unit_id,periodId:sub.period_id,excludeSubmissionId:sub.id});
  const paid=db.prepare("SELECT COALESCE(SUM(d.amount),0) AS amount FROM disbursements d JOIN submissions s ON s.id=d.submission_id WHERE s.unit_id=? AND s.period_id=? AND s.funding_source='pagu' AND d.status='cair'").get(sub.unit_id,sub.period_id);
  return {pagu,committed,paid:Number(paid?.amount||0),remaining:pagu===null?null:pagu-committed-Number(sub.total_amount)};
}
