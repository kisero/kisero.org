/* Shared read-only trip loading and statistics for classic and v2. */
(()=>{
  'use strict';
  const API='https://6zdivjvubh.execute-api.eu-north-1.amazonaws.com',cache=new Map();
  const stamp=value=>Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(value)?value:value+'Z');
  const avg=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
  async function loadIndex(){const response=await fetch(`${API}/v1/trips`);if(!response.ok)throw Error('Trip summaries could not be loaded.');return (await response.json()).trips||[];}
  async function loadTrip(id){
    if(cache.has(id))return cache.get(id);
    const pending=(async()=>{
      const response=await fetch(`${API}/v1/trips/${encodeURIComponent(id)}`);if(!response.ok)throw Error('The exact GPS track could not be loaded.');
      const data=await response.json();let readings=data.readings||{};
      if(!data.readings)try{const r=await fetch('assets/sensor-readings.json');if(r.ok){const fallback=await r.json();if(fallback.tripId===id)readings=fallback.readings||{};}}catch{}
      const points=(data.track||[]).map(row=>({lon:Number(row[0]),lat:Number(row[1]),time:row[2],SOG:Number(row[3]),...(readings[row[2]]||{})})).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon));
      if(!points.length)throw Error('This session has no GPS points.');
      return {data,points,records:points.map(p=>({...p,ts:Date.parse(p.time)}))};
    })();cache.set(id,pending);try{return await pending;}catch(error){cache.delete(id);throw error;}
  }
  function stats(trip,data,records){
    const channel=key=>records.map(r=>r[key]).filter(Number.isFinite);
    const intervals=records.slice(1).map((p,i)=>(p.ts-records[i].ts)/1000).filter(n=>n>0).sort((a,b)=>a-b);
    const tws=channel('TWS'),aws=channel('AWS'),water=channel('WaterTemperature'),depth=channel('Depth');
    return {durationMinutes:Math.max(0,Math.round((stamp(trip.end)-stamp(trip.start))/60000)),sustained:KiseroSailingStats.sustainedSog(data.track),interval:intervals.length?intervals[Math.floor(intervals.length/2)]:null,gaps:intervals.filter(n=>n>60).length,tws,aws,water,depth,twsAvg:avg(tws),awsAvg:avg(aws),waterAvg:avg(water)};
  }
  function distance(a,b){const rad=Math.PI/180,p1=a.lat*rad,p2=b.lat*rad,dp=(b.lat-a.lat)*rad,dl=(b.lon-a.lon)*rad;const h=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;return 3440.065*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)));}
  const dateLabel=value=>{const [y,m,d]=value.slice(0,10).split('-');return new Date(Date.UTC(+y,+m-1,+d)).toLocaleDateString(window.KiseroI18n?.locale||'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});};
  function remember(view){try{localStorage.setItem('kisero.logbookView',view);}catch{}}
  function preferred(){try{return localStorage.getItem('kisero.logbookView')||'v1';}catch{return 'v1';}}
  window.KiseroTripData=Object.freeze({API,stamp,avg,loadIndex,loadTrip,stats,distance,dateLabel,remember,preferred});
})();
