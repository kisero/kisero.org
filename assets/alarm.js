/* Public, read-only live feed. The private capability is used only on alarm.html. */
(()=>{
'use strict';
const API='https://6zdivjvubh.execute-api.eu-north-1.amazonaws.com';
const $=id=>document.getElementById(id);
const admin=!!$('alarm-controls');
const capability=admin?location.hash.slice(1):'';
const privateLink=/^[a-f0-9]{64}$/.test(capability);
let saving=false, automaticAvailable=false, privateRequest=0;
function enableControls(){
 document.querySelectorAll('#alarm-controls button').forEach(button=>{
  button.disabled=saving||!privateLink||(button.dataset.mode==='auto'&&!automaticAvailable);
 });
}
let historicalEvents=[],historyRequest=null;
let model=null,events=[],socket=null,reconnect=null,lastPacket=0,closed=false,motionSelection=null;
const format=t=>new Date(t).toLocaleString(window.KiseroI18n.locale, {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function merge(packet){
 if(packet.type==='pong')return;
 lastPacket=Date.now();
 if(packet.events)events=Array.from(new Map([...events,...packet.events].map(e=>[e.id,e])).values());
 if(packet.event&&!events.some(e=>e.id===packet.event.id))events.push(packet.event);
 events=events.filter(e=>Date.parse(e.observedAt)>Date.now()-86400000).sort((a,b)=>a.observedAt.localeCompare(b.observedAt)).slice(-500);
 const previous=model?.device;
 const device=packet.device;
 if(previous&&(!device||Date.parse(previous.receivedAt)>Date.parse(device.receivedAt))){
  packet={...packet,device:previous};
 }
 model={...model,...packet};render();
 window.dispatchEvent(new CustomEvent('kisero-alarm-update',{detail:packet}));
}
function render(){
 if(!model)return;
 const d=model.device,c=model.control||{},fresh=d&&Date.now()-Date.parse(d.receivedAt||d.reportedAt)<=(admin?90000:60000);
 const pending=!d||(c.version!=null&&d.controlVersion!==c.version);
 const delay=d?.armingUntil&&Date.parse(d.armingUntil)>Date.now();
 const state=d?(d.armed?'On':'Off'):'Unknown';
 let detail=!fresh?'Pi offline':pending?'Applying change…':!d.armed?'Alarm (Off)':!d.ready?'Sensor warming up':delay?'Exit delay':d.sounding?'Motion alarm sounding':d.motion?'Movement detected':'No movement';
 if(!fresh&&c.armed!==d?.armed)detail='Pi offline · change pending';
 if($('alarm-label'))$('alarm-label').textContent=`Alarm (${state})`;
 if($('alarm-badge'))$('alarm-badge').dataset.state=d?.sounding?'triggered':d?.armed?'on':'off';
 if($('motion-status')){
  $('motion-status').textContent=!fresh?(d?`No readings since ${format(d.reportedAt)}`:'Waiting for first Pi contact.'):detail;
  $('motion-status').classList.toggle('data-warning',!fresh);
 }
 draw();
 if($('movement-events')){
  const labels={motion:'Movement detected',armed:'Alarm turned on · exit delay',disarmed:'Alarm turned off',triggered:'Buzzer alarm triggered',silenced:'Buzzer stopped',ready:'Motion sensor ready'};
  $('movement-events').innerHTML=chartEvents().filter(e=>e.armed===true&&['motion','triggered','silenced'].includes(e.kind)).reverse().slice(0,3).map(e=>`<div class="movement-event" data-kind="${esc(e.kind)}"><time datetime="${esc(e.observedAt)}">${esc(format(e.observedAt))}</time><strong>${esc(e.kind==='motion'&&!e.motion?'Movement cleared':labels[e.kind]||e.kind)}</strong></div>`).join('');
 }
 if(admin){
  $('alarm-current').textContent=`Alarm (${state}) · ${detail}`;
  $('alarm-contact').textContent=d?`Last Pi contact: ${format(d.reportedAt)}`:'Waiting for first Pi contact.';
  $('alarm-requested').textContent=pending?`Requested: ${c.armed?'On':'Off'} — waiting for Pi confirmation.`:'';
  if(!pending&&[$('alarm-message').textContent].some(value=>value==='Change saved. Waiting for the Pi to confirm.'||value===window.KiseroI18n.t('Change saved. Waiting for the Pi to confirm.')))$('alarm-message').textContent='Confirmed by the Pi.';
  enableControls();
 }
}
function chartEvents(){
 const {start,end,days}=KiseroChartRange.window();
 const rows=days===1?events:[...new Map([...historicalEvents,...events].map(row=>[row.id,row])).values()];
 return rows.filter(row=>{const time=Date.parse(row.observedAt);return time>=start&&time<=end;})
  .sort((a,b)=>a.observedAt.localeCompare(b.observedAt));
}
window.addEventListener('kisero-chart-range',async()=>{
 const {days}=KiseroChartRange.window();
 historyRequest?.abort();
 historicalEvents=[];
 window.dispatchEvent(new CustomEvent('kisero-chart-history',{detail:null}));
 if(model)render();else draw();
 if(days===1)return;
 const request=new AbortController();
 historyRequest=request;
 try{
  const response=await fetch(API+'/v1/alarm?days='+days,{signal:request.signal});
  if(!response.ok)throw new Error();
  const history=await response.json();
  if(request.signal.aborted)return;
  if(!Array.isArray(history.events)||!Array.isArray(history.connectivity?.intervals))throw new Error();
  historicalEvents=history.events;
  if(history.connectivity)window.dispatchEvent(new CustomEvent('kisero-chart-history',{detail:history.connectivity}));
  if(model)render();else draw();
 }catch(error){
  if(!request.signal.aborted)$('motion-status').textContent='Chart history unavailable';
 }
});
function draw(){
 const svg=$('motion-chart');if(!svg)return;
 const {start,end}=KiseroChartRange.window(),span=Math.max(1,end-start);
 const rows=chartEvents(),x=t=>40+Math.max(0,Math.min(1,(t-start)/span))*1120;
 let active=null,segments=[];
 // Each device event records its confirmed armed state. Disarmed events close
 // activity, even if the PIR is still high; they never start a colored segment.
 for(const e of rows){
  const t=Date.parse(e.observedAt);
  if(e.armed!==true||e.kind==='disarmed'){
   if(active!==null){segments.push([active,t]);active=null;}
   continue;
  }
  if(e.kind==='motion'||e.kind==='ready'||e.kind==='armed'||e.kind==='triggered'){
   if(e.motion===true){if(active===null)active=t;}
   else if(active!==null){segments.push([active,t]);active=null;}
  }
 }
 if(active!==null){const contact=Date.parse(model?.device?.reportedAt);segments.push([active,Math.min(end,Number.isFinite(contact)?contact:end)]);}
 let html='<rect x="40" y="24" width="1120" height="42" rx="7" fill="#edf1ef"/>';
 for(let i=0;i<=4;i++){const t=start+i*span/4;html+=`<text x="${40+i*280}" y="91" text-anchor="${i===0?'start':i===4?'end':'middle'}">${esc(KiseroChartRange.tick(t))}</text>`;}
 for(const [a,b]of segments){if(b>=a)html+=`<rect class="activity" data-start="${a}" data-end="${b}" x="${x(a)}" y="24" width="${Math.max(3,x(b)-x(a))}" height="42" rx="3"><title>Movement: ${esc(format(a))} – ${esc(format(b))}</title></rect>`;}
 for(const e of rows.filter(e=>e.kind==='triggered'&&e.armed===true))html+=`<rect class="alert" data-time="${Date.parse(e.observedAt)}" x="${x(Date.parse(e.observedAt))}" y="18" width="4" height="54"><title>Buzzer triggered: ${esc(format(e.observedAt))}</title></rect>`;
 svg.innerHTML=html;
 const tooltip=$('motion-tooltip');if(!tooltip)return;
 const hide=()=>{motionSelection=null;tooltip.hidden=true;svg.querySelector('.motion-hover')?.remove();};
 const show=(time,hit=null)=>{
  time=Math.max(start,Math.min(end,time));
  const alert=hit?.classList.contains('alert')?Number(hit.dataset.time):rows.some(e=>e.kind==='triggered'&&e.armed===true&&Date.parse(e.observedAt)===time)?time:null;
  const segment=hit?.classList.contains('activity')?[Number(hit.dataset.start),Number(hit.dataset.end)]:segments.find(([a,b])=>time>=a&&time<=b);
  if(alert!==null)time=alert;else if(segment)time=Math.max(segment[0],Math.min(segment[1],time));
  motionSelection=time;
  const lines=[format(time)];
  if(alert!==null)lines.push('Buzzer alarm triggered');
  else if(segment)lines.push('Movement detected',`${format(segment[0])} – ${format(segment[1])}`);
  else lines.push('No recorded alarm activity');
  tooltip.replaceChildren();for(const text of lines){const line=document.createElement('div');line.textContent=window.KiseroI18n.t(text);tooltip.append(line);}
  tooltip.hidden=false;
  const frame=svg.parentElement;
  tooltip.style.left=`${Math.max(8,Math.min(x(alert??time)/1200*frame.clientWidth+12,frame.clientWidth-tooltip.offsetWidth-8))}px`;tooltip.style.top='0px';
  svg.querySelector('.motion-hover')?.remove();
  const guide=document.createElementNS('http://www.w3.org/2000/svg','line');
  for(const [key,value]of Object.entries({class:'motion-hover',x1:x(alert??time),x2:x(alert??time),y1:16,y2:76,stroke:'#53615b','stroke-dasharray':'4 4','pointer-events':'none'}))guide.setAttribute(key,value);
  svg.append(guide);
 };
 const point=event=>{const box=svg.getBoundingClientRect(),time=start+Math.max(0,Math.min(1,((event.clientX-box.left)/box.width*1200-40)/1120))*span;show(time,event.target.closest?.('rect'));};
 svg.onpointermove=point;svg.onpointerdown=point;svg.onpointerleave=hide;
 svg.onfocus=()=>show(motionSelection??end);svg.onblur=hide;
 svg.onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key)){event.preventDefault();if(event.key==='Escape')hide();else show(event.key==='Home'?start:event.key==='End'?end:(motionSelection??end)+(event.key==='ArrowLeft'?-1:1)*Math.max(300000,span/144));}};
 if(motionSelection!==null)show(motionSelection);
}
async function snapshot(){try{const r=await fetch(API+'/v1/alarm',{cache:'no-store'});if(!r.ok)throw Error();const p=await r.json();merge(p);connect(p.websocketUrl);}catch(e){if($('motion-status'))$('motion-status').textContent='Feed unavailable';if($('alarm-message'))$('alarm-message').textContent='Cannot reach the alarm service. Try again shortly.';}}
function connect(url){
 if(!url||closed||socket?.readyState===0||socket?.readyState===1)return;
 socket=new WebSocket(url);
 socket.onopen=()=>{render();snapshot();};
 socket.onmessage=e=>{try{merge(JSON.parse(e.data));}catch(_){}};
 socket.onerror=()=>socket.close();
 socket.onclose=()=>{render();clearTimeout(reconnect);reconnect=setTimeout(()=>snapshot(),4000);};
}
if(admin){
 const reasons={
  'boat-gps-unavailable':'Waiting for boat GPS',
  'phone-location-unavailable':'Waiting for a fresh, accurate OwnTracks location',
  underway:'Boat underway',away:'Phone away from the boat',near:'Phone near the boat',
  'near-boundary':'Location uncertainty overlaps the 300 m boundary'
 };
 const headers={Authorization:'Bearer '+capability};
 const refreshControl=async()=>{
  if(!privateLink)return;
  const request=++privateRequest;
  const line=$('alarm-mode'),distanceLine=$('alarm-distance');
  try{
   const response=await fetch(API+'/v1/alarm/control',{headers,cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw new Error();
   const control=await response.json();
   if(request!==privateRequest)return;
   automaticAvailable=true;
   if(distanceLine&&Object.hasOwn(control,'distanceMeters')){
    const label=Number.isInteger(control.distanceMeters)
      ?`Distance from boat · about ${control.distanceMeters.toLocaleString(window.KiseroI18n.locale)} m`
      :'Distance from boat unavailable · waiting for fresh GPS and OwnTracks readings';
    distanceLine.hidden=false;
    if(distanceLine.dataset.source!==label){distanceLine.dataset.source=label;distanceLine.textContent=label;}
   }
   const automatic=control.mode==='auto';
   const label=automatic?`Auto · ${reasons[control.reason]||'Waiting for location'}`:'Mode · Manual';
   line.hidden=false;
   if(line.dataset.source!==label){line.dataset.source=label;line.textContent=label;}
   $('alarm-controls').querySelector('[data-mode]').setAttribute('aria-pressed',String(automatic));
  }catch{
   if(request!==privateRequest)return;
   automaticAvailable=false;
   line.hidden=true;
   if(distanceLine)distanceLine.hidden=true;
  }
  enableControls();
 };
 if(!privateLink)$('alarm-message').textContent='Open your private control link to turn the alarm on or off.';
 refreshControl();
 setInterval(()=>{if(!document.hidden&&!saving)refreshControl();},15000);
 document.querySelectorAll('#alarm-controls button').forEach(button=>button.addEventListener('click',async()=>{
  saving=true;
  enableControls();
  $('alarm-message').textContent='Sending change…';
  const body=button.dataset.mode==='auto'?{mode:'auto'}:{armed:button.dataset.armed==='true'};
  try{
   const response=await fetch(API+'/v1/alarm/control',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!response.ok)throw Error(response.status===401?'This private control link is invalid.':'Could not save the change.');
   const packet=await response.json();
   $('alarm-message').textContent='Change saved. Waiting for the Pi to confirm.';
   merge(packet);
   void refreshControl();
  }catch(error){$('alarm-message').textContent=error.message;}
  finally{saving=false;enableControls();}
 }));
}
let chartStarted=false;
function startHistory(){
 if(chartStarted)return;
 chartStarted=true;
 snapshot();
}
if(admin||!window.KiseroHome)startHistory();
else {
 KiseroHome.subscribe(({device})=>{if(device)merge({device});});
 KiseroHome.whenVisible($('motion-chart'),startHistory);
 KiseroHome.whenVisible($('internet-chart'),startHistory);
}
setInterval(()=>{render();if(!chartStarted)return;if(socket?.readyState===1)socket.send('{"action":"ping"}');if(socket?.readyState!==1||Date.now()-lastPacket>75000)snapshot();},15000);
document.addEventListener('visibilitychange',()=>{if(chartStarted&&!document.hidden)snapshot();});
window.addEventListener('pageshow',event=>{if(event.persisted){closed=false;socket=null;if(chartStarted)snapshot();}});
window.addEventListener('pagehide',()=>{closed=true;socket?.close();clearTimeout(reconnect);});
})();
