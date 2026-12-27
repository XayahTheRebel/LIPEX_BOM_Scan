import test from 'node:test'
import assert from 'node:assert/strict'
import {frameTarget} from '../web/frame.mjs'

const rect={x:-10,y:20,w:80,h:45}
const small={x:60,y:35,w:1,h:2}

test('empty selection returns to the board, including its offset',()=>{
  assert.deepEqual(frameTarget(rect,[],100,60),{x:30,y:42.5,zoom:1})
})
test('focus centers a single part and bounds the magnification',()=>{
  assert.deepEqual(frameTarget(rect,[small],260,130),{x:60,y:35,zoom:10})
  assert.equal(frameTarget(rect,[small],65,260).zoom,5)
})
test('frame both extremes of a group with clearance on either screen orientation',()=>{
  const parts=[small,{x:0,y:55,w:4,h:6}]
  for(const [width,height] of [[90,170],[170,90]]){
    const {x,y,zoom}=frameTarget(rect,parts,width,height)
    assert.deepEqual([x,y],[29,46])
    for(const p of parts){
      const r=Math.max(p.w,p.h)/2
      assert.ok((Math.abs(x-p.x)+r)*zoom < width/2)
      assert.ok((Math.abs(y-p.y)+r)*zoom < height/2)
    }
  }
})
