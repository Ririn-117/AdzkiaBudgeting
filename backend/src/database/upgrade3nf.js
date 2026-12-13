// Offline, explicit backup first. No secret/dump is written to the repository.
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { inspectImportErrors,upgradeImportErrors } from './upgradeImportErrors.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
const root=fs.realpathSync(fileURLToPath(new URL('../../..',import.meta.url)));
const argv=process.argv.slice(2);
if(!(argv.length===1&&argv[0]==='--check')&&!(argv.length===2&&argv[0]==='--backup-dir'&&argv[1]))throw new Error('Gunakan --check atau --backup-dir /lokasi/backup-baru-di-luar-repo');
if(!/^[A-Za-z0-9_]+$/.test(env.dbName))throw new Error('Nama database tidak valid.');
const cfg={host:env.dbHost,port:env.dbPort,user:env.dbUser,password:env.dbPassword,database:env.dbName};
function inside(p,parent){const rel=path.relative(parent,p);return rel===''||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel));}
function option(v){return '"'+String(v).replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('\n','\\n').replaceAll('\r','\\r')+'"';}
async function backup(dir,conn,serverVersion){
 const parent=fs.realpathSync(path.dirname(path.resolve(dir)));dir=path.join(parent,path.basename(path.resolve(dir)));
 if(inside(dir,root)||inside(dir,path.resolve(env.uploadDir)))throw new Error('Backup harus berada di luar repo dan direktori upload.');
 fs.mkdirSync(dir,{mode:0o700}); // fail if target exists
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'adzkia-backup-'));
 const conf=path.join(temp,'client.cnf');
 try{
  fs.writeFileSync(conf,`[client]\nhost=${option(env.dbHost)}\nport=${env.dbPort}\nuser=${option(env.dbUser)}\npassword=${option(env.dbPassword)}\n`,{mode:0o600});
  const xampp='/Applications/XAMPP/xamppfiles/bin/mysqldump';
  const bin=process.env.MYSQLDUMP_BIN||(fs.existsSync(xampp)?xampp:'mysqldump');
  const dump=path.join(dir,'database.sql');
  const runDump=(events,mode)=>{
   const fd=fs.openSync(dump,mode,0o600);
   try{return spawnSync(bin,[`--defaults-extra-file=${conf}`,'--protocol=TCP','--single-transaction','--quick','--skip-lock-tables','--routines',events?'--events':'--skip-events','--triggers',env.dbName],{stdio:['ignore',fd,'pipe'],encoding:'utf8'});}finally{fs.closeSync(fd);}
  };
  let eventsIncluded=true;
  let proc=runDump(true,'wx');
  if(proc.stderr)process.stderr.write(proc.stderr);
  if(!proc.error&&proc.status!==0&&/MariaDB/i.test(serverVersion)&&/1577/.test(proc.stderr||'')&&/event scheduler is disabled/i.test(proc.stderr||'')){
   // MariaDB may reject SHOW EVENTS and information_schema.EVENTS when the scheduler is disabled.
   // Only omit events if the underlying catalog can be read and proves this database has none.
   let eventCount;
   try{const [[row]]=await conn.query('SELECT COUNT(*) AS n FROM mysql.event WHERE db = ?',[env.dbName]);eventCount=Number(row.n);}catch(e){throw new Error('Tidak dapat memverifikasi mysql.event. Backup dihentikan; tidak ada migrasi. '+e.message);}
   if(eventCount!==0)throw new Error('Database memiliki event atau jumlah event tidak dapat dipastikan. Backup tanpa event tidak aman; tidak ada migrasi.');
   console.log('MariaDB Event Scheduler nonaktif; mysql.event terverifikasi kosong untuk database ini. Mengulang backup dengan --skip-events.');
   eventsIncluded=false;
   proc=runDump(false,'w');
   if(proc.stderr)process.stderr.write(proc.stderr);
  }
  if(proc.error||proc.status!==0||fs.statSync(dump).size===0)throw new Error('mysqldump gagal. Tidak ada migrasi. Periksa executable/izin database; backup parsial jangan digunakan.');
  if(fs.existsSync(env.uploadDir))fs.cpSync(env.uploadDir,path.join(dir,'uploads'),{recursive:true,errorOnExist:true,force:false});
  const hash=createHash('sha256');await pipeline(fs.createReadStream(dump),hash);
  fs.writeFileSync(path.join(dir,'BACKUP_INFO.json'),JSON.stringify({database:env.dbName,createdAt:new Date().toISOString(),sha256:hash.digest('hex'),eventsIncluded,eventsOmissionReason:eventsIncluded?null:'MariaDB scheduler disabled; mysql.event verified zero for target database',uploadDir:env.uploadDir,uploadsCopied:fs.existsSync(env.uploadDir)},null,2),{mode:0o600});
  console.log('Backup tersimpan:',dir);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
}
let conn;
try{
 conn=await mysql.createConnection(cfg);
 const [[identity]]=await conn.query('SELECT DATABASE() AS db,VERSION() AS version');console.log('Target:',identity.db,'Server:',identity.version);
 if(identity.db!==env.dbName)throw new Error('Database tidak cocok.');
 const state=await inspectImportErrors(conn);console.log('Preflight:',state);
 if(argv[0]==='--backup-dir'){
  const [[lock]]=await conn.query("SELECT GET_LOCK(CONCAT(DATABASE(),':import_errors_3nf'),0) AS acquired");if(Number(lock.acquired)!==1)throw new Error('Migrasi lain berjalan.');
  try{await backup(argv[1],conn,identity.version);const result=await upgradeImportErrors(conn);console.log('Upgrade selesai:',result);}finally{await conn.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(),':import_errors_3nf'))");}
 }
}catch(e){console.error('Dihentikan:',e.message);process.exitCode=1;}finally{if(conn)await conn.end();}
