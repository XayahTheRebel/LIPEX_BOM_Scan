import {Resvg} from '@resvg/resvg-js'
import {copyFileSync,mkdirSync,writeFileSync} from 'node:fs'

export function buildLauncher(mark){
  // Android masks a 72-unit window inside a 108-unit foreground.
  const {box,d}=mark??{box:'0 0 40 40',d:'M3 3H9V31H37V37H3Z M17 3H23V17H37V23H17Z'}
  const [x,y,w,h]=box.trim().split(/ +/).map(Number)
  const scale=42/Math.max(w,h),tx=54-(x+w/2)*scale,ty=54-(y+h/2)*scale
  const corners='M41 30H37.5Q30 30 30 37.5V41 M67 30H70.5Q78 30 78 37.5V41 M78 67V70.5Q78 78 70.5 78H67 M41 78H37.5Q30 78 30 70.5V67'
  const paper=`<linearGradient id="paper" x2="0.32" y2="1">
    <stop stop-color="#FFFFFF"/><stop offset=".48" stop-color="#F8FAFD"/><stop offset="1" stop-color="#E3EAF6"/>
  </linearGradient>`
  const symbols=`<g id="art">
    <path d="${corners}" fill="none" stroke="currentColor" stroke-width="2.45" stroke-linecap="round" stroke-linejoin="round"/>
    <path transform="translate(${tx} ${ty}) scale(${scale})" d="${d}"/>
  </g>`
  const inks=`<linearGradient id="ink" x2=".04" y2="1">
    <stop stop-color="#83B5FF"/><stop offset=".43" stop-color="#5B8DEF"/><stop offset="1" stop-color="#386BD8"/>
  </linearGradient>
  <filter id="soft" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="1.5"/></filter>
  <filter id="contact" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation=".48"/></filter>`
  const art=`<g filter="url(#soft)" opacity=".27" transform="translate(.4 2.05)"><use xlink:href="#art" color="#263D66" fill="#244991"/></g>
    <g filter="url(#contact)" opacity=".22" transform="translate(.18 1.05)"><use xlink:href="#art" color="#243660" fill="#183C86"/></g>
    <use xlink:href="#art" y="-.35" color="#ffffff" fill="#ffffff"/>
    <use xlink:href="#art" y=".53" color="#172137" fill="#2B56B0"/>
    <use xlink:href="#art" color="#303C54" fill="url(#ink)"/>`
  const svg=(size,view,content)=>`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
    width="${size}" height="${size}" viewBox="${view}"><defs>${paper}${symbols}${inks}</defs>${content}</svg>`
  const png=(path,src)=>writeFileSync(path,new Resvg(src).render().asPng())
  const res='build/launcher-res/drawable-xxxhdpi/'
  mkdirSync(res,{recursive:true})
  mkdirSync('build/launcher-res/drawable',{recursive:true})
  copyFileSync('res/drawable/icon.xml','build/launcher-res/drawable/icon.xml')
  png(res+'scanner_foreground.png',svg(432,'0 0 108 108',art))
  png(res+'scanner_background.png',svg(432,'0 0 108 108','<rect width="108" height="108" fill="url(#paper)"/>'))
  mkdirSync('dist',{recursive:true})
  const preview=svg(512,'18 18 72 72','<rect x="18" y="18" width="72" height="72" rx="16" fill="url(#paper)"/>'+art)
  writeFileSync('dist/LIPEX_BOM_Scan.svg',preview)
  png('dist/LIPEX_BOM_Scan.png',preview)
}
