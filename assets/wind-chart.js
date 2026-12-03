/* Wind history shares the cabin chart geometry, colors and hover controls. */
(()=>{
  const windSvg=document.getElementById('wind-chart');
  let samples=[];
  const WIND_GAP_MS=7.5*60000;
  // Average only inside continuous reporting runs. Never fill instrument-off gaps.
  function windSegments(rows,minutes){
    const segments=[];let segment=[],bucket=null,previous=null;
    function flush(){
      if(!bucket)return;
      const direction=Math.hypot(bucket.sin,bucket.cos)/bucket.count<1e-6?null:(Math.atan2(bucket.sin,bucket.cos)*180/Math.PI+360)%360;
      segment.push({observedAt:new Date(bucket.time/bucket.count).toISOString(),trueWindSpeedKn:bucket.speed/bucket.count,trueWindDirectionDeg:direction});bucket=null;
    }
    for(const row of rows){
      const time=Date.parse(row.observedAt),slot=Math.floor(time/(minutes*60000));
      if(previous!==null&&time-previous>WIND_GAP_MS){flush();if(segment.length)segments.push(segment);segment=[];}
      if(bucket&&bucket.slot!==slot)flush();
      if(!bucket)bucket={slot,count:0,time:0,speed:0,sin:0,cos:0};
      const radians=row.trueWindDirectionDeg*Math.PI/180;
      bucket.count++;bucket.time+=time;bucket.speed+=row.trueWindSpeedKn;bucket.sin+=Math.sin(radians);bucket.cos+=Math.cos(radians);previous=time;
    }
    flush();if(segment.length)segments.push(segment);return segments;
  }
  const svgNode=(name,attrs={},text='')=>{const node=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v]of Object.entries(attrs))node.setAttribute(k,String(v));if(text)node.textContent=text;return node;};
  const sensorTime=value=>new Date(value).toLocaleString(window.KiseroI18n.locale,{dateStyle:'medium',timeStyle:'short'});
  function drawWindChart(samples){
    windSvg.replaceChildren();
    document.getElementById('wind-tooltip').hidden=true;
    windSvg.onpointermove=windSvg.onpointerdown=windSvg.onpointerleave=windSvg.onfocus=windSvg.onblur=windSvg.onkeydown=null;
    const {start,end,days}=KiseroChartRange.window();
    windSvg.setAttribute('aria-label','Recorded true wind speed and direction');
    const recent=samples.filter(sample=>{const time=Date.parse(sample.observedAt);return time>=start&&time<=end;}).sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt));
    if(!recent.length){document.getElementById('wind-chart-summary').textContent='';return;}
    const averageMinutes=days===1?5:days===7?15:60,segments=windSegments(recent,averageMinutes);
    windSvg.dataset.averageMinutes=String(averageMinutes);windSvg.dataset.sourcePoints=String(recent.length);windSvg.dataset.plottedPoints=String(segments.reduce((count,segment)=>count+segment.length,0));
    const left=56,right=584,top=30,bottom=186,width=right-left,height=bottom-top;
    const temperatures=recent.map(sample=>Number(sample.trueWindSpeedKn)),humidities=recent.map(sample=>Number(sample.trueWindDirectionDeg));
    const tMin=0,tMax=Math.max(5,Math.ceil(Math.max(...temperatures)/5)*5),hMin=0,hMax=360;
    const first=start,span=Math.max(1,end-start);
    const xFor=sample=>left+(Date.parse(sample.observedAt)-first)/span*width;
    const yFor=(value,min,max)=>bottom-(value-min)/(max-min)*height;
    for(let i=0;i<5;i++){
      const fraction=i/4,y=top+fraction*height,tickT=tMax-fraction*(tMax-tMin),tickH=hMax-fraction*(hMax-hMin);
      windSvg.append(svgNode('line',{x1:left,y1:y,x2:right,y2:y,class:'grid'}));
      windSvg.append(svgNode('text',{x:10,y:y+4},`${tickT.toFixed(0)} kn`));
      windSvg.append(svgNode('text',{x:592,y:y+4},`${tickH.toFixed(0)}°`));
    }
    const tracks=[['trueWindSpeedKn','temp-line',tMin,tMax],['trueWindDirectionDeg','humidity-line',hMin,hMax]];
    for(const [key,style,min,max] of tracks){
      let path='';
      for(const segment of segments){
        let lastAngle=null,open=false;
        for(const sample of segment){
          const value=sample[key];if(!Number.isFinite(value)){open=false;lastAngle=null;continue;}
          const command=!open||(key==='trueWindDirectionDeg'&&lastAngle!==null&&Math.abs(value-lastAngle)>180)?'M':'L';
          path+=`${command}${xFor(sample)},${yFor(value,min,max)} `;open=true;lastAngle=value;
        }
      }
      windSvg.append(svgNode('path',{class:style,d:path}));
    }
    // A reporting run with only one averaged point still needs a visible mark.
    for(const segment of segments){
      if(segment.length!==1)continue;
      const sample=segment[0];
      for(const [key,style,min,max]of tracks){
        if(Number.isFinite(sample[key]))windSvg.append(svgNode('circle',{class:style==='temp-line'?'temp-dot':'humidity-dot',cx:xFor(sample),cy:yFor(sample[key],min,max),r:2.2}));
      }
    }
    for(let i=0;i<=4;i++){
      windSvg.append(svgNode('text',{x:left+width*i/4,y:220,'text-anchor':i===0?'start':i===4?'end':'middle'},KiseroChartRange.tick(start+(end-start)*i/4)));
    }
    document.getElementById('wind-chart-summary').textContent=`Recorded wind readings · ${recent.length} samples`;
    let selected=recent.length-1;
    const tooltip=document.getElementById('wind-tooltip'),frame=windSvg.parentElement;
    const hide=()=>{tooltip.hidden=true;windSvg.querySelector('.sensor-hover')?.remove();};
    const show=index=>{
      selected=Math.max(0,Math.min(recent.length-1,index));const sample=recent[selected],x=xFor(sample);
      windSvg.querySelector('.sensor-hover')?.remove();
      const hover=svgNode('g',{class:'sensor-hover','pointer-events':'none'});
      hover.append(svgNode('line',{x1:x,x2:x,y1:top,y2:bottom,stroke:'#78827e','stroke-dasharray':'4 4'}),svgNode('circle',{cx:x,cy:yFor(Number(sample.trueWindSpeedKn),tMin,tMax),r:5,class:'temp-dot'}),svgNode('circle',{cx:x,cy:yFor(Number(sample.trueWindDirectionDeg),hMin,hMax),r:5,class:'humidity-dot'}));windSvg.append(hover);
      tooltip.replaceChildren();
      for(const label of [sensorTime(sample.observedAt),`True wind: ${Number(sample.trueWindSpeedKn).toFixed(2)} kn`,`Direction: ${Number(sample.trueWindDirectionDeg).toFixed(1)}° true`]){const line=document.createElement('div');line.textContent=label;tooltip.append(line);}
      tooltip.hidden=false;tooltip.style.left=`${Math.max(8,Math.min(x/640*frame.clientWidth+12,frame.clientWidth-tooltip.offsetWidth-8))}px`;tooltip.style.top='8px';
    };
    const point=event=>{const rect=windSvg.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,((event.clientX-rect.left)/rect.width*640-left)/width)),time=first+ratio*span;const nearest=recent.reduce((best,row,i)=>Math.abs(Date.parse(row.observedAt)-time)<Math.abs(Date.parse(recent[best].observedAt)-time)?i:best,0);if(Math.abs(Date.parse(recent[nearest].observedAt)-time)>WIND_GAP_MS/2)hide();else show(nearest);};
    windSvg.onpointermove=point;windSvg.onpointerdown=event=>{event.preventDefault();point(event);};windSvg.onpointerleave=hide;
    windSvg.onfocus=()=>show(selected);windSvg.onblur=hide;
    windSvg.onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key)){event.preventDefault();if(event.key==='Escape')hide();else show(event.key==='Home'?0:event.key==='End'?recent.length-1:selected+(event.key==='ArrowLeft'?-1:1));}};

  }

  function render(){
    drawWindChart(samples);
    document.getElementById('wind-chart-summary').classList.remove('data-warning');
  }
  window.addEventListener('kisero-sensor-history',event=>{
    samples=(event.detail.windSamples||[]).filter(row=>Number.isFinite(row.trueWindSpeedKn)&&Number.isFinite(row.trueWindDirectionDeg)).sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt));
    render();
  });
  window.addEventListener('kisero-chart-range',render);
  setInterval(render,60000);
  render();
})();
