import {frameTarget} from './frame.mjs'
import * as T from 'three'
import {drawLabels} from './labels.mjs'
const rad=Math.PI/180
const v=(x,y)=>new T.Vector2(x,y)
function points(a,u){
  if(a[0]==='CIRCLE'){
    return new T.EllipseCurve(a[1]*u,a[2]*u,a[3]*u,a[3]*u,0,Math.PI*2).getPoints(32)
  }
  if(a[0]==='R'){
    const [,x,y,w,h,r]=a,base=v(x*u,y*u)
    return [[0,0],[w,0],[w,-h],[0,-h],[0,0]].map(([i,j])=>v(i*u,j*u).add(base).rotateAround(base,(+r||0)*rad))
  }
  const out=[]
  let op='L'
  for(let i=0;i<a.length;){
    if(typeof a[i]==='string'){op=a[i++];continue}
    const angle=op==='ARC'?a[i++]*rad:0
    const end=v(a[i++]*u,a[i++]*u),start=out.at(-1)
    if(!Number.isFinite(end.x+end.y))break
    if(angle && start && Math.abs(angle)<2*Math.PI){
      const delta=end.clone().sub(start)
      const center=start.clone().lerp(end,.5).addScaledVector(v(-delta.y,delta.x),.5/Math.tan(angle/2))
      const steps=Math.ceil(Math.abs(angle)/.1)
      for(let k=1;k<steps;k++)out.push(start.clone().rotateAround(center,angle*k/steps))
    }
    out.push(end)
  }
  return out
}
function surface(board,rect,back){
  const c=document.createElement('canvas'),s=2048/Math.max(rect.w,rect.h)
  c.width=Math.round(rect.w*s);c.height=Math.round(rect.h*s)
  const ctx=c.getContext('2d')
  ctx.fillStyle='#106356';ctx.fillRect(0,0,c.width,c.height)
  ctx.setTransform(s,0,0,-s,-rect.x*s,rect.y*s+c.height)
  ctx.lineCap=ctx.lineJoin='round'
  for(const [layer,color] of [[back?2:1,'#116b5d'],[back?6:5,'#f6c562'],[back?4:3,'#d3ebe0'],[12,'#092526']]){
    ctx.fillStyle=ctx.strokeStyle=color
    for(const r of board.layers){
      if(r.layer!==layer)continue
      ctx.beginPath()
      for(const a of r.paths){
        const path=points(a,board.unit)
        if(!path.length)continue
        ctx.moveTo(path[0].x,path[0].y)
        for(let k=1;k<path.length;k++)ctx.lineTo(path[k].x,path[k].y)
      }
      if(r.width){ctx.lineWidth=r.width*board.unit;ctx.stroke()}
      else ctx.fill('evenodd')
    }
  }
  return c
}
function objMesh(obj,m){
  const verts=[null],positions=[],colors=[],materials=new Map()
  let key,rgb=[.35,.36,.37]
  for(const row of obj.split('\n')){
    const [token,...values]=row.trim().split(/\s+/)
    if(token==='v')verts.push(values.slice(0,3).map(Number))
    if(token==='newmtl')key=values[0]
    if(token==='Kd')materials.set(key,new T.Color().setRGB(...values.map(Number),T.SRGBColorSpace).toArray())
    if(token==='usemtl')rgb=materials.get(values[0])||rgb
    if(token==='f'){
      const indices=values.map(a=>parseInt(a,10))
      for(let j=2;j<indices.length;j++)for(const i of [indices[0],indices[j-1],indices[j]]){
        if(!verts[i])throw Error('OBJ')
        positions.push(...verts[i]);colors.push(...rgb)
      }
    }
  }
  if(!positions.length||!positions.every(Number.isFinite))throw Error('OBJ')
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.rotateX((+m.rx||0)*rad);g.rotateY((+m.ry||0)*rad);g.rotateZ((+m.rz||0)*rad)
  g.computeBoundingBox()
  const center=g.boundingBox.getCenter(new T.Vector3())
  g.translate(-center.x,-center.y,-g.boundingBox.min.z)
  g.computeVertexNormals()
  return g
}
function outline(b){
  const loops=b.layers.filter(r=>r.layer===11).flatMap(r=>r.paths).map(a=>points(a,b.unit)).filter(p=>p.length>2)
  loops.sort((a,b)=>Math.abs(T.ShapeUtils.area(b))-Math.abs(T.ShapeUtils.area(a)))
  if(!loops.length){
    const range=new T.Box2().setFromPoints(b.parts.map(p=>v(p.x,p.y))).expandByScalar(4)
    const {min:l,max:h}=range
    return [l,v(l.x,h.y),h,v(h.x,l.y)]
  }
  return loops[0]
}
export function createView(el,clicked){
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,12000)
  const canvas=document.createElement('canvas')
  el.append(canvas)
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
  const renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true}):null
  renderer?.setPixelRatio(Math.min(devicePixelRatio,2.5))
  const overlay=document.createElement('canvas'),ink=overlay.getContext('2d')
  el.append(overlay)
  const sun=new T.DirectionalLight(0xfff9ed,2.1)
  scene.add(new T.HemisphereLight(0xffffff,0xeaffff,1.95),sun)
  let root,rect,w,h,front,back,items=[],selected=[],focus,flat=false,reverse=false
  let cx=0,cy=0,sx,sy,k,inset,flight,readState,hits=[]
  const fallback=gl?null:canvas.getContext('2d')
  const sign=()=>reverse?-1:1
  const visible=p=>(p.side==='bottom')===reverse
  function project(p){
    const px=cam.zoom/k
    return {p,x:sx+sign()*(p.x-cx)*px,y:sy-(p.y-cy)*px,
      width:p.w*px,height:p.h*px,angle:-p.ang*rad}
  }
  function draw(){
    if(!root||!w||!h)return
    const distance=Math.max(rect.w,rect.h)*3+100
    // Keep the usable area's center below the floating controls at every zoom.
    const cameraY=cy+(sy-h/2)*k/cam.zoom
    cam.position.set(cx,cameraY,distance*sign())
    cam.lookAt(cx,cameraY,0)
    cam.updateProjectionMatrix()
    sun.position.set(-50,70,120*sign())
    if(renderer)renderer.render(scene,cam)
    else{
      const ctx=fallback,scale=cam.zoom/k
      ctx.setTransform(1,0,0,1,0,0)
      ctx.clearRect(0,0,w,h)
      ctx.translate(sx,sy);ctx.scale(sign()*scale,scale)
      ctx.drawImage(reverse?back:front,rect.x-cx,cy-rect.y-rect.h,rect.w,rect.h)
    }
    const targets=(focus?[focus]:selected).filter(visible)
    hits=drawLabels(ink,targets.map(project),w,h,inset,readState)
  }
  function size(){
    w=el.clientWidth;h=el.clientHeight
    if(!rect||!w||!h)return
    const nav=el.nextElementSibling
    inset=Math.min(h/2,nav.offsetTop+nav.offsetHeight+8)
    const dpr=Math.min(devicePixelRatio,2.5)
    overlay.width=Math.round(w*dpr);overlay.height=Math.round(h*dpr)
    overlay.style.width=w+'px';overlay.style.height=h+'px'
    ink.setTransform(dpr,0,0,dpr,0,0)
    if(renderer)renderer.setSize(w,h)
    else {canvas.width=w;canvas.height=h}
    k=Math.max(rect.w/Math.max(1,w-28),rect.h/Math.max(1,h-inset-24))
    sx=w/2;sy=(h+inset)/2
    cam.left=-sx*k;cam.right=(w-sx)*k;cam.top=h*k/2;cam.bottom=-h*k/2
    draw()
  }
  new ResizeObserver(size).observe(el)
  const stopFlight=()=>{
    if(flight!=null)cancelAnimationFrame(flight)
    flight=null
  }
  function fit(side='top',p,animate=false,group=[]){
    if(!rect)return
    stopFlight()
    if(w!==el.clientWidth||h!==el.clientHeight)size()
    if(!w||!h)return
    reverse=side==='bottom'
    const end=frameTarget(rect,p?[p]:group.filter(visible),(w-28)*k,(h-inset-24)*k)
    const x=cx,y=cy,z=cam.zoom
    const smooth=animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
    let begin
    const update=now=>{
      begin??=now
      const t=smooth?Math.min(1,Math.max(0,(now-begin)/500)):1
      const ease=t*t*(3-2*t)
      cx=x+(end.x-x)*ease;cy=y+(end.y-y)*ease
      cam.zoom=z*Math.pow(end.zoom/z,ease)
      draw()
      flight=t<1?requestAnimationFrame(update):null
    }
    if(smooth)flight=requestAnimationFrame(update)
    else update(performance.now())
  }
  function highlight(list,p,getState){
    if(getState)readState=getState
    selected=list;focus=p
    for(const item of items)item.node.visible=!flat
    draw()
  }
  function mount(board){
    stopFlight()
    const line=outline(board),box=new T.Box2().setFromPoints(line)
    const bounds={x:box.min.x,y:box.min.y,w:box.max.x-box.min.x,h:box.max.y-box.min.y}
    if(!(bounds.w>.1&&bounds.h>.1&&bounds.w<3000&&bounds.h<3000))throw Error('板框尺寸异常')
    const next=new T.Group(),shape=new T.Shape(line)
    for(const layer of board.layers)if(layer.layer===12)for(const path of layer.paths){
      if(path[0]==='CIRCLE'&&path[3]*board.unit>.35)
        shape.holes.push(new T.Path(points(path,board.unit)))
    }
    const pcb=new T.ExtrudeGeometry(shape,{depth:board.thickness,bevelEnabled:false})
    pcb.translate(0,0,-board.thickness/2)
    next.add(new T.Mesh(pcb,new T.MeshBasicMaterial({color:0x09493f})))
    const faces=[surface(board,bounds,false),surface(board,bounds,true)]
    for(const [i,face] of faces.entries()){
      const tex=new T.CanvasTexture(face)
      tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
      const geo=new T.ShapeGeometry(shape),uv=geo.attributes.uv,pos=geo.attributes.position
      for(let j=0;j<uv.count;j++)uv.setXY(j,(pos.getX(j)-bounds.x)/bounds.w,(pos.getY(j)-bounds.y)/bounds.h)
      const obj=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}))
      obj.position.z=(i?-1:1)*(board.thickness/2+.006)
      next.add(obj)
    }
    const cache=new Map()
    const real=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,side:T.DoubleSide})
    const simple=new T.MeshStandardMaterial({color:0x52657a})
    let approximated=0
    const nextItems=board.parts.map(p=>{
      const m=p.model,key=[m.uuid,m.rx,m.ry,m.rz].join('/')
      let geo=cache.get(key),normal=real
      if(!geo && typeof board.models[m.uuid]==='string'){
        try{geo=objMesh(board.models[m.uuid],m);cache.set(key,geo)}catch{}
      }
      if(!geo){
        approximated++
        geo=new T.BoxGeometry(Math.max(.3,p.w*.7),Math.max(.3,p.h*.7),.75).translate(0,0,.375)
        normal=simple
      }
      const node=new T.Group(),mesh=new T.Mesh(geo,normal),bottom=p.side==='bottom'
      mesh.position.set((+m.x||0)*.0254,(+m.y||0)*.0254,(+m.z||0)*.0254+.01)
      node.position.set(p.x,p.y,(bottom?-1:1)*board.thickness/2)
      node.rotation.set(bottom?Math.PI:0,0,p.ang*rad,'ZXY')
      node.add(mesh);next.add(node)
      return {node,p}
    })
    if(root){
      scene.remove(root)
      root.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})
    }
    root=next;scene.add(next);rect=bounds;items=nextItems
    ;[front,back]=faces
    flat=false;size();highlight([]);fit('top')
    return {approximated,gl:!!gl}
  }
  const fingers=new Map()
  let tap
  function point(e){
    const r=el.getBoundingClientRect()
    return {x:e.clientX-r.left,y:e.clientY-r.top}
  }
  function gesture(){
    const [a,b]=fingers.values()
    if(!b)return a
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(b.x-a.x,b.y-a.y)}
  }
  // Keep the same board point under the finger or pinch midpoint on either face.
  function move(a,b,factor){
    const before=k/cam.zoom
    cam.zoom=T.MathUtils.clamp(cam.zoom*factor,.4,24)
    const after=k/cam.zoom
    cx+=sign()*((a.x-sx)*before-(b.x-sx)*after)
    cy-=(a.y-sy)*before-(b.y-sy)*after
    draw()
  }
  el.onpointerdown=e=>{
    if(e.button!==0||!rect)return
    stopFlight()
    el.setPointerCapture(e.pointerId)
    const pos=point(e)
    fingers.set(e.pointerId,pos)
    tap=fingers.size===1?pos:null
  }
  el.onpointermove=e=>{
    if(!fingers.has(e.pointerId))return
    const pos=point(e)
    if(tap&&Math.hypot(tap.x-pos.x,tap.y-pos.y)<5)return
    tap=null
    const a=gesture()
    fingers.set(e.pointerId,pos)
    const b=gesture()
    move(a,b,a.d>1&&b.d>1?b.d/a.d:1)
  }
  el.onpointercancel=el.onlostpointercapture=e=>{
    if(fingers.delete(e.pointerId))tap=null
  }
  el.onpointerup=e=>{
    if(!fingers.delete(e.pointerId)||!tap)return
    const {x,y}=point(e),dist=Math.hypot(tap.x-x,tap.y-y)
    tap=null
    if(dist>6)return
    const tag=hits.find(r=>Math.abs(r.x-x)<=r.rx&&Math.abs(r.y-y)<=r.ry)
    if(tag)return clicked(tag.p)
    let best=Infinity,target
    for(const {p} of items){
      if(!visible(p))continue
      const q=project(p),dx=x-q.x,dy=y-q.y,c=Math.cos(q.angle),s=Math.sin(q.angle)
      if(Math.abs(dx*c+dy*s)>q.width/2+3||Math.abs(dy*c-dx*s)>q.height/2+3)continue
      const d=dx*dx+dy*dy
      if(d<best){best=d;target=p}
    }
    if(target)clicked(target)
  }
  el.onwheel=e=>{
    if(!rect)return
    e.preventDefault();stopFlight()
    const pos=point(e)
    move(pos,pos,Math.exp(-.0015*e.deltaY))
  }
  return {mount,fit,highlight,toggle(){flat=!flat;highlight(selected,focus);return flat}}
}
