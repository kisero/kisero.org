/* Sail-plan domain model. No browser storage, rendering or network side effects. */
(()=>{
  'use strict';
  const MIN_SOG_KN=1,SETTLING_MS=3*60000,MAX_GAP_MS=60000;
  const TWS_BINS=[0,6,10,14,18,22,Infinity],TWA_BINS=[0,50,80,110,140,180];
  const PALETTE=['#2f7fb0','#17473a','#e07a2e','#67519b','#c4a452','#3d5368','#88536f','#8bb7c8'];
  const DEFAULT={main:'full',jib:'none',staysail:false,kite:'none',note:''};
  const stamp=t=>KiseroTripData.stamp(t),key=c=>c?JSON.stringify([c.main,c.jib,c.staysail,c.kite]):'';
  function validTime(t){return typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(t)&&Number.isFinite(stamp(t))&&new Date(stamp(t)).toISOString().slice(0,19)===t;}
  function normalize(plan,tripId){
    if(!plan||plan.tripId!==tripId||!Array.isArray(plan.changes))throw Error('Invalid sail plan');
    const changes=new Map();
    for(const c of plan.changes){
      if(!c||!validTime(c.time)||!['full','reef1','reef2','down'].includes(c.main)||!['none','100','80','60','40'].includes(c.jib)||typeof c.staysail!=='boolean'||!['none','A1.5','A2'].includes(c.kite)||typeof c.note!=='string'||c.note.length>1000)throw Error('Invalid sail plan');
      changes.set(c.time,{time:c.time,main:c.main,jib:c.jib,staysail:c.staysail,kite:c.kite,note:c.note});
    }
    return {tripId,...(plan.example?{example:true}:{}),changes:[...changes.values()].sort((a,b)=>a.time.localeCompare(b.time))};
  }
  // Saved plans live in the API (edited from the private admin link). Older plans committed
  // to assets/sail-plans/ remain a fallback until they are saved once through the editor.
  async function load(tripId){
    const api=await fetch(`${KiseroTripData.API}/v1/sail-plans/${encodeURIComponent(tripId)}`,{cache:'no-store'});
    if(api.ok)return normalize(await api.json(),tripId);
    if(api.status!==404)throw Error('Sail plan could not be loaded');
    const response=await fetch(`assets/sail-plans/${encodeURIComponent(tripId)}.json`,{cache:'no-cache'});if(response.status===404)return {tripId,changes:[]};if(!response.ok)throw Error('Sail plan could not be loaded');return normalize(await response.json(),tripId);
  }
  async function save(plan){
    const body=normalize(plan,plan.tripId);
    const response=await fetch(`${KiseroTripData.API}/v1/sail-plans/${encodeURIComponent(plan.tripId)}`,{method:'POST',headers:KiseroAdmin.headers(),body:JSON.stringify(body)});
    if(response.status===401)throw Error('Your private admin link is not valid on this device.');
    if(!response.ok)throw Error('Could not save the sail plan.');
    return normalize(await response.json(),plan.tripId);
  }
  function at(plan,time){const t=typeof time==='number'?time:stamp(time);let found=null;for(const c of plan.changes){if(stamp(c.time)>t)break;found=c;}return found;}
  function label(c){if(!c)return 'No sail plan';return [({full:'M',reef1:'M1R',reef2:'M2R',down:''})[c.main],c.jib!=='none'?'J'+c.jib:'',c.staysail?'SS':'',c.kite!=='none'?c.kite:''].filter(Boolean).join(' · ')||'No sails';}
  function name(c){if(!c)return 'No sail plan';return [({full:'Full main',reef1:'1 reef',reef2:'2 reefs',down:'Main down'})[c.main],c.jib!=='none'?'Jib '+c.jib+'%':'',c.staysail?'Staysail':'',c.kite!=='none'?c.kite:''].filter(Boolean).join(' · ');}
  function segments(plan,start,end){const cuts=[start,...plan.changes.map(c=>stamp(c.time)).filter(t=>t>start&&t<end),end];return cuts.slice(1).map((b,i)=>({start:cuts[i],end:b,config:at(plan,cuts[i]),change:plan.changes.find(c=>stamp(c.time)===cuts[i])||null}));}
  function registry(plans){const configs=new Map();for(const c of plans.flatMap(plan=>plan.changes).sort((a,b)=>a.time.localeCompare(b.time)))if(!configs.has(key(c)))configs.set(key(c),{config:c,color:PALETTE[configs.size%PALETTE.length]});return configs;}
  const bin=(value,bounds)=>{if(!Number.isFinite(value)||value<bounds[0]||value>bounds.at(-1))return -1;for(let i=0;i<bounds.length-1;i++)if(value<bounds[i+1]||i===bounds.length-2&&value===bounds[i+1])return i;return -1;};
  function intervals(records,plan){
    const answer=[];
    for(let i=0;i<records.length-1;i++){
      const a=records[i],b=records[i+1],start=stamp(a.time),end=stamp(b.time),dt=end-start;
      if(dt<=0||dt>MAX_GAP_MS||!Number.isFinite(a.SOG)||a.SOG<MIN_SOG_KN)continue;
      const cuts=[start,end,...plan.changes.flatMap(c=>[stamp(c.time),stamp(c.time)+SETTLING_MS]).filter(t=>t>start&&t<end)].sort((x,y)=>x-y);
      for(let j=1;j<cuts.length;j++){
        const lo=cuts[j-1],hi=cuts[j],config=at(plan,lo);
        if(!config||lo<stamp(config.time)+SETTLING_MS)continue;
        answer.push({config,seconds:(hi-lo)/1000,distanceNm:KiseroTripData.distance(a,b)*(hi-lo)/dt,SOG:a.SOG,TWS:a.TWS,TWA:a.TWA});
      }
    }
    return answer;
  }
  function accumulate(map,row){
    const k=key(row.config);if(!map.has(k))map.set(k,{config:row.config,seconds:0,distanceNm:0,sogTotal:0,windSeconds:0,twsTotal:0,twsMin:Infinity,twsMax:-Infinity,angleSeconds:0,twaTotal:0,portSeconds:0,starboardSeconds:0,ratioSeconds:0,ratioSog:0,ratioTws:0});
    const s=map.get(k),dt=row.seconds;s.seconds+=dt;s.distanceNm+=row.distanceNm;s.sogTotal+=row.SOG*dt;
    if(Number.isFinite(row.TWS)&&row.TWS>=0){s.windSeconds+=dt;s.twsTotal+=row.TWS*dt;s.twsMin=Math.min(s.twsMin,row.TWS);s.twsMax=Math.max(s.twsMax,row.TWS);}
    if(Number.isFinite(row.TWA)&&Math.abs(row.TWA)<=180){s.angleSeconds+=dt;s.twaTotal+=Math.abs(row.TWA)*dt;if(row.TWA<0)s.portSeconds+=dt;if(row.TWA>0)s.starboardSeconds+=dt;}
    if(Number.isFinite(row.TWS)&&row.TWS>0){s.ratioSeconds+=dt;s.ratioSog+=row.SOG*dt;s.ratioTws+=row.TWS*dt;}
  }
  function summarize(datasets){
    const configs=new Map(),matrix=Array.from({length:6},()=>Array.from({length:5},()=>new Map()));
    for(const {records,plan} of datasets)for(const row of intervals(records,plan)){
      accumulate(configs,row);const r=bin(row.TWS,TWS_BINS),c=Number.isFinite(row.TWA)?bin(Math.abs(row.TWA),TWA_BINS):-1;if(r>=0&&c>=0)accumulate(matrix[r][c],row);
    }
    return {configs,matrix};
  }
  window.KiseroSailPlan=Object.freeze({MIN_SOG_KN,SETTLING_MS,MAX_GAP_MS,TWS_BINS,TWA_BINS,PALETTE,DEFAULT,validTime,normalize,load,save,at,key,label,name,segments,registry,intervals,summarize});
})();
