import {traceConnectedDrains} from './drainage-bfs.mjs';
import {$,clamp,number,measure,rainModel,gardenModel,climate,json,nearestSegment,places,node} from './model.mjs';
const clear={rain:'Rainfall cross-section',coast:'Coastal elevation profile',garden:'One-hectare test plot'};
export function createLabs(scene,getPlace,choose){
  const canvas=$('labCanvas'),ctx=canvas.getContext('2d'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let lab='rain',nearby=null,cityData,requestId=0,replayTime=1,frame=0,visible=false,appliedSea=false,gardenShown=false,lookupController;
  function val(id){return $(id).valueAsNumber}
  const labels=[[ 'rate','rateOut',' mm/h'],['minutes','minutesOut',' min'],['sea','seaOut',' m'],['depth','depthOut',' mm'],['garden','gardenOut','%']];
  function readings(){
    for(const [i,o,u] of labels)$(o).textContent=measure(val(i),u);
    const valid=['area','runoff'].every(id=>Number.isFinite(val(id))&&$(id).validity.valid)&&$('capacity').validity.valid;
    const r=rainModel(val('rate'),val('minutes'),val('area'),val('runoff'),val('capacity'));
    const result=$('rainResult');result.replaceChildren();
    if(valid){
      result.append(node('b',number(r.volume,1)+' m³ runoff'),document.createTextNode(' from '+number(r.depth,1)+' mm of rain.'));
      result.append(node('small',number(r.flow,1)+' L/s average flow. '+(r.excess===null?'Enter a drain capacity to estimate overflow.':number(r.excess,1)+' m³ exceeds the assumed capacity.')));
    }else result.textContent='Enter a positive catchment area, a runoff share from 0 to 100%, and a valid capacity.';
    $('replay').disabled=!valid;
    $('seaResult').textContent=val('sea')?('Land from 0 to +'+val('sea')+' m will be highlighted in cyan.'):'At present sea level the experiment adds no shading.';
    $('showCoast').textContent=appliedSea?'View on map':'Apply to map';
    const water=gardenModel(val('depth'),val('garden'));
    $('gardenResult').textContent=number(water.after,1)+' m³ runoff after planting, compared with '+number(water.before,1)+' m³ on pavement. '+number(water.saved*1000)+' litres avoided.';
    draw();
  }
  function path(points,fill,stroke){
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke()}
  }
  function line(x1,y1,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
  function draw(){
    if(!ctx)return;const W=680,H=440;ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#203d42');g.addColorStop(1,'#122e34');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    for(let x=36;x<W;x+=43)for(let y=21;y<H;y+=40){ctx.fillStyle='#a6b9aa35';ctx.fillRect(x,y,1.3,1.3)}
    if(lab==='coast'){
      const shore=[[0,275],[60,265],[145,250],[205,242],[282,227],[365,213],[420,175],[468,167],[522,125],[585,116],[680,63]];
      path([...shore,[680,385],[0,385]],'#9aa87f');
      path([...shore.map(([x,y])=>[x,y+12]),[680,385],[0,385]],'#756c54');
      for(let i=0;i<5;i++){ctx.beginPath();shore.forEach(([x,y],j)=>j?ctx.lineTo(x,Math.min(380,y+26+i*18+5*Math.sin(x))):ctx.moveTo(x,y+26+i*18));ctx.strokeStyle='#938a6f';ctx.stroke()}
      const seaLine=245-val('sea')*1.36;
      ctx.save();ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(680,0);[...shore].reverse().forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath();ctx.clip();
      ctx.fillStyle='#65bdc4c9';ctx.fillRect(0,seaLine,W,H-seaLine);line(0,seaLine,W,seaLine,'#c5f0df',2);ctx.restore();
      line(20,245,195,245,'#e4f0da98');ctx.fillStyle='#f0ecda';ctx.font='16px sans-serif';ctx.fillText('+'+val('sea')+' m',31,seaLine-9);
      return;
    }
    // Oblique orthographic section. x spans the catchment, y follows the channel and z is elevation.
    const p=(x,y,z)=>[91+3.53*x+1.40*y,223+.845*x-1.04*y-2.0*z];
    const grade=(x,y)=>12-.075*x+.013*y;
    const face=(coords,col,border)=>path(coords.map(([x,y,z])=>p(x,y,z)),col,border);
    const surface=(x0,y0,x1,y1,c)=>face([[x0,y0,grade(x0,y0)],[x1,y0,grade(x1,y0)],[x1,y1,grade(x1,y1)],[x0,y1,grade(x0,y1)]],c);
    face([[0,0,grade(0,0)],[112,0,grade(112,0)],[112,0,-27],[0,0,-27]],'#ae8f69');
    face([[112,0,grade(112,0)],[112,79,grade(112,79)],[112,79,-27],[112,0,-27]],'#756957');
    for(let i=0;i<4;i++){const a=p(0,0,-2-i*6),b=p(112,0,-7-i*5);line(...a,...b,'#806e54',1.5)}
    surface(0,0,112,79,lab==='garden'?'#b1b9ad':'#92aaa0');
    for(let x=0;x<112;x+=8){const a=p(x,0,grade(x,0)),b=p(x,79,grade(x,79));line(...a,...b,'#d8e4d062')}
    for(let y=0;y<80;y+=8){const a=p(0,y,grade(0,y)),b=p(112,y,grade(112,y));line(...a,...b,'#d8e4d062')}
    if(lab==='garden'){
      const share=val('garden')/100;surface(0,0,112*share,79,'#769774');
      for(let i=0;i<300*share;i++){
        const x=(i*.6180339887%1)*112*share,y=(i*.37421%1)*79,[a,b]=p(x,y,grade(x,y));
        line(a,b,a-2,b-4,'#486d4f');line(a,b,a+2,b-5,'#426c46');
      }
    }else{
      surface(92,0,99,79,'#2c5055');surface(94,0,98,79,'#79bfc1');
      const grate=(x,y)=>{surface(x,y,x+7,y+12,'#344746');for(let i=1;i<11;i+=2){const a=p(x,y+i,grade(x,y+i)+.1),b=p(x+7,y+i,grade(x+7,y+i)+.1);line(...a,...b,'#bac7b4',1.5)}};
      grate(87,18);grate(87,49);
      const exit=p(96,0,-10);ctx.fillStyle='#4b4e44';ctx.beginPath();ctx.ellipse(...exit,15,11,.2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#172c2e';ctx.beginPath();ctx.ellipse(...exit,11,7,.2,0,Math.PI*2);ctx.fill();
      if(val('rate')>0&&replayTime>0){const fin=p(100,0,-17);line(exit[0]-7,exit[1]+1,fin[0],fin[1],'#73c2c7',3)}
    }
    const intensity=lab==='garden'?val('depth')*.6:val('rate'),drops=Math.min(180,Math.round(intensity*1.9));
    for(let i=0;i<drops;i++){
      const x=((i*37+4)%113),y=((i*47+19)%79),phase=(i*.618+replayTime*4.8)%1;
      const h=grade(x,y)+(1-phase)*(35+(i%23));const a=p(x,y,h),b=p(x-.55,y+.4,h+4+(i%3));
      line(...a,...b,'rgba(204,235,236,'+(.35+(i%9)/23)+')',1+(i%3)*.25);
    }
  }
  function stopReplay(){cancelAnimationFrame(frame);frame=0;replayTime=1;$('replay').textContent='Replay storm';$('plotUnit').textContent='Illustration'}
  $('replay').onclick=()=>{
    stopReplay();let start;
    function tick(t){
      if(!visible||document.hidden){stopReplay();draw();return}
      start??=t;replayTime=reduced.matches?1:clamp((t-start)/4500,0,1);
      $('plotUnit').textContent=Math.round(val('minutes')*replayTime)+' of '+val('minutes')+' min';draw();
      if(replayTime<1)frame=requestAnimationFrame(tick);else{$('replay').textContent='Replay storm';frame=0}
    }
    $('replay').textContent='Replaying…';frame=requestAnimationFrame(tick);
  };
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(!visible&&frame){stopReplay();draw()}}).observe(canvas);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame){stopReplay();draw()}});
  const sizeObs=new ResizeObserver(()=>{const width=canvas.clientWidth;if(!width)return;const d=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(width*d);canvas.height=Math.round(width*440/680*d);draw()});sizeObs.observe(canvas);
  document.querySelectorAll('[data-lab]').forEach(btn=>btn.onclick=()=>{
    lab=btn.dataset.lab;stopReplay();for(const b of document.querySelectorAll('[data-lab]')){const selected=b.dataset.lab===lab;b.setAttribute('aria-pressed',String(selected));$('lab-'+b.dataset.lab).hidden=!selected}
    $('plotCaption').textContent=clear[lab];canvas.setAttribute('aria-label',clear[lab]);draw();
  });
  for(const id of ['rate','minutes','area','runoff','capacity','sea','depth','garden']){
    $(id).addEventListener('input',()=>{stopReplay();readings();if(id==='garden')scene.changeGarden(val('garden'))});
  }
  $('sea').onchange=()=>{if(appliedSea)scene.sea(val('sea'),getPlace(),false)};
  $('showCoast').onclick=()=>{appliedSea=true;readings();scene.sea(val('sea'),getPlace(),true)};
  $('plotGarden').onclick=()=>{gardenShown=!gardenShown;scene.garden(getPlace(),val('garden'),gardenShown);$('plotGarden').textContent=gardenShown?'Hide test plot':'Show test plot'};
  const cityLink='https://data.opencity.in/dataset/bengaluru-stormwater-drains-maps';
  const water=()=>cityData||(cityData=json('media/bengaluru-water.json').catch(e=>{cityData=null;throw e}));
  const inCity=(lat,lon)=>lat>=12.83&&lat<=13.15&&lon>=77.45&&lon<=77.79;
  function reset(){
    requestId++;lookupController?.abort();nearby=null;scene.clearNetwork();$('showLocal').hidden=true;$('traceDrains').hidden=true;$('drainMessage').textContent='';$('nearDrains').disabled=false;
    $('drainText').textContent='Explore Bengaluru’s 2022 stormwater records or check public mapping within 750 metres of this pin.';
  }
  $('cityDrains').onclick=async()=>{
    const id=++requestId;$('drainText').textContent='Opening the municipal network…';
    try{const d=await water();if(id!==requestId)return;
      const p={name:'Silk Board Junction',region:'Bengaluru, India',lat:12.9177,lon:77.6245};choose(p);
      $('drainText').textContent='Bengaluru · 2022 · '+number(Object.values(d.recordCounts||d.counts).reduce((a,b)=>a+b,0))+' stormwater records. Teal primary, amber secondary, violet tertiary. Network capacities are unknown.';
      await scene.showNetwork(d.groups,p,11);
    }catch{if(id===requestId)$('drainText').textContent='The municipal map could not load. The source catalogue is linked below.'}
  };
  async function remoteLines(p,signal){
    const q='[out:json][timeout:10];way(around:750,'+p.lat+','+p.lon+')["waterway"~"^(drain|ditch|canal|stream)$"];out geom;';
    const mirrors=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
    for(const endpoint of mirrors){
      try{const d=await json(endpoint+'?data='+encodeURIComponent(q),signal,12000);if(d.remark||!Array.isArray(d.elements))throw Error();const groups={};
        for(const way of d.elements){if(way.geometry?.length>1)(groups[way.tags.waterway]??=[]).push(way.geometry.map(v=>[v.lon,v.lat]))}
        return groups;
      }catch(e){if(signal.aborted)throw e}
    }throw Error('No drainage feed');
  }
  $('nearDrains').onclick=async()=>{
    const id=++requestId,p=getPlace();lookupController?.abort();lookupController=new AbortController();
    $('nearDrains').disabled=true;$('drainText').textContent='Checking the area within 750 m…';$('showLocal').hidden=true;$('traceDrains').hidden=true;$('drainMessage').textContent='';
    try{
      let groups,source;if(inCity(p.lat,p.lon)){
        const d=await water();groups={};for(const [k,lines] of Object.entries(d.groups))groups[k]=lines.filter(line=>nearestSegment(line,p.lat,p.lon,750));
        source='BBMP / KSRSAC, 2022';
      }else{groups=await remoteLines(p,lookupController.signal);source='OpenStreetMap surface waterways'}
      if(id!==requestId)return;nearby=groups;
      const count=Object.values(groups).reduce((n,g)=>n+g.length,0);
      $('drainText').textContent=count?number(count)+' mapped line segments within 750 m · '+source+'. Pipe capacity and blockage status need local measurements.':'No matching lines within 750 m in '+source+'. Drainage capacity remains unknown.';
      $('showLocal').hidden=!count;$('traceDrains').hidden=!count;
    }catch{if(id===requestId)$('drainText').textContent='The public drainage feed is unavailable for this pin. You can still simulate rainfall with your own catchment assumptions.'}
    finally{if(id===requestId)$('nearDrains').disabled=false}
  };
  $('showLocal').onclick=()=>{
    if(!nearby)return;
    $('drainMessage').textContent='';
    scene.showNetwork(nearby,getPlace(),15);
  };
  $('traceDrains').onclick=()=>{
    if(!nearby)return;
    const pin=getPlace();
    const result=traceConnectedDrains(nearby,pin);
    $('drainMessage').textContent='BFS reached '+number(result.vertices)+' mapped points and '+number(result.segments)+' connected segments. The trace follows shared mapped coordinates.';
    scene.showNetwork(result.groups,pin,15);
  };
  function year(){
    const y=val('year'),m=climate(y);$('yearOut').textContent=y;
    $('warming').textContent='+'+m.warming.toFixed(1)+' °C';$('forestLoss').textContent=number(m.forest)+' Mha';$('extremeRain').textContent=m.rain.toFixed(1)+'×';
  }
  $('year').oninput=year;year();readings();return {reset};
}

