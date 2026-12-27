import {prepareZXingModule,readBarcodes} from 'zxing-wasm/reader'
prepareZXingModule({fireImmediately:true,overrides:{locateFile:()=>new URL('zxing_reader.wasm',location.href).href}}).catch(()=>{})

const canvas=document.createElement('canvas')
const ctx=canvas.getContext('2d',{willReadFrequently:true})
async function decode(source,x,y,w,h,max,level){
  const scale=Math.min(1,max/Math.max(w,h))
  canvas.width=Math.round(w*scale)
  canvas.height=Math.round(h*scale)
  ctx.drawImage(source,x,y,w,h,0,0,canvas.width,canvas.height)
  const img=ctx.getImageData(0,0,canvas.width,canvas.height)
  if(level){
    const a=img.data
    for(let i=0;i<a.length;i+=4) a[i]=a[i+1]=a[i+2]=a[i+1]>level?255:0
  }
  return (await readBarcodes(img,{formats:['QRCode','DataMatrix','Code128'],tryHarder:true,maxNumberOfSymbols:6})).map(r=>r.text)
}
export async function frame(video,cancelled){
  const w=video.videoWidth,h=video.videoHeight,s=Math.min(w,h)
  const read=t=>decode(video,(w-s)/2,(h-s)/2,s,s,960,t)
  const raw=await read(0)
  if(cancelled()||video.readyState<2)return []
  return raw.concat(await read(190))
}
export async function photo(file,match,cancelled){
  const img=await createImageBitmap(file)
  try{
    const {width:w,height:h}=img
    if(Math.min(w,h)<48 || w*h>64000000 || Math.max(w/h,h/w)>10)throw Error("Invalid image size")
    for(const [max,t] of [[1800,0],[2560,190]]){
      if(cancelled() || match(await decode(img,0,0,w,h,max,t))) return
    }
    // Overlapping windows isolate dense codes from glare and nearby labels.
    for(const s of [Math.round(Math.min(w,h)/4),Math.round(Math.min(w,h)/2)]){
      const nx=Math.ceil((w-s)*2/s),ny=Math.ceil((h-s)*2/s)
      for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
        if(cancelled())return
        const x=Math.round((w-s)*i/nx),y=Math.round((h-s)*j/ny)
        for(const t of [190,0]) if(match(await decode(img,x,y,s,s,960,t)))return
        if(j%3===0)await new Promise(r=>setTimeout(r,0))
      }
    }
  }finally{img.close()}
}
