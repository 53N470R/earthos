import {readWind,windParticles} from './wind.mjs?v=strr';
import {atlasSurfaces,orbitalSurface} from './orbital-layer.mjs?v=india-pov';
import {$,clamp,wrapLon,icon,node,coordinates,rainRate,json,places,formatIST} from './model.mjs?v=strr';
import {globeHit,globePoint,sphereRenderer,rotatePreviews} from './sphere.mjs?v=preview-ready';
import {drawWeather} from './weather-art.mjs';

export function createScene(onSelect){
  const orbit=$('orbit'),stage=$('stage'),sphere=$('sphereBox'),fx=$('weatherFx'),label=$('pinLabel'),ctx=fx.getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const cam={lat:20,lon:63},goal={...cam};
  let pin=places[0],weather=null,report=null,points=[],mode='orbit',choice='sat',mapApi,mapPromise,opening=0,renderSphere;
  let visible=true,moving=false,paused=reduced.matches,raf=0,lastFrame=0,clock=0,intro=0,zoom=1,dirty=true,hadFx=false,manualMotion=false;
  let box={cx:0,cy:0,r:1},baseSize=1,mapOpenedAt=0,geotimer,fieldSeq=0,fieldAbort,originSize='';
  let wantedNetwork=null,wantedSea=0,wantedPlot=null,fieldKey='';
  const marks=new Map();
  const showReports=()=>choice==='events'||$('reportCheck').checked;
  let reports=[];
  $('reportCheck').onchange=()=>{if($('reportCheck').checked)window.dispatchEvent(new Event('load-reports'));dirty=true;request()};
  const views=[
    ['sat','Photorealistic','Satellite imagery and clouds'],
    ['surface','Clear surface','Land and oceans without cloud cover'],
    ['plates','Tectonic plates','Mapped plate boundaries'],
    ['night','Earth at night','City lights from orbit'],
    ['political','Political','Country boundaries'],
    ['street','Streets','OpenStreetMap cartography'],
    ['events','Natural events','Reported fires, storms and earthquakes'],
    ['temperature','Temperature','Monthly mean air temperature'],
    ['satRain','Satellite rain','Precipitation estimates from orbit'],
    ['radar','Radar','Recent precipitation radar'],
    ['field','Rain & storms','Animated conditions from the weather model'],
    ['wind','Wind','Moving surface winds from the latest model'],
  ];
  const modeName=$('atlasMode'), modeStatus=$('atlasStatus');
  const gallery=$('atlasViews'),viewer=$('atlasViewer');
  const previews=new Map();
  let viewerRendererStarted=false;
  function startViewerRenderer(){
    if(viewerRendererStarted)return;
    viewerRendererStarted=true;
    sphereRenderer($('sphere')).then(r=>{renderSphere=r;if(overlay)r.surface(overlay,overlayOpacity);dirty=true;request()}).catch(()=>{$('scaleText').textContent='Orbital image · map available';sphere.ondblclick=()=>detail(pin,12)});
  }
  function openViewer(){
    if(viewer.open)return;
    viewer.showModal();
    startViewerRenderer();
    visible=true;
    resize();queueField();
  }
  $('closeAtlasViewer').onclick=()=>viewer.close();
  viewer.addEventListener('close',()=>{visible=false;cancelAnimationFrame(raf);raf=0});
  viewer.querySelector('.hero-links a').addEventListener('click',()=>viewer.close());
  document.querySelectorAll('a[href="#orbit"]').forEach(link=>link.addEventListener('click',event=>{
    event.preventDefault();
    if(mode==='map')returnOrbit();
    openViewer();
  }));
  if(location.hash==='#orbit')queueMicrotask(openViewer);
  const buttons=new Map();
  for(const [key,title,description] of views){
    const button=node('button',undefined,'atlas-view view-'+key);
    button.type='button';
    const preview=node('i',undefined,'atlas-preview');
    preview.setAttribute('aria-hidden','true');
    const canvas=node('canvas');
    canvas.width=canvas.height=288;
    preview.append(canvas);
    previews.set(key,canvas);
    button.append(preview,node('strong',title),node('small',description));
    button.setAttribute('aria-pressed',String(key==='sat'));
    button.onclick=()=>{
      if(mode==='map')returnOrbit(pin,key);
      else setChoice(key);
      if(key==='wind')detail(pin,6);
      else openViewer();
      stage.focus({preventScroll:true});
    };
    buttons.set(key,button);
    gallery?.append(button);
    if(key==='sat'||key==='street')continue;
    const entry=node('label'),radio=node('input'),swatch=node('i');
    radio.type='radio';radio.name='base';radio.value=key;
    swatch.className='layer-swatch swatch-'+key;swatch.setAttribute('aria-hidden','true');
    entry.append(radio,swatch,node('span',title));
    $('layerOptions').append(entry);
  }
  if(gallery)rotatePreviews(previews,atlasSurfaces,$('previewMotion'),viewer);
  function motionUI(){const btn=$('motion');btn.innerHTML=icon(paused?'play':'pause');btn.setAttribute('aria-label',paused?'Resume globe and weather motion':'Pause globe and weather motion');btn.setAttribute('aria-pressed',String(paused));btn.title=btn.getAttribute('aria-label')}
  motionUI();
  function resize(){
    if(mode==='orbit'){
      sphere.style.removeProperty('width');sphere.style.removeProperty('height');
      baseSize=sphere.offsetWidth||350;
      sphere.style.width=sphere.style.height=baseSize*zoom+'px';
    }
    const a=stage.getBoundingClientRect(),b=sphere.getBoundingClientRect();
    box={cx:b.left-a.left+b.width/2,cy:b.top-a.top+b.height/2,r:b.width*.486};
    const dpr=Math.min(1.4,devicePixelRatio||1);fx.width=Math.round(a.width*dpr);fx.height=Math.round(a.height*dpr);ctx?.setTransform(dpr,0,0,dpr,0,0);
    if(mode==='map'&&mapApi)mapApi.map.invalidateSize({animate:false});
    dirty=true;request();
  }
  function request(){if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(frame)}
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible){dirty=true;request();queueField()}else{cancelAnimationFrame(raf);raf=0;clearTimeout(geotimer);fieldAbort?.abort();fieldKey=''}});
  observer.observe(orbit);new ResizeObserver(resize).observe(stage);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else{lastFrame=0;dirty=true;request();queueField()}});
  function project(p){return mode==='map'&&mapApi?mapApi.project(p.lat,p.lon):globePoint(p.lat,p.lon,cam,box)}
  function frame(time){
    raf=0;if(!visible||document.hidden)return;
    const budget=renderSphere?.software?70:42;
    if(!dirty&&lastFrame&&time-lastFrame<budget){request();return}
    const dt=lastFrame?Math.min(.12,(time-lastFrame)/1000):0;lastFrame=time;
    let anim=false;
    if(!paused)clock+=dt;
    if(mode==='orbit'){
      const difLon=wrapLon(goal.lon-cam.lon),difLat=goal.lat-cam.lat;
      const travel=Math.abs(difLon)+Math.abs(difLat)>.025;
      if(travel){const ease=paused?1:1-Math.exp(-dt*10);cam.lon=wrapLon(cam.lon+difLon*ease);cam.lat+=difLat*ease;anim=true}
      const drifting=!paused&&!moving&&!travel&&(manualMotion||intro<6);
      if(drifting){const step=dt*.42;cam.lon=wrapLon(cam.lon+step);goal.lon=cam.lon;intro+=dt;anim=true}
      if(renderSphere&&(dirty||travel||drifting)){renderSphere.draw(cam,baseSize*zoom,!['sat','events','field'].includes(choice)?0:clamp((2.35-zoom)/1.28,0,1),Math.min(clock,240)*.000023,moving||travel);$('poster').hidden=true}
    }
    if(hadFx){ctx?.clearRect(0,0,stage.clientWidth,stage.clientHeight);hadFx=false}
    if(ctx&&choice==='wind'&&paintWind){
      paintWind(ctx,paused?0:dt);hadFx=true;
      if(!paused)anim=true;
    }
    const pt=project(pin);
    const canSee=p=>p.visible&&p.x>=-60&&p.y>=-60&&p.x<=stage.clientWidth+60&&p.y<=stage.clientHeight+60;
    label.hidden=!canSee(pt);
    if(!label.hidden){label.style.left=(pt.x-6)+'px';label.style.top=(pt.y-6)+'px'}
    const mapZ=mode==='map'&&mapApi?mapApi.map.getZoom():0;
    function fxAt(place,data,kind,field){
      if(!ctx||!data&&!kind)return;
      const anchor=project(place);
      if(!canSee(anchor))return;
      const cloudOK=mode==='orbit'?zoom<1.8:mapZ<11.8;
      if(!(data?.rate>0||data?.snow>0||data?.code>=95||data?.soon&&cloudOK||kind==='Volcanoes'||kind==='Severe Storms'))return;
      const size=mode==='orbit'?clamp(box.r*.144,13,58):clamp(24+(mapZ-4)*7.5,16,118);
      drawWeather(ctx,anchor,data,kind,clock,size*(field ? .72 : 1),cloudOK);
      hadFx=true;if(!paused)anim=true;
    }
    if(ctx&&showReports()){
      for(const item of reports){
        const dot=project(item);if(!canSee(dot))continue;
        ctx.beginPath();ctx.arc(dot.x,dot.y,4,0,Math.PI*2);
        ctx.fillStyle=item.kind==='Earthquakes'?'#e4bf69':item.kind==='Severe Storms'?'#8fdae4':'#f1a37d';
        ctx.fill();ctx.strokeStyle='#283532';ctx.lineWidth=1;ctx.stroke();hadFx=true;
      }
    }
    for(const cell of points)fxAt(cell,cell,null,true);
    if(choice!=='wind')fxAt(pin,weather,report?.kind,false);
    dirty=false;if(anim)request();
  }
  // Pass one small scene description per particle system and share a single visible animation loop.
  function updateWindPin(){
    const speed=weather?.windSpeed,direction=weather?.windDirection;
    const readout=$('windPin');
    readout.hidden=choice!=='wind'||(windGrid&&!windGrid.frames[+windHour.value]?.now)||!Number.isFinite(speed)||!Number.isFinite(direction);
    if(readout.hidden)return;
    const bearings=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    readout.textContent=pin.name+' · '+Math.round(speed)+' km/h from '+bearings[Math.round(direction/22.5)%16];
  }
  function updatePin(p,center=true){
    pin=p;weather=null;report=null;updateWindPin();label.querySelector('span').textContent=p.name==='Dropped pin'?'Pin':p.name;
    $('mapName').textContent=p.name;intro=7;
    if(mode==='orbit'&&center){goal.lat=clamp(p.lat,-89.7,89.7);goal.lon=p.lon}
    if(wantedPlot){wantedPlot.pin=p;mapApi?.garden(p,wantedPlot.share,true)}
    dirty=true;request();
  }
  function select(lat,lon){
    if(showReports()){
      const click=project({lat,lon});
      const hit=reports.find(r=>{const q=project(r);return q.visible&&Math.hypot(q.x-click.x,q.y-click.y)<10});
      if(hit){onSelect({name:hit.title,region:hit.kind,lat:hit.lat,lon:hit.lon,event:hit});return}
    }
    onSelect({name:'Dropped pin',region:'Geographic coordinates',lat:+lat.toFixed(5),lon:+wrapLon(lon).toFixed(5)});
  }
  function modeUI(next){
    mode=next;orbit.classList.toggle('is-map',next==='map');$('detailMap').hidden=next!=='map';document.querySelector('.map-ident').hidden=next!=='map';dirty=true;
  }
  function localMap(){
    if(!mapPromise){
      mapPromise=(async()=>{
        const css=document.createElement('link');css.rel='stylesheet';css.href='vendor/leaflet.css';document.head.append(css);
        const styles=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=reject});
        const js=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='vendor/leaflet.js';s.onload=resolve;s.onerror=reject;document.head.append(s)});
        const [mod]=await Promise.all([import('./map-view.mjs?v=strr'),js,styles]);
        mapApi=await mod.createMap({onPin:select,onCamera:cameraChange,onTileStatus:text=>{$('scaleText').textContent=text}});
        return mapApi;
      })().catch(e=>{mapPromise=null;throw e});
    }return mapPromise;
  }
  async function detail(p=pin,z=14){
    const token=++opening;intro=7;stopPointers();
    openViewer();
    $('scaleText').textContent='Opening map…';
    try{
      const api=await localMap();if(token!==opening)return;
      windRequest?.abort();paintWind=null;modeUI('map');mapOpenedAt=performance.now();api.view(p.lat,p.lon,z);resize();cameraChange(true);
      if(api.active()!==choice)await api.layer(choice);
      if(wantedNetwork)api.drains(wantedNetwork);
      if(wantedSea)api.sea(wantedSea);
      if(wantedPlot)api.garden(wantedPlot.pin,wantedPlot.share,true);
    }catch{if(token===opening){modeUI('orbit');resize();$('scaleText').textContent='Local map unavailable. Use + to retry.'}}
  }
  function returnOrbit(center=pin,next=choice){
    opening++;modeUI('orbit');zoom=1;cam.lat=goal.lat=clamp(center.lat,-89.7,89.7);cam.lon=goal.lon=center.lon;intro=7;
    setChoice(next);
    $('scaleText').textContent='Orbital view';resize();queueField();
  }
  function cameraChange(settled){
    if(mode!=='map'||!mapApi)return;
    const z=mapApi.map.getZoom();$('scaleText').textContent=z>=15?'Street detail':z>=11?'Neighbourhood':z>=6?'Regional view':'World map';
    dirty=true;request();
    if(settled){if(z<=1.25&&performance.now()-mapOpenedAt>350){const c=mapApi.map.getCenter().wrap();returnOrbit({lat:c.lat,lon:c.lng});return}queueField()}
  }
  function changeZoom(delta,anchor){
    intro=7;if(mode==='map'&&mapApi){
      const m=mapApi.map;if(m.getZoom()+delta<=1.25){const c=m.getCenter().wrap();returnOrbit({lat:c.lat,lon:c.lng})}
      else m.setZoom(clamp(m.getZoom()+delta,1,19),{animate:!paused});return;
    }
    const next=clamp(zoom*Math.pow(1.46,delta),.65,3.3);
    if(next>=1.9&&delta>0){
      const focus=anchor||{lat:cam.lat,lon:cam.lon};
      const native=Math.log2(2*Math.PI*box.r*Math.max(.3,Math.cos(focus.lat*Math.PI/180))/256);
      detail(focus,clamp(native,2.6,5));return;
    }zoom=next;resize();
  }
  function stopPointers(){marks.clear();moving=false}
  $('zoomIn').onclick=()=>changeZoom(1);$('zoomOut').onclick=()=>changeZoom(-1);$('backOrbit').onclick=()=>returnOrbit();
  $('dive').onclick=()=>detail(pin,14);$('motion').onclick=()=>{paused=!paused;manualMotion=!paused;intro=7;motionUI();dirty=true;request()};
  reduced.addEventListener('change',()=>{paused=reduced.matches;manualMotion=false;motionUI();dirty=true;request()});
  function xy(e){const r=stage.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
  let pinchDist=0,pinchZoom=1,dragged=false;
  sphere.addEventListener('pointerdown',e=>{
    if(mode!=='orbit'||e.button!==0)return;intro=7;manualMotion=false;const p=xy(e);marks.set(e.pointerId,p);sphere.setPointerCapture(e.pointerId);moving=true;
    if(marks.size===1)dragged=false;
    if(marks.size===2){const [a,b]=marks.values();pinchDist=Math.hypot(a.x-b.x,a.y-b.y);pinchZoom=zoom;dragged=true}
  });
  sphere.addEventListener('pointermove',e=>{
    const prev=marks.get(e.pointerId);if(!prev||mode!=='orbit')return;
    const p=xy(e);
    if(marks.size===2){marks.set(e.pointerId,p);const [a,b]=marks.values();const dest=pinchZoom*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,pinchDist);if(dest>=1.9){detail({lat:cam.lat,lon:cam.lon},3.7);return}zoom=clamp(dest,.65,1.9);resize();return}
    const dx=p.x-prev.x,dy=p.y-prev.y;if(!dragged&&Math.hypot(dx,dy)<3)return;
    dragged=true;marks.set(e.pointerId,p);cam.lon=goal.lon=wrapLon(cam.lon-dx*60/box.r);cam.lat=goal.lat=clamp(cam.lat+dy*60/box.r,-89.5,89.5);dirty=true;request();
  });
  sphere.addEventListener('pointerup',e=>{
    if(!marks.has(e.pointerId))return;
    if(!dragged){const p=xy(e),hit=globeHit(p.x,p.y,cam,box);if(hit)select(hit.lat,hit.lon)}
    marks.delete(e.pointerId);moving=marks.size>0;dirty=true;request();queueField();
  });
  sphere.addEventListener('pointercancel',()=>{stopPointers();dirty=true;request()});
  sphere.addEventListener('wheel',e=>{
    if(mode!=='orbit')return;e.preventDefault();const p=xy(e);
    changeZoom(clamp(-e.deltaY*(e.deltaMode===1?.06:.005),-1.3,1.3),globeHit(p.x,p.y,cam,box));
  },{passive:false});
  stage.addEventListener('keydown',e=>{
    if(e.target.closest('button,input,select'))return;
    if(['+','=','-'].includes(e.key)){e.preventDefault();changeZoom(e.key==='-'?-1:1);return}
    if(mode!=='orbit'||!e.key.startsWith('Arrow'))return;
    e.preventDefault();intro=7;if(e.key==='ArrowLeft')goal.lon-=10;if(e.key==='ArrowRight')goal.lon+=10;
    if(e.key==='ArrowUp')goal.lat=clamp(goal.lat+8,-89.5,89.5);if(e.key==='ArrowDown')goal.lat=clamp(goal.lat-8,-89.5,89.5);dirty=true;request();queueField();
  });
  async function field(){
    if(choice!=='field'||!visible||document.hidden)return;
    const cells=[];
    if(mode==='map'&&mapApi){
      const m=mapApi.map,sz=m.getSize();
      for(const y of [.23,.5,.77])for(const x of [.18,.5,.82]){
        const ll=m.containerPointToLatLng([sz.x*x,sz.y*y]).wrap();
        if(Math.abs(ll.lat)<86)cells.push({lat:+ll.lat.toFixed(3),lon:+ll.lng.toFixed(3)});
      }
    }else for(const y of [-.63,-.2,.24,.65])for(const x of [-.67,-.22,.28,.69]){
      const hit=globeHit(box.cx+box.r*x,box.cy+box.r*y,cam,box);if(hit)cells.push({lat:+hit.lat.toFixed(2),lon:+hit.lon.toFixed(2)});
    }
    if(!cells.length)return;
    const key=JSON.stringify(cells)+'/'+Math.floor(Date.now()/600000);if(fieldKey===key)return;fieldKey=key;
    const seq=++fieldSeq;fieldAbort?.abort();fieldAbort=new AbortController();
    $('layerNote').textContent='Checking model samples across this view…';
    const params=new URLSearchParams({latitude:cells.map(p=>p.lat).join(','),longitude:cells.map(p=>p.lon).join(','),current:'rain,showers,snowfall,weather_code',hourly:'precipitation_probability',forecast_hours:3});
    try{
      const records=await json('https://api.open-meteo.com/v1/forecast?'+params,fieldAbort.signal);if(seq!==fieldSeq||choice!=='field')return;
      points=records.map((r,i)=>({...cells[i],rate:rainRate(r.current),snow:r.current?.snowfall,code:r.current?.weather_code,soon:r.hourly?.precipitation_probability?.some(v=>v>=60)}));
      const count=points.filter(p=>p.rate>0).length;
      $('layerNote').textContent=count+' of '+points.length+' model samples show rain · '+formatIST(records[0]?.current?.time)+'. Dark clouds mark elevated rain chances within three hours.';
    }catch{if(seq===fieldSeq&&!fieldAbort.signal.aborted){points=[];fieldKey='';$('layerNote').textContent='Weather samples unavailable. Reselect the layer to retry.'}}
    dirty=true;request();
  }
  let paintWind,windRequest,windKey='',globalWind,windGrid,windTimer;
  const windHour=$('windHour'),windPlayback=$('windPlayback'),windTimeline=$('windTimeline');
  function stopWindPlayback(){
    clearInterval(windTimer);windTimer=0;
    windPlayback.textContent='Play';windPlayback.setAttribute('aria-label','Play wind forecast');
  }
  function applyWindHour(){
    const selected=windGrid.frames[+windHour.value];
    windGrid.vectors=selected.vectors;
    $('windTime').textContent=selected.now?'Now':formatIST(selected.time);
    windHour.setAttribute('aria-valuetext',$('windTime').textContent);
    updateWindPin();dirty=true;request();
  }
  windHour.oninput=()=>{stopWindPlayback();applyWindHour()};
  windPlayback.onclick=()=>{
    if(windTimer){stopWindPlayback();return}
    if(paused)$('motion').click();
    windPlayback.textContent='Pause';windPlayback.setAttribute('aria-label','Pause wind forecast');
    windTimer=setInterval(()=>{
      windHour.value=(+windHour.value+1)%windGrid.frames.length;
      applyWindHour();
    },950);
  };
  viewer.addEventListener('close',stopWindPlayback);
  async function windField(){
    if(choice!=='wind'||!visible||document.hidden)return;
    const regional=mode==='map'&&Boolean(mapApi);
    const bounds=regional?mapApi.map.getBounds():null;
    const extents=regional?{
      south:clamp(bounds.getSouth(),-85,84.9),north:clamp(bounds.getNorth(),-84.9,85),
      west:bounds.getWest(),east:Math.min(bounds.getEast(),bounds.getWest()+360)
    }:{south:-82,north:82,west:-180,east:180};
    const period=Math.floor(Date.now()/600000);
    const key=(regional?JSON.stringify(extents):'world')+'/'+period;
    if(key===windKey)return;
    windKey=key;
    windRequest?.abort();
    const controller=new AbortController();
    windRequest=controller;
    modeStatus.textContent=$('layerNote').textContent='Loading current surface winds…';
    try{
      const grid=!regional&&globalWind?.period===period?globalWind.grid:
        await readWind(extents,regional?9:13,regional?8:9,controller.signal);
      if(controller.signal.aborted||choice!=='wind')return;
      if(!regional)globalWind={period,grid};
      const previous=windGrid?.frames[+windHour.value];
      windGrid={...grid};
      const preserved=previous&&!previous.now?grid.frames.findIndex(frame=>frame.time===previous.time):-1;
      windHour.max=grid.frames.length-1;
      windHour.value=preserved>=0?preserved:grid.frames.findIndex(frame=>frame.now);
      windTimeline.hidden=grid.frames.length<2;
      paintWind=windParticles(windGrid,project,regional,stage.clientWidth*stage.clientHeight);
      applyWindHour();
      modeStatus.textContent=$('layerNote').textContent='Open-Meteo · 10 m wind · '+formatIST(grid.time);
      dirty=true;request();
    }catch{
      if(controller.signal.aborted)return;
      windKey='';
      modeStatus.textContent=$('layerNote').textContent=paintWind?'Showing earlier wind data · refresh unavailable':'Wind data unavailable · reopen this layer to retry';
    }
  }
  function queueField(){
    clearTimeout(geotimer);
    if(visible&&choice==='field')geotimer=setTimeout(field,520);
    if(visible&&choice==='wind')geotimer=setTimeout(windField,350);
  }

  let layerRequest, overlay=null, overlayOpacity=1;
  async function loadLayer(v){
    layerRequest?.abort();const controller=new AbortController();layerRequest=controller;
    overlay?.close?.();overlay=null;renderSphere?.surface(null);$('sceneCredit').textContent='NASA composite · illustrative lighting';
    if(mode!=='orbit'||['sat','surface','events','field','wind'].includes(v))return;
    modeStatus.textContent=$('layerNote').textContent='Loading orbital imagery…';
    try{
      const result=await orbitalSurface(v,controller.signal);
      if(controller.signal.aborted||mode!=='orbit'){result.surface.close?.();return}
      overlay=result.surface;overlayOpacity=result.opacity??(v==='street'?1:.72);renderSphere?.surface(overlay,overlayOpacity);
      $('sceneCredit').textContent=result.credit;$('layerNote').textContent=result.credit;modeStatus.textContent=v==='radar'?'Blue shows radar returns. Dark shading marks areas outside radar coverage.':v==='temperature'?'MERRA-2 monthly mean air temperature': '';
      if(v==='temperature'){
        $('layerLegend').src='https://gibs.earthdata.nasa.gov/legends/MERRA2_2m_Air_Temperature_Monthly_H.svg';
        $('layerLegend').hidden=false;
      }
      dirty=true;request();
    }catch{if(!controller.signal.aborted&&mode==='orbit')modeStatus.textContent=$('layerNote').textContent='Layer unavailable. Satellite imagery is shown.'}
  }
  function setChoice(v){
    modeName.textContent=views.find(([key])=>key===v)[1];
    modeStatus.textContent='';
    for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(key===v));
    if(v==='events')window.dispatchEvent(new Event('load-reports'));
    stopWindPlayback();windTimeline.hidden=true;windGrid=null;
    choice=v;orbit.classList.toggle('is-wind',v==='wind');windRequest?.abort();windKey='';paintWind=null;fieldSeq++;fieldAbort?.abort();points=[];fieldKey='';$('layerNote').textContent='';$('layerLegend').hidden=true;
    document.querySelector('input[name=base][value="'+v+'"]').checked=true;
    updateWindPin();
    loadLayer(v);
    if(mode==='map')mapApi?.layer(v);
    if(v==='field'||v==='wind')queueField();
    dirty=true;request();
  }
  document.querySelectorAll('input[name=base]').forEach(e=>e.onchange=()=>setChoice(e.value));
  const menu=$('layerMenu'),menuBtn=$('layerButton');
  function closeMenu(){menu.hidden=true;menuBtn.setAttribute('aria-expanded','false')}
  menuBtn.onclick=()=>{menu.hidden=!menu.hidden;menuBtn.setAttribute('aria-expanded',String(!menu.hidden))};
  document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!menuBtn.contains(e.target))closeMenu()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){closeMenu();menuBtn.focus()}});
  window.setInterval(()=>{if(choice==='field'||choice==='wind')queueField()},600000);
  resize();updatePin(pin,false);

  return {
    updatePin,
    focus(p,local=false){updatePin(p);if(local||mode==='map')detail(p,13);else openViewer()},
    weather(w,soon){weather=w?{rate:rainRate(w),snow:w.snowfall,code:w.weather_code,windSpeed:w.wind_speed_10m,windDirection:w.wind_direction_10m,soon}:null;updateWindPin();dirty=true;request()},
    event(r){report=r;dirty=true;request()},
    reports(rows){reports=rows;dirty=true;request()},
    async showNetwork(groups,p,z){wantedNetwork=groups;await detail(p,z);mapApi?.drains(groups)},
    clearNetwork(){wantedNetwork=null;mapApi?.drains(null)},
    async sea(level,p,open){wantedSea=level;if(open)await detail(p,Math.max(9,mode==='map'?mapApi?.map.getZoom()||9:9));mapApi?.sea(level)},
    async garden(p,share,show){wantedPlot=show?{pin:p,share}:null;if(show)await detail(p,17);mapApi?.garden(p,share,show)},
    changeGarden(share){if(wantedPlot){wantedPlot.share=share;mapApi?.garden(pin,share,true)}},
    returnOrbit,detail,
    state:()=>({mode,zoom:mode==='map'?mapApi?.map.getZoom():zoom,visible,scheduled:Boolean(raf),pin:{lat:pin.lat,lon:pin.lon}})
  };
}

