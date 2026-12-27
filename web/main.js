import {tutorial} from './tutorial.mjs'
import {previewCamera} from './camera.mjs'
import {groupsOf,readLabel,importFile,cache,identity} from './bom.mjs'
import {createView} from './view.mjs'
import {frame,photo} from './scan.mjs'
const $=id=>document.getElementById(id)
const icons={
 prev:'M15 6l-6 6 6 6',next:'M9 6l6 6-6 6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17v.1',
 sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
 folder:'M3 18V5h7l2 3h9v11H3z M12 11v5m-2-2 2 2 2-2',
 fit:'M3 9V3h6m6 0h6v6m0 6v6h-6M3 15v6h6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6',
 scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M3 12h18M8 8v1m4-1v1m4-1v1M8 15v1m4-1v1m4-1v1',
 close:'M5 5l14 14M5 19 19 5',image:'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5M15 8h1'
}
for(const el of document.querySelectorAll('[data-icon]')){
  el.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+icons[el.dataset.icon]+'"/></svg>')
}
const guide=tutorial()
$('help').onclick=()=>{camera.release();guide.show()}
$('resume').onclick=guide.hide
const scheme=matchMedia('(prefers-color-scheme: dark)')
let preference
try{preference=localStorage.getItem('studio-theme')}catch{}
function applyTheme(){
  const systemLight=window.StudioAppearance?.isSystemLight()??!scheme.matches
  const theme=preference||(systemLight?'light':'dark')
  const light=theme==='light'
  document.documentElement.dataset.theme=theme
  $('theme').setAttribute('aria-label',light?'切换到暗色':'切换到亮色')
  window.StudioAppearance?.setLight(light)
}
$('theme').onclick=()=>{
  preference=document.documentElement.dataset.theme==='light'?'dark':'light'
  try{localStorage.setItem('studio-theme',preference)}catch{}
  applyTheme()
}
scheme.addEventListener('change',applyTheme)
window.addEventListener('system-theme',applyTheme)
applyTheme()
function add(parent,tag,text,cls,run){
  const el=document.createElement(tag)
  el.textContent=text||'';el.className=cls||''
  if(run)el.onclick=run
  parent.append(el)
  return el
}
let board,groups,key,states,view,info,current=[],focus,timer,token=0
function toast(s){
  clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false
  timer=setTimeout(()=>$('toast').hidden=true,3200)
}
function state(p){return states.get(p.ref)??(p.dnp?'skip':'todo')}
function total(list){return list.filter(p=>state(p)!=='skip').length}
function done(list){return list.filter(p=>state(p)==='done').length}
function mark(list,newState){
  for(const p of list)states.set(p.ref,newState)
  try{localStorage.setItem(key,JSON.stringify([...states]))}catch{toast('进度仅本次有效，存储空间不足')}
  view.highlight(current,focus,state)
  panel()
}
function panel(msg){
  const result=$('result'),all=total(board.parts),n=done(board.parts)
  $('count').textContent='已贴 '+n+' / '+all
  $('percent').textContent=$('bar').style.width=Math.round(n*100/(all||1))+'%'
  result.replaceChildren()
  result.scrollTop=0
  const line=add(result,'div','','line')
  if(!current.length){
    add(line,'strong',msg||groups.length+' 种物料 · '+board.parts.length+' 个位号')
    add(result,'div',msg?'请核对料袋编号，也可以手动查料。':'扫描二维码或查料定位，点选元件查看详情。','sub')
    return
  }
  const p=focus||current[0]
  add(line,'strong',p.code||p.ref,'ell')
  add(line,'em',done(current)+' / '+total(current)+' 已贴')
  add(result,'div',[p.value,p.mpn,p.pkg].filter((x,i,a)=>x&&a.indexOf(x)===i).join(' · '),'sub')
  const chips=add(result,'div','','chips')
  if(current.length>1)add(chips,'button','全部',!focus?'current':'',()=>choose(current))
  for(const item of current){
    const st=state(item)
    const btn=add(chips,'button',(st==='done'?'✓ ':st==='skip'?'跳过 ':'')+item.ref+(item.side==='bottom'?' 背':''),(focus===item?'current ':'')+(st==='done'?'done':''),()=>choose(current,item))
    if(focus===item)chips.scrollLeft=btn.offsetLeft-chips.offsetLeft-60
  }
  if(focus)add(result,'div',(p.side==='bottom'?'背面':'正面')+'  ·  X '+p.x.toFixed(2)+'  Y '+p.y.toFixed(2)+' mm  ·  '+((p.ang%360+360)%360).toFixed(1)+'°','sub')
  const actions=add(result,'div','','actions')
  const set=focus?[focus]:current
  const usable=set.filter(i=>state(i)!=='skip')
  if(focus)add(actions,'button',usable.length?'跳过此位':'恢复贴装','',()=>mark(set,usable.length?'skip':'todo'))
  if(usable.length){
    const complete=done(usable)===usable.length
    add(actions,'button',complete?'撤销已贴':focus?'✓  标记已贴':'✓  整组已贴','done',()=>mark(usable,complete?'todo':'done'))
  }
}
function choose(group,p){
  current=group;focus=p||((group.length===1)?group[0]:null)
  panel()
  view.highlight(group,focus,state)
  orient((focus||group.find(i=>state(i)==='todo')||group[0]).side,focus,false,true,group)
}
function orient(side,p,tilt=false,animate=true,group=[]){
  view.fit(side,p,tilt,animate,group)
  for(const s of ['top','bottom'])$(s).classList.toggle('on',s===side&&!tilt)
}
async function mount(data){
  const id=await identity(data)
  if(!view)view=createView($('view'),p=>choose(groups.find(g=>g.includes(p)),p))
  $('start').hidden=true;$('work').hidden=false
  try{info=view.mount(data)}catch(e){
    if(!board){$('work').hidden=true;$('start').hidden=false}
    throw e
  }
  board=data;key=id;states=new Map()
  try{states=new Map(JSON.parse(localStorage.getItem(key)||'[]'))}catch{}
  groups=groupsOf(data);current=[];focus=null
  guide.hide()
  $('name').textContent=board.name
  $('hint').textContent=!info.gl?'二维兼容模式':info.approximated?info.approximated+' 个位号使用简化模型':'单指旋转 · 双指缩放或平移'
  $('pads').hidden=!info.gl
  orient('top',null,info.gl,false);panel();warmCamera()
}
$('begin').onclick=$('import').onclick=()=>{camera.release();$('file').click()}
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  e.target.value='';$('loading').hidden=false
  try{
    const data=await importFile(file)
    await mount(data)
    try{await cache(data)}catch{toast('未能缓存板卡，下次需重新导入')}
  }catch(err){toast(/[\u4e00-\u9fff]/.test(err.message)?err.message:'文件格式不兼容，请检查交互式 BOM')}
  finally{$('loading').hidden=true}
}
for(const side of ['top','bottom'])$(side).onclick=()=>orient(side,null,false,true,current)
$('home').onclick=()=>orient('top',null,info.gl)
$('pads').onclick=()=>$('pads').classList.toggle('on',view.toggle())
function list(){
  const q=$('query').value.trim().toUpperCase(),rows=$('rows')
  rows.replaceChildren()
  const hits=groups.filter(g=>g.some(p=>[p.ref,p.code,p.value,p.mpn,p.pkg].some(s=>s.toUpperCase().includes(q))))
  const exact=g=>g.some(p=>p.ref===q||p.code===q||p.mpn.toUpperCase()===q)
  hits.sort((a,b)=>Number(exact(b))-Number(exact(a)))
  for(const g of hits){
    const p=g[0],btn=add(rows,'button','','',()=>{
      $('library').close();choose(g,p.code===q?null:g.find(i=>i.ref.toUpperCase()===q))
    })
    const line=add(btn,'div','','line')
    add(line,'span',(p.code||p.ref)+'  '+(p.value||p.mpn),'ell')
    add(line,'em',done(g)+'/'+total(g))
    add(btn,'div',[p.pkg,p.mpn,g.map(i=>i.ref).join(' ')].join(' · '),'sub')
  }
  if(!hits.length)add(rows,'p','这块板上没有匹配项')
}
function library(search){
  $('query').value='';list();$('library').showModal()
  if(search)$('query').focus()
}
$('list').onclick=()=>library(true)
$('query').oninput=list
$('query').onkeydown=e=>{if(e.key==='Enter' && $('rows').childElementCount===1)$('rows').firstChild.click()}
const dlg=$('camera'),video=dlg.querySelector('video')
const cameraError='相机不可用，请授权相机或选择相册图片'
let scanning=false
const camera=previewCamera(video,{
  getStream:()=>navigator.mediaDevices.getUserMedia({
    video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false
  }),
  onWarm:ready=>{
    $('standby').hidden=!ready
    $('hint').hidden=ready
  },
  onLost:()=>{token++;$('status').textContent=cameraError}
})
// Only prewarm on Android with an existing grant, never prompt during import.
function warmCamera(){
  if(board&&!document.hidden&&!dlg.open&&window.StudioAppearance?.cameraGranted?.())camera.acquire(false)
}
$('standby').onclick=()=>camera.release()
function stop(keep=false){
  token++
  if(keep && scanning && !document.hidden)camera.standby()
  else camera.release()
  scanning=false
}
function closeScanner(){
  stop(true)
  dlg.close()
}
dlg.querySelector('.heading button').onclick=closeScanner
dlg.oncancel=e=>{e.preventDefault();closeScanner()}
$('library').querySelector('.heading button').onclick=()=>$('library').close()
window.closeSheet=()=>{
  const open=document.querySelector('dialog[open]')
  if(!open&&!$('resume').hidden){guide.hide();return true}
  if(open===dlg)closeScanner()
  else open?.close()
  return !!open
}
function match(texts,id){
  if(id!==token||!dlg.open)return true
  const codes=new Set(texts.map(readLabel).filter(Boolean))
  if(!codes.size)return false
  if(codes.size>1){$('status').textContent='识别到多个料号，请只对准一个二维码';return true}
  const [code]=codes,group=groups.find(g=>g[0].code===code)
  closeScanner()
  if(group)choose(group)
  else{view.highlight([]);focus=null;current=[];orient('top');panel('未找到 '+code)}
  return true
}
$('scan').onclick=async()=>{
  const id=++token
  scanning=true
  dlg.showModal()
  $('status').textContent='将料袋二维码放入框内'
  try{
    if(!await camera.acquire(true)||id!==token)return
    // Present the first preview before starting the CPU-intensive QR reader.
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    while(id===token && dlg.open){
      if(video.readyState>=2 && video.videoWidth){
        match(await frame(video,()=>id!==token),id)
        if(id!==token)break
      }
      await new Promise(r=>setTimeout(r,185))
    }
  }catch{
    if(id===token){stop();$('status').textContent=cameraError}
  }
}
window.releaseCamera=()=>{
  if(scanning){stop();dlg.close()}
  else camera.release()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.releaseCamera()})
window.addEventListener('pagehide',window.releaseCamera)
$('type').onclick=()=>{stop();dlg.close();library(true)}
$('album').onclick=()=>{stop();$('status').textContent='请选择一张料袋照片';$('photo').click()}
$('photo').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  e.target.value='';stop();const id=token
  $('status').textContent='正在识别照片…'
  try{
    await photo(f,lines=>match(lines,id),()=>id!==token)
    if(id===token && $('status').textContent==='正在识别照片…')$('status').textContent='未识别到料号，请裁剪二维码附近或手动输入'
  }catch{if(id===token)$('status').textContent='图片未能读取，请换一张'}
}
async function init(){
  $('loading').hidden=false
  try{const saved=await cache();if(saved)await mount(saved)}catch{toast('无法恢复板卡，请重新导入')}
  finally{$('loading').hidden=true}
}
init()
