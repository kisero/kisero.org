/* Sail-plan logbook. View only by default; Edit mode appears on devices that opened the
   private admin link and saves each change to the API. */
(()=>{
  'use strict';
  const D=KiseroTripData,P=KiseroSailPlan,$=id=>document.getElementById(id),params=new URLSearchParams(location.search),admin=!!window.KiseroAdmin?.available(),editing=admin&&params.get('edit')==='1';
  const t=s=>KiseroI18n.t(s),fmt=(v,n=1)=>Number.isFinite(v)?v.toFixed(n):'—',clock=ts=>new Date(ts).toLocaleTimeString(KiseroI18n.locale,{hour:'2-digit',minute:'2-digit',timeZone:'UTC'});
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  let trip,trips,records,plan,map,layers,markers,mode='speed',selectedSegment=null,scope='trip',allData=null,registry=new Map(),formConfig={...P.DEFAULT},editingTime=null,chartSelected=0,allRequest=0,planLoadError=false;
  function url(page,edit=false){const u=new URL(page,location.href);u.searchParams.set('id',trip.id);if(params.has('lang'))u.searchParams.set('lang',params.get('lang'));if(edit)u.searchParams.set('edit','1');return u.href;}
  const color=c=>registry.get(P.key(c))?.color||'#94a39b';
  const fullName=c=>c?P.name(c).split(' · ').map(t).join(' · '):t('No sail plan');
  function configName(c){const n=el('span','config-name');const dot=el('i','config-dot');dot.style.setProperty('--config-color',color(c));n.append(dot,document.createTextNode(fullName(c)));return n;}
  function emptyLink(node){node.replaceChildren();const p=el('p','empty-plan');p.append(document.createTextNode(t('No sail plan yet')));if(admin&&!editing){p.append(document.createTextNode(' · '));const a=el('a','',t('Add one'));a.href=url('logbook-v2.html',true);p.append(a);}node.append(p);}
  function refreshRegistry(extra=[]){registry=P.registry([plan,...extra.map(d=>d.plan)]);}
  let saving=Promise.resolve();
  // Editing a sail change means it is a real plan now, so the illustrative mark is dropped
  // (it came from the old example file). The checkbox can still set it explicitly.
  function saveDraft(keepExample=false){if(!keepExample)delete plan.example;allData=null;const snapshot=P.normalize(plan,trip.id);$('editor-message').textContent=t('Saving…');saving=saving.then(()=>P.save(snapshot)).then(()=>{$('editor-message').textContent=t('Saved. Visitors now see this sail plan.');},error=>{$('editor-message').textContent=t(error.message);});}
  function updateNotice(){const has=plan.changes.length>0;$('plan-notice').hidden=!plan.example&&!planLoadError;$('plan-notice').textContent=planLoadError?'Sail plan could not be loaded':'Illustrative sail plan · replace with your actual sail changes.';$('trip-count').textContent=has?'Sail plan recorded':'No sail plan yet';$('example-plan').checked=!!plan.example;}
  function currentSegments(){return P.segments(plan,records[0].ts,records.at(-1).ts);}
  function speedColor(v){return v<3?'#347b96':v<5?'#19664f':v<7?'#d09b36':'#d45b35';}
  function windColor(v){if(!Number.isFinite(v))return '#94a39b';const f=Math.max(0,Math.min(1,v/25));return `hsl(${210-180*f} 58% ${42+f*10}%)`;}
  function nearestTime(ts){let best=0;for(let i=1;i<records.length;i++)if(Math.abs(records[i].ts-ts)<Math.abs(records[best].ts-ts))best=i;return best;}
  function popup(p){const c=P.at(plan,p.ts);const side=Number.isFinite(p.TWA)?p.TWA<0?'port':p.TWA>0?'starboard':'' :'';return `<div class="track-popup-time">${esc(p.time.slice(11,19))}</div><strong>${esc(P.label(c))}</strong><div class="track-popup-grid"><span>SOG</span><strong>${fmt(p.SOG)} kn</strong><span>TWS</span><strong>${fmt(p.TWS)} kn</strong><span>TWA</span><strong>${fmt(Number.isFinite(p.TWA)?Math.abs(p.TWA):null,0)}° ${esc(t(side))}</strong></div>`;}
  function selectRecord(p,source){if(editing)openForm(p,source);}
  function drawMap(fit=false){
    if(!map)return;layers.clearLayers();markers.clearLayers();const segments=currentSegments();
    for(let i=1;i<records.length;i++){
      const a=records[i-1],b=records[i];if(b.ts-a.ts>P.MAX_GAP_MS)continue;
      const cuts=[a.ts,...plan.changes.map(c=>D.stamp(c.time)).filter(ts=>ts>a.ts&&ts<b.ts),b.ts];
      const position=ts=>{const f=(ts-a.ts)/(b.ts-a.ts);return [a.lat+(b.lat-a.lat)*f,a.lon+(b.lon-a.lon)*f];};
      for(let j=1;j<cuts.length;j++){
        const lo=cuts[j-1],hi=cuts[j],c=P.at(plan,lo),highlight=selectedSegment===null||lo>=selectedSegment.start&&lo<selectedSegment.end;
        const line=L.polyline([position(lo),position(hi)],{color:mode==='sails'?color(c):mode==='wind'?windColor(a.TWS):speedColor((a.SOG+b.SOG)/2),weight:highlight?5:3,opacity:highlight?.96:.2,bubblingMouseEvents:false}).addTo(layers).bindPopup(popup(b));
        line.on('click',e=>{L.DomEvent.stopPropagation(e);selectRecord(b,'map');});
      }
    }
    plan.changes.forEach((c,i)=>{const ts=D.stamp(c.time);if(ts<records[0].ts||ts>records.at(-1).ts)return;const p=records[nearestTime(ts)],icon=L.divIcon({className:'',html:`<span class="change-marker" style="--config-color:${color(c)}">${i+1}</span>`,iconSize:[25,25],iconAnchor:[12,12]});const marker=L.marker([p.lat,p.lon],{icon,title:`${i+1} · ${P.label(c)}`}).addTo(markers).bindPopup(`${esc(c.time.slice(11,19))} · ${esc(P.label(c))}`);marker.on('click',()=>{if(editing)openForm({...p,time:c.time,ts},'map',c.time);});});
    if(fit)map.fitBounds(records.map(p=>[p.lat,p.lon]),{padding:[35,35],maxZoom:15});
    const legend=$('map-legend');legend.replaceChildren();
    if(mode==='sails'){
      const used=new Map();for(const segment of segments){const k=P.key(segment.config);if(!used.has(k))used.set(k,{c:segment.config,ms:0});used.get(k).ms+=segment.end-segment.start;}
      for(const row of used.values()){const line=el('div','config-legend-row');line.append(configName(row.c),el('span','minutes',`${fmt(row.ms/60000,0)} min`));legend.append(line);}
    }else legend.textContent=mode==='wind'?'TWS · 0–25+ kn':'GPS track · SOG · 0–8+ kn';
    $('map-modes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  }
  function drawTimeline(){
    const bar=$('sail-timeline'),ticks=$('timeline-ticks');bar.replaceChildren();ticks.replaceChildren();
    if(!plan.changes.length){emptyLink(bar);return;}
    for(const segment of currentSegments()){
      const n=el('button',segment.config?'':'unknown',P.label(segment.config));n.type='button';n.style.flexGrow=segment.end-segment.start;n.style.setProperty('--config-color',color(segment.config));n.title=`${clock(segment.start)}–${clock(segment.end)} · ${fullName(segment.config)}`;n.setAttribute('aria-pressed',String(selectedSegment?.start===segment.start));
      n.onclick=()=>{selectedSegment=selectedSegment?.start===segment.start?null:segment;drawTimeline();drawMap();};bar.append(n);
    }
    for(let i=0;i<5;i++)ticks.append(el('span','',clock(records[0].ts+(records.at(-1).ts-records[0].ts)*i/4)));
  }
  function drawChart(){
    const svg=$('sail-chart'),tip=$('sail-chart-tooltip'),NS='http://www.w3.org/2000/svg',first=records[0].ts,last=records.at(-1).ts,span=last-first||1,left=36,right=990,top=12,bottom=188,width=right-left;
    svg.replaceChildren();tip.hidden=true;tip.style.display='none';
    const node=(tag,attrs,text)=>{const n=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text)n.textContent=text;svg.append(n);return n;};
    const max=Math.max(20,Math.ceil(Math.max(...records.flatMap(r=>[r.SOG,r.TWS].filter(Number.isFinite)))/5)*5),x=ts=>left+(ts-first)/span*width,y=v=>bottom-v/max*(bottom-top);
    for(const s of currentSegments())if(s.config){node('rect',{x:x(s.start),y:top,width:Math.max(0,x(s.end)-x(s.start)),height:bottom-top,fill:color(s.config),'fill-opacity':'.1'});node('rect',{x:x(s.start),y:top,width:Math.max(0,x(s.end)-x(s.start)),height:3,fill:color(s.config)});if(x(s.end)-x(s.start)>60)node('text',{x:x(s.start)+6,y:30,class:'chart-label'},P.label(s.config));}
    for(let n=0;n<=max;n+=5){node('line',{x1:left,x2:right,y1:y(n),y2:y(n),class:'axis'});node('text',{x:left-8,y:y(n)+4,'text-anchor':'end',class:'chart-label'},String(n));}
    for(let i=0;i<5;i++)node('text',{x:left+width*i/4,y:213,'text-anchor':i===0?'start':i===4?'end':'middle',class:'chart-label'},clock(first+span*i/4));
    for(const [key,c]of [['SOG','#19664f'],['TWS','#347b96']]){
      const buckets=new Map();for(const p of records)if(Number.isFinite(p[key])){const k=Math.floor((p.ts-first)/300000);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(p);}
      let path='',prev=null;for(const [k,rows]of buckets){const ts=first+k*300000,value=D.avg(rows.map(p=>p[key]));path+=(prev===null||k-prev>1?'M':'L')+x(ts)+','+y(value)+' ';prev=k;}node('path',{d:path,fill:'none',stroke:c,'stroke-width':2.7,'stroke-linecap':'round','stroke-linejoin':'round'});
    }
    const hide=()=>{tip.hidden=true;tip.style.display='none';svg.querySelector('.chart-hover')?.remove();};
    const show=index=>{chartSelected=Math.max(0,Math.min(records.length-1,index));const p=records[chartSelected],px=x(p.ts);svg.querySelector('.chart-hover')?.remove();const g=node('g',{class:'chart-hover','pointer-events':'none'}),line=document.createElementNS(NS,'line');for(const [k,v]of Object.entries({x1:px,x2:px,y1:top,y2:bottom,stroke:'#66736f','stroke-dasharray':'4 4'}))line.setAttribute(k,v);g.append(line);tip.replaceChildren();for(const text of [p.time.slice(11,19),P.label(P.at(plan,p.ts)),`SOG: ${fmt(p.SOG)} kn`,`TWS: ${fmt(p.TWS)} kn`])tip.append(el('span','',t(text)));tip.hidden=false;tip.style.display='block';tip.style.top='12px';tip.style.left=Math.max(8,Math.min(px/1000*svg.clientWidth+12,svg.clientWidth-tip.offsetWidth-8))+'px';};
    const pick=e=>{const box=svg.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,((e.clientX-box.left)/box.width*1000-left)/width));const index=nearestTime(first+ratio*span);show(index);return records[index];};
    svg.onpointermove=pick;svg.onpointerleave=hide;svg.onpointerdown=e=>{e.preventDefault();selectRecord(pick(e),'chart');};svg.onfocus=()=>show(chartSelected);svg.onblur=hide;
    svg.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End','Escape','Enter'].includes(e.key)){e.preventDefault();if(e.key==='Escape')hide();else if(e.key==='Enter')selectRecord(records[chartSelected],'chart');else show(e.key==='Home'?0:e.key==='End'?records.length-1:chartSelected+(e.key==='ArrowLeft'?-1:1));}};
  }
  function showBreakdown(cells,row,col){
    const box=$('matrix-breakdown');box.replaceChildren();const wind=row===5?'22+':P.TWS_BINS[row]+'–'+P.TWS_BINS[row+1];box.append(el('strong','',`${wind} kn · ${P.TWA_BINS[col]}–${P.TWA_BINS[col+1]}°`));
    const entries=[...cells.values()].sort((a,b)=>b.seconds-a.seconds);for(const s of entries){const p=el('p');p.append(configName(s.config),document.createTextNode(` — ${fmt(s.seconds/60)} min · ${fmt(s.sogTotal/s.seconds)} kn · ${t('port')} ${fmt(s.portSeconds/60)} / ${t('starboard')} ${fmt(s.starboardSeconds/60)} min`));box.append(p);}
  }
  async function drawAnalysis(){
    const request=++allRequest;let datasets=[{plan,records}],partial=0;
    if(scope==='all'){
      $('analysis-status').textContent='Loading sail plans…';
      if(!allData){const loaded=[];let cursor=0;await Promise.all(Array.from({length:Math.min(4,trips.length)},async()=>{while(cursor<trips.length){const summary=trips[cursor++];try{const candidate=summary.id===trip.id?plan:await P.load(summary.id);if(candidate.changes.length){const recordSet=summary.id===trip.id?records:(await D.loadTrip(summary.id)).records.map(r=>({...r,ts:D.stamp(r.time)}));loaded.push({plan:candidate,records:recordSet});}}catch{partial++;}}}));if(request!==allRequest)return;allData={datasets:loaded,partial};}
      datasets=allData.datasets;partial=allData.partial;
    }
    if(request!==allRequest)return;
    refreshRegistry(datasets);drawMap();drawTimeline();drawChart();drawChanges();const example=datasets.some(d=>d.plan.example);$('analysis-status').textContent=partial?'Some trips could not be loaded. Showing available sail plans.':example?'Includes illustrative sail plans.':scope==='all'?`${datasets.length} trips with sail plans`:'';
    const {configs,matrix}=P.summarize(datasets),table=$('config-table');table.replaceChildren();$('wind-matrix').replaceChildren();$('matrix-breakdown').replaceChildren();
    if(!datasets.some(d=>d.plan.changes.length)){emptyLink(table);return;}
    if(!configs.size){table.append(el('p','empty-plan','No qualifying readings after the exclusions.'));}else{
      const grid=el('table','config-table'),head=el('thead'),hr=el('tr');for(const title of ['Configuration','Time','Distance','TWS avg (range)','|TWA| avg','SOG avg','SOG / TWS'])hr.append(el('th','',title));head.append(hr);grid.append(head);const body=el('tbody');
      for(const s of configs.values()){
        const row=el('tr'),nameCell=el('td');nameCell.append(configName(s.config));row.append(nameCell);const values=[`${fmt(s.seconds/60)} min`,`${fmt(s.distanceNm,2)} nm`,s.windSeconds?`${fmt(s.twsTotal/s.windSeconds)} (${fmt(s.twsMin)}–${fmt(s.twsMax)})`:'—',s.angleSeconds?`${fmt(s.twaTotal/s.angleSeconds,0)}°`:'—',`${fmt(s.sogTotal/s.seconds)} kn`,s.ratioTws?fmt(s.ratioSog/s.ratioTws,2):'—'];for(const value of values)row.append(el('td','',value));body.append(row);
      }grid.append(body);table.append(grid);
    }
    const grid=$('wind-matrix');grid.append(el('div'));for(let c=0;c<5;c++)grid.append(el('div','matrix-col',`${P.TWA_BINS[c]}–${P.TWA_BINS[c+1]}°`));
    matrix.forEach((cells,r)=>{grid.append(el('div','matrix-row',(r===5?'22+':P.TWS_BINS[r]+'–'+P.TWS_BINS[r+1])+' kn'));cells.forEach((cell,c)=>{
      const entries=[...cell.values()].sort((a,b)=>b.seconds-a.seconds),button=el('button','matrix-cell'+(!entries.length?' empty':''));button.type='button';
      if(!entries.length){button.textContent='—';button.disabled=true;}else{const winner=entries[0],total=entries.reduce((s,x)=>s+x.seconds,0),sog=entries.reduce((s,x)=>s+x.sogTotal,0)/total;const strong=el('strong');const dot=el('i','config-dot');dot.style.setProperty('--config-color',color(winner.config));strong.append(dot,document.createTextNode(' '+P.label(winner.config)));button.append(strong,el('small','',`${fmt(total/60)} min · ${fmt(sog)} kn`));if(entries[1])button.append(el('small','',`${t('also')} ${P.label(entries[1].config)} · ${fmt(entries[1].seconds/60)} min`));button.style.background=`color-mix(in srgb, ${color(winner.config)} 10%, white)`;button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',`${r===5?'22+':P.TWS_BINS[r]+'–'+P.TWS_BINS[r+1]} kn, ${P.TWA_BINS[c]}–${P.TWA_BINS[c+1]}°, ${P.label(winner.config)}`);button.onclick=()=>{grid.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));showBreakdown(cell,r,c);};}grid.append(button);
    });});
  }
  function formPreview(){for(const b of $('sail-options').querySelectorAll('button'))b.setAttribute('aria-pressed',String(String(formConfig[b.dataset.field])===b.dataset.value));$('label-preview').textContent=P.label(formConfig);$('sail-warning').hidden=!(formConfig.jib!=='none'&&formConfig.kite!=='none');}
  function buildOptions(){
    const groups=[['main','Main',[['full','Full'],['reef1','1 reef'],['reef2','2 reefs'],['down','Down']]],['jib','Jib',[['none','None'],['100','100%'],['80','80%'],['60','60%'],['40','40%']]],['staysail','Staysail',[['false','Not set'],['true','Set']]],['kite','Asymmetric spinnaker',[['none','None'],['A1.5','A1.5'],['A2','A2']]]];
    for(const [field,title,options]of groups){const fs=el('fieldset','option-field'),legend=el('legend','',title),buttons=el('div','option-buttons');buttons.style.setProperty('--columns',options.length);for(const [value,title]of options){const b=el('button','',title);b.type='button';b.dataset.field=field;b.dataset.value=value;b.onclick=()=>{formConfig[field]=field==='staysail'?value==='true':value;formPreview();};buttons.append(b);}fs.append(legend,buttons);$('sail-options').append(fs);}
  }
  function openForm(p,source,originalTime=null){
    editingTime=originalTime;formConfig={...P.DEFAULT,...(P.at(plan,p.ts)||{})};$('change-time').value=p.time.slice(0,19);$('change-note').value=originalTime?(plan.changes.find(c=>c.time===originalTime)?.note||''):'';
    $('editor-title').textContent=`Sail change at ${p.time.slice(11,19)}`;$('editor-context').textContent=`${t('TWS')}: ${fmt(p.TWS)} kn · TWA: ${fmt(Number.isFinite(p.TWA)?Math.abs(p.TWA):null,0)}° ${Number.isFinite(p.TWA)?t(p.TWA<0?'port':'starboard'):''}`;$('editor-message').textContent='';formPreview();drawChanges();$('sail-editor').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function drawChanges(){
    $('change-list-title').textContent=`${t('Sail plan')} · ${plan.changes.length}`;const list=$('change-list');list.replaceChildren();
    plan.changes.forEach((c,i)=>{const row=el('div','change-list-row'+(editingTime===c.time?' selected':''));row.append(el('strong','',String(i+1)),el('time','',c.time.slice(11,19)),configName(c));const edit=el('button','',t('Edit'));edit.type='button';edit.onclick=()=>{const p=records[nearestTime(D.stamp(c.time))];openForm({...p,time:c.time,ts:D.stamp(c.time)},'list',c.time);};const remove=el('button','delete',t('Delete'));remove.type='button';remove.onclick=()=>{plan.changes=plan.changes.filter(x=>x.time!==c.time);if(editingTime===c.time)editingTime=null;saveDraft();rerender();};row.append(edit,remove);list.append(row);});
    if(!plan.changes.length)list.append(el('p','empty-plan','No sail changes yet.'));
  }
  function rerender(){refreshRegistry();updateNotice();drawMap();drawTimeline();drawChart();drawChanges();drawAnalysis();}
  function initializeEditor(){
    if(!editing)return;$('sail-editor').hidden=false;buildOptions();$('change-time').min=records[0].time.slice(0,19);$('change-time').max=records.at(-1).time.slice(0,19);$('change-time').value=records[0].time.slice(0,19);formConfig={...P.DEFAULT,...(P.at(plan,records[0].ts)||{})};formPreview();
    $('change-time').onchange=()=>{const time=$('change-time').value.length===16?$('change-time').value+':00':$('change-time').value;if(P.validTime(time)){const p=records[nearestTime(D.stamp(time))];$('editor-title').textContent=`Sail change at ${time.slice(11)}`;$('editor-context').textContent=`TWS: ${fmt(p.TWS)} kn · TWA: ${fmt(p.TWA,0)}°`;}};
    $('change-time').oninput=$('change-time').onchange;
    $('sail-change-form').onsubmit=e=>{e.preventDefault();let time=$('change-time').value;if(time.length===16)time+=':00';if(!P.validTime(time)||D.stamp(time)<records[0].ts||D.stamp(time)>records.at(-1).ts){$('editor-message').textContent='Choose a time within this trip.';return;}const change={time,main:formConfig.main,jib:formConfig.jib,staysail:formConfig.staysail,kite:formConfig.kite,note:$('change-note').value};plan.changes=plan.changes.filter(c=>c.time!==editingTime&&c.time!==time);plan.changes.push(change);plan=P.normalize(plan,trip.id);editingTime=time;$('editor-title').textContent=`Sail change at ${time.slice(11)}`;saveDraft();rerender();};
    $('cancel-change').onclick=()=>{editingTime=null;formConfig={...P.DEFAULT};$('change-note').value='';$('editor-message').textContent='';formPreview();drawChanges();};
    $('example-plan').onchange=()=>{if($('example-plan').checked)plan.example=true;else delete plan.example;saveDraft(true);rerender();};
    $('export-plan').onclick=()=>{const blob=new Blob([JSON.stringify(P.normalize(plan,trip.id),null,2)+'\n'],{type:'application/json'}),href=URL.createObjectURL(blob),a=el('a');a.href=href;a.download=trip.id+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),10000);$('editor-message').textContent='JSON exported. Commit it to assets/sail-plans/ to publish.';};
  }
  async function start(){
    try{
      trips=await D.loadIndex();if(!trips.length)throw Error('No uploaded sailing sessions yet.');trip=trips.find(x=>x.id===params.get('id'))||trips[0];
      const result=await D.loadTrip(trip.id);records=result.records.map(r=>({...r,ts:D.stamp(r.time)}));const stats=D.stats(trip,result.data,records);
      $('trip-date').textContent=D.dateLabel(trip.start);$('trip-range').textContent=`${trip.start.slice(11,16)}–${trip.end.slice(11,16)} · ${records.length} ${t('GPS points')}`;
      $('stat-distance').innerHTML=`${fmt(Number(trip.distanceNm),2)} <span class="unit">nm</span>`;$('stat-duration').textContent=`${Math.floor(stats.durationMinutes/60)} h ${stats.durationMinutes%60} m`;$('stat-sog').innerHTML=`${fmt(Number(trip.averageSogKn))} / ${fmt(stats.sustained?.kn)} / ${fmt(Number(trip.maxSogKn))} <span class="unit">kn</span>`;$('stat-tws').innerHTML=`${fmt(stats.twsAvg)} / ${fmt(stats.tws.length?Math.max(...stats.tws):null)} <span class="unit">kn</span>`;$('stat-tws-note').textContent=stats.tws.length?`Recorded · ${stats.tws.length} readings`:'Wind readings unavailable';
      $('classic-view').href=url('logbook.html');$('classic-view').classList.toggle('preferred-view',D.preferred()==='v1');$('classic-view').onclick=()=>D.remember('v1');const modes=$('view-modes');modes.hidden=!admin;for(const b of modes.querySelectorAll('button')){b.setAttribute('aria-pressed',String((b.dataset.view==='edit')===editing));b.onclick=()=>{if((b.dataset.view==='edit')!==editing)location.href=url('logbook-v2.html',b.dataset.view==='edit');};}$('back-to-trip').href=url('logbook-v2.html');
      if(trips.length>1){const select=el('select','v2-trip-selector');select.setAttribute('aria-label','Choose sailing session');select.style.cssText='margin-top:16px;padding:9px 12px;border:1px solid #43534b;border-radius:8px;background:#17211f;color:white;font:inherit;max-width:100%';for(const item of trips){const option=el('option','',D.dateLabel(item.start)+' · '+item.start.slice(11,16));option.value=item.id;option.selected=item.id===trip.id;select.append(option);}select.onchange=()=>{const u=new URL(location.href);u.searchParams.set('id',select.value);location.href=u;};document.querySelector('.title-row').after(select);}
      try{plan=await P.load(trip.id);}catch{planLoadError=true;plan={tripId:trip.id,changes:[]};}
      refreshRegistry();mode=plan.changes.length?'sails':'speed';initializeEditor();
      if(window.L){map=L.map('track-map',{scrollWheelZoom:false,preferCanvas:true});L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);layers=L.featureGroup().addTo(map);markers=L.featureGroup().addTo(map);map.on('click',e=>{if(!editing)return;let best=records[0],d=Infinity;for(const p of records){const dist=(p.lat-e.latlng.lat)**2+((p.lon-e.latlng.lng)*Math.cos(e.latlng.lat*Math.PI/180))**2;if(dist<d){best=p;d=dist;}}openForm(best,'map');});}else $('track-map').textContent='Map library could not be loaded.';
      $('map-modes').onclick=e=>{const b=e.target.closest('button[data-mode]');if(!b)return;if(b.dataset.mode==='sails'&&!plan.changes.length){emptyLink($('sail-timeline'));return;}mode=b.dataset.mode;drawMap();};
      $('analysis-scope').onclick=e=>{const b=e.target.closest('button[data-scope]');if(!b)return;scope=b.dataset.scope;for(const n of $('analysis-scope').querySelectorAll('button'))n.setAttribute('aria-pressed',String(n===b));drawAnalysis();};
      rerender();drawMap(true);D.remember('v2');
    }catch(error){$('trip-date').textContent='Sailing data unavailable';$('trip-range').textContent=error.message;$('trip-count').textContent='Logbook';}
  }
  start();
})();
