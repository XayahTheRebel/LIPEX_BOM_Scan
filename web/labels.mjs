const intersects=(a,b,gap=4)=>Math.abs(a.x-b.x)<a.rx+b.rx+gap&&Math.abs(a.y-b.y)<a.ry+b.ry+gap
const colors={done:'#66f6cd',skip:'#e0e5ef',todo:'#ffdb55'}
const outline='#151d2c'
function box(c,x,y,w,h,r){
  c.beginPath()
  if(c.roundRect)c.roundRect(x-w/2,y-h/2,w,h,r)
  else c.rect(x-w/2,y-h/2,w,h)
}
// Test both axes of the segment against the padded rectangle.
function blocks(a,b,r){
  let lo=0,hi=1
  for(const axis of ['x','y']){
    const v=b[axis]-a[axis],d=r[axis]-a[axis],radius=r['r'+axis]+1
    if(!v){if(Math.abs(d)>radius)return false;continue}
    lo=Math.max(lo,d/v-radius/Math.abs(v))
    hi=Math.min(hi,d/v+radius/Math.abs(v))
    if(lo>hi)return false
  }
  return true
}
function opposite(a,b,c,d){
  const cross=p=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
  return cross(c)*cross(d)<0
}
// Place short leaders first. Reserve the entire footprint even for unlabeled neighbors.
export function placeTags(points,w,h,top){
  // Place the outermost parts of each local cluster before its center.
  const candidates=points.slice(0,points.length>180?20:80)
  const crowd=q=>candidates.reduce((n,o)=>n+Number(Math.hypot(q.x-o.x,q.y-o.y)<38),0)
  const ordered=candidates.map(q=>({q,n:crowd(q)})).sort((a,b)=>a.n-b.n||a.q.y-b.q.y)
  const order=ordered.map(o=>o.q)
  let best=arrange(points,order,w,h,top)
  // Retry starting with the blocked labels for small, densely packed groups.
  if(points.length<=30){
    let trial=best
    for(let i=0;i<4&&best.length<points.length;i++){
      const placed=new Set(trial.map(t=>t.q))
      order.sort((a,b)=>Number(placed.has(a))-Number(placed.has(b)))
      trial=arrange(points,order,w,h,top)
      if(trial.length>best.length)best=trial
    }
  }
  return best
}
function arrange(points,order,w,h,top){
  const tags=[]
  for(const q of order){
    const rx=q.tagWidth/2,ry=12
    const side=q.x<w/2?-1:1
    let best,score=Infinity
    for(const gap of [16,39,65,92,118]){
      for(const [dx,dy] of [[side,0],[-side,0],[side,-.29],[-side,-.29],[side,.29],[-side,.29],[0,-1],[0,1],[side,-1],[-side,-1],[side,1],[-side,1],[side,-.55],[-side,-.55],[side,.55],[-side,.55],[.55,-1],[-.55,-1],[.55,1],[-.55,1]]){
        const x=q.x+dx*(q.rx+rx+gap),y=q.y+dy*(q.ry+ry+gap)
        if(x-rx<5||x+rx>w-5||y-ry<top||y+ry>h-5)continue
        const r={x,y,rx,ry,p:q.p,q}
        if(tags.some(t=>intersects(t,r))||points.some(o=>intersects(o,r)))continue
        const cost=gap+(dx?0:4)+(dx&&dy?Math.abs(dy)*8:0)
        if(cost>=score)continue
        if(points.some(o=>o!==q&&blocks(q,r,o)))continue
        if(tags.some(t=>blocks(q,r,t)||blocks(t.q,t,r)||
          (opposite(t.q,t,q,r)&&opposite(q,r,t.q,t))))continue
        best=r;score=cost
      }
      if(best)break
    }
    if(best)tags.push(best)
  }
  return tags
}
export function drawLabels(c,targets,w,h,top,state){
  c.clearRect(0,0,w,h)
  if(!targets.length)return []
  c.save()
  c.font='bold 13px sans-serif';c.textAlign='center';c.textBaseline='middle'
  const points=[]
  for(const q of targets){
    const a=Math.abs(Math.cos(q.angle)),b=Math.abs(Math.sin(q.angle))
    const extra=targets.length>6?0:1
    q.width=Math.max(7,q.width+extra);q.height=Math.max(7,q.height+extra)
    q.rx=(a*q.width+b*q.height)/2;q.ry=(b*q.width+a*q.height)/2
    if(q.x+q.rx<0||q.x-q.rx>w||q.y+q.ry<0||q.y-q.ry>h)continue
    const status=state?.(q.p)||'todo'
    q.color=colors[status]||colors.todo
    q.text=(status==='done'?'✓ ':status==='skip'?'– ':'')+q.p.ref
    q.tagWidth=Math.ceil(c.measureText(q.text).width)+16
    points.push(q)
  }
  if(!points.length){c.restore();return []}
  c.fillStyle='rgba(5,14,30,.36)';c.fillRect(0,0,w,h)
  const tags=placeTags(points,w,h,top)
  function stroke(color,width){
    c.strokeStyle=outline;c.lineWidth=width+2.5;c.stroke()
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  for(const {x,y,q} of tags){
    c.beginPath();c.moveTo(q.x,q.y);c.lineTo(x,y);stroke(q.color,1.8)
  }
  for(const q of points){
    c.save();c.translate(q.x,q.y);c.rotate(q.angle)
    box(c,0,0,q.width,q.height,3)
    c.save();c.clip();c.clearRect(-q.width/2,-q.height/2,q.width,q.height);c.restore()
    stroke(q.color,points.length===1?3:2)
    c.restore()
  }
  for(const {x,y,q,rx,ry} of tags){
    box(c,x,y,rx*2,ry*2,7)
    c.strokeStyle=outline;c.lineWidth=3;c.stroke()
    c.fillStyle=q.color;c.fill()
    c.fillStyle=outline;c.fillText(q.text,x,y+.6)
  }
  c.restore()
  return tags
}
