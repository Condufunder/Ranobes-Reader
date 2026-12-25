// SPDX-License-Identifier: GPL-3.0-or-later
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const {createCanvas, GlobalFonts} = require('@napi-rs/canvas')
const {version} = require('./package.json')
const root = path.resolve(__dirname, 'RanobesReader')
const out = path.join(root, 'includes')
fs.mkdirSync(out, {recursive:true})
const read = name => fs.readFileSync(name, 'utf8')
const fontDir = process.env.NOTO_DIR || '/usr/share/fonts/truetype/noto'

// Store advances in eighths of a pixel. Each glyph only stores the nonempty
// rectangle of its antialiased mask. No system font or Canvas needed in iOS.
function atlas(face) {
  const family = 'Page' + face
  const file = path.join(fontDir, 'Noto' + face + '-Regular.ttf')
  if (!GlobalFonts.registerFromPath(file, family)) throw Error('Missing font ' + file)
  const ctx = createCanvas(128, 112).getContext('2d')
  ctx.font = '48px "' + family + '"'
  ctx.fillStyle = '#fff'
  const ranges = [[32,126],[161,383],[0x386,0x3ce],[0x400,0x45f],
    [0x1ea0,0x1ef9],[0x2010,0x2027],[0x2030,0x2033],[0x2150,0x215e]]
  const codes = new Set()
  for (const [start,end] of ranges) for(let i=start;i<=end;i++) codes.add(i)
  for(const ch of '€₩₽₱₹™℃℉№∞≈≠≤≥±−√∑∫∂≡×÷‰′″↑↕↓←→↔⇒↵♪♫♡♥♠♣♦★☆○●◎□■◇◆△▽▲▼✓✕✦✧。、「」『』【】《》！？，：；〜…�')
    codes.add(ch.codePointAt(0))
  const pieces = []
  for (const code of codes) {
    const ch = String.fromCodePoint(code)
    ctx.clearRect(0,0,128,112)
    ctx.fillText(ch, 22, 78)
    const pixels = ctx.getImageData(0,0,128,112).data
    let x0=128,x1=0,y0=112,y1=0
    for(let i=3;i<pixels.length;i+=4) {
      if(!pixels[i]) continue
      const x=(i>>>2)%128, y=i>>>9
      x0=Math.min(x,x0); x1=Math.max(x+1,x1)
      y0=Math.min(y,y0); y1=Math.max(y+1,y1)
    }
    if(!x1) { x0=x1=22; y0=y1=78 }
    const advance = Math.round(ctx.measureText(ch).width*8)
    const block=Buffer.alloc(8+(x1-x0)*(y1-y0))
    block.writeUInt16BE(code,0);block.writeUInt16BE(advance,2)
    block[4]=x0-22+128;block[5]=y0-78+128
    block[6]=x1-x0;block[7]=y1-y0
    let n=8
    for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++)
      block[n++]=Math.round(pixels[(y*128+x)*4+3]/17)
    pieces.push(block)
  }
  return zlib.deflateSync(Buffer.concat(pieces),{level:9}).toString('base64')
}

// Bundle local CommonJS imports statically, preserving pako's license headers.
function compression() {
  const modules=[], ids=new Map()
  function add(file) {
    if (ids.has(file)) return ids.get(file)
    const id = modules.length
    ids.set(file,id); modules.push('')
    const body=read(file).replace(/require\(['"](\.[^'"]+)['"]\)/g, (_,sub) =>
      'getModule('+add(require.resolve(path.resolve(path.dirname(file),sub)))+')')
    modules[id]='function(module,exports,getModule){\n'+body+'\n}'
    return id
  }
  add(require.resolve('pako'))
  return 'const zip=(function(){const modules=['+modules.join(',\n')+'], cache=[];\n'+
    'function getModule(i){if(!cache[i]){const m=cache[i]={exports:{}};modules[i](m,m.exports,getModule)}return cache[i].exports}\nreturn getModule(0)})()\n'
}
const fontData = {sans:atlas('Sans'),serif:atlas('Serif')}
const license = read(path.resolve(path.dirname(require.resolve('pako')),'LICENSE'))
const notice=read('NOTICES.txt')
const source = '// Ranobes Reader '+version+' | GPL-3.0-or-later | See LICENSE, NOTICES.txt and README.md\n'+
  '/*\n'+license+'\n'+notice+'\n*/\n"use strict";\nvar _Sources = (() => {\n'+
  'const FONT_DATA='+JSON.stringify(fontData)+'\nconst VERSION='+JSON.stringify(version)+'\n'+
  compression()+read('renderer.js')+'\n'+read('reader.js')+
  '\nreturn {RanobesReader,RanobesReaderInfo}\n})();\nthis.Sources = _Sources;\n'+
  'if(typeof exports==="object" && typeof module!=="undefined"){ module.exports.Sources = this.Sources; }\n'
fs.writeFileSync(path.join(root,'source.js'),source)
const {RanobesReaderInfo:info,RanobesReader:Reader}=require('./RanobesReader/source.js').Sources
const manifest={buildTime:process.env.BUILD_TIME || new Date().toISOString(), sources:[{
  id:'RanobesReader', name:info.name, author:info.author, desc:info.description,
  website:info.authorWebsite,contentRating:info.contentRating,version:info.version,icon:info.icon,
  tags:info.sourceTags, websiteBaseURL:info.websiteBaseURL, intents:info.intents
}], builtWith:{toolchain:'0.8.7',types:'0.8.7'}}
fs.writeFileSync('versioning.json',JSON.stringify(manifest,null,2)+'\n')
// The install and source icons are drawn from the same paths at build time.
const canvas=createCanvas(256,256), pen=canvas.getContext('2d')
pen.fillStyle='#19191a';pen.fillRect(0,0,256,256)
pen.translate(128,128)
for (const sign of [-1,1]){
  pen.save(); pen.scale(sign,1)
  pen.fillStyle=sign<0?'#e8dcfd':'#c480f2'
  pen.beginPath();pen.moveTo(6,66);pen.quadraticCurveTo(47,39,94,48)
  pen.lineTo(94,-55);pen.quadraticCurveTo(47,-64,6,-32);pen.closePath();pen.fill()
  pen.strokeStyle='#9864d0';pen.lineWidth=6;pen.lineCap='round'
  pen.beginPath();pen.moveTo(7,82);pen.quadraticCurveTo(50,54,97,65);pen.stroke()
  pen.restore()
}
pen.fillStyle='#19191a'
pen.beginPath();pen.moveTo(41,-33);pen.lineTo(62,-39);pen.lineTo(62,6);pen.lineTo(51,-2);pen.lineTo(41,12);pen.fill()
pen.fillStyle='#e8dcfd'
pen.beginPath();pen.moveTo(0,-113);pen.quadraticCurveTo(4,-82,29,-80);pen.quadraticCurveTo(4,-75,0,-48)
pen.quadraticCurveTo(-4,-75,-29,-80);pen.quadraticCurveTo(-4,-82,0,-113);pen.fill()
fs.writeFileSync(path.join(out,'icon.png'),canvas.toBuffer('image/png'))
const fallback=[
  'Paperback did not render this page.',
  'In Ranobes Reader settings, change Page delivery to Inline PNG and reopen the chapter.',
  'For a downloaded chapter, try a chapter you have not downloaded.'
]
fs.writeFileSync(path.join(out,'page.png'),Reader.preview('amoled','sans','18','1.5',fallback))
for(const size of [128,192,320])
  fs.writeFileSync(path.join(out,'sheet-'+size+'.png'),Reader.blankSheet(size,fallback))
console.log('Built Ranobes Reader '+version+' ('+Buffer.byteLength(source)+' bytes)')
