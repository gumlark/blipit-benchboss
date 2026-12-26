import {readdirSync,writeFileSync} from 'node:fs'
const files=readdirSync('public/people',{recursive:true}).filter(f=>/\.(bin|glb|webp)$/.test(f)).map(f=>'/people/'+f.replaceAll('\\','/'))
writeFileSync('public/arena-files.json',JSON.stringify(files.sort()))
