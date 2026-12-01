import {clamp} from './model.mjs';
const tau=Math.PI*2;
const seeds=Array.from({length:180},(_,i)=>({x:((i*47+17)%181)/180-.5,y:((i*73+37)%179)/178-.5,z:(i*.61803398875)%1,k:.55+((i*23)%79)/100}));
export function drawWeather(ctx,p,weather,event,t,scale,cloudVisible){
  const {rate=0,snow=0,code,soon:upcoming}=weather||{};
  const volcanic=event==='Volcanoes',cyclone=event==='Severe Storms';
  const size=clamp(scale,10,140);
  ctx.save();ctx.translate(p.x,p.y);
  if(volcanic){
    ctx.fillStyle='#624b40';ctx.beginPath();ctx.moveTo(-size*.32,3);ctx.lineTo(-size*.045,-size*.33);ctx.lineTo(size*.045,-size*.32);ctx.lineTo(size*.31,3);ctx.fill();
    for(let i=0;i<48;i++){
      const f=(seeds[i].z+t*.24)%1,rad=(.04+.27*f)*size;
      const x=(seeds[i].x*2+.55*f)*rad,y=-size*(.31+f*.9);
      ctx.fillStyle='rgba(142,134,126,'+(.46*(1-f))+')';ctx.beginPath();ctx.arc(x,y,Math.max(1,rad*.43),0,tau);ctx.fill();
    }
    for(let i=0;i<16;i++){
      const f=(seeds[i].z+t*.6)%1;ctx.fillStyle='#e69d61';
      ctx.fillRect(seeds[i].x*size*f*.8,-size*(.3+f*(1-f)*1.7),1.8,2.2);
    }
  }
  if(cyclone){
    for(let arm=0;arm<4;arm++)for(let i=0;i<22;i++){
      const f=(i+1)/23,a=f*4.4+arm*tau/4+t*.45;
      const x=Math.cos(a)*f*size*.67,y=Math.sin(a)*f*size*.33-size*.16*(1-f);
      ctx.fillStyle='rgba(219,231,232,'+(.14+.44*(1-f))+')';ctx.beginPath();ctx.ellipse(x,y,size*(.035+.065*f),size*(.025+.04*f),a*.2,0,tau);ctx.fill();
    }
  }
  if(rate>0||snow>0||code>=95){
    const flakes=snow>0&&!(rate>0),count=Math.min(138,Math.ceil(11+(rate||snow||.5)*9));
    ctx.lineCap='round';
    for(let i=0;i<count;i++){
      const s=seeds[i],f=(s.z+t*(flakes?.37:1.2)*s.k)%1;
      const perspective=.75+s.y*.55;
      const x=(s.x+(.5-f)*.12)*size*1.45*perspective,y=(s.y*.36-.92*(1-f))*size*perspective;
      ctx.strokeStyle='rgba(208,234,245,'+(.27+.41*s.k)+')';ctx.fillStyle=ctx.strokeStyle;
      if(flakes){ctx.beginPath();ctx.arc(x+Math.sin(t+i)*3,y,Math.max(1,size*.012),0,tau);ctx.fill()}
      else{ctx.lineWidth=Math.max(.85,Math.min(1.65,size*.012));ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-size*.012*perspective,y+size*.1*perspective);ctx.stroke()}
    }
    if(code>=95&&(t%5)<.58){ctx.strokeStyle='#f4d292';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-size*.8);ctx.lineTo(-size*.08,-size*.5);ctx.lineTo(size*.01,-size*.52);ctx.lineTo(-size*.07,-size*.24);ctx.stroke()}
  }else if(upcoming&&cloudVisible&&!cyclone&&!volcanic){
    for(let i=0;i<6;i++){
      const x=(i-2.5)*size*.15+Math.sin(t*.25+i)*2,y=-size*(.28+.12*Math.sin(i));
      const r=size*(.27+.045*Math.cos(i));const g=ctx.createRadialGradient(x,y-r*.22,0,x,y,r);
      g.addColorStop(0,'rgba(65,72,82,.8)');g.addColorStop(.61,'rgba(46,53,63,.64)');g.addColorStop(1,'rgba(42,48,57,0)');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
  }
  ctx.restore();
}

