import {$,places,coordinates,icon,node,json,weatherURL,airURL,parseCoord,groupRows,formatIST,codeInfo,measure} from './model.mjs?v=strr';
import {createScene} from './scene.mjs?v=preview-ready';
import {forecastPanel,renderPrediction} from './forecast.mjs?v=strr';
import {createLabs} from './labs.mjs?v=strr';

document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
let place=places[0],sequence=0,controller;
try{
  const pin=JSON.parse(sessionStorage.getItem('earthos-pin'));
  if(typeof pin?.name==='string'&&typeof pin?.region==='string'&&Number.isFinite(pin.lat)&&Number.isFinite(pin.lon)&&Math.abs(pin.lat)<=90&&Math.abs(pin.lon)<=180)place=pin;
}catch{}
const scene=createScene(select);
const panel=$('weather')?forecastPanel(scene):null;
const labs=$('experiments')?createLabs(scene,()=>place,select):null;
const predictor=$('predictor');
async function select(p){
  place=p;
  const seq=++sequence;
  controller?.abort();
  controller=new AbortController();
  const signal=controller.signal;
  try{sessionStorage.setItem('earthos-pin',JSON.stringify(p))}catch{}

  panel?.clear(p);
  labs?.reset();
  scene.updatePin(p);
  if(p.event)scene.event(p.event);
  const fields={heroPlace:p.name,stripName:p.name,mapName:p.name,heroRegion:p.region,
    stripCoord:coordinates(p.lat,p.lon),reportLocation:p.name+' · '+p.region,
    experimentLocation:'At '+p.name,incidentLocation:'Forecast for '+p.name};
  for(const [id,value] of Object.entries(fields))if($(id))$(id).textContent=value;
  if(predictor)predictor.textContent='Checking the next 48 hours…';
  if(!panel)$('heroCondition').textContent='Reading the weather…';
  if(panel){
    $('marine').replaceChildren();
    $('marineState').textContent='';
    $('marineBtn').disabled=false;
  }

  function render(kind,data,saved){
    if(!data?.current)return unavailable(kind);
    if(kind==='air'){panel?.renderAir(data,{saved});return}
    if(predictor)renderPrediction(predictor,data,{saved});
    if(panel){panel.renderWeather(data,{saved});return}
    const w=data.current,[name,symbol]=codeInfo(w.weather_code,w.is_day);
    const info=$('heroCondition');
    info.innerHTML=icon(symbol);
    info.append(document.createTextNode(measure(w.temperature_2m,'°')+'  '+name+(saved?' · saved':'')));
    scene.weather(saved?null:w,false);
  }
  function unavailable(kind){
    panel?.unavailable(kind);
    if(kind!=='weather')return;
    if(predictor)predictor.textContent='The weather model is unavailable at this pin.';
    if(!panel)$('heroCondition').textContent='Weather feed unavailable';
  }
  async function load(kind,url){
    try{
      const data=await json(url,signal);
      if(seq===sequence)render(kind,data,false);
    }catch{
      if(seq!==sequence)return;
      try{
        if(!p.id)throw Error('No saved forecast');
        const data=await json('saved/'+p.id+'.json',signal);
        if(seq===sequence)render(kind,data[kind],true);
      }catch{if(seq===sequence)unavailable(kind)}
    }
  }
  const weather=load('weather',weatherURL(p));
  if(panel)await Promise.allSettled([weather,load('air',airURL(p))]);
  else await weather;
}

if(panel){
  $('refreshWeather').onclick=()=>select(place);
  $('marineBtn').onclick=async()=>{
    const seq=sequence,p=place;
    $('marineBtn').disabled=true;
    $('marineState').textContent='Reading marine model…';
    try{
      const params=new URLSearchParams({latitude:p.lat,longitude:p.lon,timezone:'Asia/Kolkata',
        current:'wave_height,wave_period,swell_wave_height,sea_surface_temperature'});
      const data=await json('https://marine-api.open-meteo.com/v1/marine?'+params);
      if(seq!==sequence)return;
      groupRows($('marine'),Object.entries(data.current).filter(([k])=>k!=='time'&&k!=='interval')
        .map(([k,v])=>[k.replaceAll('_',' '),Number.isFinite(v)?v+' '+data.current_units[k]:'Unavailable']));
      $('marineState').textContent='Model time · '+formatIST(data.current.time,data.utc_offset_seconds??19800);
    }catch{if(seq===sequence)$('marineState').textContent='Marine data unavailable. Choose an offshore pin.'}
    finally{if(seq===sequence)$('marineBtn').disabled=false}
  };
}
const dialog=$('searchDialog');
$('openSearch').onclick=()=>{dialog.showModal();$('query').focus();matches(places)};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('sourcesButton').onclick=()=>$('sourcesDialog').showModal();
function matches(rows){
  $('matches').replaceChildren(...rows.map(p=>{
    const b=node('button');
    b.append(node('b',p.name),node('small',p.region));
    b.onclick=()=>{dialog.close();select(p);if(!labs&&!predictor)scene.focus(p)};
    return b;
  }));
}
let searchSeq=0,timer;
$('query').oninput=()=>{
  clearTimeout(timer);
  const q=$('query').value.trim(),seq=++searchSeq,coord=parseCoord(q);
  $('searchStatus').textContent='';
  if(coord){matches([coord]);return}
  matches(places.filter(p=>p.name.toLowerCase().includes(q.toLowerCase())));
  if(q.length<3)return;
  timer=setTimeout(async()=>{
    try{
      const d=await json('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:q,count:8,language:'en',format:'json'}));
      if(seq!==searchSeq)return;
      matches((d.results||[]).map(r=>({name:r.name,region:[r.admin1,r.country].filter(Boolean).join(', '),lat:r.latitude,lon:r.longitude})));
      $('searchStatus').textContent=d.results?.length?'':'No matching places.';
    }catch{if(seq===searchSeq)$('searchStatus').textContent='Search unavailable. Enter latitude, longitude or choose a saved city.'}
  },350);
};

let reports=[];
function showReports(){
  const filter=$('eventFilter').value;
  const rows=reports.filter(r=>!filter||r.kind===filter);
  $('reports').replaceChildren(...rows.slice(0,35).map(r=>{
    const b=node('button',undefined,'report-item'),s=node('span');
    s.append(node('b',r.title),node('small',r.kind+' · '+r.date));
    b.append(s);
    b.onclick=()=>{const p={name:r.title,region:r.kind,lat:r.lat,lon:r.lon,event:r};select(p);scene.focus(p);scene.event(r)};
    return b;
  }));
  if(!rows.length)$('reports').textContent='No reports in this category.';
}
let eventLoad;
function events(){
  return eventLoad??=json('saved/events.json').then(d=>{
    reports=d.eonet.events.flatMap(e=>{
      const g=e.geometry.at(-1);
      if(g?.type!=='Point')return [];
      return [{title:e.title,kind:e.categories[0]?.title,date:formatIST(g.date),lon:g.coordinates[0],lat:g.coordinates[1]}];
    });
    reports.push(...d.usgs.features.map(e=>({title:e.properties.title,kind:'Earthquakes',
      date:formatIST(e.properties.time),lon:e.geometry.coordinates[0],lat:e.geometry.coordinates[1]})));
    scene.reports(reports);
    if(predictor){
      showReports();
      $('eventSource').textContent='NASA EONET / USGS · saved '+formatIST(d.savedAt);
    }
  }).catch(()=>{
    eventLoad=null;
    if(predictor)$('eventSource').textContent='Event records unavailable.';
  });
}
if(predictor){$('eventFilter').onchange=showReports;events()}
window.addEventListener('load-reports',events);
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){
    e.preventDefault();$('openSearch').click();
  }
});
select(place);
