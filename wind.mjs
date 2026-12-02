import {json,wrapLon,clamp} from './model.mjs';

export function windVector(speed, fromDegrees){
  const bearing=fromDegrees*Math.PI/180;
  return [-speed*Math.sin(bearing),-speed*Math.cos(bearing)];
}

export async function readWind(bounds, columns, rows, signal){
  const {south,north,west,east}=bounds;
  const latitudes=[],longitudes=[];
  for(let y=0;y<rows;y++){
    for(let x=0;x<columns;x++){
      latitudes.push((south+(north-south)*y/(rows-1)).toFixed(4));
      longitudes.push(wrapLon(west+(east-west)*x/(columns-1)).toFixed(4));
    }
  }
  const parameters=new URLSearchParams({
    latitude:latitudes.join(','),longitude:longitudes.join(','),
    current:'wind_speed_10m,wind_direction_10m',hourly:'wind_speed_10m,wind_direction_10m',
    past_hours:3,forecast_hours:9,wind_speed_unit:'kmh',timezone:'GMT'
  });
  const records=await json('https://api.open-meteo.com/v1/forecast?'+parameters,signal,16000);
  if(!Array.isArray(records)||records.length!==columns*rows)throw Error('Incomplete wind grid');
  const toVector=(speed,direction)=>Number.isFinite(speed)&&Number.isFinite(direction)?windVector(speed,direction):null;
  const vectors=records.map(({current})=>toVector(current?.wind_speed_10m,current?.wind_direction_10m));
  if(!vectors.some(Boolean))throw Error('Wind readings unavailable');
  const time=records.find(r=>r.current?.time)?.current.time;
  const hours=records.find(r=>r.hourly?.time?.length)?.hourly.time||[];
  const frames=hours.map((hour,i)=>({time:hour,vectors:records.map(({hourly})=>
    toVector(hourly?.wind_speed_10m?.[i],hourly?.wind_direction_10m?.[i])
  )})).filter(frame=>frame.time.slice(0,13)!==time?.slice(0,13)&&frame.vectors.some(Boolean));
  frames.push({time,vectors,now:true});
  frames.sort((a,b)=>(a.time||'').localeCompare(b.time||''));
  return {bounds,columns,rows,vectors,time,frames};
}

export function windAt(grid,lat,lon){
  const {south,north,west,east}=grid.bounds;
  const {columns,rows,vectors}=grid;
  if(lat<south||lat>north||lon<west||lon>east)return null;
  const x=(lon-west)/(east-west)*(columns-1),y=(lat-south)/(north-south)*(rows-1);
  const i=Math.min(columns-2,Math.floor(x)),j=Math.min(rows-2,Math.floor(y));
  const dx=x-i,dy=y-j;
  const indices=[j*columns+i,j*columns+i+1,(j+1)*columns+i,(j+1)*columns+i+1];
  const weights=[(1-dx)*(1-dy),dx*(1-dy),(1-dx)*dy,dx*dy];
  let u=0,v=0,total=0;
  indices.forEach((index,k)=>{
    const vector=vectors[index],w=weights[k];
    if(vector){u+=vector[0]*w;v+=vector[1]*w;total+=w}
  });
  return total?[u/total,v/total]:null;
}

export function windParticles(grid,project,regional,area){
  const {south,north,west,east}=grid.bounds;
  const pace=regional?Math.min(east-west,north-south)*.022:.9;
  const seed=()=>{
    const lat=south+(north-south)*Math.random();
    const lon=west+(east-west)*Math.random();
    return {lat,lon,life:.7+Math.random()*2,trail:[{lat,lon}]};
  };
  const particles=Array.from({length:regional?clamp(Math.round(area/255),650,2300):1050},seed);
  const colors=['rgba(99,190,237,.52)','rgba(134,213,252,.65)','rgba(177,238,255,.77)','rgba(232,253,255,.88)'];
  let firstFrame=true;
  return (ctx,dt)=>{
    if(firstFrame){dt=Math.max(dt,.055);firstFrame=false}
    const paths=colors.map(()=>new Path2D());
    const tails=colors.map(()=>new Path2D());
    ctx.lineWidth=1.15;
    ctx.lineCap='round';
    for(let i=0;i<particles.length;i++){
      const p=particles[i];
      const wind=windAt(grid,p.lat,p.lon);
      if(!wind||p.life<=0){particles[i]=seed();continue}
      const [u,v]=wind;
      if(dt){
        p.lat+=v*pace*dt;
        p.lon+=u*pace*dt/Math.max(.22,Math.cos(p.lat*Math.PI/180));
        if(!regional){
          const wrapped=wrapLon(p.lon);
          if(wrapped!==p.lon&&Math.abs(wrapped-p.lon)>180)p.trail=[];
          p.lon=wrapped;
        }
        p.life-=dt;
        p.trail.push({lat:p.lat,lon:p.lon});
        if(p.trail.length>10)p.trail.shift();
      }
      const speed=Math.hypot(u,v);
      if(speed<.4)continue;
      const trail=p.trail.map(project);
      for(let j=1;j<trail.length;j++){
        const a=trail[j-1],b=trail[j];
        if(!a.visible||!b.visible||Math.hypot(b.x-a.x,b.y-a.y)>75)continue;
        const band=speed<12?0:speed<28?1:speed<50?2:3;
        const path=j<trail.length*.55?tails[band]:paths[band];
        path.moveTo(a.x,a.y);path.lineTo(b.x,b.y);
      }
    }
    colors.forEach((color,i)=>{
      ctx.strokeStyle=color;
      ctx.globalAlpha=.4;ctx.stroke(tails[i]);
      ctx.globalAlpha=1;ctx.stroke(paths[i]);
    });
  };
}
