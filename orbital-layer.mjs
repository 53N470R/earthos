import {formatIST} from './model.mjs?v=strr';
const size = 1024;
export const atlasSurfaces={
  political:['media/earth-political.webp?v=india-pov','Natural Earth · administrative boundaries (India viewpoint)'],
  plates:['media/earth-plates.webp?v=globe-hd','PB2002 · Peter Bird and Hugo Ahlenius / Nordpil'],
  night:['media/earth-night.jpg','Earth at night · imagery via three-globe'],
};
export async function orbitalSurface(layer, signal) {
  if(atlasSurfaces[layer]){
    const [path,credit]=atlasSurfaces[layer];
    const image=new Image();
    image.src=path;
    await image.decode();
    signal.throwIfAborted();
    return {surface:image,credit,opacity:1};
  }
  const street = layer === 'street';
  let url, credit, coverage;
  if (street) {
    url = (x,y) => 'https://tile.openstreetmap.org/2/'+x+'/'+y+'.png';
    credit = '© OpenStreetMap contributors';
  } else if (layer === 'radar') {
    const response = await fetch('https://api.rainviewer.com/public/weather-maps.json',{signal});
    if(!response.ok)throw Error('Radar feed unavailable');
    const radar = await response.json(), frame = radar.radar.past.at(-1);
    if(!frame)throw Error('No radar frames available');
    coverage=(x,y)=>radar.host+'/v2/coverage/0/256/2/'+x+'/'+y+'/0/0_0.png';
    url = (x,y) => radar.host+frame.path+'/256/2/'+x+'/'+y+'/2/1_1.png';
    credit = 'RainViewer · '+formatIST(frame.time*1000)+' · regional coverage';
  } else {
    const product = layer === 'satRain' ? 'IMERG_Precipitation_Rate_30min' : 'MERRA2_2m_Air_Temperature_Monthly';
    url = (x,y) => 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/'+product+'/default/default/GoogleMapsCompatible_Level6/2/'+y+'/'+x+'.png';
    credit = 'NASA GIBS · '+(layer === 'satRain' ? 'satellite precipitation estimate' : 'monthly mean temperature');
  }
  const mosaic = document.createElement('canvas');
  mosaic.width = mosaic.height = size;
  const g = mosaic.getContext('2d');
  let received = 0;
  await Promise.all(Array.from({length:16},async (_,i)=>{
    const x=i%4, y=Math.floor(i/4);
    try {
      if(coverage){
        try{
          const mask=await fetch(coverage(x,y),{signal});
          if(mask.ok){
            const image=await createImageBitmap(await mask.blob());
            g.globalAlpha=.43;
            g.drawImage(image,x*256,y*256,256,256);
            g.globalAlpha=1;
            image.close();
          }
        }catch{}
      }
      const res=await fetch(url(x,y),{signal});
      if(!res.ok) return;
      const tile=await createImageBitmap(await res.blob());
      g.drawImage(tile,x*256,y*256,256,256); tile.close(); received++;
    } catch {}
  }));
  if (!received || signal.aborted) throw Error('Layer unavailable');
  const surface=document.createElement('canvas');
  surface.width=size; surface.height=size/2;
  const ctx=surface.getContext('2d');
  for(let y=0;y<surface.height;y++){
    const lat=Math.PI*(0.5-(y+0.5)/surface.height);
    const row=size*(0.5-Math.asinh(Math.tan(lat))/(2*Math.PI));
    if(row>=0 && row<size) ctx.drawImage(mosaic,0,Math.floor(row),size,1,0,y,size,1);
  }
  return {surface,opacity:layer==='temperature'||layer==='radar'||street?1:.85,credit:credit+(received<16?' · partial coverage':'')};
}
