import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unitIdentity } from '../src/utils/unitIdentity.js';

test('library user identity comes from the account, not PGMI', () => {
  const user = { name: 'Pengguna Perpustakaan', unit_name: 'Perpustakaan', unit_code: 'unit-perpustakaan', parent_faculty: 'Rektorat', rank: '' };
  assert.deepEqual(unitIdentity(user), { name:'Pengguna Perpustakaan', unitName:'Perpustakaan', faculty:'Rektorat', code:'unit-perpustakaan', unitLabel:'Perpustakaan', unitMeta:'PERPUSTAKAAN', position:'Pengusul RKAT', initial:'P' });
});
test('PGMI still displays PGMI only when the actual unit is PGMI', () => {
  const info = unitIdentity({ name:'Pengguna PGMI', unit_name:'Program Studi Pendidikan Guru Madrasah Ibtidaiyah (PGMI)', unit_code:'prodi-pgmi', parent_faculty:'Fakultas Tarbiyah & Keguruan' });
  assert.equal(info.unitLabel,'Prodi PGMI');
  assert.equal(info.unitMeta,'PGMI');
});
test('missing data never falls back to another account', () => {
  for (const user of [undefined, {}, { name:' ', unit_name:' ', rank:' ', unit_code:null }]) {
    const info = unitIdentity(user);
    assert.equal(info.unitName,'Unit belum terhubung');
    assert.equal(info.name,'Pengguna');
    assert.equal(info.position,'Pengusul RKAT');
    assert.equal(info.faculty,'');
  }
});
test('changing accounts recomputes identity independently', () => {
  const a = unitIdentity({name:'A',unit_name:'Perpustakaan'});
  const b = unitIdentity({name:'B',unit_name:'Biro Keuangan'});
  assert.equal(a.unitLabel,'Perpustakaan');
  assert.equal(b.unitLabel,'Biro Keuangan');
});
test('active Unit identity views no longer reference sample account', () => {
  for (const path of ['components/layout/Topbar.jsx','components/layout/Sidebar.jsx','pages/unit/UnitDashboard.jsx','pages/unit/Profil.jsx','pages/unit/PengajuanImport.jsx','services/unitService.js']) {
    const code = readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
    assert.doesNotMatch(code,/PROFILE\.|PROFILE_FORM\.|AUDIT_LOG|PGMI|8871092831|Dr\. Rahmat/ , path);
  }
});
