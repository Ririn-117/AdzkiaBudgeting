import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRegistrationRole, REGISTER_USER_SQL } from '../src/utils/registrationRole.js';
import { normalizedQuery } from '../src/database/normalizedQueries.js';
import { reportScope } from '../src/utils/reportScope.js';

for (const [role, category, id] of [
  ['yayasan:akademik','Akademik',1], ['yayasan:nonakademik','Non Akademik',2], ['yayasan:internal','Internal',3],
]) {
  test(`register ${role}: persists category FK and canonical role`, async () => {
    const r = resolveRegistrationRole(role);
    assert.deepEqual(r, { assignedRole:'yayasan', rank:`Yayasan - Bidang ${category}`, employmentStatus:'Pengurus Yayasan Adzkia', yayasanCategory:category });
    const calls = [];
    const conn = { async query(sql, args=[]) {
      calls.push({ sql,args });
      if (sql.startsWith('SELECT id FROM activity_categories')) {
        assert.deepEqual(args,[category]);
        return [[{id}]];
      }
      return [{insertId:42,affectedRows:1}];
    } };
    await normalizedQuery(conn, REGISTER_USER_SQL, ['newuser','newuser@adzkia.ac.id','hash','Test','198001012010011001','1987654321',r.rank,r.employmentStatus,r.assignedRole,null,'pending',r.yayasanCategory]);
    const write = calls.find(x=>x.sql.startsWith('INSERT INTO users'));
    assert.match(write.sql,/`yayasan_category_id`/);
    assert.doesNotMatch(write.sql,/`yayasan_category`|`role`/);
    assert.deepEqual(write.args,['newuser','newuser@adzkia.ac.id','hash','Test','198001012010011001','1987654321',r.rank,r.employmentStatus,null,'pending',id]);
    assert.ok(calls.some(x=>x.sql.startsWith('INSERT INTO user_roles') && x.args[0]===42 && x.args[1]==='yayasan'));
    assert.deepEqual(reportScope({role:'yayasan',yayasan_category:category}).disbursementParams,[category]);
  });
}
for (const role of ['unit_prodi','bkpu','wakil_rektor_2','bendahara_kampus','rektor']) {
  test(`register ${role}: no division required`, ()=>assert.deepEqual(resolveRegistrationRole(role),{assignedRole:role,rank:'',employmentStatus:'',yayasanCategory:null}));
}
test('legacy omitted role stays unit_prodi',()=>assert.equal(resolveRegistrationRole(undefined).assignedRole,'unit_prodi'));
test('registration rejects admin, missing division, unknown role and prototype keys',()=>{
  for(const value of ['administrator','yayasan','yayasan:wrong','constructor','__proto__',{},[]]) assert.ok(resolveRegistrationRole(value).error);
});
