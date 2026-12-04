import {clamp,wrapLon} from './model.mjs';
const rad=Math.PI/180;
export function globePoint(lat,lon,camera,box,alt=0){
  const b=lat*rad,d=wrapLon(lon-camera.lon)*rad,c=camera.lat*rad;
  const east=Math.cos(b)*Math.sin(d),north=Math.sin(b)*Math.cos(c)-Math.cos(b)*Math.sin(c)*Math.cos(d);
  const front=Math.sin(b)*Math.sin(c)+Math.cos(b)*Math.cos(c)*Math.cos(d);
  const r=box.r*(1+alt);return {x:box.cx+r*east,y:box.cy-r*north,front,visible:front>0};
}
export function globeHit(x,y,camera,box){
  const a=(x-box.cx)/box.r,b=(box.cy-y)/box.r,r2=a*a+b*b;
  if(r2>1)return null;
  const z=Math.sqrt(1-r2),lat=camera.lat*rad,c=Math.cos(lat),s=Math.sin(lat);
  return {lat:Math.asin(clamp(b*c+z*s,-1,1))/rad,lon:wrapLon(camera.lon+Math.atan2(a,z*c-b*s)/rad)};
}
const vertex='attribute vec2 a; varying vec2 xy;void main(){xy=a/0.972;gl_Position=vec4(a,0.,1.);}';
const fragment=`precision highp float;varying vec2 xy;uniform float lon,lat,cloud,drift;uniform sampler2D land,cover;
const float pi=3.14159265359;
void main(){
 float r=length(xy);float sunlight=-.56*xy.x+.46*xy.y;
 if(r>1.){float a=exp(-(r-1.)*255.)*(.20+.65*sqrt(max(0.,sunlight)));gl_FragColor=vec4(.42,.65,.83,a);return;}
 float z=sqrt(max(0.,1.-r*r)),s=sin(lat),c=cos(lat);
 float phi=asin(clamp(xy.y*c+z*s,-1.,1.));float theta=lon+atan(xy.x,z*c-xy.y*s);
 vec2 uv=vec2(fract(.5+theta/(2.*pi)),clamp(.5-phi/pi,0.,1.));vec3 base=texture2D(land,uv).rgb;
 float sun=sqrt(max(0.,sunlight+.69*z));
 vec2 cuv=vec2(fract(uv.x+drift),uv.y);float mask=texture2D(cover,cuv).r*cloud;
 float shadow=texture2D(cover,vec2(fract(cuv.x-.001),clamp(uv.y-.0013,0.,1.))).r*cloud;
 base*=(.46+.64*sun)*(1.-.10*shadow);
 vec3 clouds=(vec3(.73,.79,.88)+sun*sun*vec3(.25,.17,.10))*(.45+.55*sun);
 vec3 color=mix(base,clouds,mask);float edge=pow(1.-z,2.6)*(.07+.22*sun);
 gl_FragColor=vec4(mix(color,vec3(.45,.70,.90),edge),1.);
}`;
function readImage(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Image unavailable'));im.src=src})}
function gpu(canvas,images,preview=false){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,depth:false,stencil:false,powerPreference:'low-power'});
  if(!gl)return null;
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error('Globe shader unavailable');
    gl.attachShader(program,sh);
  }
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Globe program unavailable');
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const a=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  const u=Object.fromEntries(['lon','lat','cloud','drift','land','cover'].map(k=>[k,gl.getUniformLocation(program,k)]));
  const maxTextureSize=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
  function upload(source,texture,unit){
    let image=source;
    if(source.width>maxTextureSize||source.height>maxTextureSize){
      const factor=maxTextureSize/Math.max(source.width,source.height);
      image=document.createElement('canvas');
      image.width=Math.floor(source.width*factor);image.height=Math.floor(source.height*factor);
      const context=image.getContext('2d');context.imageSmoothingQuality='high';
      context.drawImage(source,0,0,image.width,image.height);
    }
    const powerOfTwo=n=>n>0&&(n&(n-1))===0;
    const canMipmap=powerOfTwo(image.width)&&powerOfTwo(image.height);
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,canMipmap?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,canMipmap?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    if(canMipmap){
      gl.generateMipmap(gl.TEXTURE_2D);
      if(anisotropy)gl.texParameterf(gl.TEXTURE_2D,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(8,gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    }
  }
  const landTexture=gl.createTexture();
  upload(images[0],landTexture,0);
  upload(images[1],gl.createTexture(),1);
  gl.uniform1i(u.land,0);gl.uniform1i(u.cover,1);
  const draw=(cam,size,cloud,drift,moving)=>{
    const ratio=Math.min(devicePixelRatio||1,2.4);
    const px=preview?size:clamp(Math.round(size*ratio*(moving?1:1.2)),80,2304);
    if(canvas.width!==px||canvas.height!==px){canvas.width=px;canvas.height=px}
    gl.viewport(0,0,px,px);
    gl.uniform1f(u.lon,cam.lon*rad);gl.uniform1f(u.lat,cam.lat*rad);gl.uniform1f(u.cloud,cloud);gl.uniform1f(u.drift,drift);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  };
  draw.surface=image=>upload(image,landTexture,0);
  return draw;
}
// In software, inverse-project actual satellite pixels. The normal field is reused on every drag.
function software(canvas,images){
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)throw Error('Canvas unavailable');
  const raster=im=>{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);return {data:g.getImageData(0,0,c.width,c.height).data,w:c.width,h:c.height}};
  const rasters=images.map(raster);
  let px=0,normal,frame;
  const draw=(cam,size,cloud,drift,moving)=>{
    const side=Math.min(moving?340:720,Math.round(size*Math.min(devicePixelRatio||1,1.35)));
    if(side!==px){
      px=side;canvas.width=canvas.height=px;frame=ctx.createImageData(px,px);normal=new Float32Array(px*px*4);
      for(let y=0,i=0;y<px;y++)for(let x=0;x<px;x++,i+=4){
        const ex=(x+.5-px/2)/(.486*px),ny=(px/2-y-.5)/(.486*px),s=1-ex*ex-ny*ny;
        normal[i]=ex;normal[i+1]=ny;normal[i+2]=s<0?-1:Math.sqrt(s);normal[i+3]=Math.sqrt(Math.max(0,-.56*ex+.46*ny+.69*Math.max(0,normal[i+2])));
      }
    }
    const [land,cover]=rasters,lat=cam.lat*rad,si=Math.sin(lat),co=Math.cos(lat),data=frame.data;
    for(let i=0;i<data.length;i+=4){
      const x=normal[i],y=normal[i+1],z=normal[i+2];
      if(z<0){data[i+3]=0;continue}
      const u=((.5+cam.lon/360+Math.atan2(x,z*co-y*si)/(2*Math.PI))%1+1)%1;
      const v=clamp(.5-Math.asin(clamp(y*co+z*si,-1,1))/Math.PI,0,.999999);
      const tx=u*land.w-.5,ty=clamp(v*land.h-.5,0,land.h-1);
      const left=Math.floor(tx),top=Math.floor(ty);
      const fx=tx-left,fy=ty-top;
      const x0=(left+land.w)%land.w,x1=(x0+1)%land.w;
      const y0=top*land.w,y1=Math.min(top+1,land.h-1)*land.w;
      const ul=4*(y0+x0),ur=4*(y0+x1),ll=4*(y1+x0),lr=4*(y1+x1);
      const ci=4*(Math.floor(v*cover.h)*cover.w+Math.floor(((u+drift)%1)*cover.w));
      const a=cover.data[ci]/255*cloud,sun=normal[i+3],l=(.46+.64*sun)*(1-a*.10);
      for(let j=0;j<3;j++){
        const top=land.data[ul+j]*(1-fx)+land.data[ur+j]*fx;
        const bottom=land.data[ll+j]*(1-fx)+land.data[lr+j]*fx;
        data[i+j]=(top*(1-fy)+bottom*fy)*l*(1-a)+(192+28*sun+j*5)*(.45+.55*sun)*a;
      }
      data[i+3]=255;
    }ctx.putImageData(frame,0,0);
  };
  draw.surface=image=>{rasters[0]=raster(image)};return draw;
}
export async function sphereRenderer(canvas){
  const images=await Promise.all([readImage('media/surface.webp?v=globe-hd'),readImage('media/cloud-mask.webp?v=globe-hd')]);
  let draw;
  try{draw=gpu(canvas,images)}catch{draw=null}
  const soft=!draw;
  if(soft){const cpu=document.createElement('canvas');cpu.id=canvas.id;canvas.replaceWith(cpu);draw=software(cpu,images)}
  return {draw,software:soft,surface(overlay,opacity){
    if(!overlay){draw.surface(images[0]);return}
    if(opacity===1&&overlay instanceof HTMLImageElement){draw.surface(overlay);return}
    const c=document.createElement('canvas');c.width=images[0].width;c.height=images[0].height;
    const g=c.getContext('2d');g.drawImage(images[0],0,0);g.globalAlpha=opacity;g.drawImage(overlay,0,0,c.width,c.height);draw.surface(c);
  }};
}

export function rotatePreviews(previews,surfaces,toggle,viewer){
  const visible=new Set();
  const images=new Map();
  const renderers=new Map();
  let frame=0,last=0,playing=true;
  function request(){
    if(!frame&&visible.size&&playing&&!document.hidden&&!viewer.open)frame=requestAnimationFrame(draw);
  }
  function image(path){
    if(!images.has(path))images.set(path,readImage(path).then(source=>{
      const small=document.createElement('canvas');
      small.width=Math.min(2048,source.width);small.height=small.width/2;
      const context=small.getContext('2d');context.imageSmoothingQuality='high';
      context.drawImage(source,0,0,small.width,small.height);
      return small;
    }));
    return images.get(path);
  }
  function draw(time){
    frame=0;
    if(!playing||viewer.open||document.hidden)return;
    if(time-last>=75){
      last=time;
      const rendered=new Set();
      const size=Math.min(480,Math.max(288,...Array.from(visible,canvas=>
        Math.ceil(canvas.clientWidth*Math.min(2.5,1.35*(devicePixelRatio||1))))));
      for(const [key,canvas] of previews){
        if(!visible.has(canvas))continue;
        const texture=surfaces[key]?.[0]||'media/surface.webp?v=globe-hd';
        const style=surfaces[key]||key==='surface'?texture+':clear':texture;
        if(!renderers.has(style)){
          renderers.set(style,null);
          Promise.all([image(texture),image('media/cloud-mask.webp?v=globe-hd')]).then(textures=>{
            let buffer=document.createElement('canvas'),paint;
            try{paint=gpu(buffer,textures,true)}catch{}
            const cpu=!paint;
            if(cpu){buffer=document.createElement('canvas');paint=software(buffer,textures)}
            renderers.set(style,{buffer,paint,cpu});
          }).catch(()=>{});
        }
        const renderer=renderers.get(style);
        if(!renderer)continue;
        if(!rendered.has(style)){
          renderer.paint({lat:18,lon:((time*.011+198)%360)-180},renderer.cpu?Math.min(245,size):size,style.endsWith(':clear')?0:.71,0,renderer.cpu);
          rendered.add(style);
        }
        const context=canvas.getContext('2d');
        if(canvas.width!==size)canvas.width=canvas.height=size;
        context.imageSmoothingQuality='high';
        context.clearRect(0,0,size,size);
        context.drawImage(renderer.buffer,0,0,size,size);
        canvas.classList.add('is-rotating');
      }
    }
    request();
  }
  // The preview box stays visible while its transparent canvas warms up.
  const boxes=new Map([...previews.values()].map(canvas=>[canvas.parentElement,canvas]));
  const boxObserver=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const canvas=boxes.get(entry.target);
      if(entry.isIntersecting)visible.add(canvas);
      else visible.delete(canvas);
    }
    request();
  });
  for(const box of boxes.keys())boxObserver.observe(box);
  toggle.onclick=()=>{
    playing=!playing;
    toggle.textContent=playing?'Pause previews':'Play previews';
    request();
  };
  viewer.addEventListener('close',request);
  document.addEventListener('visibilitychange',request);
}
