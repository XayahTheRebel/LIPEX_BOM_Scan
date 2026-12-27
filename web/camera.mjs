// Share the same video element and live capture between consecutive scans.
// An abandoned permission request can still resolve, so invalidate it by epoch.
export function previewCamera(video,{getStream,onWarm,onLost,idleMs=45000}){
  let source,pending,idle,epoch=0,scanning=false
  const track=()=>source?.getVideoTracks()[0]
  const live=()=>track()?.readyState==='live'
  const stop=s=>s?.getTracks().forEach(t=>t.stop())
  function release(){
    epoch++
    scanning=false
    clearTimeout(idle)
    pending=null
    onWarm(false)
    video.classList.remove('live')
    video.srcObject=null
    stop(source)
    source=null
  }
  function standby(){
    scanning=false
    clearTimeout(idle)
    if(!live()){release();return}
    onWarm(true)
    idle=setTimeout(release,idleMs)
  }
  function acquire(active){
    if(!active && (scanning||pending||live()))return
    if(!live()&&source)release()
    scanning=active
    clearTimeout(idle)
    if(!active)idle=setTimeout(release,idleMs)
    onWarm(false)
    if(pending)return pending
    if(live()&&!video.paused&&video.readyState>=2)return Promise.resolve(true)
    const id=epoch
    const open=async()=>{
      if(!source){
        const s=await getStream()
        if(id!==epoch){stop(s);return false}
        source=s
        if(!live())throw Error('No camera track')
        track().addEventListener('ended',()=>{
          if(id!==epoch)return
          const notify=scanning
          release()
          if(notify)onLost()
        },{once:true})
        video.srcObject=s
      }
      await video.play()
      if(id!==epoch)return false
      video.classList.add('live')
      if(!scanning)standby()
      return true
    }
    pending=open().catch(err=>{
      if(id!==epoch)return false
      const notify=scanning
      release()
      if(notify)throw err
      return false
    }).finally(()=>{if(id===epoch)pending=null})
    return pending
  }
  return {acquire,standby,release}
}
