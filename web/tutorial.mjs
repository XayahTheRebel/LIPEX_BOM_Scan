export function tutorial(){
  const $=id=>document.getElementById(id)
  const pages=$('pages'),slides=Array.from(pages.children)
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  let index=0,timer,paused=false
  const dots=slides.map((slide,i)=>{
    const dot=document.createElement('button')
    dot.setAttribute('aria-label',slide.querySelector('h1').textContent)
    dot.onclick=()=>jump(i)
    $('dots').append(dot)
    return dot
  })
  function current(i){
    index=Math.max(0,Math.min(i,slides.length-1))
    dots.forEach((d,k)=>{
      d.setAttribute('aria-current',String(k===index))
      slides[k].setAttribute('aria-hidden',String(k!==index))
    })
  }
  function schedule(){
    clearTimeout(timer)
    if(!paused&&!motion.matches&&!document.hidden&&!$('start').hidden){
      timer=setTimeout(()=>jump(index+1,true),8000)
    }
  }
  function pause(){paused=true;clearTimeout(timer)}
  function jump(i,automatic=false){
    if(!automatic)pause()
    current((i+slides.length)%slides.length)
    pages.scrollTo({left:pages.clientWidth*index,behavior:motion.matches||i===slides.length?'instant':'smooth'})
    schedule()
  }
  $('prev').onclick=()=>jump(index-1)
  $('next').onclick=()=>jump(index+1)
  $('guide').addEventListener('pointerdown',pause)
  $('guide').addEventListener('focusin',pause)
  pages.addEventListener('scroll',()=>{
    if(pages.clientWidth)current(Math.round(pages.scrollLeft/pages.clientWidth))
  })
  new ResizeObserver(()=>{if(pages.clientWidth)pages.scrollLeft=pages.clientWidth*index}).observe(pages)
  motion.addEventListener('change',schedule)
  document.addEventListener('visibilitychange',schedule)
  current(0);schedule()
  return {
    show(){
      $('start').hidden=false
      $('work').hidden=true
      $('resume').hidden=false
      $('name').hidden=$('help').hidden=$('import').hidden=true
      $('start').scrollTop=0
      current(0);pages.scrollLeft=0;paused=false;schedule()
    },
    hide(){
      $('start').hidden=true
      $('work').hidden=false
      $('resume').hidden=true
      $('name').hidden=$('help').hidden=$('import').hidden=false
      clearTimeout(timer)
    }
  }
}
