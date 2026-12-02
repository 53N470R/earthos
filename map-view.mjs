import {$,clamp,formatLocal,json,places} from './model.mjs';
let loading;
function leaflet(){
  if(window.L)return Promise.resolve(window.L);
  if(!loading)loading=new Promise((resolve,reject)=>{
    const css=document.createElement('link');css.rel='stylesheet';css.href='vendor/leaflet.css';document.head.append(css);
    const script=document.createElement('script');script.src='vendor/leaflet.js';
    script.onload=()=>resolve(window.L);script.onerror=()=>{loading=null;reject(Error('Map engine unavailable'))};document.head.append(script);
  });
  return loading;
}
const baseUrl='https://server.arcgisonline.com/ArcGIS/rest/services/';
const satellite=baseUrl+'World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false';
const street='https://tile.openstreetmap.org/'; 
const credits='Imagery © Esri, Maxar, Earthstar Geographics and partners · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>';
function makeElevation(L,onIssue){
  const worker=new Worker('terrain-worker.js'),pending=new Map();let sequence=0;
  worker.onmessage=({data:{id,bitmap,error}})=>{
    const job=pending.get(id);pending.delete(id);
    if(job){if(bitmap)job.canvas.getContext('2d').drawImage(bitmap,0,0);if(error)onIssue('Some elevation data is unavailable.');job.done(null,job.canvas)}
    bitmap?.close();
  };
  const Terrain=L.GridLayer.extend({
    createTile(c,done){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
      const id=++sequence;canvas._jobId=id;pending.set(id,{canvas,done});
      worker.postMessage({id,level:this.level,url:'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+c.z+'/'+c.x+'/'+c.y+'.png'});
      return canvas;
    }
  });
  const layer=new Terrain({tileSize:256,maxNativeZoom:12,maxZoom:19,updateWhenIdle:true,keepBuffer:1,attribution:'AWS/Open Terrain Tiles'});
  layer.on('tileunload',({tile})=>{if(pending.delete(tile._jobId))worker.postMessage({cancel:tile._jobId})});
  return layer;
}
export async function createMap({onPin,onCamera,onTileStatus}){
  const L=await leaflet();
  const map=L.map('detailMap',{zoomControl:false,attributionControl:true,renderer:L.canvas({padding:.12}),zoomSnap:.25,zoomDelta:1,
    minZoom:1,maxZoom:19,zoomAnimation:true,fadeAnimation:false,inertia:!matchMedia('(prefers-reduced-motion: reduce)').matches,
    worldCopyJump:true,zoomAnimationThreshold:3});
  map.attributionControl.setPrefix(false);
  const base=L.tileLayer(satellite,{tileSize:256,maxNativeZoom:19,maxZoom:19,updateWhenZooming:false,updateWhenIdle:true,keepBuffer:1,attribution:credits});
  base.on('tileerror',()=>onTileStatus('Some map tiles are unavailable'));
  base.addTo(map);

  const windBase=L.tileLayer(baseUrl+'Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',{
    className:'wind-base-tiles',maxNativeZoom:16,maxZoom:19,keepBuffer:1,
    attribution:'Wind basemap © Esri, HERE, Garmin, OpenStreetMap contributors'
  });
  const windLabels=L.tileLayer(baseUrl+'Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',{
    className:'wind-reference-tiles',maxNativeZoom:16,maxZoom:19,keepBuffer:1
  });

  const neighbourhoods=[
    ['Malleshwaram',13.0036,77.5649],['Rajajinagar',12.9917,77.5543],
    ['Shivajinagar',12.9848,77.6030],['Sadashivanagar',13.0089,77.5818],
    ['Indiranagar',12.9784,77.6408],['Basavanagudi',12.9421,77.5754],
    ['Jayanagar',12.9299,77.5827],['Koramangala',12.9352,77.6245],
    ['Richmond Town',12.9637,77.6007],['Halasuru',12.9802,77.6256],
  ];
  const placeNames=L.layerGroup().addTo(map);
  function drawPlaceNames(){
    placeNames.clearLayers();
    const zoom=map.getZoom();
    if(active==='street'||active==='wind'||zoom<4)return;
    const size=map.getSize(), taken=[];
    const pin=map.getCenter();
    taken.push(map.latLngToContainerPoint(pin));
    const candidates=zoom>=12?neighbourhoods:places.map(p=>[p.name,p.lat,p.lon]);
    for(const [name,lat,lon] of candidates){
      const lng=lon+360*Math.round((pin.lng-lon)/360);
      const point=map.latLngToContainerPoint([lat,lng]);
      if(point.x<48||point.y<26||point.x>size.x-48||point.y>size.y-26)continue;
      if(taken.some(p=>Math.abs(point.x-p.x)<120&&Math.abs(point.y-p.y)<32))continue;
      taken.push(point);
      const label=document.createElement('span');
      label.textContent=name;
      L.tooltip({permanent:true,direction:'center',className:'atlas-map-label',interactive:false})
        .setLatLng([lat,lng]).setContent(label).addTo(placeNames);
    }
  }
  let environmental,terrain,network,plot,layerVersion=0,active='sat',radarInfo,water=0;
  async function layer(mode){
    active=mode;const stamp=++layerVersion;if(environmental)environmental.remove();environmental=null;
    const note=$('layerNote'),legend=$('layerLegend');legend.hidden=true;note.textContent='';
    if(mode==='wind'){
      base.remove();
      windBase.addTo(map);windLabels.addTo(map);
      drawPlaceNames();
      return;
    }
    windBase.remove();windLabels.remove();
    if(!map.hasLayer(base))base.addTo(map);
    const streets=mode==='street';
    const target=streets?street+'{z}/{x}/{y}.png':satellite;
    if(base._url!==target)base.setUrl(target);
    drawPlaceNames();
    if(streets||['sat','surface','events','field','wind','night','plates','political'].includes(mode))return;
    let path,limit=6,attribution='NASA GIBS';
    try{
      if(mode==='radar'){
        if(!radarInfo||Date.now()-radarInfo.loaded>300000)radarInfo={loaded:Date.now(),data:await json('https://api.rainviewer.com/public/weather-maps.json')};
        if(stamp!==layerVersion)return;
        const r=radarInfo.data,f=r.radar.past.at(-1);if(!f)throw Error();
        path=r.host+f.path+'/256/{z}/{x}/{y}/2/1_1.png';limit=7;attribution='RainViewer';
        note.textContent='Radar · '+new Date(f.time*1000).toISOString().slice(0,16).replace('T',' ')+' UTC. Coverage varies by country.';
      }else{
        const rain=mode==='satRain',product=rain?'IMERG_Precipitation_Rate_30min':'MERRA2_2m_Air_Temperature_Monthly';
        path='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/'+product+'/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png';
        note.textContent=rain?'Latest available half-hour satellite precipitation estimate. Coverage and processing times vary.':'Latest available monthly mean air temperature from MERRA-2.';
        legend.src='https://gibs.earthdata.nasa.gov/legends/'+(rain?'GPM_Precipitation_Rate':product)+'_H.svg';legend.hidden=false;
        legend.onerror=()=>{legend.hidden=true};
      }
      environmental=L.tileLayer(path,{maxNativeZoom:limit,maxZoom:19,opacity:.65,updateWhenZooming:false,attribution,keepBuffer:1}).addTo(map);
      environmental.on('tileerror',()=>{if(stamp===layerVersion)note.textContent='Some weather tiles are unavailable. Clear areas may have missing coverage.'});
      adjustOverlay();
    }catch{if(stamp===layerVersion)note.textContent='Weather imagery is temporarily unavailable.'}
  }
  function adjustOverlay(){if(environmental)environmental.setOpacity(.65*clamp((10-map.getZoom())/3,0,1))}
  function sea(level){
    water=level;if(!level){terrain?.remove();return}
    terrain??=makeElevation(L,onTileStatus);const same=terrain.level===water;terrain.level=water;
    if(!map.hasLayer(terrain))terrain.addTo(map);else if(!same)terrain.redraw();
  }
  function drains(groups){
    network?.remove();network=null;if(!groups)return;
    network=L.layerGroup();const colors={primary:'#59f7eb',secondary:'#ffce80',tertiary:'#d0b3ff',ditch:'#ffce80',drain:'#5cf1e1',canal:'#b5c9ff',stream:'#b5c9ff'};
    for(const [kind,lines] of Object.entries(groups)){
      if(!lines.length)continue;
      L.polyline(lines.map(line=>line.map(([lng,lat])=>[lat,lng])),{color:colors[kind]||'#92caff',weight:kind==='primary'?3.6:2.2,opacity:.92,interactive:false,smoothFactor:1}).addTo(network);
    }network.addTo(map);
  }
  function garden(pin,share,show){
    plot?.remove();plot=null;if(!show)return;
    const dy=50/111320,dx=dy/Math.max(.02,Math.cos(pin.lat*Math.PI/180)),split=pin.lon-dx+2*dx*share/100;
    plot=L.layerGroup();const rect=(left,right,color)=>L.rectangle([[pin.lat-dy,left],[pin.lat+dy,right]],{color:'#fff',weight:1,fillColor:color,fillOpacity:.75,interactive:false}).addTo(plot);
    if(share>0)rect(pin.lon-dx,split,'#62ad79');if(share<100)rect(split,pin.lon+dx,'#d9b394');plot.addTo(map);
  }
  map.on('click',e=>onPin(e.latlng.wrap().lat,e.latlng.wrap().lng));
  map.on('move zoom resize',()=>onCamera(false));
  map.on('moveend',()=>{drawPlaceNames();adjustOverlay();onCamera(true)});
  map.on('zoomend',adjustOverlay);
  return {map,layer,sea,drains,garden,active:()=>active,project:(lat,lon)=>{
    const center=map.getCenter().lng;const near=lon+360*Math.round((center-lon)/360);
    const p=map.latLngToContainerPoint([lat,near]);return {x:p.x,y:p.y,visible:true,front:1};
  },view:(lat,lon,z)=>{map.invalidateSize({animate:false});map.setView([clamp(lat,-85.05,85.05),lon],clamp(z,1,19),{animate:false})}};
}

