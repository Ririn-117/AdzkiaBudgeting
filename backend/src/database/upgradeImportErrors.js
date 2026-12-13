// Only used offline. MySQL DDL commits implicitly; the old table remains until verification.
import fs from 'node:fs';
const schema=fs.readFileSync(new URL('./schema3nf.sql',import.meta.url),'utf8');
const ddl=schema.split('\n').find(s=>s.startsWith('CREATE TABLE IF NOT EXISTS import_errors '));
const view=schema.split('\n').find(s=>s.startsWith('CREATE OR REPLACE VIEW v_import_errors '));
const read=async(c,s,p=[])=>(await c.query(s,p))[0];
const count=async(c,s)=>Number((await read(c,s))[0].n);
const projection=view.slice(view.indexOf(' AS SELECT ')+4);
const next='import_errors_3nf_next', prev='import_errors_3nf_previous';
export async function inspectImportErrors(c){
 const tables=await read(c,"SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
 const names=tables.map(t=>t.name);
 if(names.includes(next)||names.includes(prev))throw new Error('Tabel staging/previous ditemukan. Ikuti pemulihan FINALISASI_3NF.md; jangan hapus otomatis.');
 if((![37,39].includes(names.length)||(names.length===39&&!['submission_indicators','renstra_import_versions'].every(t=>names.includes(t))))||!['import_errors','import_groups','import_items','excel_imports'].every(t=>names.includes(t)))throw new Error('Target bukan database 3NF 37/39 tabel yang diharapkan.');
 const cols=await read(c,"SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='import_errors'");
 const colnames=cols.map(r=>r.name);
 if(!colnames.includes('sheet_name')){
  if(colnames.length!==6||!['id','import_id','group_id','item_id','severity','message'].every(n=>colnames.includes(n)))throw new Error('Struktur import_errors tidak dikenal.');
  if(!await count(c,"SELECT COUNT(*) n FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='import_errors' AND CONSTRAINT_TYPE='CHECK'"))throw new Error('CHECK constraint tidak ditemukan; server tidak kompatibel.');
  if(await count(c,'SELECT COUNT(*) n FROM import_errors WHERE (import_id IS NOT NULL)+(group_id IS NOT NULL)+(item_id IS NOT NULL)<>1'))throw new Error('Terdapat referensi error yang tidak valid.');
  return {already:true,rows:await count(c,'SELECT COUNT(*) n FROM import_errors')};
 }
 if(colnames.length!==8||!['id','import_id','group_id','item_id','sheet_name','row_no','severity','message'].every(n=>colnames.includes(n)))throw new Error('Struktur import_errors lama tidak dikenal.');
 const mismatches=await read(c,`SELECT e.id FROM import_errors e
 LEFT JOIN excel_imports x ON x.id=e.import_id LEFT JOIN import_groups g ON g.id=e.group_id
 LEFT JOIN import_items i ON i.id=e.item_id LEFT JOIN import_groups ig ON ig.id=i.group_id
 WHERE x.id IS NULL OR (e.item_id IS NOT NULL AND (i.id IS NULL OR ig.id IS NULL OR NOT(e.group_id <=> i.group_id) OR NOT(e.import_id <=> ig.import_id) OR BINARY e.sheet_name<>'RAB' OR NOT(e.row_no <=> i.row_no)))
 OR (e.item_id IS NULL AND e.group_id IS NOT NULL AND (g.id IS NULL OR NOT(e.import_id <=> g.import_id) OR BINARY e.sheet_name<>'Pengajuan' OR NOT(e.row_no <=> g.row_no)))
 OR (e.item_id IS NULL AND e.group_id IS NULL AND (BINARY e.sheet_name<>'global' OR e.row_no IS NOT NULL)) LIMIT 20`);
 if(mismatches.length)throw new Error(`Data lama tidak cocok dengan referensi induk; migrasi dihentikan. ID error: ${mismatches.map(r=>r.id).join(', ')}`);
 return {already:false,rows:await count(c,'SELECT COUNT(*) n FROM import_errors')};
}
export async function upgradeImportErrors(c){
 const state=await inspectImportErrors(c);
 if(state.already){await c.query(view);return state;}
 // No other app/DDL writer may operate while this script runs.
 let staged=false,swapped=false;
 try{
  const [meta]=await read(c,"SELECT AUTO_INCREMENT AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='import_errors'");
  await c.query(ddl.replace('IF NOT EXISTS import_errors ',`${next} `));staged=true;
  // A real constraint test prevents a server silently ignoring CHECK from being accepted.
  let enforced=false;
  try{await c.query(`INSERT INTO ${next}(id,severity,message) VALUES (-1,'error','constraint probe')`);}catch(err){if([3819,4025].includes(Number(err.errno)))enforced=true;else throw err;}
  if(!enforced)throw new Error('Server tidak menegakkan CHECK constraint. Upgrade dibatalkan.');
  await c.query(`INSERT INTO ${next}(id,import_id,group_id,item_id,severity,message)
 SELECT id,CASE WHEN item_id IS NULL AND group_id IS NULL THEN import_id ELSE NULL END,
 CASE WHEN item_id IS NULL THEN group_id ELSE NULL END,item_id,severity,message FROM import_errors`);
  if(meta?.n!=null){const n=Number(meta.n);if(!Number.isSafeInteger(n)||n<1)throw new Error('AUTO_INCREMENT tidak valid');await c.query(`ALTER TABLE ${next} AUTO_INCREMENT=${n}`);}
  const newSelect=projection.replace('FROM import_errors e',`FROM ${next} e`).replace(/;\s*$/,'');
  const n=await count(c,`SELECT COUNT(*) n FROM ${next}`);
  if(n!==state.rows||n!==await count(c,'SELECT COUNT(*) n FROM import_errors'))throw new Error('Jumlah error berubah selama migrasi.');
  const bad=await count(c,`SELECT COUNT(*) n FROM import_errors o LEFT JOIN (${newSelect}) p ON p.id=o.id WHERE p.id IS NULL OR NOT(o.import_id <=> p.import_id) OR NOT(o.group_id <=> p.group_id) OR NOT(o.item_id <=> p.item_id) OR NOT(BINARY o.sheet_name <=> BINARY p.sheet_name) OR NOT(o.row_no <=> p.row_no) OR NOT(BINARY o.severity <=> BINARY p.severity) OR NOT(BINARY o.message <=> BINARY p.message)`);
  if(bad)throw new Error('Proyeksi baru berbeda dari data asli.');
  // Atomic table swap; old table remains available if view creation fails.
  await c.query(`RENAME TABLE import_errors TO ${prev}, ${next} TO import_errors`);swapped=true;
  await c.query(view);
  if(await count(c,'SELECT COUNT(*) n FROM v_import_errors')!==n)throw new Error('Verifikasi view gagal.');
  await c.query(`DROP TABLE ${prev}`);
  return {already:false,rows:n};
 }catch(e){if(staged&&!swapped)try{await c.query(`DROP TABLE ${next}`);}catch{}throw e;}
}
