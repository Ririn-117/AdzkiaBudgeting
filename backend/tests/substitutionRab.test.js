import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSubstitutionRab } from '../src/utils/substitutionRab.js';
import { normalizedQuery,projectRead } from '../src/database/normalizedQueries.js';
const item={name:'Kertas A4',spec:'80 gram',spend_category:'ATK & Bahan',qty:'5',unit:'Rim',price:'65000'};
test('substitusi: simpan volume, harga dan kategori beberapa item',()=>{
 const r=normalizeSubstitutionRab([item,{...item,name:'Tinta',qty:2,unit:'Botol',price:95000}],999985);
 assert.equal(r.total,515000);assert.deepEqual(r.items[0],{...item,qty:5,price:65000,subtotal:325000});
});
test('substitusi: nominal buatan client tidak dipercaya',()=>{
 assert.equal(normalizeSubstitutionRab([{...item,amount:1,subtotal:1}],999985).total,325000);
 assert.throws(()=>normalizeSubstitutionRab([{...item,amount:1,subtotal:1}],324999),/Saldo/);
});
test('substitusi: saldo tepat mencukupi dan saldo tidak cukup',()=>{
 assert.equal(normalizeSubstitutionRab([item],325000).total,325000);
 for(const available of [0,-1,324999,NaN])assert.throws(()=>normalizeSubstitutionRab([item],available));
});
test('substitusi: volume dan harga bulat positif, tidak kosong atau overflow',()=>{
 for(const field of ['qty','price'])for(const value of [0,-1,1.5,'',null,undefined,'abc',Infinity,true])assert.throws(()=>normalizeSubstitutionRab([{...item,[field]:value}],999985));
 assert.throws(()=>normalizeSubstitutionRab([{...item,qty:Number.MAX_SAFE_INTEGER,price:2}],Number.MAX_SAFE_INTEGER));
});
test('substitusi: validasi nama, spesifikasi, satuan dan kategori',()=>{
 for(const changed of [{name:' '},{name:'a'.repeat(256)},{spec:{}},{spec:'x'.repeat(501)},{unit:''},{unit:'x'.repeat(65)},{spend_category:'invalid'},{spend_category:undefined}])assert.throws(()=>normalizeSubstitutionRab([{...item,...changed}],999985));
});
test('substitusi: request lama tetap mendukung paket tanpa data fiktif tambahan',()=>{
 assert.deepEqual(normalizeSubstitutionRab([{name:'Paket lama',amount:150000}],200000),{total:150000,items:[{name:'Paket lama',spec:'',spend_category:'Lain-lain',qty:1,unit:'Paket',price:150000,subtotal:150000}]});
 assert.throws(()=>normalizeSubstitutionRab([{name:'Paket',amount:500,qty:2}],200000));
});
test('substitusi: batas jumlah item',()=>{
 for(const raw of [[],{},null,[null],Array(101).fill(item)])assert.throws(()=>normalizeSubstitutionRab(raw,999985));
});
test('3NF: item detail tidak menyimpan subtotal fisik',async()=>{
 const calls=[];const conn={query:async(sql,params)=>{calls.push({sql,params});return [{insertId:1}];}};
 const i=normalizeSubstitutionRab([item],999985).items[0];
 await normalizedQuery(conn,'INSERT INTO submission_items(submission_id,name,spec,spend_category,qty,unit,price,subtotal) VALUES (?,?,?,?,?,?,?,?)',[7,i.name,i.spec,i.spend_category,i.qty,i.unit,i.price,i.subtotal]);
 assert.doesNotMatch(calls[0].sql,/subtotal/);assert.deepEqual(calls[0].params,[7,'Kertas A4','80 gram','ATK & Bahan',5,'Rim',65000]);
 assert.match(projectRead('SELECT * FROM submission_items WHERE submission_id=? ORDER BY id'),/FROM v_submission_items/);
});
test('3NF: kolom kategori Yayasan dibaca melalui view pengguna',()=>{
 assert.equal(projectRead('SELECT u.id,u.yayasan_category FROM users u'),'SELECT u.id,u.yayasan_category FROM v_users u');
});
