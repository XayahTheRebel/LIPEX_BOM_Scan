import assert from 'node:assert/strict'
import test from 'node:test'
import {previewCamera} from '../web/camera.mjs'

function setup(delay=0,idleMs=2000){
  const calls=[],state={warm:false,lost:false}
  const video={classList:new Set(),paused:true,readyState:0,play(){
    this.paused=false;this.readyState=4
  }}
  video.classList.remove=video.classList.delete
  const camera=previewCamera(video,{
    idleMs,onWarm:w=>state.warm=w,onLost:()=>state.lost=true,
    async getStream(){
      const t=Object.assign(new EventTarget(),{readyState:'live',stop(){this.readyState='ended'}})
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
  assert.equal(state.warm,false)
  for(let i=0;i<4;i++){
    camera.standby()
    assert.equal(state.warm,true)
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
  assert.equal(state.warm,true)
  await new Promise(r=>setTimeout(r,25))
  assert.equal(state.warm,false)
  assert.equal(video.srcObject,null)
  assert.equal(calls[0].readyState,'ended')
})

test('a camera disconnect clears the preview and permits a fresh scan',async()=>{
  const {camera,calls,video,state}=setup()
  await camera.acquire(true)
  calls[0].dispatchEvent(new Event('ended'))
  assert.equal(state.lost,true)
  assert.equal(video.classList.has('live'),false)
  await camera.acquire(true)
  assert.equal(calls.length,2)
  camera.release()
})
