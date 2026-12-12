// Integration test: uses a new, isolated MySQL database, never the application DB.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { env } from '../src/config/env.js';
import { getDb, closeDb } from '../src/database/db.js';
import { seedIfEmpty } from '../src/database/seed.js';
import { createApp } from '../src/app.js';
import { today } from '../src/utils/financeRules.js';

test('Alur pagu dua termin, LPJ final, substitusi, ACC BKPU, Bendahara, LPJ substitusi', async () => {
  const original=env.dbName;
  env.dbName=`adzkia_finance_test_${randomUUID().replaceAll('-','').slice(0,10)}`;
  let server;
  try {
    seedIfEmpty();
    const db=getDb();
    const now=today();
    const start=`${now.slice(0,4)}-01-01`,end=`${now.slice(0,4)}-12-31`;
    db.prepare("UPDATE budget_periods SET status='diarsipkan'").run();
    const pid=db.prepare("INSERT INTO budget_periods(code,academic_year,semester,label,status,start_date,end_date,rkat_deadline,lpj_deadline) VALUES ('TEST','Test','Genap','Test','aktif',?,?,?,?)").run(start,end,end,end).lastInsertRowid;
    const u=db.prepare("SELECT * FROM users WHERE username='unit'").get();
    db.prepare('INSERT INTO period_unit_allocations(period_id,unit_id,percentage,amount) VALUES (?,?,100,10000000)').run(pid,u.unit_id);
    const sid=db.prepare("INSERT INTO submissions(code,period_id,unit_id,user_id,title,pic,category,start_date,end_date,total_amount,status,workflow_stage,locked) VALUES ('TEST-RAB',?,?,?,'Uji Pagu','PIC','Akademik',?,?,1000000,'disetujui','approved',1)").run(pid,u.unit_id,u.id,now,now).lastInsertRowid;
    const item1=db.prepare("INSERT INTO submission_items(submission_id,name,qty,price,subtotal) VALUES (?,'Item A',1,400000,400000)").run(sid).lastInsertRowid;
    const item2=db.prepare("INSERT INTO submission_items(submission_id,name,qty,price,subtotal) VALUES (?,'Item B',1,600000,600000)").run(sid).lastInsertRowid;
    server=createApp().listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}/api`;
    async function request(path,token,body,expected=200,method=body===undefined?'GET':'POST'){const form=body instanceof FormData;const r=await fetch(base+path,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body!==undefined&&!form?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:form?body:JSON.stringify(body)});const json=await r.json();assert.equal(r.status,expected,`${path}: ${JSON.stringify(json)}`);return json;}
    async function login(identifier,role){return (await request('/auth/login',null,{identifier,password:'password123',role})).token;}
    const unit=await login('unit','unit_prodi'),bkpu=await login('bkpu','bkpu'),bendahara=await login('bendahara','bendahara_kampus');
    // Regression: existing administrator API and regular Yayasan workflow remain usable.
    const admin=await login('admin','administrator'),yayasan=await login('yayasan.akademik','yayasan'),yayasanInternal=await login('yayasan.internal','yayasan');
    const newUnit=(await request('/master/units',admin,{code:'REG-UNIT',name:'Program Studi Regresi'},201)).unit;
    assert.equal(newUnit.name,'Program Studi Regresi');
    const draft=(await request('/master/periods',admin,{code:'REG-PERIOD',academic_year:'2026/2027',semester:'Genap',status:'draf',label:'Periode Regresi',start_date:start,end_date:end,total_pagu:1000000,mandatory_expenses:[],unit_allocations:[{unit_id:newUnit.id,percentage:100}]},201)).period;
    assert.equal(Number(draft.total_pagu),1000000);
    assert.equal((await request('/master/periods',admin)).periods.some(p=>p.id===draft.id),true);
    const updated=(await request(`/master/periods/${draft.id}`,admin,{label:'Periode Regresi Revisi'},200,'PUT')).period;
    assert.equal(updated.label,'Periode Regresi Revisi');
    const submitLpj=async(id,realizations,final)=>{const f=new FormData();f.append('realizations',JSON.stringify(realizations));f.append('final',String(final));f.append('files',new Blob(['%PDF-1.4\n%%EOF'],{type:'application/pdf'}),'test.pdf');return request(`/finance/activities/${id}/lpj`,unit,f,201);};
    const pay=async(id)=>request(`/disbursements/${id}/process`,bendahara,{decision:'cair'});
    const approve=async(id)=>request(`/finance/activities/${id}/verify`,bkpu,{decision:'approve'});
    const d1=(await request('/disbursements',unit,{submission_id:sid,termin:'Termin 1 - Uang Muka',amount:500000},201)).disbursement;
    assert.equal(d1.status,'menunggu_bkpu');
    // Pengajuan pagu hanya menotifikasi BKPU — tidak langsung ke Yayasan/Bendahara.
    assert.ok(db.prepare("SELECT id FROM notifications WHERE role_target='bkpu' AND ref_code=?").get(`Ref: ${d1.code}`));
    assert.equal(db.prepare("SELECT id FROM notifications WHERE role_target='yayasan' AND ref_code=?").get(`Ref: ${d1.code}`),undefined);
    assert.equal(db.prepare("SELECT id FROM notifications WHERE role_target='bendahara_kampus' AND ref_code=?").get(`Ref: ${d1.code}`),undefined);
    // Tahap 1: BKPU memverifikasi & menentukan kategori Yayasan.
    await request(`/disbursements/${d1.id}/verify`,unit,{decision:'approve'},403);
    await request(`/disbursements/${d1.id}/process`,bkpu,{decision:'cair'},403);
    await request(`/disbursements/${d1.id}/verify`,bkpu,{decision:'approve',yayasan_category:'Akademik'});
    assert.equal(db.prepare('SELECT status FROM disbursements WHERE id=?').get(d1.id).status,'menunggu_yayasan');
    // Yayasan kategori lain tidak boleh ACC.
    await request(`/disbursements/${d1.id}/process`,yayasanInternal,{decision:'cair'},403);
    // Tahap 2: Yayasan Akademik memberi ACC -> menunggu ACC akhir Bendahara.
    const yAcc=await request(`/disbursements/${d1.id}/process`,yayasan,{decision:'cair'});
    assert.equal(yAcc.disbursement.status,'menunggu_bendahara');
    assert.equal(db.prepare('SELECT status FROM disbursements WHERE id=?').get(d1.id).status,'menunggu_bendahara');
    // Bendahara belum bisa memproses ulang tahap Yayasan; hanya ACC akhir.
    await pay(d1.id);
    assert.equal(db.prepare('SELECT status FROM disbursements WHERE id=?').get(d1.id).status,'cair');
    await request('/disbursements',unit,{submission_id:sid,termin:'Termin 2 - Pelunasan',amount:500000},400);
    const l1=await submitLpj(sid,[{item_id:item1,amount:200000},{item_id:item2,amount:200000}],false);
    const d2=(await request('/disbursements',unit,{submission_id:sid,termin:'Termin 2 - Pelunasan',amount:500000},201)).disbursement;
    await request(`/disbursements/${d2.id}/verify`,bkpu,{decision:'approve',yayasan_category:'Akademik'});
    await request(`/disbursements/${d2.id}/process`,yayasan,{decision:'cair'});
    await pay(d2.id);
    const l2=await submitLpj(sid,[{item_id:item1,amount:450000},{item_id:item2,amount:350000}],true);
    assert.equal(l1.code,l2.code,'one LPJ per activity');
    assert.equal((await request('/finance/substitusi',unit)).available,0);
    await approve(sid);
    assert.equal((await request('/finance/substitusi',unit)).available,200000);
    await request(`/finance/activities/${sid}/verify`,bkpu,{decision:'approve'},400);
    const need={title:'Uji kebutuhan baru',reason:'Uji penggunaan sisa dana',start_date:now,end_date:now,items:[{name:'Kebutuhan',spec:'Spesifikasi',amount:150000}]};
    const d=(await request('/finance/substitusi',unit,need,201)).code;
    assert.equal((await request('/finance/substitusi',unit)).available,50000);
    await request('/finance/substitusi',unit,need,400);
    await request(`/disbursements/${d}/process`,bendahara,{decision:'cair'},400);
    const queue=(await request('/finance/substitusi/queue',bkpu)).rows;const row=queue.find(r=>r.code===d);
    await request(`/finance/substitusi/${row.id}/decision`,bkpu,{decision:'approve'});
    assert.equal((await request('/disbursements?size=10000',yayasan)).disbursements.some(r=>r.code===d),false);
    await request(`/disbursements/${row.id}/process`,yayasan,{decision:'cair'},403);
    await pay(row.id);
    const activity=await request(`/finance/activities/${row.submission_id}`,unit);
    await submitLpj(row.submission_id,[{item_id:activity.items[0].id,amount:100000}],true);
    await approve(row.submission_id);
    assert.equal((await request('/finance/substitusi',unit)).available,100000);
    db.prepare("UPDATE budget_periods SET status='diarsipkan' WHERE id=?").run(pid);
    assert.equal((await request('/finance/substitusi',unit)).available,0);
    await request('/finance/substitusi',unit,need,400);
  } finally {
    if(server)await new Promise(resolve=>server.close(resolve));
    closeDb();env.dbName=original;
    console.log('Database uji terisolasi:',`adzkia_finance_test_* (hapus manual bila selesai)`);
  }
});
