const cache=new Map();
const controllers=new Map();
self.onmessage=async({data})=>{
  if(data.cancel){controllers.get(data.cancel)?.abort();return}
  const {id,url,level}=data;const controller=new AbortController();
  controllers.set(id,controller);
  try{
    let source=cache.get(url);
    if(!source){
      const res=await fetch(url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])});
      if(!res.ok)throw Error('Tile missing');
      const input=await createImageBitmap(await res.blob());
      const c=new OffscreenCanvas(input.width,input.height),g=c.getContext('2d');
      g.drawImage(input,0,0);input.close();
      source=g.getImageData(0,0,c.width,c.height);
      cache.set(url,source);if(cache.size>28)cache.delete(cache.keys().next().value);
    }
    const out=new ImageData(source.width,source.height),p=source.data;
    for(let i=0;i<p.length;i+=4){
      const elev=p[i]*256+p[i+1]+p[i+2]/256-32768;
      if(p[i+3]&&elev>0&&elev<=level){out.data[i]=43;out.data[i+1]=196;out.data[i+2]=216;out.data[i+3]=168}
    }
    const bitmap=await createImageBitmap(out);
    if(controller.signal.aborted)bitmap.close();else self.postMessage({id,bitmap},[bitmap]);
  }catch{if(!controller.signal.aborted)self.postMessage({id,error:true})}
  finally{controllers.delete(id)}
};

