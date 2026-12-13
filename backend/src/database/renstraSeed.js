import fs from 'node:fs';
import { runTransaction } from './db.js';
const rows=JSON.parse(fs.readFileSync(new URL('./renstra-2026-2027-si.json',import.meta.url),'utf8'));
const VERSION='renstra-2026-2027-si-v1';
const PREFIX='R2627SI';
export function initializeRenstra(){
  runTransaction(db=>{
    // Move previous single selections without changing the existing submission ID.
    db.prepare('INSERT IGNORE INTO submission_indicators(submission_id,indicator_id) SELECT id,indicator_id FROM submissions WHERE indicator_id IS NOT NULL').run();
    db.prepare('UPDATE submissions SET indicator_id=NULL WHERE indicator_id IS NOT NULL').run();
    db.exec("UPDATE budget_periods SET lpj_deadline=end_date, disbursement_start_date='', disbursement_end_date='' WHERE lpj_deadline<>end_date OR disbursement_start_date<>'' OR disbursement_end_date<>''");
    if(db.prepare('SELECT version FROM renstra_import_versions WHERE version=?').get(VERSION))return;
    const groups={goals:new Map(),strategies:new Map(),programs:new Map(),targets:new Map()};
    function ensure(table,map,key,parent,parentId,name,description){
      if(map.has(key))return map.get(key);
      const code=`${PREFIX}-${String(map.size+1).padStart(2,'0')}`;
      const where=parent?`${parent}=? AND code=?`:'code=?';
      const args=parent?[parentId,code]:[code];
      let id=db.prepare(`SELECT id FROM ${table} WHERE ${where}`).get(...args)?.id;
      if(!id)id=db.prepare(`INSERT INTO ${table} (${parent?parent+',':''}code,name,description) VALUES (${parent?'?,':''}?,?,?)`).run(...(parent?[parentId]:[]),code,name,description).lastInsertRowid;
      map.set(key,id);return id;
    }
    for(const r of rows){
      const g=ensure('master_goals',groups.goals,r.goal,null,null,r.goal,`Arah dan kebijakan strategis: ${r.policy||'-'}`);
      const s=ensure('master_strategies',groups.strategies,`${g}:${r.strategy}`,'goal_id',g,r.strategy,'Renstra 2026/2027 SI');
      const p=ensure('master_programs',groups.programs,`${s}:${r.program}`,'strategy_id',s,r.program,'Renstra 2026/2027 SI');
      const t=ensure('master_targets',groups.targets,String(p),'program_id',p,'Target 2026/2027 SI','Kelompok indikator per program; target masing-masing ada pada indikator.');
      const code=`${PREFIX}-${String(r.no).padStart(3,'0')}`;
      if(!db.prepare('SELECT id FROM master_indicators WHERE target_id=? AND code=?').get(t,code)){
        const value=typeof r.target==='number'?(r.percent?r.target*100:r.target):null;
        const description=`Leading Sektor (Eksekutor): ${r.sector||'-'}${typeof r.target==='string'?`\nTarget 2026/2027 SI: ${r.target}`:''}`;
        db.prepare('INSERT INTO master_indicators(target_id,code,name,unit,target_value,description) VALUES (?,?,?,?,?,?)').run(t,code,r.name,r.percent?'%':'',value,description);
      }
    }
    db.prepare('INSERT INTO renstra_import_versions(version) VALUES (?)').run(VERSION);
  });
}
