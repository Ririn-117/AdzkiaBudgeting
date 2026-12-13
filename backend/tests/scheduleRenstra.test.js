import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { disbursementWindow,lpjWindow,assertDisbursementSchedule,assertLpjSchedule } from '../src/utils/schedule.js';
import { validateIndicators,replaceIndicators,selectedIndicators } from '../src/utils/submissionIndicators.js';
import { submissionPayload } from '../../src/utils/submissionDraft.js';
const period={id:1,status:'aktif',start_date:'2026-01-01',end_date:'2026-12-31',lpj_deadline:'2026-08-01',disbursement_start_date:'2026-11-12',disbursement_end_date:'2026-11-30'};
const activity={period_id:1,start_date:'2026-09-20',end_date:'2026-10-04'};
test('Termin 1 dan Tunggal: H-15 sampai H-1 inklusif, tidak terikat bulan/admin',()=>{
 for(const termin of ['Termin 1','Termin 1 - Uang Muka','Termin Tunggal']){
  for(const date of ['2026-09-05','2026-09-06','2026-09-13','2026-09-19'])assert.equal(disbursementWindow(period,activity,date,termin).allowed,true);
  for(const date of ['2025-12-31','2026-01-01','2026-09-04','2026-09-20','2026-10-01','2027-09-01'])assert.equal(disbursementWindow(period,activity,date,termin).allowed,false);
  assert.deepEqual(disbursementWindow(period,activity,'2026-09-05',termin),{start:'2026-09-05',end:'2026-09-19',allowed:true,reason:''});
 }
});
test('H-15 sampai H-1 lintas bulan, tahun kabisat, dan irisan awal periode',()=>{
 const dec={start_date:'2026-12-28',end_date:'2026-12-30'};
 assert.equal(disbursementWindow(period,dec,'2026-12-12').allowed,false);
 assert.equal(disbursementWindow(period,dec,'2026-12-13').allowed,true);
 assert.equal(disbursementWindow(period,dec,'2026-12-27').allowed,true);
 assert.equal(disbursementWindow(period,dec,'2026-12-28').allowed,false);
 const feb={start_date:'2028-03-15',end_date:'2028-03-15'};
 const leap={...period,start_date:'2028-01-01',end_date:'2028-12-31'};
 assert.equal(disbursementWindow(leap,feb,'2028-02-29').start,'2028-02-29');
 assert.equal(disbursementWindow(leap,feb,'2028-03-14').end,'2028-03-14');
 assert.equal(disbursementWindow(leap,feb,'2028-02-29').allowed,true);
 const early={start_date:'2026-01-10',end_date:'2026-01-10'};
 assert.deepEqual(disbursementWindow(period,early,'2026-01-01'),{start:'2026-01-01',end:'2026-01-09',allowed:true,reason:''});
 const noWindow=disbursementWindow(period,{start_date:'2026-01-01',end_date:'2026-01-01'},'2026-01-01');
 assert.equal(noWindow.allowed,false);assert.match(noWindow.reason,/tidak beririsan/);
});
test('kasus pengguna: kegiatan 16 Desember sampai 7 Januari, hari ini H-3',()=>{
 const p={...period,start_date:'2026-08-01',end_date:'2027-01-31'};
 const a={start_date:'2026-12-16',end_date:'2027-01-07'};
 for(const termin of ['Termin 1','Termin Tunggal']){
  assert.deepEqual(disbursementWindow(p,a,'2026-12-13',termin),{start:'2026-12-01',end:'2026-12-15',allowed:true,reason:''});
  assert.equal(disbursementWindow(p,a,'2026-11-30',termin).allowed,false);
  assert.equal(disbursementWindow(p,a,'2026-12-16',termin).allowed,false);
 }
});
test('periode tidak aktif, tanggal invalid, lintas periode, dan periode parsial',()=>{
 assert.equal(disbursementWindow({...period,status:'diarsipkan'},activity,'2026-09-01').allowed,false);
 assert.equal(disbursementWindow(period,{...activity,start_date:'2026-02-30'},'2026-02-01').allowed,false);
 assert.equal(disbursementWindow(period,{...activity,end_date:'2027-01-01'},'2026-09-01').allowed,false);
 assert.equal(disbursementWindow({...period,start_date:'2026-09-02'},activity,'2026-09-01').allowed,false);
 assert.equal(disbursementWindow({...period,start_date:'2026-09-10'},activity,'2026-09-10').allowed,true);
 assert.equal(disbursementWindow(null,activity,'2026-09-01').allowed,false);
});
test('LPJ mengikuti akhir periode asal, bukan kolom lama atau tanggal selesai kegiatan',()=>{
 assert.equal(lpjWindow(period,'2026-12-31').allowed,true);
 assert.equal(lpjWindow(period,'2027-01-01').allowed,false);
 assert.equal(lpjWindow(period,'2026-10-01').deadline,'2026-12-31');
 assert.equal(lpjWindow(null,'2026-10-01').allowed,false);
});
test('validasi backend memakai tanggal WIB dan menolak di luar jadwal',t=>{
 const db={prepare:()=>({get:()=>period})};
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-09-04T16:59:59Z')});
 assert.throws(()=>assertDisbursementSchedule(db,activity),/hanya dapat/);
 t.mock.timers.setTime(new Date('2026-09-04T17:00:00Z').getTime());
 assert.doesNotThrow(()=>assertDisbursementSchedule(db,activity));
 t.mock.timers.setTime(new Date('2026-09-19T16:59:59Z').getTime());
 assert.doesNotThrow(()=>assertDisbursementSchedule(db,activity));
 t.mock.timers.setTime(new Date('2026-09-19T17:00:00Z').getTime());
 assert.throws(()=>assertDisbursementSchedule(db,activity),/hanya dapat/);
 t.mock.timers.setTime(new Date('2026-12-31T16:59:59Z').getTime());
 assert.doesNotThrow(()=>assertLpjSchedule(period));
 t.mock.timers.setTime(new Date('2026-12-31T17:00:00Z').getTime());
 assert.throws(()=>assertLpjSchedule(period),/berakhir/);
});
const mockRows=[{id:1,status:'aktif',program_id:3},{id:2,status:'aktif',program_id:4},{id:3,status:'nonaktif',program_id:3}];
const fake=()=>{const links=new Map();return {links,prepare(sql){return {get(id){return sql.includes('FROM master_programs')?([3,4].includes(id)?{id}:undefined):mockRows.find(r=>r.id===id);},all(sid){return (links.get(sid)||[]).map(id=>mockRows.find(i=>i.id===id));},run(sid,id){if(sql.startsWith('DELETE'))links.delete(sid);else links.set(sid,[...(links.get(sid)||[]),id]);}};}};};
test('multiselect: lintas program, ID unik, validasi master dan indikator nonaktif',()=>{
 const db=fake();assert.deepEqual(validateIndicators(db,[1,'2',1]),[1,2]);assert.throws(()=>validateIndicators(db,[1,2],3),/sesuai program/);assert.throws(()=>validateIndicators(db,[999]),/tidak ditemukan/);assert.throws(()=>validateIndicators(db,[3]),/tidak aktif/);assert.deepEqual(validateIndicators(db,[3],3,[3]),[3]);assert.throws(()=>validateIndicators(db,'1,2'),/tidak valid/);
});
test('relasi disimpan, dimuat, diubah, dan dikosongkan; payload mempertahankan array',()=>{
 const db=fake();replaceIndicators(db,10,[1,2]);assert.deepEqual(selectedIndicators(db,10).map(i=>i.id),[1,2]);replaceIndicators(db,10,[2]);assert.deepEqual(selectedIndicators(db,10).map(i=>i.id),[2]);replaceIndicators(db,10,[]);assert.deepEqual(selectedIndicators(db,10),[]);assert.deepEqual(submissionPayload({name:'T',indicator_ids:[1,2]}).indicator_ids,[1,2]);
});
test('master sumber berisi 138 nomor unik, target kosong tidak menjadi nol, target teks tetap utuh',()=>{
 const rows=JSON.parse(fs.readFileSync(new URL('../src/database/renstra-2026-2027-si.json',import.meta.url),'utf8'));
 assert.equal(rows.length,138);assert.deepEqual(rows.map(x=>x.no).sort((a,b)=>a-b),Array.from({length:138},(_,i)=>i+1));assert.equal(rows.find(x=>x.no===74).target,null);assert.equal(rows.find(x=>x.no===81).target,'4 tahun');assert.equal(rows.find(x=>x.no===82).target,'6 bulan');assert.equal(rows.find(x=>x.no===6).target_display,'55%');
});

test('Termin 2 tidak terikat H-15, satu bulan kalender setelah selesai inklusif',()=>{
 const window=date=>disbursementWindow(period,activity,date,'Termin 2 - Pelunasan');
 for(const date of ['2026-09-04','2026-09-25','2026-10-04','2026-11-04'])assert.equal(window(date).allowed,true);
 assert.equal(window('2026-11-04').end,'2026-11-04');
 assert.equal(window('2026-11-05').allowed,false);
 assert.equal(window('2025-12-31').allowed,false);
 assert.equal(disbursementWindow(period,activity,'2026-09-06','Termin Tunggal').allowed,true);
 assert.equal(disbursementWindow(period,activity,'2026-09-02','Termin Tunggal').allowed,false);
 assert.equal(disbursementWindow(period,activity,'2026-09-02','Termin invalid').allowed,false);
});
test('Termin 2 dibatasi akhir periode dan tanggal akhir bulan/leap year',()=>{
 const late={...activity,start_date:'2026-12-10',end_date:'2026-12-20'};
 assert.equal(disbursementWindow(period,late,'2026-12-31','Termin 2').end,'2026-12-31');
 assert.equal(disbursementWindow(period,late,'2026-12-31','Termin 2').allowed,true);
 assert.equal(disbursementWindow(period,late,'2027-01-01','Termin 2').allowed,false);
 for(const [year,last] of [[2027,28],[2028,29]]){
  const p={...period,start_date:`${year}-01-01`,end_date:`${year}-12-31`};
  const a={start_date:`${year}-01-10`,end_date:`${year}-01-31`};
  assert.equal(disbursementWindow(p,a,`${year}-02-${last}`,'Termin 2').end,`${year}-02-${last}`);
  assert.equal(disbursementWindow(p,a,`${year}-03-01`,'Termin 2').allowed,false);
 }
 assert.equal(disbursementWindow({...period,status:'diarsipkan'},activity,'2026-09-05','Termin 2').allowed,false);
});
test('substitusi tanpa pengajuan terpisah: selama periode aktif, tidak terikat H-15',()=>{
 const sub={...activity,funding_source:'substitusi'};
 for(const date of ['2026-01-01','2026-09-04','2026-11-22','2026-12-31'])assert.equal(disbursementWindow(period,sub,date,'Termin Tunggal').allowed,true);
 assert.equal(disbursementWindow(period,sub,'2027-01-01','Termin Tunggal').allowed,false);
 assert.equal(disbursementWindow({...period,status:'diarsipkan'},sub,'2026-09-04','Termin Tunggal').allowed,false);
 assert.equal(disbursementWindow(period,{...sub,end_date:'2026-09-31'},'2026-09-04','Termin Tunggal').allowed,false);
});
test('validasi backend Termin 2 dan substitusi mengikuti batas WIB',t=>{
 const db={prepare:()=>({get:()=>period})};
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-11-04T16:59:59Z')});
 assert.doesNotThrow(()=>assertDisbursementSchedule(db,activity,'Termin 2'));
 assert.throws(()=>assertDisbursementSchedule(db,activity,'Termin 1'),/hanya dapat/);
 t.mock.timers.setTime(new Date('2026-11-04T17:00:00Z').getTime());
 assert.throws(()=>assertDisbursementSchedule(db,activity,'Termin 2'),/hanya dapat/);
 assert.doesNotThrow(()=>assertDisbursementSchedule(db,{...activity,funding_source:'substitusi'},'Termin Tunggal'));
 t.mock.timers.setTime(new Date('2026-12-31T17:00:00Z').getTime());
 assert.throws(()=>assertDisbursementSchedule(db,{...activity,funding_source:'substitusi'},'Termin Tunggal'),/hanya dapat/);
});
