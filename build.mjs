import {build} from 'esbuild'
import {mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
const out='build/assets/'
mkdirSync(out,{recursive:true})
for(const f of ['index.html','app.css'])copyFileSync('web/'+f,out+f)
copyFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm',out+'zxing_reader.wasm')
writeFileSync(out+'notices.txt',['LICENSE','THIRD_PARTY.md','node_modules/three/LICENSE','node_modules/zxing-wasm/LICENSE','Apache-2.0.txt'].map(p=>readFileSync(p,'utf8')).join('\n\n'))
await build({entryPoints:['web/main.js'],bundle:true,platform:'browser',target:'chrome100',outfile:out+'app.js',minify:true,legalComments:'eof'})
