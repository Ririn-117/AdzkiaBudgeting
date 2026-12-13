import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftForm, submissionPayload, persistExistingDraft } from '../../src/utils/submissionDraft.js';
const form = { ...draftForm({ title:'Seminar', category:'Akademik', pic:'Ahmad', start_date:'2026-12-15', end_date:'2026-12-16', background:'Kegiatan untuk pengembangan mahasiswa.' }), items:[{id:7,code:'5.2.1',name:'Konsumsi',spec:'Makan siang',cat:'Konsumsi',qty:2,unit:'Kotak',price:50000}] };
const fake = () => {
  const calls=[];
  return {calls, async put(path, body) { calls.push(['PUT',path,body]); return {submission:{id:5,code:'IMP-5',status:'draft'}}; }, async post(path,body) {calls.push(['POST',path,body]);return {submission:{id:5,code:'IMP-5',status:'verifikasi'}};} };
};
test('resume restores general fields and preserves RAB data in update payload',()=>{
  assert.equal(form.name,'Seminar'); assert.equal(form.start,'2026-12-15');
  assert.deepEqual(submissionPayload(form).items,[{account_code:'5.2.1',name:'Konsumsi',spec:'Makan siang',spend_category:'Konsumsi',qty:2,unit:'Kotak',price:50000}]);
});
test('resaving imported draft updates existing ID instead of creating another',async()=>{
  const api=fake();const result=await persistExistingDraft(api,'IMP-5',form);
  assert.equal(result.id,5);assert.equal(api.calls.length,1);assert.deepEqual(api.calls[0].slice(0,2),['PUT','/submissions/IMP-5']);
});
test('submitting imported draft updates then submits the same record',async()=>{
  const api=fake();const result=await persistExistingDraft(api,'IMP-5',{...form,submit:true});
  assert.equal(result.id,5);assert.equal(result.status,'verifikasi');assert.deepEqual(api.calls.map(c=>c.slice(0,2)),[['PUT','/submissions/IMP-5'],['POST','/submissions/IMP-5/submit']]);
});
test('failed update does not submit',async()=>{
  const api=fake();api.put=async()=>{throw new Error('Server error');};
  await assert.rejects(persistExistingDraft(api,'IMP-5',{...form,submit:true}),/Server error/);assert.equal(api.calls.length,0);
});
test('failed submit reports persisted changes without claiming submission success',async()=>{
  const api=fake();api.post=async()=>{throw new Error('Pagu tidak cukup');};
  await assert.rejects(persistExistingDraft(api,'IMP-5',{...form,submit:true}),/Perubahan sudah disimpan, tetapi pengajuan belum dikirim/);assert.equal(api.calls.length,1);
});
