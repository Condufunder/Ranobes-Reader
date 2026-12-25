// SPDX-License-Identifier: GPL-3.0-or-later
// Paperback 0.8 supplies App and Cheerio. No site scripts are executed.
const origin = 'https://ranobes.net'
const repository = 'https://condufunder.github.io/Ranobes-Reader'
const media = repository+'/RanobesReader/includes/'
const marker = media+'sheet-'
const capacityFor = size => Number(size)>=22?128:Number(size)>=18?192:320
const example = 'reader-preview'
const RanobesReaderInfo = {
  version:VERSION, name:'Ranobes Reader', icon:'icon.png', author:'Condufunder',
  authorWebsite:'https://github.com/Condufunder/Ranobes-Reader',
  description:'English light novels with four Ranobes color themes, adjustable type and local page rendering for Paperback 0.8.',
  contentRating:'MATURE', websiteBaseURL:origin,language:'en',sourceTags:[{text:'English',type:'info'}],intents:53
}
const options = {
  theme:['Page theme','amoled',{green:'Green',dark:'Dark Green',blue:'Dark Blue',amoled:'Dark Amoled',custom:'Custom colors'}],
  face:['Typeface','sans',{sans:'Noto Sans',serif:'Noto Serif'}],
  size:['Text size','18',{'14':'14 · Small','16':'16','18':'18 · Default','20':'20','22':'22','24':'24 · Large'}],
  leading:['Line spacing','1.5',{'1.35':'Compact','1.5':'Regular','1.75':'Relaxed'}],
  delivery:['Page delivery','https',{https:'Standard',inline:'Inline PNG (experimental)'}]
}
const clean = value => String(value || '').replace(/\s+/g,' ').trim()
const hex = value => /^#?[0-9a-f]{6}$/i.test(clean(value)) ? '#'+clean(value).replace(/^#/,'').toLowerCase() : ''
function styleFor(theme,face,size,leading,bg,fg){
  const pair = themes[theme] || themes.amoled
  let paper=pair[1], ink=pair[2]
  if(theme==='custom'){
    paper=hex(bg)||paper; ink=hex(fg)||ink
    if(paper===ink) throw Error('Choose two different custom colors.')
  }
  return {face,size,leading,bg:paper,fg:ink}
}
function localPath(raw,kind) {
  const path=clean(raw).replace(/^(?:https?:)?\/\/(?:www\.)?ranobes\.net\//i,'/').split(/[?#]/)[0]
  if(!path || /^(?:[a-z]+:|\/\/)/i.test(path) || /[\s\\]/.test(path) || path.indexOf('..')!==-1) return ''
  const s=path[0]==='/'?path:'/'+path
  if(kind==='novel') return /^\/novels\/\d+-[^/]+\.html$/i.test(s) ? s : ''
  if(kind==='chapter') return /^\/[^/]+-\d+\/\d+\.html$/i.test(s) ? s : ''
  return /^\/(?:uploads|templates|images)\//.test(s)?s:''
}
function mustPath(id,kind) {
  const path=localPath(id,kind)
  if(!path) throw Error('Invalid Ranobes '+kind+' link. Find the novel again in Search.')
  return path
}
function imageFor(container){
  const figure=container.find('figure.cover, .fit-cover').first()
  const image=figure.find('img').first()
  for(const el of [figure,image]){
    const css=(el.attr('style')||'').match(/url\(\s*['"]?([^\s'")]+)/i)
    for(const value of [el.attr('data-src'),el.attr('data-original'),el.attr('data-lazy-src'),el.attr('src'),css && css[1]]) {
      const path=localPath(value,'image')
      if(path) return origin+path
    }
  }
  return media+'icon.png'
}
function catalog($,page) {
  const results=[], seen=new Set()
  $('article.block.story.shortstory, article.rank-story').each((_,node)=>{
    const card=$(node), anchor=card.find('h2.title a').first()
    const mangaId=localPath(anchor.attr('href'),'novel'), title=clean(anchor.text())
    if(!mangaId||!title||seen.has(mangaId)) return
    seen.add(mangaId)
    results.push(App.createPartialSourceManga({mangaId,title,image:imageFor(card)}))
  })
  const more=results.length>0 && $('.navigation .page_next a, a[rel="next"]').length>0
  return App.createPagedResults({results,metadata:more?{page:page+1}:undefined})
}
function novel($,id){
  const head=$('h1.title').first()
  const title=clean(head.contents().filter((_,node)=>node.type==='text').text()) ||
    clean(head.clone().children().remove().end().text())
  if(!title) throw Error('Ranobes did not return novel details. Open the site in Paperback and retry.')
  const secondary=clean(head.find('.subtitle').first().text())
  const titles=[title]
  if(secondary && secondary!==title && !/^by\s/i.test(secondary)) titles.push(secondary)
  const spec=$('.r-fullstory-spec li')
  const get=pattern=>spec.filter((_,node)=>pattern.test(clean($(node).text()))).first()
  const author=clean(get(/^authors?\s*:/i).text()).replace(/^authors?\s*:\s*/i,'') ||
    clean(head.find('a').first().text())
  const status=clean(get(/^status in coo/i).text()).replace(/^.*?:\s*/,'')||'Unknown'
  const description=$('.r-desription .cont-text, .r-description .cont-text').first()
  description.find('script, style, .grey, button').remove()
  const desc=clean(description.text()) || clean($('meta[name=description]').attr('content')) || title
  const poster=$('.r-fullstory-poster').first()
  const rating=parseFloat($('#mc-fs-rate .rate-stat-num .bold').first().text())
  const info={titles,author,status,desc,image:imageFor(poster.length?poster:$.root())}
  const genres=$('#mc-fs-genre .links a, .r-desription a[href*="/tags/genre/"]').toArray()
    .map(el=>clean($(el).text()).toLowerCase())
  info.hentai=genres.some(g=>g==='adult'||g==='hentai'||g==='smut')
  if(rating>0 && rating<=5) info.rating=rating
  return App.createSourceManga({id,mangaInfo:App.createMangaInfo(info)})
}
function chapterPage($,number){
  let data
  $('script').each((_,el)=>{
    const script=$(el).text()
    const assignment=/window\.__DATA__\s*=\s*\{/.exec(script)
    if(!assignment) return
    const start=assignment.index+assignment[0].length-1
    let depth=0,quoted=false
    for(let i=start;i<script.length;i++){
      const ch=script[i]
      if(ch==='\\'&&quoted){i++;continue}
      if(ch==='"'){quoted=!quoted;continue}
      if(quoted)continue
      if(ch==='{') depth++
      if(ch==='}'&&--depth===0){
        try{data=JSON.parse(script.slice(start,i+1))}catch(_){}
        break
      }
    }
    if(data && Array.isArray(data.chapters)) return false
  })
  let rows=[],count=0,pages=1
  if(data && Array.isArray(data.chapters) && data.chapters.length) {
    if(data.cstart!=null && Number(data.cstart)!==number) throw Error('Ranobes returned another chapter page. Refresh to resume.')
    count=Number(data.count_all || 0)
    pages=Number(data.pages_count || (count && data.limit ? Math.ceil(count/data.limit):1))
    rows=data.chapters.map(row=>({id:localPath(row.link,'chapter'),title:clean(row.title),date:clean(row.date)}))
  } else {
    // Also accept the server-rendered list when the site omits the JSON block.
    $('.chapters__container .cat_block a[href]').each((_,el)=>{
      const a=$(el),id=localPath(a.attr('href'),'chapter')
      if(id) rows.push({id,title:clean(a.attr('title')||a.text()),date:clean(a.find('time').attr('datetime'))})
    })
    pages=number
    $('.navigation a[href], .pagination a[href]').each((_,el)=>{
      const m=($(el).attr('href')||'').match(/\/page\/(\d+)/)
      if(m)pages=Math.max(pages,Number(m[1]))
    })
  }
  if(!rows.length||rows.some(x=>!x.id)||!Number.isSafeInteger(pages)||pages<number||pages>1000||!Number.isSafeInteger(count)||count<0)
    throw Error('The Ranobes chapter list is incomplete. Open the site in Paperback and refresh chapters.')
  return {rows,count,pages}
}
function chapterDate(s) {
  const short=/^(\d\d?)\.(\d\d?)\.(\d{2}|\d{4})(?:[ T](\d\d?):(\d\d)(?::(\d\d))?)?$/.exec(s)
  if(short) return new Date(Date.UTC(+short[3]+(short[3].length===2?2000:0),+short[2]-1,+short[1],+short[4]||0,+short[5]||0,+short[6]||0))
  const normalized=/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d)?$/.test(s)?s.replace(' ','T')+'Z':s
  const timestamp=Date.parse(normalized)
  return Number.isFinite(timestamp) ? new Date(timestamp) : undefined
}
function chapterRows(rows) {
  const seen=new Set()
  const list=rows.filter(row=>{if(seen.has(row.id))return false;seen.add(row.id);return true})
  return list.map((row,i)=>{
    const m=/^(?:chapter|ch\.?)\s*#?\s*(\d+(?:\.\d+)?)\s*[:.\-–—]?\s*(.*)$/i.exec(row.title)
    const order=list.length-i
    const fields={id:row.id,chapNum:m?Number(m[1]):order,name:m?m[2]:row.title,langCode:'en',sortingIndex:order}
    const date=chapterDate(row.date)
    if(date) fields.time=date
    return App.createChapter(fields)
  })
}
function paragraphsFrom($){
  const body=$('#arrticle, #article .chapter-content').first()
  if(!body.length) throw Error('No chapter text found. View Ranobes in Paperback to check access, then reopen the chapter.')
  body.find('script,style,noscript,iframe,button,form,svg,template,.free-support,.free-support-top,.free-support-bottom,.pubadx,[hidden],[aria-hidden="true"]').remove()
  const blocks=[]
  let line=''
  const end=()=>{const text=clean(line);if(text)blocks.push(text);line=''}
  function visit(node){
    if(node.type==='text'){line+=node.data;return}
    if(node.type!=='tag')return
    const name=node.name.toLowerCase()
    const separate=/^(?:p|br|div|hr|h[1-6]|li|blockquote|section|pre|tr)$/.test(name)
    if(separate)end()
    if(name==='hr') blocks.push('•  •  •')
    if(name==='td') line+=' '
    if(name==='img' && node.attribs && node.attribs.alt)line+=' ['+node.attribs.alt+'] '
    for(const child of node.children||[])visit(child)
    if(separate)end()
  }
  body.contents().each((_,node)=>visit(node))
  end()
  if(!blocks.length)throw Error('This page has no readable text. Open the chapter on Ranobes to check it.')
  return blocks
}

class RanobesReader {
  constructor(cheerio){
    this.cheerio=cheerio
    this.stateManager=App.createSourceStateManager()
    this.requestManager=App.createRequestManager({
      requestsPerSecond:2,requestTimeout:30000,
      interceptor:{interceptRequest:async req=>req,interceptResponse:res=>this.replacePage(res)}
    })
    this.queue=Promise.resolve()
    this.active=new Map()
    this.ui=[]
  }
  static preview(theme='amoled',face='sans',size='18',leading='1.5',paragraphs=sampleText){
    return png(typeset(paragraphs,styleFor(theme,face,size,leading)),0)
  }
  static blankSheet(kib,paragraphs){
    return fitPNG(RanobesReader.preview('amoled','sans','18','1.5',paragraphs),kib*1024)
  }
  async read(key,otherwise){
    const value=await this.stateManager.retrieve('rr1_'+key)
    return value==null || value===''?otherwise:value
  }
  write(key,value){return this.stateManager.store('rr1_'+key,value)}
  async loadObject(key) {
    const raw=await this.read(key,'')
    try{return raw?JSON.parse(raw):null}catch(_){return null}
  }
  async option(key){
    const spec=options[key]
    const current=await this.read(key,spec[1])
    return Object.prototype.hasOwnProperty.call(spec[2],current)?current:spec[1]
  }
  async settings(){
    return styleFor(...await Promise.all(['theme','face','size','leading'].map(k=>this.option(k))),
      await this.read('bg',''),await this.read('fg',''))
  }
  getCloudflareBypassRequest(){return App.createRequest({url:origin+'/',method:'GET'})}
  async getCloudflareBypassRequestAsync(){return this.getCloudflareBypassRequest()}
  async document(path){
    if(!/^\/[^/]/.test(path))throw Error('Invalid Ranobes address.')
    const req=App.createRequest({url:origin+path,method:'GET',headers:{'Accept':'text/html','Referer':origin+'/'}})
    const res=await this.requestManager.schedule(req,1)
    const html=res.data || (res.rawData && res.rawData.toString()) || ''
    if(res.status===403||res.status===503||/id\s*=\s*["']vb-captcha-shell["']|<title[^>]*>\s*(?:Just a moment|Access Denied|Checking your browser)/i.test(html))
      throw Error('Ranobes needs a site check. Open Ranobes in Paperback’s website viewer, complete any verification and try again.')
    if(res.status===429)throw Error('Ranobes is rate limiting requests. Wait a few minutes and refresh.')
    if(res.status!==200 || !html)throw Error('Could not load Ranobes (HTTP '+res.status+'). Try again later.')
    return this.cheerio.load(html)
  }
  getMangaShareUrl(id){return id===example?repository+'/':origin+mustPath(id,'novel')}
  async getMangaShareUrlAsync(id){return this.getMangaShareUrl(id)}
  async getMangaDetails(id){
    if(id===example)return App.createSourceManga({id,mangaInfo:App.createMangaInfo({
      image:media+'icon.png',titles:['Reader Preview'],author:'Ranobes Reader',status:'Completed',
      desc:'Open the sample chapter to test page rendering. Change theme, font and spacing in source settings, then reopen the chapter.'
    })})
    return novel(await this.document(mustPath(id,'novel')),id)
  }
  async getSearchTags(){return []}
  async getTags(){return []}
  async supportsTagExclusion(){return false}
  searchRequest(query,metadata){return this.getSearchResults(query,metadata)}
  previewCard(){
    return App.createPartialSourceManga({mangaId:example,title:'Reader Preview',subtitle:'Try your theme',image:media+'icon.png'})
  }
  async getSearchResults(query,metadata){
    const title=clean(query && query.title)
    if(/^reader preview$/i.test(title))return App.createPagedResults({results:[this.previewCard()]})
    const direct=localPath(title,'novel')
    if(direct){
      const info=(await this.getMangaDetails(direct)).mangaInfo
      return App.createPagedResults({results:[App.createPartialSourceManga({mangaId:direct,image:info.image,title:info.titles[0]})]})
    }
    const page=metadata && Number.isSafeInteger(metadata.page)&&metadata.page>0?metadata.page:1
    const route=title?'/f/l.title='+encodeURIComponent(title).replace(/%20/g,'+')+'/':'/novels/'
    const result=catalog(await this.document(route+(page>1?'page/'+page+'/':'')),page)
    if(!title&&!result.results.length)throw Error('Could not read the Ranobes catalog. Check website access in Paperback.')
    return result
  }
  async getHomePageSections(callback){
    const preview=App.createHomeSection({id:'preview',title:'Test your reader',items:[this.previewCard()],containsMoreItems:false,type:'singleRowNormal'})
    callback(preview)
    const result=await this.getSearchResults({title:''})
    callback(App.createHomeSection({id:'novels',title:'Novels',items:result.results,containsMoreItems:!!result.metadata,type:'singleRowNormal'}))
  }
  async getViewMoreItems(id,metadata){
    return id==='novels'?this.getSearchResults({title:''},metadata):App.createPagedResults({results:[]})
  }
  async getChapters(id){
    if(id===example)return [App.createChapter({id:example,name:'The Last Lantern',chapNum:1,langCode:'en',sortingIndex:1})]
    const number=mustPath(id,'novel').match(/^\/novels\/(\d+)-/)[1]
    if(this.active.has(number))return this.active.get(number)
    const pending=this.list(number)
    this.active.set(number,pending)
    try{return await pending}finally{this.active.delete(number)}
  }
  async list(number){
    const fetchPage=async n=>chapterPage(await this.document('/chapters/'+number+'/'+(n>1?'page/'+n+'/':'')),n)
    const first=await fetchPage(1)
    const stamp=first.rows.map(r=>r.id).join('|')
    const record={number,stamp,total:first.count,limit:first.pages,at:Date.now(),last:1,rows:first.rows.slice()}
    const prior=await this.loadObject('index')
    if(first.pages>1 && prior && prior.number===number && prior.stamp===stamp &&
       prior.total===first.count && prior.limit===first.pages && prior.last>1 && Date.now()-prior.at<15*60*1000){
      const boundary=await fetchPage(prior.last)
      const tail=prior.rows.slice(-boundary.rows.length)
      if(tail.length===boundary.rows.length&&tail.every((row,i)=>row.id===boundary.rows[i].id)){
        record.rows=first.rows.concat(prior.rows.slice(first.rows.length))
        record.last=prior.last
      }
    }
    const save=async()=>{try{await this.write('index',JSON.stringify(record))}catch(_){/* Cache is optional. */}}
    for(let n=record.last+1;n<=first.pages;n++){
      let next
      try{next=await fetchPage(n)}catch(error){if(record.last>1)await save();throw error}
      if((next.count && first.count && next.count!==first.count)||next.pages!==first.pages||
        (record.rows.length && next.rows[0].id===record.rows[record.rows.length-1].id && next.rows.length===1))
        throw Error('The chapter list changed. Refresh chapters to load it again.')
      record.rows.push(...next.rows)
      record.last=n
      if(n%5===0 && n<first.pages) await save()
    }
    const result=chapterRows(record.rows)
    if(record.total>0 && result.length<record.total){
      await this.write('index','')
      throw Error('Only '+result.length+' of '+record.total+' chapters loaded. Refresh chapters to retry.')
    }
    if(first.pages>1)await save()
    return result
  }
  // Random per-open page URLs keep old themes out of the image cache. Only
  // the opaque token and page index leave the device, never the novel text.
  async keepBook(book){
    const token=Math.random().toString(36).slice(2,12)+Math.random().toString(36).slice(2,12)
    const slot=Number(await this.read('next',0))%8
    await this.write('slot'+slot,JSON.stringify({token,book}))
    await this.write('next',(slot+1)%8)
    return slot+'-'+token
  }
  async replacePage(response) {
    const url=response.request.url
    if(!url.startsWith(marker))return response
    const parts=/^(128|192|320)\.png\?rn=([0-7])-([0-9a-z]+)-(\d+)$/.exec(url.slice(marker.length))
    if(!parts)return response
    const record=await this.loadObject('slot'+parts[2])
    if(!record || record.token!==parts[3] || !record.book.pages[+parts[4]])
      throw Error('The local page has expired. Close and reopen the chapter.')
    // App.createRawData can return null on iOS 0.8. App.createByteArray is a
    // writable view of the existing native buffer. Keep its length and identity.
    if(response.status!==200 || !response.rawData) throw Error('Missing page template. Reopen the chapter when online.')
    const target=App.createByteArray(response.rawData)
    if(!target || target.length!==Number(parts[1])*1024 || target[0]!==137 || target[1]!==80)
      throw Error('Page template was changed or truncated. Reopen the chapter and retry.')
    const bytes=png(record.book,Number(parts[4]),target.length)
    if(typeof target.set==='function') target.set(bytes)
    else for(let n=0;n<bytes.length;n++) target[n]=bytes[n]
    return response
  }
  async getChapterDetails(mangaId,chapterId){
    let paragraphs
    if(mangaId===example&&chapterId===example) paragraphs=sampleText
    else {
      const path=mustPath(chapterId,'chapter')
      const novelNumber=mustPath(mangaId,'novel').match(/^\/novels\/(\d+)-/)[1]
      if(path.indexOf('-'+novelNumber+'/')===-1)throw Error('Refresh the novel to get its current chapter links.')
      paragraphs=paragraphsFrom(await this.document(path))
    }
    const book=typeset(paragraphs,await this.settings())
    let pages
    if(await this.option('delivery')==='inline'){
      pages=book.pages.map((_,i)=>'data:image/png;base64,'+encodeBytes(png(book,i)))
    }else{
      const pending=this.queue.then(()=>this.keepBook(book))
      this.queue=pending.then(()=>{},()=>{})
      const key=await pending
      const template=marker+capacityFor(book.style.size)+'.png?rn='
      pages=book.pages.map((_,i)=>template+key+'-'+i)
    }
    return App.createChapterDetails({mangaId,id:chapterId,pages})
  }
  async getSourceMenu(){
    // Keep the native bindings and closures reachable while the form is open.
    const live=[]
    this.ui=live
    function retain(item){live.push(item);return item}
    const bind=(get,set)=>retain(App.createDUIBinding({get,set}))
    const select=key=>{
      const [label,,labels]=options[key]
      return retain(App.createDUISelect({id:'rr_'+key,label,options:Object.keys(labels),
        allowsMultiselect:false,labelResolver:async value=>labels[value],
        value:bind(async()=>[await this.option(key)],async values=>{
          if(values&&Object.prototype.hasOwnProperty.call(labels,values[0])) await this.write(key,values[0])
        })}))
    }
    const color=(key,label,fallback)=>retain(App.createDUIInputField({id:'rr_'+key,label,
      value:bind(()=>this.read(key,fallback),async text=>{
        if(!hex(text))throw Error('Enter six hexadecimal digits, like #19191A.')
        await this.write(key,hex(text))
      })}))
    const clear=retain(App.createDUIButton({id:'rr_clear',label:'Clear local page and list cache',onTap:async()=>{
      await this.write('index','')
      for(let i=0;i<8;i++)await this.write('slot'+i,'')
    }}))
    const rows=[select('theme'),select('face'),select('size'),select('leading'),
      color('bg','Custom background','#19191a'),color('fg','Custom text','#cccccc'),select('delivery'),clear]
    return retain(App.createDUISection({id:'rr_main',isHidden:false,header:'Ranobes Reader',
      footer:'Reopen the chapter to apply changes. Custom colors use #RRGGBB. If the standard test page fails, try Inline PNG. Clearing this cache also expires open pages.',
      rows:async()=>rows}))
  }
}
