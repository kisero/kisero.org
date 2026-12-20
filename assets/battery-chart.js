/* Battery voltage as seen by the chargers. Uses the power chart's data and the shared hover controls. */
(()=>{
  const svg=document.getElementById('battery-chart');
  const summary=document.getElementById('battery-chart-summary');
  const tooltip=document.getElementById('battery-tooltip');
  const GAP_MS=7.5*60000;
  let samples=[];
  const svgNode=(name,attrs={},text='')=>{const node=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v]of Object.entries(attrs))node.setAttribute(k,String(v));if(text)node.textContent=text;return node;};
  const sensorTime=value=>new Date(value).toLocaleString(window.KiseroI18n.locale,{dateStyle:'medium',timeStyle:'short'});
  // Average only inside continuous reporting runs. Never fill missing periods.
  function segmentsFor(rows,minutes){
    const segments=[];let segment=[],bucket=null,previous=null;
    const flush=()=>{if(bucket)segment.push({time:bucket.time/bucket.count,volts:bucket.sum/bucket.count});bucket=null;};
    for(const row of rows){
      const slot=Math.floor(row.time/(minutes*60000));
      if(previous!==null&&row.time-previous>GAP_MS){flush();segments.push(segment);segment=[];}
      if(bucket&&bucket.slot!==slot)flush();
      if(!bucket)bucket={slot,count:0,time:0,sum:0};
      bucket.count++;bucket.time+=row.time;bucket.sum+=row.volts;previous=row.time;
    }
    flush();if(segment.length)segments.push(segment);return segments;
  }
  function render(){
    svg.replaceChildren();
    tooltip.hidden=true;
    svg.onpointermove=svg.onpointerdown=svg.onpointerleave=svg.onfocus=svg.onblur=svg.onkeydown=null;
    // The card spans both columns, so widen the drawing there to keep text the same size.
    const total=svg.parentElement.clientWidth>640?1280:640;
    svg.setAttribute('viewBox',`0 0 ${total} 260`);
    const {start,end,days}=KiseroChartRange.window();
    const recent=samples.filter(row=>row.time>=start&&row.time<=end);
    if(!recent.length){summary.textContent='';return;}
    const left=56,right=total-56,top=30,bottom=186,width=right-left,height=bottom-top,span=Math.max(1,end-start);
    // At least 2 V tall, so small changes do not look dramatic. Grid steps stay exact.
    const volts=recent.map(row=>row.volts),min=Math.floor(Math.min(...volts)),max=min+2*Math.max(1,Math.ceil((Math.max(...volts)-min)/2));
    const xFor=time=>left+(time-start)/span*width,yFor=value=>bottom-(value-min)/(max-min)*height;
    for(let i=0;i<5;i++){
      const y=top+i/4*height;
      svg.append(svgNode('line',{x1:left,y1:y,x2:right,y2:y,class:'grid'}),svgNode('text',{x:10,y:y+4},`${(max-i/4*(max-min)).toFixed(1)} V`));
    }
    const segments=segmentsFor(recent,days<=2?5:days===7?15:60);
    svg.append(svgNode('path',{class:'temp-line',d:segments.map(segment=>segment.map((point,i)=>`${i?'L':'M'}${xFor(point.time)},${yFor(point.volts)}`).join(' ')).join(' ')}));
    // A reporting run with only one averaged point still needs a visible mark.
    for(const segment of segments)if(segment.length===1)svg.append(svgNode('circle',{class:'temp-dot',cx:xFor(segment[0].time),cy:yFor(segment[0].volts),r:2.2}));
    for(let i=0;i<=4;i++)svg.append(svgNode('text',{x:left+width*i/4,y:220,'text-anchor':i===0?'start':i===4?'end':'middle'},KiseroChartRange.tick(start+span*i/4)));
    summary.textContent=`Recorded battery readings · ${recent.length} samples`;
    let selected=recent.length-1;
    const frame=svg.parentElement;
    const hide=()=>{tooltip.hidden=true;svg.querySelector('.sensor-hover')?.remove();};
    const show=index=>{
      selected=Math.max(0,Math.min(recent.length-1,index));const row=recent[selected],x=xFor(row.time);
      svg.querySelector('.sensor-hover')?.remove();
      const hover=svgNode('g',{class:'sensor-hover','pointer-events':'none'});
      hover.append(svgNode('line',{x1:x,x2:x,y1:top,y2:bottom,stroke:'#78827e','stroke-dasharray':'4 4'}),svgNode('circle',{cx:x,cy:yFor(row.volts),r:5,class:'temp-dot'}));
      svg.append(hover);
      tooltip.replaceChildren();
      for(const label of [sensorTime(row.time),`Battery: ${row.volts.toFixed(2)} V`,row.amps>0?`Chargers supplying: ${row.amps.toFixed(1)} A`:'Chargers supplying nothing']){const line=document.createElement('div');line.textContent=label;tooltip.append(line);}
      tooltip.hidden=false;tooltip.style.left=`${Math.max(8,Math.min(x/total*frame.clientWidth+12,frame.clientWidth-tooltip.offsetWidth-8))}px`;tooltip.style.top='8px';
    };
    const point=event=>{const box=svg.getBoundingClientRect(),time=start+Math.max(0,Math.min(1,((event.clientX-box.left)/box.width*total-left)/width))*span;const nearest=recent.reduce((best,row,i)=>Math.abs(row.time-time)<Math.abs(recent[best].time-time)?i:best,0);if(Math.abs(recent[nearest].time-time)>GAP_MS/2)hide();else show(nearest);};
    svg.onpointermove=point;svg.onpointerdown=event=>{event.preventDefault();point(event);};svg.onpointerleave=hide;
    svg.onfocus=()=>show(selected);svg.onblur=hide;
    svg.onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key)){event.preventDefault();if(event.key==='Escape')hide();else show(event.key==='Home'?0:event.key==='End'?recent.length-1:selected+(event.key==='ArrowLeft'?-1:1));}};
  }
  window.addEventListener('kisero-power-history',event=>{
    samples=(event.detail.samples||[]).map(row=>({time:Date.parse(row.observedAt),volts:row.solarBatteryV??row.shoreBatteryV,amps:(row.solarCurrentA||0)+(row.shoreCurrentA||0)}))
      .filter(row=>Number.isFinite(row.time)&&row.volts>0).sort((a,b)=>a.time-b.time);
    render();
  });
  window.addEventListener('kisero-chart-range',render);
  window.addEventListener('resize',render);
  setInterval(render,60000);
  render();
})();
