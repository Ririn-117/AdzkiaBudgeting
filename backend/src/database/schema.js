import fs from 'node:fs';
import { initializeRenstra } from './renstraSeed.js';
import { initializeSchemaObjects } from './renstraSchemaUpgrade.js';
import { getDb } from './db.js';
import { ROLE_LABELS } from '../config/constants.js';
export const MYSQL_SCHEMA_DDL=fs.readFileSync(new URL('./schema3nf.sql',import.meta.url),'utf8');
export function initSchema({seedRenstra=true}={}){
 const db=getDb();
 if(db.prepare("SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='role'").get()) throw new Error('Database lama terdeteksi. Gunakan DB_NAME baru dan script migrate:3nf; database lama tidak diubah.');
 if(db.prepare("SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='import_errors' AND COLUMN_NAME='sheet_name'").get()) throw new Error('Skema 3NF lama terdeteksi. Hentikan backend dan jalankan npm run upgrade:3nf -- --backup-dir /path/backup sebelum menjalankan server.');
 if(db.prepare("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('import_errors_3nf_next','import_errors_3nf_previous')").get()) throw new Error('Migrasi import_errors belum selesai. Periksa panduan pemulihan di documentation/database/FINALISASI_3NF.md.');
 initializeSchemaObjects(db, MYSQL_SCHEMA_DDL);
 if(!db.prepare("SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='import_errors' AND CONSTRAINT_TYPE='CHECK'").get()) throw new Error('Server database tidak mendukung CHECK constraint import_errors. Gunakan MySQL 8.0.16+ atau MariaDB yang mendukung CHECK.');
 for(const [code,label] of Object.entries(ROLE_LABELS)) db.prepare('INSERT IGNORE INTO roles(code,label) VALUES (?,?)').run(code,label);
 for(const name of ['Akademik','Non Akademik','Internal']) db.prepare('INSERT IGNORE INTO activity_categories(name) VALUES (?)').run(name);
 for(const row of [['draft','draft',1],['bkpu_review','verifikasi',0],['revisi_unit','revisi',1],['wr2_review','verifikasi',0],['yayasan_review','verifikasi',0],['approved','disetujui',1],['rejected','ditolak',0]]) db.prepare('INSERT IGNORE INTO workflow_stages(code,status,is_editable) VALUES (?,?,?)').run(...row);
 if(seedRenstra) initializeRenstra();
}
