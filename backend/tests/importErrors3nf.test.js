import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizedQuery} from '../src/database/normalizedQueries.js';
import {inspectImportErrors,upgradeImportErrors} from '../src/database/upgradeImportErrors.js';
const schema=fs.readFileSync(new URL('../src/database/schema3nf.sql',import.meta.url),'utf8');
const fake=handler=>({calls:[],async query(sql,p=[]){this.calls.push({sql,p});return [handler(sql,p)??(/^\s*SELECT/i.test(sql)?[]:{insertId:42,affectedRows:1})];}});
const batch={version:'pengajuan-v2',periodId:2,globalErrors:['global problem'],groups:[{key:'P1',row:2,title:'T',category:'Akademik',errors:['group problem'],items:[{row:3,name:'I',qty:1,price:10,errors:['item problem','second']}]}]};
test('32 tables, 15 views, identical SQL copies and exclusive error parent',()=>{
 assert.equal([...schema.matchAll(/CREATE TABLE IF NOT EXISTS /g)].length,32);
 assert.equal([...schema.matchAll(/CREATE OR REPLACE VIEW /g)].length,15);
 for(const f of ['../database/adzkia_ebudgeting_3nf.sql','../../database/adzkia_ebudgeting_3nf.sql'])assert.equal(fs.readFileSync(new URL(f,import.meta.url),'utf8'),schema);
 const ddl=schema.split('\n').find(s=>s.startsWith('CREATE TABLE IF NOT EXISTS import_errors '));
 assert.doesNotMatch(ddl,/sheet_name|row_no|ON DELETE CASCADE/);assert.match(ddl,/CHECK \(\(import_id IS NOT NULL\)\+\(group_id IS NOT NULL\)\+\(item_id IS NOT NULL\)=1\)/);
});
test('global, group and item errors write only their respective parent',async()=>{
 const c=fake(s=>s.startsWith('SELECT id FROM activity_categories')?[{id:1}]:undefined);
 await normalizedQuery(c,'INSERT INTO excel_imports(user_id,file_name,parsed_rows_json) VALUES (?,?,?)',[1,'test.xlsx',JSON.stringify(batch)]);
 const writes=c.calls.filter(x=>x.sql.startsWith('INSERT INTO import_errors'));
 assert.equal(writes.length,4);assert.deepEqual(writes.map(x=>x.sql.match(/import_errors\((\w+)/)[1]),['import_id','group_id','item_id','item_id']);
 assert.deepEqual(writes.map(x=>x.p.at(-1)),['global problem','group problem','item problem','second']);
 assert.match(c.calls.find(x=>x.sql.startsWith('DELETE e FROM')).sql,/COALESCE\(e.import_id,g.import_id,ig.import_id\)/);
});
test('compatibility projection reconstructs errors and original JSON',async()=>{
 const c=fake(s=>s.startsWith('SELECT * FROM excel_imports')?[{id:2,period_id:2,format_version:'pengajuan-v2'}]:s.startsWith('SELECT g.*')?[{id:3,group_key:'P1',row_no:2,title:'T',category:'Akademik'}]:s.startsWith('SELECT i.*')?[{id:4,group_id:3,row_no:3,name:'I',qty:1,price:10}]:s.startsWith('SELECT * FROM v_import_errors')?[{id:1,import_id:2,group_id:null,item_id:null,sheet_name:'global',message:'global problem'},{id:2,import_id:2,group_id:3,item_id:null,sheet_name:'Pengajuan',message:'group problem'},{id:3,import_id:2,group_id:3,item_id:4,sheet_name:'RAB',message:'item problem'}]:undefined);
 const [row]=await normalizedQuery(c,'SELECT * FROM excel_imports WHERE id=?',[2]);const parsed=JSON.parse(row.parsed_rows_json);
 assert.deepEqual(parsed.globalErrors,['global problem']);assert.deepEqual(parsed.groups[0].errors,['group problem']);assert.deepEqual(parsed.groups[0].items[0].errors,['item problem']);assert.equal(parsed.groups[0].valid,false);
});
const tables=[...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map(x=>({name:x[1]}));
const oldCols=['id','import_id','group_id','item_id','sheet_name','row_no','severity','message'].map(name=>({name}));
function migrationFake({bad=false,newSchema=false,staging=false,mismatch=false,ignoredCheck=false}={}){return fake(s=>{
 if(s.includes('constraint probe')&&!ignoredCheck)throw Object.assign(new Error('CHECK'),{errno:3819});
 if(s.includes('TABLE_NAME AS name'))return staging?[...tables,{name:'import_errors_3nf_next'}]:tables;
 if(s.includes('COLUMN_NAME AS name'))return newSchema?oldCols.filter(x=>!['sheet_name','row_no'].includes(x.name)):oldCols;
 if(s.includes('SELECT e.id FROM import_errors'))return bad?[{id:7}]:[];
 if(s.includes('AUTO_INCREMENT AS n'))return [{n:8}];
 if(s.includes('COUNT(*) n FROM import_errors o LEFT JOIN'))return [{n:mismatch?1:0}];
 if(s.includes('COUNT(*) n FROM import_errors WHERE'))return [{n:0}];
 if(s.includes('COUNT(*) n FROM'))return [{n:3}];
 });}
test('preflight rejects inconsistent source and unfinished migration without writes',async()=>{
 for(const flags of [{bad:true},{staging:true}]){const c=migrationFake(flags);await assert.rejects(()=>upgradeImportErrors(c));assert.ok(c.calls.every(x=>x.sql.startsWith('SELECT')));}
});
test('migration verifies exact compatibility projection before atomic swap',async()=>{
 const c=migrationFake();assert.deepEqual(await upgradeImportErrors(c),{already:false,rows:3});
 const sql=c.calls.map(x=>x.sql);const verify=sql.findIndex(s=>s.includes('COUNT(*) n FROM import_errors o LEFT JOIN'));const swap=sql.findIndex(s=>s.startsWith('RENAME TABLE'));assert.ok(verify>=0&&swap>verify);assert.ok(sql.at(-1).startsWith('DROP TABLE import_errors_3nf_previous'));
});
test('mismatch removes only staging table and leaves old table intact',async()=>{
 const c=migrationFake({mismatch:true});await assert.rejects(()=>upgradeImportErrors(c),/Proyeksi/);assert.ok(!c.calls.some(x=>x.sql.startsWith('RENAME TABLE')));assert.equal(c.calls.at(-1).sql,'DROP TABLE import_errors_3nf_next');
});
test('already upgraded schema is detected and not swapped again',async()=>{
 const c=migrationFake({newSchema:true});assert.deepEqual(await inspectImportErrors(c),{already:true,rows:3});await upgradeImportErrors(c);assert.ok(!c.calls.some(x=>x.sql.startsWith('RENAME TABLE')));
});

test('migration refuses a database that ignores CHECK',async()=>{const c=migrationFake({ignoredCheck:true});await assert.rejects(()=>upgradeImportErrors(c),/menegakkan CHECK/);assert.ok(!c.calls.some(x=>x.sql.startsWith('RENAME TABLE')));assert.equal(c.calls.at(-1).sql,'DROP TABLE import_errors_3nf_next');});
