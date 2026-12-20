/* Solar and estimated boat consumption share the cabin chart geometry, colors and hover controls. */
(()=>{
  const API='https://6zdivjvubh.execute-api.eu-north-1.amazonaws.com';
  const svg=document.getElementById('power-chart');
  const summary=document.getElementById('power-chart-summary');
  const tooltip=document.getElementById('power-tooltip');
  const GAP_MS=7.5*60000;
  const SERIES=[['solar','temp'],['use','humidity']];
  let samples=[];
  // Nothing measures consumption directly. With the battery full, what both chargers
  // supply is what the boat uses. While the battery charges, or with shore power
  // unplugged, that no longer holds, so there is no estimate and the line has a gap.
  function boatUse(row){
    if(!['float','storage'].includes(row.shoreState))return null;
    const values=[row.solarBatteryV,row.solarCurrentA,row.shoreBatteryV,row.shoreCurrentA];
    return values.every(Number.isFinite)?Math.max(0,values[0]*values[1]+values[2]*values[3]):null;
  }
  // Average only inside continuous reporting runs. Never fill missing periods.
  function segmentsFor(rows,key,minutes){
    const segments=[];let segment=[],bucket=null,previous=null;
    const flush=()=>{if(bucket)segment.push({time:bucket.time/bucket.count,value:bucket.sum/bucket.count});bucket=null;};
    for(const row of rows){
      if(row[key]===null)continue;
      const slot=Math.floor(row.time/(minutes*60000));
      if(previous!==null&&row.time-previous>GAP_MS){flush();segments.push(segment);segment=[];}
      if(bucket&&bucket.slot!==slot)flush();
      if(!bucket)bucket={slot,count:0,time:0,sum:0};
      bucket.count++;bucket.time+=row.time;bucket.sum+=row[key];previous=row.time;
    }
    flush();if(segment.length)segments.push(segment);return segments;
  }
  const svgNode=(name,attrs={},text='')=>{const node=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v]of Object.entries(attrs))node.setAttribute(k,String(v));if(text)node.textContent=text;return node;};
  const sensorTime=value=>new Date(value).toLocaleString(window.KiseroI18n.locale,{dateStyle:'medium',timeStyle:'short'});
  function render(){
    svg.replaceChildren();
    tooltip.hidden=true;
    svg.onpointermove=svg.onpointerdown=svg.onpointerleave=svg.onfocus=svg.onblur=svg.onkeydown=null;
    const {start,end,days}=KiseroChartRange.window();
    const recent=samples.filter(row=>row.time>=start&&row.time<=end);
    if(!recent.length){summary.textContent='';return;}
    const averageMinutes=days<=2?5:days===7?15:60;
    const left=56,right=584,top=30,bottom=186,width=right-left,height=bottom-top,span=Math.max(1,end-start);
    // Steps of 20 W keep all five grid labels whole numbers.
    const max=Math.max(20,Math.ceil(Math.max(...recent.flatMap(row=>[row.solar??0,row.use??0]))/20)*20);
    const xFor=time=>left+(time-start)/span*width,yFor=value=>bottom-value/max*height;
    for(let i=0;i<5;i++){
      const y=top+i/4*height;
      svg.append(svgNode('line',{x1:left,y1:y,x2:right,y2:y,class:'grid'}),svgNode('text',{x:10,y:y+4},`${max*(1-i/4)} W`));
    }
    for(const [key,style]of SERIES){
      const segments=segmentsFor(recent,key,averageMinutes);
      svg.append(svgNode('path',{class:`${style}-line`,d:segments.map(segment=>segment.map((point,i)=>`${i?'L':'M'}${xFor(point.time)},${yFor(point.value)}`).join(' ')).join(' ')}));
      // A reporting run with only one averaged point still needs a visible mark.
      for(const segment of segments)if(segment.length===1)svg.append(svgNode('circle',{class:`${style}-dot`,cx:xFor(segment[0].time),cy:yFor(segment[0].value),r:2.2}));
    }
    for(let i=0;i<=4;i++)svg.append(svgNode('text',{x:left+width*i/4,y:220,'text-anchor':i===0?'start':i===4?'end':'middle'},KiseroChartRange.tick(start+span*i/4)));
    summary.textContent=`Recorded power readings · ${recent.length} samples`;
    let selected=recent.length-1;
    const frame=svg.parentElement;
    const hide=()=>{tooltip.hidden=true;svg.querySelector('.sensor-hover')?.remove();};
    const show=index=>{
      selected=Math.max(0,Math.min(recent.length-1,index));const row=recent[selected],x=xFor(row.time);
      svg.querySelector('.sensor-hover')?.remove();
      const hover=svgNode('g',{class:'sensor-hover','pointer-events':'none'});
      hover.append(svgNode('line',{x1:x,x2:x,y1:top,y2:bottom,stroke:'#78827e','stroke-dasharray':'4 4'}));
      for(const [key,style]of SERIES)if(row[key]!==null)hover.append(svgNode('circle',{cx:x,cy:yFor(row[key]),r:5,class:`${style}-dot`}));
      svg.append(hover);
      tooltip.replaceChildren();
      for(const label of [sensorTime(row.time),row.solar===null?'Solar power: no reading':`Solar power: ${row.solar.toFixed(0)} W`,row.use===null?'Boat use: no estimate':`Boat use (estimate): ${row.use.toFixed(0)} W`]){const line=document.createElement('div');line.textContent=label;tooltip.append(line);}
      tooltip.hidden=false;tooltip.style.left=`${Math.max(8,Math.min(x/640*frame.clientWidth+12,frame.clientWidth-tooltip.offsetWidth-8))}px`;tooltip.style.top='8px';
    };
    const point=event=>{const box=svg.getBoundingClientRect(),time=start+Math.max(0,Math.min(1,((event.clientX-box.left)/box.width*640-left)/width))*span;const nearest=recent.reduce((best,row,i)=>Math.abs(row.time-time)<Math.abs(recent[best].time-time)?i:best,0);if(Math.abs(recent[nearest].time-time)>GAP_MS/2)hide();else show(nearest);};
    svg.onpointermove=point;svg.onpointerdown=event=>{event.preventDefault();point(event);};svg.onpointerleave=hide;
    svg.onfocus=()=>show(selected);svg.onblur=hide;
    svg.onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key)){event.preventDefault();if(event.key==='Escape')hide();else show(event.key==='Home'?0:event.key==='End'?recent.length-1:selected+(event.key==='ArrowLeft'?-1:1));}};
  }
  // A first visit loads every trip and chart at once, and the API can answer some of
  // those requests with 503. Retry soon; the last readings stay on screen meanwhile.
  async function refresh(retries=5){
    try{
      const response=await fetch(`${API}/v1/power`);
      if(!response.ok)throw new Error();
      const payload=await response.json();
      window.dispatchEvent(new CustomEvent('kisero-power-history',{detail:payload}));
      samples=(payload.samples||[]).map(row=>({time:Date.parse(row.observedAt),solar:Number.isFinite(row.solarPowerW)?row.solarPowerW:null,use:boatUse(row)}))
        .filter(row=>Number.isFinite(row.time)&&(row.solar!==null||row.use!==null)).sort((a,b)=>a.time-b.time);
    }catch{
      if(retries>0)setTimeout(()=>refresh(retries-1),4000);
      return;
    }
    render();
  }
  window.addEventListener('kisero-chart-range',render);
  setInterval(render,60000);
  render();
  KiseroHome.whenVisible(svg,()=>{refresh();setInterval(()=>refresh(),300000);});
})();
