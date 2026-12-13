// Requires an actual MySQL >=8.0.16 or MariaDB with CHECK enforcement.
// Creates and drops ONLY a unique temporary database. Never uses env.dbName.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import {env} from '../src/config/env.js';
import {inspectImportErrors,upgradeImportErrors} from '../src/database/upgradeImportErrors.js';
import {normalizedQuery} from '../src/database/normalizedQueries.js';
const schema=fs.readFileSync(new URL('../src/database/schema3nf.sql',import.meta.url),'utf8');
const old='CREATE TABLE import_errors (id INT AUTO_INCREMENT PRIMARY KEY,import_id INT NOT NULL,group_id INT NULL,item_id INT NULL,sheet_name VARCHAR(64) NOT NULL,row_no INT NULL,severity VARCHAR(32) NOT NULL,message TEXT NOT NULL,FOREIGN KEY(import_id) REFERENCES excel_imports(id) ON DELETE CASCADE,FOREIGN KEY(group_id) REFERENCES import_groups(id) ON DELETE CASCADE,FOREIGN KEY(item_id) REFERENCES import_items(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
const read=async(c,s,p=[])=>(await c.query(s,p))[0];
test('real SQL: upgrade old import error data, preserve projection and reject invalid parents',async()=>{
 const c=await mysql.createConnection({host:env.dbHost,port:env.dbPort,user:env.dbUser,password:env.dbPassword,dateStrings:true,decimalNumbers:true});
 const name='adzkia_upgrade_test_'+randomUUID().replaceAll('-','').slice(0,16);let created=false;
 try{
  await c.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);created=true;await c.query(`USE \`${name}\``);
  for(const s of schema.split(';').map(s=>s.trim()).filter(Boolean)){
   if(s.startsWith('CREATE OR REPLACE VIEW v_import_errors '))continue;
   await c.query(s.startsWith('CREATE TABLE IF NOT EXISTS import_errors ')?old:s);
  }
  await c.query("INSERT INTO activity_categories(id,name) VALUES (1,'Akademik')");
  await c.query("INSERT INTO excel_imports(id,file_name,format_version) VALUES (1,'a.xlsx','pengajuan-v2'),(2,'b.xlsx','legacy')");
  await c.query("INSERT INTO import_groups(id,import_id,group_key,row_no,category_id) VALUES (3,1,'G',2,1),(4,2,'legacy',NULL,NULL)");
  await c.query("INSERT INTO import_items(id,group_id,row_no,name,qty,price) VALUES (5,3,7,'A',1,2),(6,4,3,'B',1,3)");
  await c.query("INSERT INTO import_errors(id,import_id,group_id,item_id,sheet_name,row_no,severity,message) VALUES (1,1,NULL,NULL,'global',NULL,'error','Global'),(2,1,3,NULL,'Pengajuan',2,'error','Group'),(3,1,3,5,'RAB',7,'error','Item'),(4,2,4,6,'RAB',3,'warning','Legacy')");
  await c.query('UPDATE import_errors SET import_id=2 WHERE id=3');await assert.rejects(()=>inspectImportErrors(c),/Data lama/);await c.query('UPDATE import_errors SET import_id=1 WHERE id=3');
  const before=await read(c,'SELECT * FROM import_errors ORDER BY id');
  assert.deepEqual(await upgradeImportErrors(c),{already:false,rows:4});
  assert.deepEqual(await read(c,'SELECT * FROM v_import_errors ORDER BY id'),before);
  assert.equal((await read(c,"SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'"))[0].n,37);
  assert.equal((await read(c,"SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='VIEW'"))[0].n,15);
  assert.deepEqual(await upgradeImportErrors(c),{already:true,rows:4});
  await assert.rejects(()=>c.query("INSERT INTO import_errors(severity,message) VALUES ('error','no parent')"));
  await assert.rejects(()=>c.query("INSERT INTO import_errors(import_id,group_id,severity,message) VALUES (1,3,'error','two parents')"));
  await assert.rejects(()=>c.query("INSERT INTO import_errors(item_id,severity,message) VALUES (99999,'error','orphan')"));
  const [loaded]=await normalizedQuery(c,'SELECT * FROM excel_imports WHERE id=?',[1]);const batch=JSON.parse(loaded.parsed_rows_json);assert.deepEqual(batch.globalErrors,['Global']);assert.deepEqual(batch.groups[0].items[0].errors,['Item']);
  // Save updated preview; error deletion must not touch a separate import.
  batch.globalErrors=[];batch.groups[0].errors=[];batch.groups[0].items[0].errors=[];
  await c.beginTransaction();await normalizedQuery(c,'UPDATE excel_imports SET parsed_rows_json=? WHERE id=?',[JSON.stringify(batch),1]);await c.commit();
  assert.equal((await read(c,'SELECT COUNT(*) n FROM v_import_errors WHERE import_id=1'))[0].n,0);
  assert.equal((await read(c,'SELECT COUNT(*) n FROM v_import_errors WHERE import_id=2'))[0].n,1);
  const [legacy]=await normalizedQuery(c,'SELECT * FROM excel_imports WHERE id=?',[2]);assert.equal(JSON.parse(legacy.parsed_rows_json)[0].level,'warning');
 }finally{if(created)await c.query(`DROP DATABASE \`${name}\``);await c.end();}
});
