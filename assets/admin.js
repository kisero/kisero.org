/* Private admin hub on alarm.html: sail plans per trip and the maintenance log.
   The capability in the URL hash is checked by the API, then kept on this device. */
(()=>{
'use strict';
const API='https://6zdivjvubh.execute-api.eu-north-1.amazonaws.com';
const $=id=>document.getElementById(id),A=window.KiseroAdmin,t=s=>window.KiseroI18n?KiseroI18n.t(s):s;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const CATEGORIES=[['engine','Engine'],['rigging','Rigging'],['sails','Sails'],['hull','Hull & antifouling'],['electrical','Electrical'],['electronics','Electronics'],['plumbing','Plumbing'],['safety','Safety gear'],['other','Other']];
const categoryName=v=>(CATEGORIES.find(c=>c[0]===v)||[v,v])[1];
const today=()=>new Date().toISOString().slice(0,10);
const fromHash=location.hash.slice(1);
let entries=[],editingId=null;

// The API briefly refuses bursts (HTTP 429/503) when a page opens; retry a few times.
async function send(url,options={}){
  for(let attempt=0;;attempt++){
    const response=await fetch(url,{cache:'no-store',...options});
    if(![429,500,502,503].includes(response.status)||attempt>=3)return response;
    await new Promise(r=>setTimeout(r,1500*(attempt+1)));
  }
}
async function api(path,options={}){
  const response=await send(API+path,{...options,headers:{...A.headers(),...(options.headers||{})}});
  if(response.status===401){A.forget();throw Error('This private link is not valid. Open the current one again.');}
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(body.error||'The boat service did not accept the request.');
  return body;
}

async function unlock(){
  if(A.valid(fromHash))A.remember(fromHash);
  if(!A.available()){$('admin-sections').hidden=true;return;}
  try{await api('/v1/admin/session');}
  catch(error){$('admin-status').textContent=error.message;$('admin-sections').hidden=true;return;}
  $('admin-sections').hidden=false;
  $('admin-status').textContent='This device can edit sail plans and the maintenance log.';
  await loadMaintenance();loadTrips();
}

async function loadTrips(){
  const list=$('trip-plan-list');list.replaceChildren(el('p','admin-muted','Loading trips…'));
  try{
    const response=await send(API+'/v1/trips');if(!response.ok)throw Error();
    const trips=(await response.json()).trips||[];
    list.replaceChildren();
    if(!trips.length){list.append(el('p','admin-muted','No trips recorded yet.'));return;}
    for(const trip of trips){
      const row=el('div','admin-row'),info=el('div'),status=el('span','admin-badge','…');
      info.append(el('strong','',`${trip.start.slice(0,10)} · ${trip.start.slice(11,16)}–${trip.end.slice(11,16)}`),el('span','admin-muted',` · ${Number(trip.distanceNm).toFixed(1)} nm`));
      const actions=el('div','admin-actions');
      const view=el('a','',t('View'));view.href=`logbook-v2.html?id=${encodeURIComponent(trip.id)}`;
      const edit=el('a','admin-primary',t('Edit sail plan'));edit.href=`logbook-v2.html?id=${encodeURIComponent(trip.id)}&edit=1`;
      actions.append(status,view,edit);row.append(info,actions);list.append(row);
      send(`${API}/v1/sail-plans/${encodeURIComponent(trip.id)}`).then(async r=>{
        if(r.status===404){status.textContent=t('No sail plan');status.dataset.state='empty';return;}
        const plan=await r.json();const n=(plan.changes||[]).length;status.textContent=plan.example?t('Illustrative'):`${n} ${t(n===1?'change':'changes')}`;status.dataset.state=plan.example?'empty':'ok';
      }).catch(()=>{status.textContent='—';});
    }
  }catch{list.replaceChildren(el('p','admin-error','Trips could not be loaded.'));}
}

function fillForm(entry){
  editingId=entry?.id||null;
  $('m-date').value=entry?.date||today();$('m-category').value=entry?.category||'engine';$('m-title').value=entry?.title||'';$('m-notes').value=entry?.notes||'';
  $('m-hours').value=entry?.engineHours??'';$('m-cost').value=entry?.costEur??'';$('m-due').value=entry?.nextDue||'';
  $('m-submit').textContent=editingId?'Save changes':'Add entry';$('m-cancel').hidden=!editingId;
}
function renderMaintenance(){
  const list=$('maintenance-list'),filter=$('m-filter').value;list.replaceChildren();
  const soon=Date.now()+30*86400000;
  const due=entries.filter(e=>e.nextDue&&Date.parse(e.nextDue)<=soon).sort((a,b)=>a.nextDue.localeCompare(b.nextDue));
  const box=$('maintenance-due');box.replaceChildren();box.hidden=!due.length;
  if(due.length){box.append(el('strong','','Due within 30 days'));for(const e of due){const overdue=Date.parse(e.nextDue)<Date.parse(today());box.append(el('div',overdue?'admin-error':'',`${e.nextDue}${overdue?' · overdue':''} · ${categoryName(e.category)} · ${e.title}`));}}
  const rows=entries.filter(e=>!filter||e.category===filter);
  $('maintenance-count').textContent=`${rows.length} ${rows.length===1?'entry':'entries'}`;
  if(!rows.length){list.append(el('p','admin-muted','No maintenance entries yet.'));return;}
  for(const e of rows){
    const row=el('article','maintenance-entry'+(editingId===e.id?' selected':''));
    const head=el('div','maintenance-head');head.append(el('time','',e.date),el('span','admin-badge',categoryName(e.category)),el('strong','',e.title));
    row.append(head);
    const facts=[e.engineHours!=null?`${e.engineHours} engine h`:'',e.costEur!=null?`€${Number(e.costEur).toFixed(2)}`:'',e.nextDue?`next due ${e.nextDue}`:''].filter(Boolean);
    if(facts.length)row.append(el('div','admin-muted',facts.join(' · ')));
    if(e.notes)row.append(el('p','maintenance-notes',e.notes));
    const actions=el('div','admin-actions'),edit=el('button','', 'Edit'),remove=el('button','admin-delete','Delete');
    edit.type=remove.type='button';
    edit.onclick=()=>{fillForm(e);renderMaintenance();$('maintenance-form').scrollIntoView({behavior:'smooth',block:'start'});};
    remove.onclick=async()=>{remove.disabled=true;try{const log=await api('/v1/maintenance',{method:'POST',body:JSON.stringify({action:'delete',id:e.id})});entries=log.entries;if(editingId===e.id)fillForm(null);$('m-message').textContent='Entry deleted.';renderMaintenance();}catch(error){$('m-message').textContent=error.message;remove.disabled=false;}};
    actions.append(edit,remove);row.append(actions);list.append(row);
  }
}
async function loadMaintenance(){
  try{entries=(await api('/v1/maintenance')).entries||[];renderMaintenance();}
  catch(error){$('maintenance-list').replaceChildren(el('p','admin-error',error.message));}
}
function setupMaintenance(){
  const select=$('m-category'),filter=$('m-filter');
  for(const [value,label] of CATEGORIES){select.append(new Option(label,value));filter.append(new Option(label,value));}
  fillForm(null);
  filter.onchange=renderMaintenance;
  $('m-cancel').onclick=()=>{fillForm(null);$('m-message').textContent='';renderMaintenance();};
  $('maintenance-form').onsubmit=async event=>{
    event.preventDefault();
    const num=id=>$(id).value===''?null:Number($(id).value);
    const entry={id:editingId||crypto.randomUUID().replace(/-/g,''),date:$('m-date').value,category:$('m-category').value,title:$('m-title').value,notes:$('m-notes').value,engineHours:num('m-hours'),costEur:num('m-cost'),nextDue:$('m-due').value||null};
    $('m-submit').disabled=true;$('m-message').textContent='Saving…';
    try{const log=await api('/v1/maintenance',{method:'POST',body:JSON.stringify({action:'upsert',entry})});entries=log.entries;$('m-message').textContent=editingId?'Entry updated.':'Entry added.';fillForm(null);renderMaintenance();}
    catch(error){$('m-message').textContent=error.message;}
    finally{$('m-submit').disabled=false;}
  };
}
$('admin-forget').onclick=()=>{A.forget();$('admin-sections').hidden=true;$('admin-status').textContent='This device no longer has edit access. Open the private link again to restore it.';};
setupMaintenance();unlock();
})();
