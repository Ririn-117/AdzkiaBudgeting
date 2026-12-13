import test from 'node:test';
import assert from 'node:assert/strict';
import { upgradeRenstraSchema, initializeSchemaObjects } from '../src/database/renstraSchemaUpgrade.js';
const userColumns = ['nidn','nip','rank','employment_status','phone','twofa_enabled','whatsapp_notif','revisi_notif','photo_url','signature_url','yayasan_category_id'].map(c => `users.${c}`);
const allColumns = [...userColumns,'notifications.unit_id','submissions.program_id','submissions.indicator_id','budget_periods.lpj_deadline','budget_periods.disbursement_start_date','budget_periods.disbursement_end_date'];
function mockDb(existing = []) {
  const columns = new Set(existing), calls = [];
  return { columns, calls, prepare(sql) {
    assert.match(sql, /information_schema\.COLUMNS/);
    return { get(table, column) { return columns.has(`${table}.${column}`) ? { present: 1 } : undefined; } };
  }, exec(sql) {
    calls.push(sql);
    const alter = sql.match(/^ALTER TABLE (\w+) ADD COLUMN `?(\w+)`?/);
    if (alter) {
      const key = `${alter[1]}.${alter[2]}`;
      assert.ok(!columns.has(key), 'must not add existing column');
      columns.add(key);
    }
  }};
}
test('existing database missing indicator_id receives only that nullable FK', () => {
  const db = mockDb(allColumns.filter(c => c !== 'submissions.indicator_id'));
  assert.deepEqual(upgradeRenstraSchema(db), ['submissions.indicator_id']);
  assert.match(db.calls[0], /ADD COLUMN indicator_id INT DEFAULT NULL, ADD FOREIGN KEY \(indicator_id\) REFERENCES master_indicators\(id\) ON DELETE SET NULL/);
  assert.deepEqual(upgradeRenstraSchema(db), []);
  assert.equal(db.calls.length, 1);
});
test('older database missing both strategic columns and legacy dates is upgraded without dropping or resetting rows', () => {
  const db = mockDb();
  assert.deepEqual(upgradeRenstraSchema(db), allColumns);
  assert.equal(db.calls.length, allColumns.length);
  for (const sql of db.calls) assert.match(sql, /^ALTER TABLE \w+ ADD COLUMN /);
  assert.deepEqual(upgradeRenstraSchema(db), []);
});
test('current installation makes no ALTER TABLE calls', () => {
  const db = mockDb(allColumns);
  assert.deepEqual(upgradeRenstraSchema(db), []);
  assert.deepEqual(db.calls, []);
});
test('creates physical tables, migrates missing columns, then recreates views', () => {
  const db = mockDb(allColumns.filter(c => c !== 'submissions.indicator_id'));
  initializeSchemaObjects(db, 'CREATE TABLE IF NOT EXISTS submissions (id INT);\nCREATE OR REPLACE VIEW v_submissions AS SELECT s.* FROM submissions s;');
  assert.match(db.calls[0], /^CREATE TABLE/);
  assert.match(db.calls[1], /^ALTER TABLE submissions ADD COLUMN indicator_id/);
  assert.match(db.calls[2], /^CREATE OR REPLACE VIEW/);
  assert.equal(db.calls.length, 3);
});


test('existing users without nip get nullable unique column before v_users is rebuilt', () => {
  const db = mockDb(allColumns.filter(c => c !== 'users.nip'));
  initializeSchemaObjects(db, 'CREATE TABLE IF NOT EXISTS users (id INT);\nCREATE OR REPLACE VIEW v_users AS SELECT u.* FROM users u;');
  assert.match(db.calls[1], /ALTER TABLE users ADD COLUMN nip VARCHAR\(100\) DEFAULT NULL, ADD UNIQUE KEY uq_users_nip \(nip\)/);
  assert.match(db.calls[2], /^CREATE OR REPLACE VIEW v_users/);
  assert.deepEqual(upgradeRenstraSchema(db), []);
});

test('profile migration uses escaped rank and never updates existing user rows', () => {
  const db = mockDb(allColumns.filter(c => !userColumns.includes(c)));
  assert.deepEqual(upgradeRenstraSchema(db), userColumns);
  assert.ok(db.calls.some(sql => sql.includes('ADD COLUMN `rank` VARCHAR(150)')));
  assert.ok(db.calls.every(sql => /^ALTER TABLE users ADD COLUMN /.test(sql)));
  assert.deepEqual(upgradeRenstraSchema(db), []);
});

 test('existing notifications receive nullable unit FK, preserving all existing rows', () => {
  const db = mockDb(allColumns.filter(c => c !== 'notifications.unit_id'));
  assert.deepEqual(upgradeRenstraSchema(db), ['notifications.unit_id']);
  assert.match(db.calls[0], /^ALTER TABLE notifications ADD COLUMN unit_id INT DEFAULT NULL, ADD FOREIGN KEY \(unit_id\) REFERENCES units\(id\) ON DELETE SET NULL$/);
  assert.deepEqual(upgradeRenstraSchema(db), []);
  assert.equal(db.calls.length, 1);
});
