import {buildLauncher} from './launcher.mjs'
import {build} from 'esbuild'
import {existsSync,mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
const out='build/assets/'
mkdirSync(out,{recursive:true})
copyFileSync('web/app.css',out+'app.css')
let launcher
let html=readFileSync('web/index.html','utf8')
// Brand files are local inputs. Include only the path data, never arbitrary SVG markup.
for(const id of ['icon','trademark']){
  const file='.local/brand/'+(id==='icon'?'lipex_icon_only.svg':'trademark_black.svg')
  if(!existsSync(file))continue
  const src=readFileSync(file,'utf8')
  const box=src.match(/viewBox="([-0-9. ]+)"/)?.[1]
  const d=src.match(/ d="([MmLlHhVvZzCcQqSsTtAaEe0-9+., -]+)"/)?.[1]
  if(!box||!d)throw Error('Unexpected SVG in '+file)
  if(id==='icon')launcher={box,d}
  else html=html.replace('<span id="wordmark">Lipex</span>',
    '<svg id="wordmark" viewBox="'+box+'" fill="currentColor" aria-hidden="true"><path d="'+d+'"/></svg>')
}
writeFileSync(out+'index.html',html)

buildLauncher(launcher)
copyFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm',out+'zxing_reader.wasm')
writeFileSync(out+'notices.txt',['LICENSE','THIRD_PARTY.md','node_modules/three/LICENSE','node_modules/zxing-wasm/LICENSE','Apache-2.0.txt'].map(p=>readFileSync(p,'utf8')).join('\n\n'))
await build({entryPoints:['web/main.js'],bundle:true,platform:'browser',target:'chrome100',outfile:out+'app.js',minify:true,legalComments:'eof'})
