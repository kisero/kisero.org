/* Wind history shares the cabin chart geometry, colors and hover controls. */
(()=>{
  const windSvg=document.getElementById('wind-chart');
  let samples=[];
  const svgNode=(name,attrs={},text='')=>{const node=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v]of Object.entries(attrs))node.setAttribute(k,String(v));if(text)node.textContent=text;return node;};
  const sensorTime=value=>new Date(value).toLocaleString(window.KiseroI18n.locale,{dateStyle:'medium',timeStyle:'short'});
  function drawWindChart(samples){
    windSvg.replaceChildren();
    document.getElementById('wind-tooltip').hidden=true;
    windSvg.onpointermove=windSvg.onpointerdown=windSvg.onpointerleave=windSvg.onfocus=windSvg.onblur=windSvg.onkeydown=null;
    const {start,end,days}=KiseroChartRange.window();
    windSvg.setAttribute('aria-label','Recorded true wind speed and direction');
    const recent=samples.filter(sample=>{const time=Date.parse(sample.observedAt);return time>=start&&time<=end;}).sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt));
    if(!recent.length){document.getElementById('wind-chart-summary').textContent='No readings in this period';windSvg.append(svgNode('text',{x:320,y:125,'text-anchor':'middle',class:'chart-empty'},'No wind readings received yet'));return;}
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
      let path='',previous=0,lastAngle=null;
      for(const sample of recent){
        const time=Date.parse(sample.observedAt),command=time-previous>15*60000||(key==='trueWindDirectionDeg'&&lastAngle!==null&&Math.abs(Number(sample[key])-lastAngle)>180)?'M':'L';
        path+=`${command}${xFor(sample)},${yFor(Number(sample[key]),min,max)} `;
        previous=time;lastAngle=Number(sample[key]);
      }
      windSvg.append(svgNode('path',{class:style,d:path}));
    }
    // Dense markers obscure the lines. Keep isolated readings visible across gaps.
    const dots=recent.length<=80?recent:recent.filter((sample,index)=>{
      const time=Date.parse(sample.observedAt);
      const before=recent[index-1],after=recent[index+1];
      return (!before||time-Date.parse(before.observedAt)>15*60000)
        &&(!after||Date.parse(after.observedAt)-time>15*60000);
    });
    for(const sample of dots){
      const time=sensorTime(sample.observedAt),temperature=Number(sample.trueWindSpeedKn),humidity=Number(sample.trueWindDirectionDeg);
      const tempDot=svgNode('circle',{class:'temp-dot',cx:xFor(sample),cy:yFor(temperature,tMin,tMax),r:recent.length>80?2.2:4});
      tempDot.append(svgNode('title',{},`${time} · ${temperature.toFixed(2)} kn`));
      const humidityDot=svgNode('circle',{class:'humidity-dot',cx:xFor(sample),cy:yFor(humidity,hMin,hMax),r:recent.length>80?2.2:4});
      humidityDot.append(svgNode('title',{},`${time} · ${humidity.toFixed(1)}° true`));
      windSvg.append(tempDot,humidityDot);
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
    const point=event=>{const rect=windSvg.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,((event.clientX-rect.left)/rect.width*640-left)/width)),time=first+ratio*span;show(recent.reduce((best,row,i)=>Math.abs(Date.parse(row.observedAt)-time)<Math.abs(Date.parse(recent[best].observedAt)-time)?i:best,0));};
    windSvg.onpointermove=point;windSvg.onpointerdown=point;windSvg.onpointerleave=hide;
    windSvg.onfocus=()=>show(selected);windSvg.onblur=hide;
    windSvg.onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key)){event.preventDefault();if(event.key==='Escape')hide();else show(event.key==='Home'?0:event.key==='End'?recent.length-1:selected+(event.key==='ArrowLeft'?-1:1));}};

  }

  function render(){
    drawWindChart(samples);
    const latest=samples.at(-1),summary=document.getElementById('wind-chart-summary');
    const stale=latest&&Date.now()-Date.parse(latest.observedAt)>600000;
    summary.classList.toggle('data-warning',!!stale);
    if(stale)summary.textContent=`No readings since ${sensorTime(latest.observedAt)}`;
  }
  window.addEventListener('kisero-sensor-history',event=>{
    samples=(event.detail.windSamples||[]).filter(row=>Number.isFinite(row.trueWindSpeedKn)&&Number.isFinite(row.trueWindDirectionDeg)).sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt));
    render();
  });
  window.addEventListener('kisero-chart-range',render);
  setInterval(render,60000);
  render();
})();
