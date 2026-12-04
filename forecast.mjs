import {$,clamp,codeInfo,icon,node,number,measure,groupRows,formatIST,timeInIST,pollutants} from './model.mjs?v=strr';
const dayName=iso=>new Intl.DateTimeFormat('en',{weekday:'short',timeZone:'Asia/Kolkata'}).format(new Date(iso.slice(0,10)+'T12:00:00Z'));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
export function renderPrediction(p,data,{saved=false}={}){
    const h=data.hourly;
    if(!h?.time?.length||!data.current?.time){p.textContent='Forecast unavailable.';return}
    const base=Math.max(0,h.time.findLastIndex(t=>t<=data.current.time));
    const offset=data.utc_offset_seconds??(data.timezone==='Asia/Kolkata'?19800:0);
    p.replaceChildren();const ids=Array.from({length:Math.min(48,h.time.length-base)},(_,i)=>i+base);
    const rainy=ids.find(i=>h.precipitation_probability?.[i]>=50||h.rain?.[i]+h.showers?.[i]>=.2);
    const storm=ids.find(i=>h.weather_code?.[i]>=95);
    const peak=ids.filter(i=>Number.isFinite(h.wind_speed_10m?.[i])).sort((a,b)=>h.wind_speed_10m[b]-h.wind_speed_10m[a])[0];
    function item(title,body){const div=node('div',undefined,'forecast-item'),v=node('div');v.append(node('b',title),node('small',body));div.append(v);p.append(div)}
    const time=i=>formatIST(h.time[i],offset);
    const sampledRain=ids.some(i=>Number.isFinite(h.precipitation_probability?.[i])||Number.isFinite(h.rain?.[i]));
    item('Rain window',rainy!==undefined?time(rainy)+' · '+measure(h.precipitation_probability?.[rainy],'% chance')+' · '+measure(h.precipitation?.[rainy],' mm',1):sampledRain?'Low rain signal over the forecast window.':'Rain signal unavailable.');
    item('Thunderstorms',storm!==undefined?time(storm)+' · Model indicates thunderstorms.':ids.some(i=>Number.isFinite(h.weather_code?.[i]))?'No thunderstorm code in the next 48 forecast hours.':'Storm signal unavailable.');
    if(peak!==undefined)item('Highest hourly wind',measure(h.wind_speed_10m[peak],' km/h')+' · '+time(peak));
    p.append(node('small',(saved?'Saved forecast':'Model forecast')+' · All times in IST.'));
  }
export function forecastPanel(scene){
  const hours=$('hours'),daily=$('week');
  let offset=19800,weather=null,mode='rain',row=0,start=0,hoursShown=0,scrollTimer,pin,archived=false;
  const sun=$('sunDial'),g=sun.getContext('2d');
  function drawSun(rise,set,now){
    if(!g)return;const w=sun.width,h=sun.height;g.clearRect(0,0,w,h);
    const x=t=>12+t*(w-24),y=t=>h*.84-Math.sin(Math.PI*t)*(h*.7);
    g.beginPath();g.moveTo(0,y(0));g.lineTo(w,y(0));g.lineWidth=2;g.strokeStyle='#aebcaf';g.stroke();
    if(!rise||!set)return;
    const mins=t=>Date.parse(t+'Z')/60000;
    const duration=mins(set)-mins(rise);if(duration<=0)return;
    const t=clamp((mins(now)-mins(rise))/duration,0,1);
    for(const [from,to,color] of [[0,1,'#cbd4c8'],[0,t,'#a9673b']]){
      g.beginPath();for(let i=0;i<=60;i++){const a=from+(to-from)*i/60;i?g.lineTo(x(a),y(a)):g.moveTo(x(a),y(a))}
      g.lineWidth=3;g.strokeStyle=color;g.stroke();
    }
    if(mins(now)>=mins(rise)&&mins(now)<=mins(set)){g.beginPath();g.arc(x(t),y(t),7,0,Math.PI*2);g.fillStyle='#d49754';g.fill()}
  }
  function hourVal(index){
    const h=weather.hourly;
    if(mode==='rain')return measure(h.precipitation_probability?.[index],'%');
    if(mode==='temp')return measure(h.temperature_2m?.[index],'°');
    return measure(h.wind_speed_10m?.[index],' km/h');
  }
  const local=t=>timeInIST(t,offset);
  function setRow(relative){
    if(!weather||!hoursShown)return;
    row=clamp(relative,0,hoursShown-1);
    const i=row+start,h=weather.hourly,t=h.time[i];
    for(const [n,b] of Array.from(hours.children).entries())b.setAttribute('aria-pressed',String(n===row));
    const c=codeInfo(h.weather_code?.[i],h.is_day?.[i])[0];
    $('hourDetail').textContent=(local(t)?.day||'')+' '+(local(t)?.clock||'—')+' IST'+' · '+c+' · '+measure(h.precipitation?.[i],' mm',1)+' precipitation · '+measure(h.precipitation_probability?.[i],'%')+' chance';
  }
  function buildHours(){
    hours.replaceChildren();if(!weather)return;
    const h=weather.hourly;hoursShown=Math.min(48,h.time.length-start);
    for(let rel=0;rel<hoursShown;rel++){
      const i=start+rel,t=h.time[i],btn=node('button',undefined,'hour'),time=node('time',rel===0&&!archived?'Now':local(t)?.clock||'—');
      time.dateTime=new Date(Date.parse(t+'Z')-offset*1000).toISOString();const symbol=node('span');symbol.innerHTML=icon(codeInfo(h.weather_code?.[i],h.is_day?.[i])[1]);
      btn.append(time,symbol,node('b',hourVal(i)));
      if(mode==='rain'){const bar=node('i');bar.setAttribute('aria-hidden','true');bar.style.setProperty('--height',clamp(h.precipitation_probability?.[i]||0,0,100)+'%');btn.append(bar)}
      else btn.append(node('span',local(t)?.day||''));
      btn.setAttribute('aria-label',(local(t)?.day||'')+' '+(local(t)?.clock||'—')+' IST'+' · '+hourVal(i));btn.onclick=()=>setRow(rel);
      hours.append(btn);
    }
    setRow(row);$('prevHour').disabled=hours.scrollLeft<2;$('nextHour').disabled=hours.scrollWidth<=hours.clientWidth+1;
  }
  hours.onscroll=()=>{
    clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>{
      if(!hours.firstElementChild)return;const item=hours.firstElementChild.clientWidth;
      setRow(Math.round(hours.scrollLeft/Math.max(item,1)));
      $('prevHour').disabled=hours.scrollLeft<2;$('nextHour').disabled=hours.scrollLeft+hours.clientWidth>=hours.scrollWidth-2;
    },85);
  };
  for(const [id,dir] of [['prevHour',-1],['nextHour',1]])$(id).onclick=()=>hours.scrollBy({left:dir*Math.max(145,hours.clientWidth*.75),behavior:reduced.matches?'instant':'smooth'});
  for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
    mode=b.dataset.mode;for(const v of document.querySelectorAll('[data-mode]'))v.setAttribute('aria-pressed',String(v===b));buildHours();
  };
  function buildWeek(d){
    daily.replaceChildren();if(!d?.time?.length){daily.textContent='Daily forecast unavailable.';return}
    const low=Math.min(...d.temperature_2m_min.filter(Number.isFinite)),high=Math.max(...d.temperature_2m_max.filter(Number.isFinite)),range=Math.max(1,high-low);
    d.time.slice(0,7).forEach((date,i)=>{
      const div=node('div',undefined,'week-row'),symbol=node('span');symbol.innerHTML=icon(codeInfo(d.weather_code?.[i])[1]);symbol.title=codeInfo(d.weather_code?.[i])[0];
      const min=d.temperature_2m_min?.[i],max=d.temperature_2m_max?.[i],bar=node('div',undefined,'range-line'),segment=node('i');
      if(Number.isFinite(min)&&Number.isFinite(max)){segment.style.left=(min-low)/range*100+'%';segment.style.width=(max-min)/range*100+'%';bar.append(segment)}
      div.append(node('b',i===0&&!archived?'Today':dayName(date)),symbol,node('span',measure(min,'°')),bar,node('span',measure(max,'°')));
      div.title=codeInfo(d.weather_code?.[i])[0]+' · '+measure(d.precipitation_probability_max?.[i],'% rain chance')+' · '+measure(d.precipitation_sum?.[i],' mm',1);daily.append(div);
    });
  }
  function renderWeather(data,{saved=false}={}){
    if(!data?.current?.time||!data?.hourly?.time?.length)return;
    archived=saved;weather=data;offset=data.utc_offset_seconds??(data.timezone==='Asia/Kolkata'?19800:0);const w=data.current,h=data.hourly,d=data.daily||{},desc=codeInfo(w.weather_code,w.is_day);
    const prevStart=start;start=Math.max(0,h.time.findLastIndex(t=>t<=w.time));
    if(prevStart!==start)row=0;
    const localDay=Math.max(0,d.time?.indexOf(w.time.slice(0,10))??0),tm=w.time;
    $('nowTemp').textContent=measure(w.temperature_2m,'°');$('nowIcon').innerHTML=icon(desc[1]);$('nowText').textContent=desc[0];
    $('nowRange').textContent='High '+measure(d.temperature_2m_max?.[localDay],'°')+' · Low '+measure(d.temperature_2m_min?.[localDay],'°');
    const prefix=saved?'Saved model · ':'';
    $('heroCondition').innerHTML=icon(desc[1]);$('heroCondition').append(document.createTextNode(measure(w.temperature_2m,'°')+'  '+desc[0]+(saved?' · saved '+local(tm)?.date:'')));
    $('weatherTime').textContent=(saved?'Saved model':'Model time')+' · '+formatIST(tm,offset);
    $('hourZone').textContent=prefix+'India Standard Time (IST)';
    buildHours();buildWeek(d);
    groupRows($('vitals'),[['Feels like',measure(w.apparent_temperature,' °C')],['Humidity',measure(w.relative_humidity_2m,'%')],['Surface pressure',measure(w.surface_pressure,' hPa')],['Cloud cover',measure(w.cloud_cover,'%')],['Precipitation',measure(w.precipitation,' mm',1)],['Visibility',Number.isFinite(h.visibility?.[start])?measure(h.visibility[start]/1000,' km',1):'—']]);
    const items=[['dew_point_2m','Dew point',' °C'],['uv_index','UV index',''],['snow_depth','Snow depth',' m'],['cape','Storm energy',' J/kg'],['soil_temperature_0cm','Soil temperature',' °C'],['soil_moisture_0_to_1cm','Soil moisture',' m³/m³'],['shortwave_radiation','Solar radiation',' W/m²']];
    groupRows($('ground'),[['Sea-level pressure',measure(w.pressure_msl,' hPa')],...items.map(([k,n,u])=>[n,measure(h[k]?.[start],u,k==='soil_moisture_0_to_1cm'?3:1)])]);
    $('sunUp').textContent=local(d.sunrise?.[localDay])?.clock||'—';$('sunDown').textContent=local(d.sunset?.[localDay])?.clock||'—';drawSun(d.sunrise?.[localDay],d.sunset?.[localDay],tm);
    $('windValue').textContent=measure(w.wind_speed_10m,' km/h');const dir=w.wind_direction_10m;
    $('windNeedle').hidden=!Number.isFinite(dir);$('windNeedle').style.transform='rotate('+(dir||0)+'deg)';
    const compass=Number.isFinite(dir)?['N','NE','E','SE','S','SW','W','NW'][Math.round(dir/45)%8]:'—';$('windInfo').textContent='From '+compass+' · gusts '+measure(w.wind_gusts_10m,' km/h');
    const upcoming=h.precipitation_probability?.slice(start,start+3).some(v=>v>=60);
    scene.weather(saved?null:w,upcoming);
  }
  function renderAir(data,{saved=false}={}){
    const a=data.current||{},v=a.us_aqi,cut=[0,50,100,150,200,300,500],names=['Good','Moderate','Sensitive groups','Unhealthy','Very unhealthy','Hazardous'];
    const valid=Number.isFinite(v),index=valid?clamp(cut.slice(1).findIndex(e=>v<=e),0,5):0,slot=valid&&v>500?5:index;
    $('aqi').textContent=number(v);$('aqiClass').textContent=valid?names[slot]+' · US AQI':'US AQI unavailable';
    const tick=$('aqiTick');tick.hidden=!valid;
    if(valid)tick.style.left=clamp((slot+(v-cut[slot])/(cut[slot+1]-cut[slot]))/6*100,0,99)+'%';
    $('airTime').textContent=(saved?'Saved regional model':'Regional model')+' · '+formatIST(a.time,data.utc_offset_seconds??(data.timezone==='Asia/Kolkata'?19800:0));
    groupRows($('pollution'),Object.entries(pollutants).map(([k,n])=>[n,measure(a[k],' µg/m³',1)]));
  }
  function clear(p){
    pin=p;weather=null;archived=false;start=row=hoursShown=0;clearTimeout(scrollTimer);hours.scrollLeft=0;hours.replaceChildren();daily.replaceChildren();scene.weather(null,false);
    for(const k of ['nowTemp','sunUp','sunDown','windValue','aqi'])$(k).textContent='—';
    for(const k of ['vitals','ground','pollution','nowIcon','nowRange','airTime','windInfo','hourZone','weatherTime'])$(k).replaceChildren();
    $('aqiClass').textContent='US AQI';$('aqiTick').hidden=true;$('windNeedle').hidden=true;drawSun(null,null,null);
    $('heroCondition').textContent='Reading the weather…';$('nowText').textContent='Loading conditions…';$('hourDetail').textContent='Loading local forecast…';
    $('prevHour').disabled=$('nextHour').disabled=true;
  }
  function unavailable(kind){
    if(kind==='weather'){
      $('nowText').textContent=$('heroCondition').textContent='Weather feed unavailable';$('hourDetail').textContent='Hourly forecast unavailable at this pin.';
      daily.textContent='Daily forecast unavailable.';scene.weather(null,false);
    }else{$('aqiClass').textContent='Air quality unavailable';$('airTime').textContent='The regional feed could not be read.'}
  }
  return {clear,renderWeather,renderAir,unavailable};
}

