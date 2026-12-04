export const places = [
  {id:'bengaluru',name:'Bengaluru',region:'Karnataka, India',lat:12.9716,lon:77.5946},
  {id:'chennai',name:'Chennai',region:'Tamil Nadu, India',lat:13.0827,lon:80.2707},
  {id:'london',name:'London',region:'United Kingdom',lat:51.5074,lon:-.1278},
  {id:'nairobi',name:'Nairobi',region:'Kenya',lat:-1.2921,lon:36.8219},
  {id:'tokyo',name:'Tokyo',region:'Japan',lat:35.6762,lon:139.6503},
  {id:'new-york',name:'New York',region:'United States',lat:40.7128,lon:-74.0060},
  {name:'Whitefield',region:'Bengaluru, India',lat:12.9698,lon:77.75},
  {name:'Sundarbans',region:'Ganges delta',lat:21.89,lon:88.81}
];
export const clamp=(n,low,high)=>Math.min(high,Math.max(low,n));
export const wrapLon=n=>((n+180)%360+360)%360-180;
export const number=(n,digits=0)=>Number.isFinite(n)?n.toLocaleString('en',{maximumFractionDigits:digits}):'—';
export const measure=(n,unit,digits=0)=>Number.isFinite(n)?number(n,digits)+unit:'—';
export const coordinates=(lat,lon)=>Math.abs(lat).toFixed(2)+'° '+(lat<0?'S':'N')+'   '+Math.abs(lon).toFixed(2)+'° '+(lon<0?'W':'E');
export const $=id=>document.getElementById(id);
export function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
export function codeInfo(code,day=1){
  if(!Number.isFinite(code))return ['Conditions unavailable','unknown'];
  if(code===0)return [day?'Clear sky':'Clear night',day?'sun':'moon'];
  if(code===1)return ['Mostly clear',day?'partly':'moon'];
  if(code===2)return ['Partly cloudy',day?'partly':'cloud'];
  if(code===3)return ['Overcast','cloud'];
  if([45,48].includes(code))return ['Fog','mist'];
  if(code>=95)return ['Thunderstorm','storm'];
  if([71,73,75,77,85,86].includes(code))return ['Snow','snow'];
  if([56,57,66,67].includes(code))return ['Freezing precipitation','rain'];
  if(code>=80)return ['Rain showers','rain'];
  if(code>=61)return [code===65?'Heavy rain':'Rain','rain'];
  if(code>=51)return ['Drizzle','rain'];
  return ['Conditions unavailable','unknown'];
}
const drawings={
 orbit:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 layers:'<path d="m2 8 10-5 10 5-10 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
 focus:'<circle cx="12" cy="12" r="6.5"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="1"/>',
 play:'<path d="m8 5 11 7-11 7z"/>',pause:'<path d="M8.5 5v14m7-14v14"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
 moon:'<path d="M20 15A8.5 8.5 0 0 1 9 4a8.7 8.7 0 1 0 11 11z"/>',
 cloud:'<path d="M6 18a4 4 0 0 1-.6-8 6.4 6.4 0 0 1 12-1A4.6 4.6 0 1 1 17 18z"/>',
 partly:'<path d="M11 9a4 4 0 1 0-7 3m2-10v2M1.5 7l1.6.6M11 4l1-1M8 20a3.5 3.5 0 0 1-1-6.8 5 5 0 0 1 9.5-.9A4 4 0 1 1 17 20z"/>',
 rain:'<path d="M5 14a3.6 3.6 0 0 1 .1-7 5.7 5.7 0 0 1 10.8-.7 4 4 0 1 1 1.1 7.8M7 17l-1.4 3M12 17l-1.4 3M17 17l-1.4 3"/>',
 storm:'<path d="M6 14a4 4 0 0 1 0-8 5.6 5.6 0 0 1 10.5 0A4 4 0 1 1 18 14m-5-3-4 6h4l-2 5 6-8h-5z"/>',
 snow:'<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3m-6 16 3-3 3 3"/>',
 mist:'<path d="M4 7h15M2 12h18M5 17h16"/>',unknown:'<path d="M6 12h12"/>',
 wind:'<path d="M2 9h12a3 3 0 1 0-3-3M3 13h15a3 3 0 1 0-2.5-4M3 17h9a2.5 2.5 0 1 1-2 3"/>',
 air:'<circle cx="6" cy="8" r="1.5"/><circle cx="12" cy="5" r="1.3"/><circle cx="17" cy="10" r="1.7"/><circle cx="9" cy="14" r="1.6"/><circle cx="16" cy="18" r="1.5"/><circle cx="4" cy="18" r="1"/>',
 pin:'<path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0z"/><circle cx="12" cy="9" r="2"/>'
};
export function icon(key){return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(drawings[key]||drawings.unknown)+'</svg>'}
export function rainModel(rate,min,ha,percent,capacity){
  const depth=rate*min/60,volume=depth*ha*10*percent/100,flow=volume*1000/(60*min);
  return {depth,volume,flow,excess:Number.isFinite(capacity)?Math.max(0,volume-capacity*min*60/1000):null};
}
export function gardenModel(depth,share){const before=depth*9,saved=depth*10*share/100*.65;return {before,saved,after:before-saved}}
function interpolate(x,pts){
  for(let i=1;i<pts.length;i++){const [a,y]=pts[i-1],[b,z]=pts[i];if(x<=b)return y+(z-y)*clamp((x-a)/(b-a),0,1)}
  return pts.at(-1)[1];
}
export function climate(year,{warmingTarget=2.7,annualForestLoss=4.12}={}){
  const warming=interpolate(year,[[2030,1.5],[2050,1.5+(warmingTarget-1.5)*5/12],[2090,warmingTarget]]);
  return {warming,forest:(year-2025)*annualForestLoss,rain:interpolate(warming,[[1.5,1.5],[2,1.7],[4,2.7]])};
}
export function rainRate(current){
  if(!current||(!Number.isFinite(current.rain)&&!Number.isFinite(current.showers)))return null;
  return (Math.max(0,current.rain||0)+Math.max(0,current.showers||0))*3600/(current.interval||900);
}
export function nearestSegment(line,lat,lon,radius){
  const dx=111320*Math.max(.001,Math.cos(lat*Math.PI/180)),dy=111320;
  for(let i=1;i<line.length;i++){
    const [x0,y0]=line[i-1],[x1,y1]=line[i];
    const ax=wrapLon(x0-lon)*dx,ay=(y0-lat)*dy,vx=wrapLon(x1-x0)*dx,vy=(y1-y0)*dy;
    const length=vx*vx+vy*vy;
    const t=length?clamp(-(ax*vx+ay*vy)/length,0,1):0;
    if((ax+t*vx)**2+(ay+t*vy)**2<=radius*radius)return true;
  }return false;
}
export function parseCoord(q){
  const m=q.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*[,;]\s*([+-]?\d+(?:\.\d+)?)$/);
  if(!m)return null;const lat=+m[1],lon=+m[2];
  return Math.abs(lat)<=90&&Math.abs(lon)<=180?{name:'Dropped pin',region:'Geographic coordinates',lat,lon}:null;
}
export function weatherURL(place){
  const current='temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,precipitation,rain,showers,snowfall,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m';
  const hourly='temperature_2m,weather_code,is_day,precipitation_probability,precipitation,rain,showers,wind_speed_10m,wind_direction_10m,dew_point_2m,visibility,uv_index,cape,soil_temperature_0cm,soil_moisture_0_to_1cm,shortwave_radiation,snow_depth';
  const daily='sunrise,sunset,temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,precipitation_sum';
  return 'https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:place.lat,longitude:place.lon,timezone:'Asia/Kolkata',forecast_days:7,current,hourly,daily});
}
export const pollutants={pm2_5:'PM2.5',pm10:'PM10',nitrogen_dioxide:'Nitrogen dioxide',ozone:'Ozone',carbon_monoxide:'Carbon monoxide',sulphur_dioxide:'Sulphur dioxide',dust:'Dust'};
export const airURL=p=>'https://air-quality-api.open-meteo.com/v1/air-quality?'+new URLSearchParams({latitude:p.lat,longitude:p.lon,timezone:'Asia/Kolkata',current:['us_aqi',...Object.keys(pollutants)].join(',')});
export async function json(url,signal,timeout=10000){
  const timer=AbortSignal.timeout(timeout);
  const response=await fetch(url,{signal:signal?AbortSignal.any([signal,timer]):timer});
  if(!response.ok)throw Error('Source returned '+response.status);
  return response.json();
}
const istFormatter=new Intl.DateTimeFormat('en-IN',{
  timeZone:'Asia/Kolkata',year:'numeric',month:'short',day:'2-digit',weekday:'short',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
export function timeInIST(value,offsetSeconds=0){
  const unzoned=typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value);
  const stamp=unzoned?Date.parse(value+'Z')-offsetSeconds*1000:new Date(value??NaN).getTime();
  if(!Number.isFinite(stamp))return null;
  const parts=Object.fromEntries(istFormatter.formatToParts(stamp).map(({type,value})=>[type,value]));
  return {clock:parts.hour+':'+parts.minute,day:parts.weekday,date:parts.day+' '+parts.month+' '+parts.year};
}
export function formatIST(value,offsetSeconds=0){
  const time=timeInIST(value,offsetSeconds);
  return time?time.date+' · '+time.clock+' IST':'Time unavailable';
}
export function groupRows(dl,items){dl.replaceChildren(...items.map(([label,value])=>{const d=node('div');d.append(node('dt',label),node('dd',value));return d}))}

