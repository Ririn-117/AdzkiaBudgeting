import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatRupiahInput, parseRupiahEdit, parseRupiahPaste, editRupiah, rupiahValidity } from '../src/utils/rupiahInput.js';

test('formats integer rupiah from zero to billions without rounding', () => {
  for (const [raw, expected] of [['',''],[0,'0'],[999,'999'],[1000,'1.000'],[10000000,'10.000.000'],['603760000000','603.760.000.000'],['9007199254740991','9.007.199.254.740.991']]) assert.equal(formatRupiahInput(raw),expected);
});
test('preserves exact decimal fractions from existing values', () => {
  assert.equal(formatRupiahInput('10000000.25'),'10.000.000,25');
  assert.equal(formatRupiahInput('10000000.00'),'10.000.000,00');
  assert.equal(parseRupiahEdit('10.000.000,25'),'10000000.25');
});
test('typing updates grouping on every keystroke and retains raw value', () => {
  let value='', display='';
  for(const digit of '10000000') {
    const result=editRupiah(value,display+digit,display.length+1,'insertText');
    value=result.value;display=formatRupiahInput(value);
    assert.equal(result.caret,display.length);
  }
  assert.equal(display,'10.000.000'); assert.equal(value,'10000000');
  assert.equal(Number(value),10000000);
});
test('deleting all content clears the value; zero stays distinct from blank', () => {
  assert.deepEqual(editRupiah('10000000','',0,'deleteContentBackward'),{value:'',caret:0});
  assert.equal(parseRupiahEdit('0'),'0');
  assert.equal(parseRupiahEdit('00001'),'1');
});
test('accepts unformatted, formatted and prefixed pasted amounts', () => {
  for(const input of ['10000000','10.000.000','Rp 10.000.000','Rp\u00a010.000.000']) assert.equal(parseRupiahPaste(input),'10000000');
  assert.equal(parseRupiahPaste('Rp 12.345,50'),'12345.50');
});
test('rejects ambiguous or invalid pasted amounts instead of multiplying them', () => {
  for(const input of ['1000.50','1,234.56','10.00.000','-1000','1e6','ABC123','Rp','10.000 abc']) assert.equal(parseRupiahPaste(input),null);
});
test('editing middle digit keeps caret in corresponding digit position', () => {
  assert.deepEqual(editRupiah('1234','1.0234',3,'insertText'),{value:'10234',caret:2});
  assert.deepEqual(editRupiah('1234567','1.234.67',6,'deleteContentBackward'),{value:'123467',caret:5});
});
test('backspace and delete at a grouping dot do not trap caret', () => {
  assert.deepEqual(editRupiah('1234','1234',1,'deleteContentBackward'),{value:'234',caret:0});
  assert.deepEqual(editRupiah('1234','1234',1,'deleteContentForward'),{value:'134',caret:1});
});
test('invalid keyboard characters do not change the raw amount', () => {
  assert.equal(editRupiah('1000','1.000x',6,'insertText').value,'1000');
  assert.equal(editRupiah('1000','-1.000',1,'insertText').value,'1000');
});
test('comma decimal is not reinterpreted as integer', () => {
  assert.equal(editRupiah('1000','1.000,',6,'insertText').value,'1000.');
  assert.equal(editRupiah('1000.','1.000,5',7,'insertText').value,'1000.5');
  assert.equal(Number(parseRupiahPaste('1.000,50')),1000.5);
});
test('retains numeric minimum and whole-Rupiah validation where required', () => {
  assert.equal(rupiahValidity('',{min:1,step:1}),'');
  assert.notEqual(rupiahValidity('0',{min:1,step:1}),'');
  assert.equal(rupiahValidity('0',{min:0,step:1}),'');
  assert.notEqual(rupiahValidity('1.5',{min:1,step:1}),'');
  assert.equal(rupiahValidity('1.00',{min:1,step:1}),'');
  assert.notEqual(rupiahValidity('1001',{max:1000}),'');
  assert.equal(rupiahValidity('10000000',{min:1,step:1}),'');
});
test('raw values can be used by existing subtotal, total and payload logic', () => {
  const prices=['65.000','95.000','10.000'].map(parseRupiahPaste);
  assert.equal(prices.reduce((total,p,i)=>total+Number(p)*[5,2,20][i],0),715000);
  assert.equal(JSON.stringify({amount:Number(parseRupiahPaste('10.000.000'))}),' {"amount":10000000}'.trim());
});
test('all seven known money input bindings are migrated; quantities and percentages remain numeric', () => {
  const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
  const admin=read('pages/admin/AdminPages.jsx');
  assert.equal((admin.match(/<RupiahInput\b/g)||[]).length,3);
  assert.match(admin,/c\.key === 'require_2fa_high_value' \? <RupiahInput/);
  assert.match(admin,/type="number"\s+min="0"\s+max="100"/);
  for(const p of ['pages/unit/PengajuanCreate.jsx','pages/unit/Pencairan.jsx','components/finance/LpjActivity.jsx','components/finance/SubstitutionRab.jsx']) assert.equal((read(p).match(/<RupiahInput\b/g)||[]).length,1,p);
  assert.match(read('pages/unit/PengajuanCreate.jsx'),/id="i-qty" type="number"/);
  assert.match(read('components/finance/SubstitutionRab.jsx'),/Volume item.*?type="number"/);
});
