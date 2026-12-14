// Compatibility boundary: legacy API projections are read from normalized tables.
// SQL strings come only from application code; values remain bound parameters.
const removed = {
 units:['pagu_allocated'],users:['role','yayasan_category'],user_roles:['id','role','created_at'],role_permissions:['id','role'],budget_periods:['mandatory_total_percent','mandatory_total_amount','distributable_amount'],period_mandatory_expenses:['amount'],period_unit_allocations:['id','amount','created_at'],budget_categories:['name'],submissions:['category','source','total_amount','status','locked','phase','position_label','revision_note','completeness','completeness_note'],submission_items:['subtotal'],disbursements:['unit_id','funding_source','status_label','status_note','created_at','bkpu_note','bkpu_by','bkpu_at','yayasan_category','yayasan_by','yayasan_at','bendahara_actor'],lpjs:['disbursement_id','unit_id','title','extra_label','realisasi_belanja','silpa_amount','docs_summary','progress','doc_warn','itemized'],substitution_credits:['unit_id','period_id','amount'],excel_imports:['submission_id','total_rows','valid_rows','error_rows','warning_rows','total_valid_amount','parsed_rows_json'],notifications:['actions_json'],password_resets:['email']
};
const views = Object.keys(removed).filter(t=>!['excel_imports','notifications'].includes(t));
const viewPattern=new RegExp(`\\b(FROM|JOIN)\\s+(${views.join('|')})\\b`,'gi');
export function projectRead(sql){return sql.replace(viewPattern,(_,op,t)=>`${op} v_${t.toLowerCase()}`);}
const q=async (conn,sql,p=[]) => (await conn.query(sql,p))[0];
const first=async (conn,sql,p=[]) => (await q(conn,sql,p))[0];
const ident=s=>'`'+s.replaceAll('`','``')+'`';
// Split comma-separated static expressions, honoring nested calls and quotes.
export function splitExpressions(s){let result=[],start=0,depth=0,quote=null;for(let i=0;i<s.length;i++){let c=s[i];if(quote){if(c==='\\'){i++;continue;}if(c===quote){if(s[i+1]===quote){i++;continue;}quote=null;}continue;}if(["'",'"','`'].includes(c)){quote=c;continue;}if(c==='(')depth++;else if(c===')')depth--;else if(c===','&&depth===0){result.push(s.slice(start,i).trim());start=i+1;}}result.push(s.slice(start).trim());return result;}
function bindExpressions(expressions,params){let offset=0;const out=expressions.map(expr=>{const count=(expr.match(/\?/g)||[]).length;const args=params.slice(offset,offset+count);offset+=count;return {expr,args};});return {out,rest:params.slice(offset)};}
function literal(e){if(!e)return undefined;if(e.expr==='?')return e.args[0];if(/^COALESCE\(\?,\s*\w+\)$/i.test(e.expr))return e.args[0];if(/^NULL$/i.test(e.expr))return null;if(/^'.*'$/s.test(e.expr))return e.expr.slice(1,-1).replaceAll("''", "'");if(/^[-\d.]+$/.test(e.expr))return Number(e.expr);if(/^NOW\(\)$/i.test(e.expr))return new Date().toISOString().slice(0,19).replace('T',' ');throw new Error(`Unsupported derived expression: ${e.expr}`);}
const param=v=>({expr:'?',args:[v]});
async function category(conn,name,{nullable=false,legacy=false}={}){if(!name&&nullable)return null;let n=name;if(legacy&&!['Akademik','Non Akademik','Internal'].includes(n))n=n==='Akademik & Kurikulum'?'Akademik':'Non Akademik';const row=await first(conn,'SELECT id FROM activity_categories WHERE name=?',[n]);if(!row)throw new Error(`Kategori tidak dikenal: ${name}`);return row.id;}
async function primaryRole(conn,id,role){if(!role)return;await q(conn,'UPDATE user_roles SET is_primary=0 WHERE user_id=?',[id]);await q(conn,'INSERT INTO user_roles(user_id,role_code,is_primary) VALUES (?,?,1) ON DUPLICATE KEY UPDATE is_primary=1',[id,role]);}
async function approval(conn,id,stage,decision,note,actor,date){await q(conn,'INSERT INTO disbursement_approvals(disbursement_id,stage,actor_id,decision,note,decided_at) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE actor_id=VALUES(actor_id),decision=VALUES(decision),note=VALUES(note),decided_at=VALUES(decided_at)',[id,stage,actor??null,decision,note??'',date??null]);}
async function saveActions(conn,id,raw){const rows=JSON.parse(raw||'[]');if(!Array.isArray(rows))throw new Error('Format actions tidak valid');for(const [i,a] of rows.entries())await q(conn,'INSERT INTO notification_actions(notification_id,seq,label,target_url,style) VALUES (?,?,?,?,?)',[id,i,a.label,a.to??null,a.primary??null]);}
async function loadActions(conn,id){return (await q(conn,'SELECT label,target_url,style FROM notification_actions WHERE notification_id=? ORDER BY seq',[id])).map(a=>({label:a.label,...(a.target_url!==null?{to:a.target_url}:{}),...(a.style!==null?{primary:a.style}:{})}));}
async function saveImport(conn,id,raw){
 const batch=JSON.parse(raw);const legacy=Array.isArray(batch);if(!legacy&&batch.version!=='pengajuan-v2')throw new Error('Format import tidak dikenal');
 await q(conn,'DELETE e FROM import_errors e LEFT JOIN import_groups g ON g.id=e.group_id LEFT JOIN import_items i ON i.id=e.item_id LEFT JOIN import_groups ig ON ig.id=i.group_id WHERE COALESCE(e.import_id,g.import_id,ig.import_id)=?',[id]);await q(conn,'DELETE FROM import_groups WHERE import_id=?',[id]);
 await q(conn,'UPDATE excel_imports SET period_id=?,format_version=? WHERE id=?',[legacy?null:batch.periodId??null,legacy?'legacy':'pengajuan-v2',id]);
 for(const msg of legacy?[]:batch.globalErrors)await q(conn,"INSERT INTO import_errors(import_id,severity,message) VALUES (?,'error',?)",[id,msg]);
 const groups=legacy?[{key:'legacy',items:batch}]:batch.groups;
 for(const g of groups){
  const gi=(await q(conn,'INSERT INTO import_groups(import_id,group_key,row_no,title,pic,category_id,start_date,end_date,background,submission_id,imported_code,imported_status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[id,g.key,g.row??null,g.title??null,g.pic??null,await category(conn,g.category,{nullable:true}),g.start_date??null,g.end_date??null,g.background??null,g.imported?.id??null,g.imported?.code??null,g.imported?.status??null])).insertId;
  for(const msg of g.errors||[])await q(conn,"INSERT INTO import_errors(group_id,severity,message) VALUES (?,'error',?)",[gi,msg]);
  for(const it of g.items){const ii=(await q(conn,'INSERT INTO import_items(group_id,row_no,account_code,name,spec,spend_category,qty,unit,price,raw_price) VALUES (?,?,?,?,?,?,?,?,?,?)',[gi,it.row??null,it.code??null,it.name??null,it.spec??null,it.spend_category??null,it.qty??null,it.unit??null,it.price??null,it.rawPrice??null])).insertId;
   const issues=legacy?(it.level==='valid'?[]:[it.message]):it.errors||[];for(const msg of issues)await q(conn,"INSERT INTO import_errors(item_id,severity,message) VALUES (?,?,?)",[ii,legacy?it.level:'error',msg]);
  }
 }
}
async function loadImport(conn,row){
 const groups=await q(conn,'SELECT g.*,c.name category FROM import_groups g LEFT JOIN activity_categories c ON c.id=g.category_id WHERE import_id=? ORDER BY g.id',[row.id]);
 const allItems=await q(conn,'SELECT i.* FROM import_items i JOIN import_groups g ON g.id=i.group_id WHERE g.import_id=? ORDER BY i.id',[row.id]);
 const errors=await q(conn,'SELECT * FROM v_import_errors WHERE import_id=? ORDER BY id',[row.id]);
 const legacy=row.format_version==='legacy';const out=groups.map(g=>{const items=allItems.filter(i=>i.group_id===g.id).map(i=>{const issues=errors.filter(e=>e.item_id===i.id);const it={row:i.row_no,name:i.name,spec:i.spec,spend_category:i.spend_category,qty:i.qty,unit:i.unit,price:i.price,subtotal:issues.length?0:(legacy?i.qty*i.price:Math.round(i.qty*i.price))};return legacy?{...it,code:i.account_code,rawPrice:i.raw_price,level:issues[0]?.severity||'valid',message:issues[0]?.message||''}:{...it,errors:issues.map(e=>e.message)};});const ge=errors.filter(e=>e.group_id===g.id&&e.item_id===null).map(e=>e.message);return {key:g.group_key,row:g.row_no,title:g.title,category:g.category||'',pic:g.pic,start_date:g.start_date,end_date:g.end_date,background:g.background,errors:ge,items,total:items.reduce((a,i)=>a+i.subtotal,0),valid:!ge.length&&items.every(i=>!i.errors?.length),imported:g.submission_id||g.imported_code?{id:g.submission_id,code:g.imported_code,status:g.imported_status}:null};});
 const parsed=legacy?(out[0]?.items||[]):{version:'pengajuan-v2',periodId:row.period_id,periodLabel:(await first(conn,'SELECT label FROM budget_periods WHERE id=?',[row.period_id]))?.label,groups:out,globalErrors:errors.filter(e=>e.sheet_name==='global').map(e=>e.message)};
 const total=allItems.length,valid=legacy?parsed.filter(i=>i.level==='valid').length:out.filter(g=>g.valid).reduce((a,g)=>a+g.items.length,0),warnings=legacy?parsed.filter(i=>i.level==='warning').length:0;
 return {...row,submission_id:groups.find(g=>g.submission_id)?.submission_id??null,total_rows:total,valid_rows:valid,error_rows:total-valid-warnings,warning_rows:warnings,total_valid_amount:legacy?parsed.reduce((a,i)=>a+i.subtotal,0):out.filter(g=>g.valid).reduce((a,g)=>a+g.total,0),parsed_rows_json:JSON.stringify(parsed)};
}
async function setUnitPagu(conn,id,amount){if(amount===null||amount===undefined)return;amount=Number(amount);const p=await first(conn,"SELECT * FROM v_budget_periods WHERE status='aktif' ORDER BY id DESC LIMIT 1");if(!p||!p.distributable_amount){if(amount===0)return;throw new Error('Atur total pagu periode aktif terlebih dahulu.');}const percentage=amount*100/p.distributable_amount;const others=await first(conn,'SELECT COALESCE(SUM(percentage),0) AS n FROM period_unit_allocations WHERE period_id=? AND unit_id<>?',[p.id,id]);if(!Number.isFinite(percentage)||percentage<0||percentage+Number(others.n)>100.000001)throw new Error('Alokasi unit melebihi dana distribusi periode.');await q(conn,'INSERT INTO period_unit_allocations(period_id,unit_id,percentage) VALUES (?,?,?) ON DUPLICATE KEY UPDATE percentage=VALUES(percentage)',[p.id,id,percentage]);}
async function insert(conn,sql,params){
 const m=sql.match(/^\s*INSERT\s+(IGNORE\s+)?INTO\s+(\w+)\s*\(([^)]+)\)\s*VALUES\s*\((.*?)\)\s*(ON DUPLICATE KEY UPDATE[\s\S]*)?\s*$/is);if(!m||!removed[m[2].toLowerCase()])return q(conn,sql,params);
 const [,ignore,t0,columns,values,suffix]=m,t=t0.toLowerCase(),names=splitExpressions(columns).map(s=>s.replaceAll('`',''));const {out,rest}=bindExpressions(splitExpressions(values),params);if(rest.length||names.length!==out.length)throw new Error(`Unsupported INSERT ${t}`);const entries=Object.fromEntries(names.map((n,i)=>[n,out[i]]));const v=n=>literal(entries[n]);const kept=Object.fromEntries(Object.entries(entries).filter(([k])=>!removed[t].includes(k)));if(t==='users'){let cat=v('yayasan_category');if(!cat&&v('role')==='yayasan'){const email=v('email');cat=({'yayasan.akademik@adzkia.ac.id':'Akademik','yayasan.nonakademik@adzkia.ac.id':'Non Akademik','yayasan.internal@adzkia.ac.id':'Internal'})[email];}if(cat)kept.yayasan_category_id=param(await category(conn,cat));}
 if(t==='user_roles'||t==='role_permissions'){if(entries.role)kept.role_code=entries.role;}
 if(t==='user_roles'&&entries.role){const exists=await first(conn,'SELECT 1 FROM user_roles WHERE user_id=?',[v('user_id')]);kept.is_primary=param(exists?0:1);}
 if(t==='budget_categories'||t==='submissions'){const field=t==='submissions'?'category':'name';if(entries[field])kept.category_id=param(await category(conn,v(field),{legacy:true}));}
 if(t==='disbursements'){const cat=v('yayasan_category'); if(cat)kept.yayasan_category_id=param(await category(conn,cat,{legacy:true})); else if((v('funding_source')||'pagu')==='pagu'){const sub=await first(conn,'SELECT category_id FROM submissions WHERE id=?',[v('submission_id')]);if(sub)kept.yayasan_category_id=param(sub.category_id);}}
 if(t==='lpjs'&&entries.realisasi_belanja&&!v('itemized'))kept.legacy_realization=entries.realisasi_belanja;
 const ks=Object.keys(kept),vs=Object.values(kept);const result=await q(conn,`INSERT ${ignore||''}INTO ${t} (${ks.map(ident).join(',')}) VALUES (${vs.map(e=>e.expr).join(',')}) ${suffix||''}${t==='user_roles'&&!suffix?' ON DUPLICATE KEY UPDATE role_code=VALUES(role_code)':''}`,vs.flatMap(e=>e.args));const id=result.insertId||v('id');
 if(t==='users'&&entries.role)await primaryRole(conn,id,v('role'));
 if(t==='units'&&entries.pagu_allocated)await setUnitPagu(conn,id,v('pagu_allocated'));
 if(t==='notifications'&&entries.actions_json)await saveActions(conn,id,v('actions_json'));
 if(t==='excel_imports'&&entries.parsed_rows_json){await saveImport(conn,id,v('parsed_rows_json'));if(v('submission_id'))await q(conn,'UPDATE import_groups SET submission_id=? WHERE import_id=? AND group_key=\'legacy\'',[v('submission_id'),id]);}
 if(t==='disbursements'){
  if(v('bkpu_by')!=null||v('bkpu_at')!=null||v('status')==='ditolak'&&String(v('status_label')).includes('BKPU'))await approval(conn,id,'bkpu',v('status')==='ditolak'&&String(v('status_label')).includes('BKPU')?'reject':'approve',v('bkpu_note'),v('bkpu_by'),v('bkpu_at'));
  if(v('yayasan_by')!=null||v('yayasan_at')!=null||v('status')==='ditolak'&&String(v('status_label')).includes('Yayasan'))await approval(conn,id,'yayasan',v('status')==='ditolak'&&String(v('status_label')).includes('Yayasan')?'reject':'approve',v('status_note'),v('yayasan_by'),v('yayasan_at'));
  if(v('status')==='cair'||String(v('status_label')).includes('Bendahara')&&v('status')==='ditolak')await approval(conn,id,'bendahara',v('status')==='cair'?'approve':'reject',v('status_note'),null,v('disbursed_at'));
 }
 return result;
}
async function update(conn,sql,params){
 const m=sql.match(/^\s*UPDATE\s+(\w+)\s+SET\s+([\s\S]+?)\s+WHERE\s+([\s\S]+)$/i);if(!m||!removed[m[1].toLowerCase()])return q(conn,sql,params);
 const t=m[1].toLowerCase(),assign=splitExpressions(m[2]).map(s=>s.match(/^\s*`?(\w+)`?\s*=\s*([\s\S]+)$/));if(assign.some(a=>!a))throw new Error(`Unsupported UPDATE ${t}`);const {out,rest}=bindExpressions(assign.map(a=>a[2]),params);const entries=Object.fromEntries(assign.map((a,i)=>[a[1],out[i]]));const v=n=>literal(entries[n]);const kept=Object.fromEntries(Object.entries(entries).filter(([k])=>!removed[t].includes(k)));const has=k=>Object.hasOwn(entries,k);const id=rest[0];
 if(t==='users'&&has('yayasan_category')&&v('yayasan_category')!==undefined)kept.yayasan_category_id=param(await category(conn,v('yayasan_category'),{nullable:true}));
 if((t==='submissions'&&has('category'))||(t==='budget_categories'&&has('name'))){const n=v(t==='submissions'?'category':'name');if(n!=null)kept.category_id=param(await category(conn,n));}
 if(t==='disbursements'&&has('yayasan_category'))kept.yayasan_category_id=param(await category(conn,v('yayasan_category'),{nullable:true}));
 if(t==='lpjs'&&has('itemized')&&v('itemized')===1)kept.legacy_realization=param(null);
 let result={affectedRows:0,insertId:0};const ks=Object.keys(kept),vs=Object.values(kept);if(ks.length)result=await q(conn,`UPDATE ${t} SET ${ks.map((k,i)=>`${ident(k)}=${vs[i].expr}`).join(',')} WHERE ${m[3]}`,[...vs.flatMap(e=>e.args),...rest]);
 if(t==='users'&&has('role')&&v('role'))await primaryRole(conn,id,v('role'));
 if(t==='units'&&has('pagu_allocated'))await setUnitPagu(conn,id,v('pagu_allocated'));
 if(t==='excel_imports'){if(has('parsed_rows_json'))await saveImport(conn,id,v('parsed_rows_json'));else if(has('submission_id'))await q(conn,"UPDATE import_groups SET submission_id=? WHERE import_id=? AND group_key='legacy'",[v('submission_id'),id]);}
 if(t==='disbursements'&&has('status')){const state=v('status');let stage=has('bkpu_by')?'bkpu':has('yayasan_by')?'yayasan':'bendahara';const note=stage==='bkpu'?v('bkpu_note')||v('status_note'):v('status_note');const actor=stage==='bkpu'?v('bkpu_by'):stage==='yayasan'?v('yayasan_by'):v('bendahara_actor');await approval(conn,id,stage,state==='ditolak'?'reject':state==='proses'&&stage==='bendahara'?'pending':'approve',note,actor,new Date().toISOString().slice(0,19).replace('T',' '));}
 return result;
}
export async function normalizedQuery(conn,sql,params=[]){
 if(/^\s*SELECT\b/i.test(sql)){
  // Lock the base rows, not a view with scalar aggregates. All current locks use simple predicates.
  if(/FOR UPDATE\s*$/i.test(sql)){const lock=sql.match(/\bFROM\s+(units|budget_periods|disbursements|excel_imports|submissions)\s+([\s\S]+?)\s+FOR UPDATE\s*$/i);if(lock)await q(conn,`SELECT id FROM ${lock[1]} ${lock[2]} FOR UPDATE`,params);sql=sql.replace(/\s+FOR UPDATE\s*$/i,'');}
  const rows=await q(conn,projectRead(sql),params);
  if(/^\s*SELECT\s+\*\s+FROM\s+excel_imports\b/i.test(sql))return Promise.all(rows.map(row=>loadImport(conn,row)));
  if(/^\s*SELECT\s+\*\s+FROM\s+notifications\b/i.test(sql))return Promise.all(rows.map(async row=>({...row,actions_json:JSON.stringify(await loadActions(conn,row.id))})));
  return rows;
 }
 if(/^\s*INSERT\b/i.test(sql))return insert(conn,sql,params);
 if(/^\s*UPDATE\b/i.test(sql))return update(conn,sql,params);
 return q(conn,sql,params);
}
