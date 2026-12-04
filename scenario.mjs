import {$,climate,number} from './model.mjs?v=strr';

const canvas=$('scenarioChart');
const chart=canvas.getContext('2d');
const controls=['year','warmingTarget','forestRate'].map($);
const series=[
  {key:'warming',label:'Warming',min:1, max:4, color:'#e5a18a',display:v=>'+'+v.toFixed(1)+' °C'},
  {key:'forest',label:'Forest loss',min:0,max:700,color:'#a4cead',display:v=>number(v,1)+' Mha'},
  {key:'rain',label:'Heavy rain',min:1,max:3,color:'#a4c9eb',display:v=>v.toFixed(1)+'×'},
];
let frame=0;

function paint(year,parameters){
  if(!chart)return;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(!width||!height)return;
  const ratio=Math.min(3,devicePixelRatio||1);
  canvas.width=Math.round(width*ratio);
  canvas.height=Math.round(height*ratio);
  chart.setTransform(ratio,0,0,ratio,0,0);
  const left=width<350?44:53,right=width-16,laneHeight=(height-30)/3;
  const x=t=>left+(right-left)*(t-2030)/60;
  const values=Array.from({length:61},(_,i)=>climate(i+2030,parameters));

  for(const [index,{key,label,min,max,color,display}] of series.entries()){
    const top=laneHeight*index+22,bottom=laneHeight*(index+1)-6;
    const y=v=>bottom-(bottom-top)*(v-min)/(max-min);
    chart.fillStyle='#cfcbc2';
    chart.font='600 12px "DM Sans", sans-serif';
    chart.fillText(label,left,top-8);
    chart.font='11px "DM Sans", sans-serif';
    chart.strokeStyle='#514b44';
    chart.lineWidth=1;
    for(const level of [min,max]){
      const yy=y(level);
      chart.beginPath();chart.moveTo(left,yy);chart.lineTo(right,yy);chart.stroke();
      chart.fillText(display(level),3,yy+3);
    }

    const shade=chart.createLinearGradient(0,top,0,bottom);
    shade.addColorStop(0,color+'55');
    shade.addColorStop(1,color+'04');
    const trace=end=>{
      chart.beginPath();
      chart.moveTo(left,y(values[0][key]));
      for(let i=1;i<=end;i++)chart.lineTo(x(2030+i),y(values[i][key]));
    };
    trace(year-2030);
    chart.lineTo(x(year),bottom);chart.lineTo(left,bottom);chart.closePath();
    chart.fillStyle=shade;chart.fill();
    chart.setLineDash([4,4]);chart.strokeStyle=color+'80';chart.lineWidth=1.25;
    trace(60);chart.stroke();
    chart.setLineDash([]);chart.strokeStyle=color;chart.lineWidth=2;
    trace(year-2030);chart.stroke();
    chart.fillStyle=color;
    chart.beginPath();chart.arc(x(year),y(values[year-2030][key]),4,0,Math.PI*2);chart.fill();
  }

  chart.strokeStyle='#faf9f580';
  chart.lineWidth=1;
  chart.setLineDash([3,3]);
  chart.beginPath();chart.moveTo(x(year),22);chart.lineTo(x(year),laneHeight*3-6);chart.stroke();
  chart.setLineDash([]);
  chart.fillStyle='#cfcbc2';
  chart.font='12px "DM Sans", sans-serif';
  chart.textAlign='center';
  for(const date of [2030,2050,2070,2090])chart.fillText(date,Math.min(width-19,x(date)),height-8);
  chart.textAlign='start';
}

function refresh(){
  frame=0;
  const [year,warmingTarget,annualForestLoss]=controls.map(control=>control.valueAsNumber);
  const parameters={warmingTarget,annualForestLoss};
  const result=climate(year,parameters);
  $('yearOut').textContent=$('scenarioYear').textContent=String(year);
  $('warmingTargetOut').textContent='+'+warmingTarget.toFixed(1)+' °C';
  $('forestRateOut').textContent=annualForestLoss.toFixed(2)+' Mha/yr';
  for(const [i,id] of ['warming','forestLoss','extremeRain'].entries()){
    const {key,display}=series[i];
    $(id).textContent=display(result[key]);
  }
  paint(year,parameters);
}

function schedule(){
  if(!frame)frame=requestAnimationFrame(refresh);
}
for(const control of controls)control.addEventListener('input',schedule);
new ResizeObserver(schedule).observe(canvas);
refresh();
