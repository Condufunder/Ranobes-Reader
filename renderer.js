// SPDX-License-Identifier: GPL-3.0-or-later
// These are the computed chapter surface and paragraph colors on Ranobes.
const themes = {
  green:  ['Green',       '#ffffff', '#1a1a1a'],
  dark:   ['Dark Green',  '#474747', '#cccccc'],
  blue:   ['Dark Blue',   '#2d3649', '#bec3ce'],
  amoled: ['Dark Amoled', '#19191a', '#cccccc']
}
const sampleText = [
  'The Last Lantern',
  'The lighthouse had been dark for thirty years. On the first night of winter, it sent a single line of light across the ice.',
  'Mira set down her tea. A second flash followed, then two more, close together.',
  '“It’s spelling something,” she said.',
  'Her brother unfolded a chart on the kitchen table. He watched the light in the reflection of the window, tapping each beat with a pencil.',
  'When the signal stopped, he turned the chart around. There, in the margin, was tomorrow’s date.',
  'Outside, a path of little gold lights had appeared on the frozen sea.',
  'They led away from the shore.'
]
const b64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function encodeBytes(bytes) {
  let chunks=[], part=''
  for(let i=0;i<bytes.length;i+=3) {
    const bits=(bytes[i]<<16)|(bytes[i+1]<<8)|(bytes[i+2]|0)
    part+=b64[bits>>>18]+b64[(bits>>>12)&63]+(i+1<bytes.length?b64[(bits>>>6)&63]:'=')+
      (i+2<bytes.length?b64[bits&63]:'=')
    if(part.length>=8192) {chunks.push(part);part=''}
  }
  return chunks.join('')+part
}
function decodeBytes(text) {
  const bytes=new Uint8Array(Math.floor(text.length*3/4))
  let n=0,acc=0,bits=0
  for(let i=0;i<text.length;i++){
    const value=b64.indexOf(text.charAt(i))
    if(value<0) break
    acc=(acc<<6)|value;bits+=6
    if(bits>=8){bits-=8;bytes[n++]=acc>>>bits}
  }
  return bytes.subarray(0,n)
}
const loadedFonts = Object.create(null)
function fontFace(key) {
  if(loadedFonts[key]) return loadedFonts[key]
  const bytes=zip.inflate(decodeBytes(FONT_DATA[key]))
  const glyphs=Object.create(null)
  let i=0
  while(i<bytes.length){
    const ch=String.fromCharCode((bytes[i]<<8)|bytes[i+1])
    const adv=((bytes[i+2]<<8)|bytes[i+3])/8
    const x=bytes[i+4]-128,y=bytes[i+5]-128,w=bytes[i+6],h=bytes[i+7]
    i+=8
    glyphs[ch]={adv,x,y,w,h,mask:bytes.subarray(i,i+w*h)}
    i+=w*h
  }
  loadedFonts[key]=glyphs
  return glyphs
}
function typeset(paragraphs,style) {
  // Use a fixed 48px em, scaling the virtual page to keep the glyphs sharp.
  const width=2*Math.round(48*390/(2*Number(style.size)))
  const height=Math.round(width*1.86)
  const margin=Math.round(width*0.056)
  const maxWidth=width-2*margin
  const step=Math.round(48*Number(style.leading))
  const font=fontFace(style.face)
  const space=font[' '].adv
  const pages=[]
  let page=[], y=margin+45
  const finish=()=>{if(page.length) pages.push(page);page=[];y=margin+45}
  for(const raw of paragraphs) {
    const paragraph=raw.replace(/[\u00ad\u200b-\u200f\ufeff]/g,'')
      .replace(/[　\s]+/g,' ').replace(/[！-～]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xfee0)).trim()
    if(!paragraph) continue
    let line='',lineWidth=0
    const lines=[]
    const flush=()=>{if(line) lines.push(line);line='';lineWidth=0}
    for(const word of paragraph.split(' ')) {
      let wordWidth=0
      for(const ch of word) wordWidth+=(font[ch]||font['�']).adv
      if(line && lineWidth+space+wordWidth>maxWidth) flush()
      if(wordWidth>maxWidth) {
        for(const ch of word){
          const adv=(font[ch]||font['�']).adv
          if(lineWidth+adv>maxWidth) flush()
          line+=ch;lineWidth+=adv
        }
      }else{
        if(line){line+=' ';lineWidth+=space}
        line+=word;lineWidth+=wordWidth
      }
    }
    flush()
    if(page.length) y+=Math.round(step*0.44)
    for(let j=0;j<lines.length;j++){
      const available=1+Math.floor((height-margin-17-y)/step)
      const left=lines.length-j
      if(available<=0 || (available===1 && left>1 && (j===0 || left===2))) finish()
      page.push([y,lines[j]])
      y+=step
    }
  }
  finish()
  if(!pages.length) throw Error('No readable paragraphs in this chapter.')
  return {style,width,height,margin,pages}
}
const crcTable = new Uint32Array(256)
for(let i=0;i<256;i++){
  let c=i
  for(let k=0;k<8;k++) c=c&1 ? (c>>>1)^0xedb88320 : c>>>1
  crcTable[i]=c
}
function chunk(tag,data){
  const result=new Uint8Array(data.length+12)
  const view=new DataView(result.buffer)
  view.setUint32(0,data.length)
  for(let i=0;i<4;i++) result[i+4]=tag.charCodeAt(i)
  result.set(data,8)
  let crc=0xffffffff
  for(let i=4;i<8+data.length;i++) crc=crcTable[(crc^result[i])&255]^(crc>>>8)
  view.setUint32(8+data.length,(crc^0xffffffff)>>>0)
  return result
}
// Paperback 0.8 lets us edit a response in place, but not grow its native
// data. A private PNG ancillary chunk gives the final image an exact length.
// Keeping IEND last also makes the file valid for strict offline decoders.
function fitPNG(bytes,capacity) {
  if(!capacity || capacity===bytes.length) return bytes
  const space=capacity-bytes.length
  if(space<12) throw Error('This page is too dense. Increase Text size and reopen the chapter.')
  const end=bytes.length-12
  const result=new Uint8Array(capacity)
  result.set(bytes.subarray(0,end))
  result.set(chunk('rpAd',new Uint8Array(space-12)),end)
  result.set(bytes.subarray(end),capacity-12)
  return result
}
function png(book,index,capacity) {
  const {width,height,margin,pages,style}=book
  const font=fontFace(style.face)
  const stride=1+width/2
  const raster=new Uint8Array(stride*height)
  // One byte of PNG filter followed by two 4-bit palette indices per byte.
  for(const [baseline,text] of pages[index]){
    let pen=margin
    for(const ch of text){
      const glyph=font[ch] || font['�']
      const x=Math.round(pen)+glyph.x,y=baseline+glyph.y
      let g=0
      for(let j=0;j<glyph.h;j++) {
        const offset=(j+y)*stride+1
        for(let i=0;i<glyph.w;i++){
          const coverage=glyph.mask[g++]
          if(!coverage) continue
          const slot=offset+((x+i)>>>1)
          const shift=((x+i)&1)?0:4
          if(((raster[slot]>>>shift)&15)<coverage)
            raster[slot]=(raster[slot]&~(15<<shift))|(coverage<<shift)
        }
      }
      pen+=glyph.adv
    }
  }
  const palette=new Uint8Array(16*3)
  for(let k=0;k<3;k++) {
    const start=1+k*2
    const a=parseInt(style.bg.slice(start,start+2),16)
    const b=parseInt(style.fg.slice(start,start+2),16)
    for(let n=0;n<16;n++) palette[n*3+k]=Math.round(a+(b-a)*n/15)
  }
  const header=new Uint8Array(13)
  const view=new DataView(header.buffer)
  view.setUint32(0,width);view.setUint32(4,height)
  header[8]=4;header[9]=3
  let payload=zip.deflate(raster,{level:1})
  if(capacity && payload.length+160>capacity) payload=zip.deflate(raster,{level:8})
  const chunks=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('PLTE',palette),
    chunk('IDAT',payload),chunk('IEND',new Uint8Array(0))]
  const result=new Uint8Array(chunks.reduce((size,a)=>size+a.length,0))
  let offset=0
  for(const c of chunks){ result.set(c,offset);offset+=c.length }
  return fitPNG(result,capacity)
}
