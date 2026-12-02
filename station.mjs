import {$,places,coordinates,icon,node,json,weatherURL,airURL,parseCoord,groupRows} from './model.mjs';
import {createScene} from './scene.mjs?v=wind-flow';
import {forecastPanel} from './forecast.mjs';
import {createLabs} from './labs.mjs?v=drainage-bfs';
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
let place=places[0],sequence=0,controller;
const scene=createScene(p=>select(p)),panel=forecastPanel(scene),labs=createLabs(scene,()=>place,p=>select(p));
async function select(p){
 place=p;const seq=++sequence;controller?.abort();controller=new AbortController();const signal=controller.signal;
 panel.clear(p);labs.reset();scene.updatePin(p);if(p.event)scene.event(p.event);
 for(const id of ['heroPlace','stripName','mapName'])$(id).textContent=p.name;
 $('heroRegion').textContent=p.region;$('stripCoord').textContent=coordinates(p.lat,p.lon);$('reportLocation').textContent=p.name+' · '+p.region;$('experimentLocation').textContent='At '+p.name;
 $('marine').replaceChildren();$('marineState').textContent='';$('marineBtn').disabled=false;
 async function load(kind,url){try{const d=await json(url,signal);if(seq===sequence)panel[kind==='weather'?'renderWeather':'renderAir'](d)}catch{if(seq!==sequence)return;try{if(!p.id)throw Error();const d=await json('saved/'+p.id+'.json',signal);if(seq===sequence)panel[kind==='weather'?'renderWeather':'renderAir'](d[kind],{saved:true})}catch{if(seq===sequence)panel.unavailable(kind)}}}
 await Promise.allSettled([load('weather',weatherURL(p)),load('air',airURL(p))]);
}
$('refreshWeather').onclick=()=>select(place);
const dialog=$('searchDialog');$('openSearch').onclick=()=>{dialog.showModal();$('query').focus();matches(places)};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());$('sourcesButton').onclick=()=>$('sourcesDialog').showModal();
function matches(rows){$('matches').replaceChildren(...rows.map(p=>{const b=node('button');b.append(node('b',p.name),node('small',p.region));b.onclick=()=>{dialog.close();select(p);scene.focus(p)};return b}))}
let searchSeq=0,timer;
$('query').oninput=()=>{clearTimeout(timer);const q=$('query').value.trim(),seq=++searchSeq,coord=parseCoord(q);$('searchStatus').textContent='';if(coord){matches([coord]);return}matches(places.filter(p=>p.name.toLowerCase().includes(q.toLowerCase())));if(q.length<3)return;timer=setTimeout(async()=>{try{const d=await json('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:q,count:8,language:'en',format:'json'}));if(seq!==searchSeq)return;matches((d.results||[]).map(r=>({name:r.name,region:[r.admin1,r.country].filter(Boolean).join(', '),lat:r.latitude,lon:r.longitude})));$('searchStatus').textContent=d.results?.length?'':'No matching places.'}catch{if(seq===searchSeq)$('searchStatus').textContent='Search unavailable. Enter latitude, longitude or choose a saved city.'}},350)};
$('marineBtn').onclick=async()=>{const seq=sequence,p=place;$('marineBtn').disabled=true;$('marineState').textContent='Reading marine model…';try{const d=await json('https://marine-api.open-meteo.com/v1/marine?'+new URLSearchParams({latitude:p.lat,longitude:p.lon,timezone:'auto',current:'wave_height,wave_period,swell_wave_height,sea_surface_temperature'}));if(seq!==sequence)return;groupRows($('marine'),Object.entries(d.current).filter(([k])=>k!=='time'&&k!=='interval').map(([k,v])=>[k.replaceAll('_',' '),Number.isFinite(v)?v+' '+d.current_units[k]:'Unavailable']));$('marineState').textContent='Model time · '+d.current.time+' · '+d.timezone}catch{if(seq===sequence)$('marineState').textContent='Marine data unavailable. Choose an offshore pin.'}finally{if(seq===sequence)$('marineBtn').disabled=false}};
let reports=[];
function showReports(){const filtered=reports.filter(r=>!$('eventFilter').value||r.kind===$('eventFilter').value);$('reports').replaceChildren(...filtered.slice(0,35).map(r=>{const b=node('button',undefined,'report-item'),s=node('span');s.append(node('b',r.title),node('small',r.kind+' · '+r.date));b.append(s);b.onclick=()=>{const p={name:r.title,region:r.kind,lat:r.lat,lon:r.lon,event:r};select(p);scene.focus(p);scene.event(r)};return b}));}
async function events(){try{const d=await json('saved/events.json');reports=d.eonet.events.flatMap(e=>{const g=e.geometry.at(-1);if(g?.type!=='Point')return [];return [{title:e.title,kind:e.categories[0]?.title,date:g.date.slice(0,10),lon:g.coordinates[0],lat:g.coordinates[1]}]});reports.push(...d.usgs.features.map(e=>({title:e.properties.title,kind:'Earthquakes',date:new Date(e.properties.time).toISOString().slice(0,10),lon:e.geometry.coordinates[0],lat:e.geometry.coordinates[1]})));scene.reports(reports);showReports();$('eventSource').textContent='NASA EONET / USGS · saved '+d.savedAt.replace('T',' ').slice(0,16)+' UTC';}catch{$('eventSource').textContent='Event records unavailable.'}}
$('eventFilter').onchange=showReports;
document.addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();$('openSearch').click()}});
select(place);events();
