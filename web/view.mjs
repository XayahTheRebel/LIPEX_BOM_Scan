import {frameTarget} from './frame.mjs'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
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
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,5000)
  const canvas=document.createElement('canvas')
  el.append(canvas)
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
  const renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true}):null
  renderer?.setPixelRatio(Math.min(devicePixelRatio,2.5))
  const ctrl=new OrbitControls(cam,canvas)
  ctrl.enableRotate=!!gl
  ctrl.minZoom=.4;ctrl.maxZoom=24
  ctrl.minPolarAngle=.02;ctrl.maxPolarAngle=Math.PI-.02
  const sun=new T.DirectionalLight(0xfff9ed,2.1)
  sun.position.set(-50,70,120)
  scene.add(new T.HemisphereLight(0xffffff,0xeaffff,1.95),sun)
  let root,rect,w,h,front,back,items=[],selected=[],focus,flat=false,reverse=false
  const fallback=gl?null:canvas.getContext('2d')
  function draw(){
    if(!root||!w||!h)return
    cam.updateMatrixWorld()
    if(renderer)renderer.render(scene,cam)
    else{
      const ctx=fallback
      ctx.setTransform(1,0,0,1,0,0)
      ctx.clearRect(0,0,w,h)
      const scale=w*cam.zoom/(cam.right-cam.left)
      ctx.translate(w/2,h/2);ctx.scale(reverse?-scale:scale,scale)
      ctx.drawImage(reverse?back:front,rect.x-ctrl.target.x,ctrl.target.y-rect.y-rect.h,rect.w,rect.h)
    }
    const isBack=cam.position.z<ctrl.target.z
    for(const item of items){
      const {p,label}=item
      if(!label)continue
      const offset=item.node.position.clone().project(cam)
      label.classList.toggle('dot',p!==focus && (cam.zoom<3||selected.length>8))
      label.hidden=isBack!==(p.side==='bottom')
      label.style.left=(offset.x+1)*w/2+'px'
      label.style.top=(1-offset.y)*h/2+'px'
    }
  }
  function size(){
    w=el.clientWidth;h=el.clientHeight
    if(!rect||!w||!h)return
    if(renderer)renderer.setSize(w,h)
    else {canvas.width=w;canvas.height=h}
    const k=Math.max(rect.w/w,rect.h/h)*1.13
    cam.left=-w*k/2;cam.right=w*k/2;cam.top=h*k/2;cam.bottom=-h*k/2
    cam.updateProjectionMatrix();draw()
  }
  ctrl.addEventListener('change',draw)
  new ResizeObserver(size).observe(el)
  let flight,readState
  const stopFlight=()=>{
    if(flight!=null)cancelAnimationFrame(flight)
    flight=null
  }
  ctrl.addEventListener('start',stopFlight)
  canvas.addEventListener('pointerdown',stopFlight,{capture:true})
  function fit(side='top',p,tilt=false,animate=false,group=[]){
    if(!rect)return
    stopFlight()
    // Re-measure after the result sheet changes height, before starting the move.
    if(w!==el.clientWidth||h!==el.clientHeight)size()
    const visible=p?[p]:group.filter(item=>item.side===side)
    const end=frameTarget(rect,visible,cam.right-cam.left,cam.top-cam.bottom)
    const from=ctrl.target.clone(),to=new T.Vector3(end.x,end.y,0)
    const wasBack=cam.position.z<ctrl.target.z
    const backView=side==='bottom',startZoom=cam.zoom
    const delta=cam.position.clone().sub(from)
    const distance=Math.max(rect.w,rect.h)*3
    const start=new T.Spherical().setFromVector3(delta)
    const finish=new T.Spherical().setFromVector3(new T.Vector3(tilt ? .07 : 0,tilt ? -.42 : 0,backView?-1:1).multiplyScalar(distance))
    const turn=Math.atan2(Math.sin(finish.theta-start.theta),Math.cos(finish.theta-start.theta))
    const smooth=animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
    let begin
    const length=wasBack===backView?530:670
    const update=now=>{
      begin??=now
      const t=smooth?Math.min(1,Math.max(0,(now-begin)/length)):1
      const ease=t*t*(3-2*t)
      ctrl.target.lerpVectors(from,to,ease)
      reverse=ease<.5?wasBack:backView
      const spin=gl?ease:(ease<.5?0:1)
      cam.position.setFromSphericalCoords(
        T.MathUtils.lerp(start.radius,finish.radius,ease),
        T.MathUtils.lerp(start.phi,finish.phi,spin),start.theta+turn*spin
      ).add(ctrl.target)
      cam.zoom=startZoom*Math.pow(end.zoom/startZoom,ease)
      cam.updateProjectionMatrix()
      if(!ctrl.update())draw()
      flight=t<1?requestAnimationFrame(update):null
    }
    if(smooth)flight=requestAnimationFrame(update)
    else update(performance.now())
  }
  function highlight(list,p,getState){
    if(getState)readState=getState
    selected=list;focus=p
    for(const item of items){
      const on=list.includes(item.p)
      item.node.visible=!flat
      item.mesh.material=on?item.hot:item.normal
      item.label?.remove();item.label=null
      if(on){
        const mark=document.createElement('button')
        mark.className='mark'+(p===item.p?' active':' dot')
        const state=readState?.(item.p)
        if(state)mark.classList.add('state-'+state)
        mark.setAttribute('aria-label',item.p.ref)
        mark.textContent=item.p.ref
        mark.onclick=()=>clicked(item.p)
        el.append(mark);item.label=mark
      }
    }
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
    const hot=new T.MeshBasicMaterial({color:0xffb12f,side:T.DoubleSide})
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
      return {node,mesh,normal,hot,p}
    })
    if(root){
      scene.remove(root)
      items.forEach(i=>{i.label?.remove();i.normal.dispose();i.hot.dispose()})
      root.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})
    }
    root=next;scene.add(next);rect=bounds;items=nextItems
    ;[front,back]=faces
    size();highlight([]);fit('top',null,true)
    return {approximated,gl:!!gl}
  }
  let down
  canvas.onpointerdown=e=>{down=e.isPrimary?[e.clientX,e.clientY]:null}
  canvas.onpointerup=e=>{
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6||!root)return
    const ray=new T.Raycaster()
    ray.setFromCamera(v(e.offsetX/w*2-1,1-e.offsetY/h*2),cam)
    const hit=ray.intersectObjects(root.children,true)[0]
    const item=items.find(i=>i.mesh===hit?.object && i.node.visible)
    if(item)clicked(item.p)
  }
  return {mount,fit,highlight,toggle(){flat=!flat;highlight(selected,focus);return flat}}
}
