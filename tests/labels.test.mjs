import {test} from 'node:test'
import assert from 'node:assert/strict'
import {placeTags} from '../web/labels.mjs'

const point=(x,y)=>({x,y,rx:6,ry:10,tagWidth:44,p:{}})
test('separate adjacent references, keep tags off the toolbar and targets',()=>{
  const points=[point(84,80),point(97,80),point(227,178),point(240,178),point(116,260)]
  const tags=placeTags(points,320,280,66)
  assert.equal(tags.length,points.length)
  for(const t of tags){
    assert.ok(t.x-t.rx>=0&&t.x+t.rx<=320&&t.y-t.ry>=66&&t.y+t.ry<=280)
    for(const o of [...points,...tags]){
      if(o===t)continue
      assert.ok(Math.abs(t.x-o.x)>t.rx+o.rx||Math.abs(t.y-o.y)>t.ry+o.ry)
    }
  }
  const tag=q=>tags.find(t=>t.p===q.p)
  assert.ok(tag(points[0]).x<84&&tag(points[1]).x>97)
})
test('crowded selection keeps unique clickable labels without mutating positions',()=>{
  const points=Array.from({length:20},(_,i)=>point(82+i%5*14,126+Math.floor(i/5)*24))
  const tags=placeTags(points,240,280,66)
  assert.ok(tags.length>0)
  assert.equal(new Set(tags.map(t=>t.p)).size,tags.length)
  assert.deepEqual(points[0],point(82,126))
})
