import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parse,readLabel,groupsOf,identity,importFile} from '../web/bom.mjs'

function sample(){
  const place=(des,x)=>({des,lc_code:'C9876501,',ec:{x,y:15,ang:90}})
  const data=JSON.stringify({
    file_info:{pcb_name:'Demo " } ',customer_code:'private'},
    comp_info:{'C9876501,':{'Manufacturer Part':'DEMO-1',lc_pkg:'0603'}},
    designator_info:[{top:[place('R1',7)],bottom:[{...place('R2',11),is_mount:false}]}]
  })
  const files={bom_merge:JSON.stringify({data}),web:'["HEAD",{"scale":10}]\n'}
  return '<script>window.files = '+JSON.stringify(files)+';globalThis.bomRan=true;window.__ENGING_OBJ_PRELOAD__={"m":"v 0 0 0"};</script>'
}
test('scans exact part codes, never a loose order number',()=>{
  assert.equal(readLabel('{on:DEMO,pc:C9876501,pm:DEMO-1,qty:20}'),'C9876501')
  assert.equal(readLabel('{"pc":"c9876501"}'),'C9876501')
  assert.equal(readLabel(' c9876501 '),'C9876501')
  for(const input of ['order-C9876501','12345','pc:C9876501a','R1','{pm:C9876501}'])assert.equal(readLabel(input),undefined)
})
test('parses mixed sides with one part number without executing export scripts',async()=>{
  const b=await importFile(new Blob([' '.repeat(65530),sample()]))
  assert.equal(globalThis.bomRan,undefined)
  assert.equal(b.models.m,'v 0 0 0')
  assert.equal(groupsOf(b).length,1)
  assert.equal(b.parts[1].side,'bottom')
  assert.equal(b.parts[1].dnp,true)
  assert.equal(JSON.stringify(b).includes('private'),false)
  const id=await identity(b)
  b.parts[0].x++
  assert.notEqual(await identity(b),id)
})
test('rejects broken or executable-only input and duplicate refs',()=>{
  assert.throws(()=>parse('<script>window.files=fetch("example")</script>'))
  assert.throws(()=>parse('window.files = {'))
  assert.throws(()=>parse(sample().replace('R2','R1')))
})
