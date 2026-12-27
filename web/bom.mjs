// Treat the export strictly as text. Never mount its DOM or run its scripts.
function literal(src,key){
  const m=new RegExp('window\\.'+key+'\\s*=\\s*\\{').exec(src)
  if(!m)return null
  const start=m.index+m[0].length-1
  let quoted=false,depth=0
  for(let i=start;i<src.length;i++){
    const ch=src[i]
    if(quoted && ch==='\\'){i++;continue}
    if(ch==='"')quoted=!quoted
    else if(!quoted && ch==='{')depth++
    else if(!quoted && ch==='}' && --depth===0)return JSON.parse(src.slice(start,i+1))
  }
  throw Error('文件不完整，请重新导出')
}
const text=v=>String(v??'').trim().slice(0,180)
export function readLabel(raw){
  const s=String(raw??'').trim().slice(0,4096)
  const match=s.match(/(?:^|[{,;\s&?])["']?(?:pc|lcsc|partcode|商品编号)["']?\s*[:=：]\s*["']?(C\d+)(?=$|[\s,;}"'&])/i) || s.match(/^(C\d+)$/i)
  return match?.[1].toUpperCase()
}
export function parse(src){
  const files=literal(src,'files')
  if(!files?.bom_merge)throw Error('请选用嘉立创专业版导出的交互式 BOM HTML')
  const bom=JSON.parse(JSON.parse(files.bom_merge).data)
  const models=literal(src,'__ENGING_OBJ_PRELOAD__')||{}
  if(bom.designator_info?.length!==1) throw Error('当前仅支持单板导出')
  const board=bom.designator_info[0],parts=[]
  const seen=new Set()
  for(const side of ['top','bottom'])for(const p of board[side]||[]){
    const ec=p.ec,ref=text(p.des),c=bom.comp_info?.[p.lc_code]||{}
    if(!ref||seen.has(ref)||!Number.isFinite(ec?.x)||!Number.isFinite(ec?.y))throw Error('存在重复位号或缺失的贴装坐标')
    seen.add(ref)
    const code=readLabel(c['Supplier Part'])||readLabel(String(p.lc_code).split(',')[0])||''
    const part={ref,code,side,x:ec.x,y:ec.y,ang:Number(ec.ang)||0,w:+ec.dx||2,h:+ec.dy||2,
      model:p.model||{},mpn:text(c['Manufacturer Part']),value:text(p.cm||c.Name||c.value),
      pkg:text(c.lc_pkg||p.ft_name),dnp:p.is_mount===false}
    parts.push(part)
  }
  if(!parts.length || parts.length>5000)throw Error('仅支持 1 至 5000 个位号')
  let unit=.254,z=0
  const layers=[]
  for(const line of (files.web||'').split('\n')){
    if(!line.trim())continue
    const row=JSON.parse(line)
    if(row[0]==='HEAD')unit=.0254*(+row[1].scale||10)
    if(row[0]==='LAYER_PHYS')z+=+row[3]||0
    if(['POLY','FILL'].includes(row[0]) && [1,2,3,4,5,6,11,12].includes(row[4]))
      layers.push({layer:row[4],width:row[0]==='POLY'?row[5]:0,paths:row[0]==='POLY'?[row[6]]:row[7]})
  }
  return {name:text(bom.file_info?.pcb_name||board.name||'PCB'),parts,models,layers,unit,thickness:z*unit||1.6}
}

export async function importFile(file){
  if(file.size>100*1024*1024)throw Error('文件超过 100 MB')
  // Skip the large embedded viewer prefix before decoding the JSON payload.
  let prefix='',payload='',found=false
  const decoder=new TextDecoder(),reader=file.stream().getReader()
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    const chunk=decoder.decode(value,{stream:true})
    if(found){payload+=chunk;continue}
    const s=prefix+chunk,begin=s.search(/window\.(files|__ENGING_OBJ_PRELOAD__)\s*=\s*\{/)
    if(begin>=0){found=true;payload=s.slice(begin)}
    else prefix=s.slice(-100)
  }
  return parse(payload+decoder.decode())
}
export function groupsOf(board){
  const map=new Map()
  for(const p of board.parts){
    const key=p.code||p.ref
    if(!map.has(key))map.set(key,[])
    map.get(key).push(p)
  }
  return [...map.values()].map(g=>g.sort((a,b)=>a.ref.localeCompare(b.ref,'en',{numeric:true})))
}
export async function identity(board){
  const data=JSON.stringify([board.name,board.parts.map(p=>[p.ref,p.code,p.mpn,p.side,p.x,p.y,p.ang,p.dnp])])
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))
  return Array.from(new Uint8Array(bytes)).join('-')
}
export function cache(board){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('lipex',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('boards')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('boards',board?'readwrite':'readonly')
      const s=tx.objectStore('boards'),op=board?s.put(board,'current'):s.get('current')
      tx.oncomplete=()=>{db.close();resolve(op.result)}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
  })
}
