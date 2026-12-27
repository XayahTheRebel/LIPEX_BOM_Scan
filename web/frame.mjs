// Dimensions are in board millimeters. Keep the labels clear of the viewport edge.
export function frameTarget(rect,parts,width,height){
  if(!parts.length)return {x:rect.x+rect.w/2,y:rect.y+rect.h/2,zoom:1}
  let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
  for(const p of parts){
    const r=Math.max(p.w,p.h)/2
    left=Math.min(left,p.x-r);right=Math.max(right,p.x+r)
    top=Math.max(top,p.y+r);bottom=Math.min(bottom,p.y-r)
  }
  const padding=parts.length===1?3:1.23
  const zoom=Math.min(10,width/Math.max(13,(right-left)*padding),height/Math.max(13,(top-bottom)*padding))
  return {x:(left+right)/2,y:(top+bottom)/2,zoom:Math.max(.4,zoom)}
}
