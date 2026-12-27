// Share the same video element and live capture between consecutive scans.
// An abandoned permission request can still resolve, so invalidate it by epoch.
export function previewCamera(video,{getStream,onState,onLost,idleMs=45000}){
  let source,pending,idle,epoch=0,scanning=false,status,playing=false
  const track=()=>source?.getVideoTracks()[0]
  const live=()=>track()?.readyState==='live'
  const stop=s=>s?.getTracks().forEach(t=>t.stop())
  function report(next){
    if(next===status)return
    status=next
    onState(next)
  }
  function ready(){
    return live() && !track().muted && track().enabled && playing &&
      !video.paused && video.readyState>=2 && video.videoWidth>0
  }
  function refresh(){
    if(!source)return
    if(!live()){lost();return}
    const paused=track().muted||!track().enabled||(playing&&video.paused)
    report(paused?'paused':!ready()?'starting':scanning?'scanning':'standby')
  }
  function reset(next){
    epoch++
    scanning=playing=false
    clearTimeout(idle)
    pending=null
    const previous=source
    source=null
    video.classList.remove('live')
    video.srcObject=null
    stop(previous)
    report(next)
  }
  const release=()=>reset('off')
  function lost(){
    const notify=scanning
    reset('lost')
    if(notify)onLost()
  }
  for(const event of ['playing','loadeddata','pause','waiting','canplay','resize']){
    video.addEventListener(event,refresh)
  }
  video.addEventListener('error',()=>{if(source&&video.error)lost()})
  report('off')
  function standby(){
    scanning=false
    clearTimeout(idle)
    if(!live()){release();return}
    refresh()
    idle=setTimeout(release,idleMs)
  }
  function acquire(active){
    if(!active && (scanning||pending||live()))return
    if(!live()&&source)release()
    scanning=active
    clearTimeout(idle)
    if(!active)idle=setTimeout(release,idleMs)
    if(pending)return pending
    if(ready()){refresh();return Promise.resolve(true)}
    report('starting')
    const id=epoch
    const open=async()=>{
      if(!source){
        const s=await getStream()
        if(id!==epoch){stop(s);return false}
        source=s
        if(!live())throw Error('No camera track')
        track().addEventListener('ended',()=>{if(id===epoch)lost()},{once:true})
        for(const event of ['mute','unmute']){
          track().addEventListener(event,()=>{if(id===epoch)refresh()})
        }
        video.srcObject=s
      }
      await video.play()
      if(id!==epoch)return false
      playing=true
      video.classList.add('live')
      if(scanning)refresh()
      else standby()
      return true
    }
    pending=open().catch(err=>{
      if(id!==epoch)return false
      const notify=scanning
      reset(err.name==='NotAllowedError'||err.name==='SecurityError'?'denied':'error')
      if(notify)throw err
      return false
    }).finally(()=>{if(id===epoch)pending=null})
    return pending
  }
  return {acquire,standby,release,ready,get status(){return status}}
}
