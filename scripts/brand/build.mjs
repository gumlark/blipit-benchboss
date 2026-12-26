// BlipIt family wordmark outlines and moustache from Legends, GPL-3.0-only.
// The hockey helmet, visor, tape, layout and typography are Ice adaptations.
import {readFileSync,writeFileSync,mkdirSync} from "node:fs"
import {fileURLToPath} from "node:url"
const output=fileURLToPath(new URL("../../public/",import.meta.url))
const content=name=>readFileSync(new URL(name+".svg",import.meta.url),"utf8").trim().replace(/^<svg[^>]*>|<\/svg>$/g,'')
const write=(name,data)=>writeFileSync(output+name,data.trim()+"\n")
mkdirSync(output+'images',{recursive:true})
const helmet=content("helmet")
const mono=helmet.replaceAll(/(#5cdff9|#249be1|#FCEBC8|#f6a62a)/g,'#fff').replaceAll(/(#2184cb|#0a2846|#b7f4ff)/g,'#163249')
const name='BlipIt Hockey Dynasty'
const svg=(box,body)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+box+'"><title>'+name+'</title>'+body+'</svg>'
const mark=svg('-94 -151 244 244',helmet)
const label=content('wordmark').replaceAll('#E8512B','#F6A62A')+`
<g font-family="Georgia,DejaVu Serif,serif" font-size="81" font-weight="900" fill="#5cdff9" stroke="#5cdff9" stroke-linejoin="round" stroke-width="5" paint-order="stroke">
<text x="11" y="96" textLength="372" lengthAdjust="spacingAndGlyphs">Hockey</text>
<text x="528" y="96" textLength="343" lengthAdjust="spacingAndGlyphs">Dynasty</text>
</g>`
write('favicon.svg',mark)
write('images/logo-mark.svg',mark)
write('images/logo-mark-white.svg',svg('-94 -151 244 244',mono))
write('images/wordmark.svg',svg('0 -230 880 355',label))
write('logo.svg',svg('0 -235 1280 363','<g transform="translate(134 -5) scale(1.45)">'+helmet+'</g><g transform="translate(399 0)">'+label+'</g>'))
write('images/icon.svg',svg('0 0 512 512','<path fill="#082344" d="M0 0H512V512H0Z"/><g transform="translate(213.9 301) scale(1.5)">'+helmet+'</g>'))
if(process.argv.includes('--png')){
 const {chromium}=await import('@playwright/test')
 const browser=await chromium.launch()
 try{
 for(const [size,file,square] of [[192,'icon-192'],[512,'icon-512'],[512,'icon-maskable-512',true],[180,'apple-touch-icon',true],[32,'favicon-32',true]]){
  const page=await browser.newPage({viewport:{width:size,height:size}})
  const fileData=readFileSync(output+'images/icon.svg').toString('base64')
  await page.setContent('<style>body{margin:0}img{width:100%;display:block;border-radius:'+(square?0:22)+'%}</style><img src="data:image/svg+xml;base64,'+fileData+'">')
  await page.locator('img').evaluate(i=>i.decode())
  await page.screenshot({path:output+'images/'+file+'.png',omitBackground:true})
  await page.close()
 }
 } finally {await browser.close()}
}
