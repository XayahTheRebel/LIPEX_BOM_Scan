import assert from 'node:assert/strict'
import test from 'node:test'
import {previewCamera} from '../web/camera.mjs'

function setup(delay=0,idleMs=2000,error){
  const calls=[],state={status:null,lost:false}
  const video=Object.assign(new EventTarget(),{classList:new Set(),paused:true,readyState:0,videoWidth:640,play(){
    this.paused=false;this.readyState=4
  }})
  video.classList.remove=video.classList.delete
  const camera=previewCamera(video,{
    idleMs,onState:s=>state.status=s,onLost:()=>state.lost=true,
    async getStream(){
      if(error)throw error
      const t=Object.assign(new EventTarget(),{readyState:'live',enabled:true,muted:false,stop(){this.readyState='ended'}})
      calls.push(t)
      if(delay)await new Promise(r=>setTimeout(r,delay))
      return {getTracks:()=>[t],getVideoTracks:()=>[t]}
    }
  })
  return {camera,calls,video,state}
}

test('prewarming and rapid scans share one stream including pending startup',async()=>{
  const {camera,calls,video,state}=setup(10)
  const first=camera.acquire(false)
  assert.equal(first,camera.acquire(true))
  await first
  assert.equal(state.status,'scanning')
  for(let i=0;i<4;i++){
    camera.standby()
    assert.equal(state.status,'standby')
    assert.equal(await camera.acquire(true),true)
    assert.ok(video.classList.has('live'))
  }
  assert.equal(calls.length,1)
  camera.release()
  assert.equal(calls[0].readyState,'ended')
  assert.equal(video.srcObject,null)
})

test('late permission cannot attach an obsolete camera to a reopened scanner',async()=>{
  const {camera,calls,video}=setup(8)
  const old=camera.acquire(true)
  camera.release()
  const next=camera.acquire(true)
  assert.equal(await old,false)
  assert.equal(await next,true)
  assert.equal(calls[0].readyState,'ended')
  assert.equal(video.srcObject.getVideoTracks()[0],calls[1])
  camera.release()
})

test('idle timeout also frees a prewarmed camera that was never used',async()=>{
  const {camera,calls,video,state}=setup(0,10)
  await camera.acquire(false)
  assert.equal(state.status,'standby')
  await new Promise(r=>setTimeout(r,25))
  assert.equal(state.status,'off')
  assert.equal(video.srcObject,null)
  assert.equal(calls[0].readyState,'ended')
})

test('a camera disconnect clears the preview and permits a fresh scan',async()=>{
  const {camera,calls,video,state}=setup()
  await camera.acquire(true)
  calls[0].dispatchEvent(new Event('ended'))
  assert.equal(state.lost,true)
  assert.equal(state.status,'lost')
  assert.equal(video.classList.has('live'),false)
  await camera.acquire(true)
  assert.equal(calls.length,2)
  camera.release()
})

test('status reflects first frame, muted track, pause, recovery and manual shutdown',async()=>{
  const {camera,state,video,calls}=setup()
  assert.equal(state.status,'off')
  video.videoWidth=0
  const start=camera.acquire(false)
  assert.equal(state.status,'starting')
  await start
  assert.equal(state.status,'starting')
  video.videoWidth=1280
  video.dispatchEvent(new Event('resize'))
  assert.equal(state.status,'standby')
  await camera.acquire(true)
  assert.equal(state.status,'scanning')
  calls[0].muted=true
  calls[0].dispatchEvent(new Event('mute'))
  assert.equal(state.status,'paused')
  assert.equal(camera.ready(),false)
  calls[0].muted=false
  calls[0].dispatchEvent(new Event('unmute'))
  assert.equal(state.status,'scanning')
  video.paused=true
  video.dispatchEvent(new Event('pause'))
  assert.equal(state.status,'paused')
  camera.release()
  calls[0].dispatchEvent(new Event('ended'))
  assert.equal(state.status,'off')
})

test('permission denial and device errors do not report a ready preview',async()=>{
  for(const [name,expected] of [['NotAllowedError','denied'],['NotReadableError','error']]){
    const {camera,state}=setup(0,2000,Object.assign(Error('camera'),{name}))
    assert.equal(await camera.acquire(false),false)
    assert.equal(state.status,expected)
    await assert.rejects(camera.acquire(true))
    assert.equal(camera.status,expected)
    assert.equal(camera.ready(),false)
  }
})
