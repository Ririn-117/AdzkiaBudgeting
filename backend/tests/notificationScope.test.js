import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { notificationScopeSql as scope, notificationScopeParams as params } from '../src/utils/notificationScope.js';
import { normalizedQuery } from '../src/database/normalizedQueries.js';
import { expectedSchema, compareSchema } from '../src/database/schemaAudit.js';
import { DatabaseSync } from 'node:sqlite';

function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE notifications(id INTEGER PRIMARY KEY, user_id INT, role_target TEXT, unit_id INT, is_read INT DEFAULT 0);
    INSERT INTO notifications(id,user_id,role_target,unit_id) VALUES
      (1,10,'unit_prodi',1), (2,20,'unit_prodi',2), (3,10,'unit_prodi',NULL),
      (4,NULL,'unit_prodi',NULL), (5,NULL,'bkpu',NULL), (6,90,NULL,NULL),
      (7,NULL,'unit_prodi',1), (8,NULL,'bendahara_kampus',NULL), (9,NULL,'yayasan',NULL),
      (10,NULL,'wakil_rektor_2',NULL), (11,NULL,'rektor',NULL), (12,NULL,'administrator',NULL);`);
  return db;
}
const u1 = {id:10,role:'unit_prodi',unit_id:1};
const u2 = {id:20,role:'unit_prodi',unit_id:2};
const ids = (db, user) => db.prepare(`SELECT id FROM notifications WHERE ${scope} ORDER BY id`).all(...params(user)).map(r=>r.id);
test('SQL scope isolates units and legacy personal notifications, preserves broadcast and all seven roles', () => {
  const db=fixture();
  try {
    assert.deepEqual(ids(db,u1),[1,3,4,7]);
    assert.deepEqual(ids(db,u2),[2,4]);
    assert.deepEqual(ids(db,{id:11,role:'unit_prodi',unit_id:1}),[1,4,7]);
    assert.deepEqual(ids(db,{id:12,role:'unit_prodi',unit_id:null}),[4]);
    for (const [role,id] of [['bkpu',5],['bendahara_kampus',8],['yayasan',9],['wakil_rektor_2',10],['rektor',11],['administrator',12]]) assert.deepEqual(ids(db,{id:50,role,unit_id:null}),[id]);
    assert.deepEqual(ids(db,{id:90,role:'yayasan',unit_id:null}),[6,9]);
  } finally {db.close();}
});
test('read-all, unread count, single read, delete use the same protected SQL scope', () => {
  const db=fixture();
  try {
    const count=()=>db.prepare(`SELECT COUNT(*) n FROM notifications WHERE is_read=0 AND ${scope}`).get(...params(u1)).n;
    assert.equal(count(),4);
    assert.equal(db.prepare(`UPDATE notifications SET is_read=1 WHERE id=? AND ${scope}`).run(2,...params(u1)).changes,0);
    assert.equal(db.prepare(`DELETE FROM notifications WHERE id=? AND ${scope}`).run(2,...params(u1)).changes,0);
    assert.equal(db.prepare(`UPDATE notifications SET is_read=1 WHERE ${scope}`).run(...params(u1)).changes,4);
    assert.equal(count(),0);
    assert.equal(db.prepare('SELECT is_read FROM notifications WHERE id=2').get().is_read,0);
    assert.equal(db.prepare(`DELETE FROM notifications WHERE id=? AND ${scope}`).run(3,...params(u1)).changes,1);
  } finally {db.close();}
});
test('normalized insert retains unit scope and stores notification actions separately',async()=>{
  const calls=[];const conn={async query(sql,args){calls.push({sql,args});return [{insertId:42,affectedRows:1}];}};
  await normalizedQuery(conn,'INSERT INTO notifications(user_id,role_target,unit_id,title,body,actions_json) VALUES (?,?,?,?,?,?)',[10,'unit_prodi',1,'Title','Body','[{"label":"Buka","to":"/abc"}]']);
  assert.match(calls[0].sql,/`unit_id`/);assert.doesNotMatch(calls[0].sql,/actions_json/);assert.deepEqual(calls[0].args,[10,'unit_prodi',1,'Title','Body']);assert.deepEqual(calls[1].args,[42,0,'Buka','/abc',null]);
});
test('all inbox endpoints and dashboard use shared scope; Bendahara consumes the array contract',()=>{
  const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
  const route=read('../src/routes/notifications.routes.js');
  assert.equal((route.match(/\$\{scopeSql\}/g)||[]).length,4);
  assert.match(read('../src/routes/dashboard.routes.js'),/WHERE is_read = 0 AND \$\{notificationScopeSql\}/);
  const page=read('../../src/pages/bendahara/BendaharaPages.jsx').split('export function BendaharaNotifikasi()')[1].split('export function BendaharaProfil()')[0];
  assert.match(page,/const list = await fetchNotifications\(\);\s*setItems\(list\)/);
  assert.match(page,/setError\(err\?\.message/);
  assert.doesNotMatch(page,/res\?\.notifications/);
  const disb=read('../src/routes/disbursements.routes.js');
  assert.equal((disb.match(/userId:r\.requested_by,roleTarget:U,unitId:r\.unit_id/g)||[]).length,6);
});
test('read-only schema audit detects missing physical columns, tables and views throughout canonical DDL',()=>{
  const ddl=fs.readFileSync(new URL('../src/database/schema3nf.sql',import.meta.url),'utf8');
  const expected=expectedSchema(ddl);
  assert.equal(expected.tables.size,39);assert.ok(expected.views.length>10);
  assert.ok(expected.tables.get('notifications').includes('unit_id'));
  assert.ok(expected.tables.get('users').includes('rank'));
  assert.ok(!expected.tables.get('notifications').includes('FOREIGN'));
  const tables=[...Array.from(expected.tables.keys(),table_name=>({table_name,table_type:'BASE TABLE'})),...expected.views.map(table_name=>({table_name,table_type:'VIEW'}))];
  const cols=Array.from(expected.tables).flatMap(([table_name,names])=>names.map(column_name=>({table_name,column_name})));
  const ok=compareSchema(ddl,tables,cols);assert.deepEqual(ok.missingColumns,[]);assert.deepEqual(ok.missingTables,[]);assert.deepEqual(ok.missingViews,[]);
  const drift=compareSchema(ddl,tables.filter(r=>!['v_users','notification_actions'].includes(r.table_name)),cols.filter(r=>!(r.table_name==='notifications'&&r.column_name==='unit_id')&&!(r.table_name==='users'&&r.column_name==='nip')));
  assert.deepEqual(drift.missingColumns,['users.nip','notifications.unit_id']);assert.deepEqual(drift.missingTables,['notification_actions']);assert.deepEqual(drift.missingViews,['v_users']);
});
