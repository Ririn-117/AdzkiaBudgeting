import { fail } from './financeRules.js';
export function selectedIndicators(db, submissionId){
  return db.prepare(`SELECT i.*,t.program_id,t.name AS target_name,t.code AS target_code FROM submission_indicators si JOIN master_indicators i ON i.id=si.indicator_id JOIN master_targets t ON t.id=i.target_id WHERE si.submission_id=? ORDER BY i.code,i.id`).all(submissionId);
}
export function validateIndicators(db, raw, programId=null, previous=[]){
  if(!Array.isArray(raw)||raw.some(x=>!['number','string'].includes(typeof x)||!/^\d+$/.test(String(x))||!Number.isSafeInteger(Number(x))||Number(x)<=0))fail('Pilihan indikator tidak valid.');
  const ids=[...new Set(raw.map(Number))];
  if(ids.length>500)fail('Terlalu banyak indikator.');
  if(programId&&!db.prepare('SELECT id FROM master_programs WHERE id=?').get(programId))fail('Program kinerja tidak valid.');
  for(const id of ids){
    const row=db.prepare(`SELECT i.id,i.status,t.program_id FROM master_indicators i JOIN master_targets t ON t.id=i.target_id WHERE i.id=?`).get(id);
    if(!row||(!previous.includes(id)&&row.status!=='aktif'))fail('Indikator tidak ditemukan atau tidak aktif.');
    if(programId&&Number(row.program_id)!==Number(programId))fail('Indikator tidak sesuai program yang dipilih.');
  }
  return ids;
}
export function replaceIndicators(db,submissionId,ids){
  db.prepare('DELETE FROM submission_indicators WHERE submission_id=?').run(submissionId);
  for(const id of ids)db.prepare('INSERT INTO submission_indicators(submission_id,indicator_id) VALUES (?,?)').run(submissionId,id);
}
