// SPDX-License-Identifier: GPL-3.0-or-later
// Run against the built bundle in a JS environment without Canvas, DOM, atob or fetch.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const {PNG}=require('pngjs')
const cheerio=require(process.env.TEST_CHEERIO || 'cheerio')
const source=fs.readFileSync('RanobesReader/source.js','utf8')
const url='https://ranobes.net'
const id='/novels/101-the-lantern.html',head='/the-lantern-101/'
const catalog='<article class="block story shortstory"><h2 class="title"><a href="'+url+id+'">The Lantern</a></h2><figure class="cover"><img class="cover__img" src="/uploads/posts/thumb.jpg"></figure></article><div class="navigation"><div class="page_next"><a href="/page/2/">2</a></div></div>'
const info='<h1 class="title">The Lantern<span class="subtitle">by Al</span></h1><div class="r-fullstory-poster"><figure class="cover" style="background-image:url(/uploads/posts/book.png)"></figure></div><div class="r-desription"><div class="cont-text">Lines &amp; stars</div></div><ul class="r-fullstory-spec"><li>Authors: Al</li><li>Status in COO: Ongoing</li></ul>'
const article='<div id="arrticle"><p>Ice <b>and</b> rain &amp; stars.</p><div class="pubadx">Advert</div><script>throw Error("never execute")</script>Night<br>Day</div><p>Comments</p>'
const row=n=>({link:url+head+Math.round(n*10+10)+'.html',title:'Chapter '+n+': A "word" } in a title',date:'2026-01-07 12:00:00'})
const index=(page,nums,count=5,total=3)=>'<script>window.__DATA__ = '+JSON.stringify({chapters:nums.map(row),pages_count:total,count_all:count,cstart:page})+'; window.other = {};</script>'
function mock(fixtures={},state=new Map()){
  const calls=[]
  const App={
    createSourceStateManager:()=>({retrieve:async k=>state.get(k),store:async(k,v)=>state.set(k,v)}),
    createRequestManager:config=>({...config,schedule:async req=>{
      assert.equal(req.method,'GET')
      assert.ok(req.url.startsWith(url+'/'))
      const route=req.url.slice(url.length)
      calls.push(route)
      const html=fixtures[route]
      assert.ok(html,'Unrecognized request '+route)
      return typeof html==='string'?{data:html,status:200}:html
    }}),
    // iOS 0.8 supplies a writable view, but its raw-data constructor can fail.
    createRawData:()=>null,
    createByteArray:raw=>new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength)
  }
  for(const k of ['SourceManga','MangaInfo','PagedResults','Request','PartialSourceManga','Chapter','ChapterDetails','TagSection','Tag',
    'HomeSection','DUIBinding','DUISelect','DUIInputField','DUIButton','DUISection'])App['create'+k]=v=>v
  const context={App}
  vm.runInNewContext(source,context,{timeout:2500,contextCodeGeneration:{strings:false,wasm:false}})
  const Reader=context.Sources.RanobesReader
  return {reader:new Reader(cheerio),state,calls,Reader,info:context.Sources.RanobesReaderInfo}
}
async function render(reader,path) {
  const name=path.match(/\/(sheet-\d+\.png)\?rn=/)
  const rawData=name?fs.readFileSync('RanobesReader/includes/'+name[1]):Buffer.from('test')
  const originalSize=rawData.length
  const response=Object.freeze({request:{url:path},status:200,rawData})
  const result=await reader.requestManager.interceptor.interceptResponse(response)
  assert.equal(result,response)
  assert.equal(result.rawData,rawData)
  assert.equal(rawData.length,originalSize)
  return rawData
}
const getUI=async r=>Object.fromEntries((await (await r.getSourceMenu()).rows()).map(v=>[v.id.slice(3),v]))
const saved=(state,slot=0)=>JSON.parse(state.get('rr1_slot'+slot)).book
const pixels=data=>PNG.sync.read(Buffer.from(data),{checkCRC:true})
const colors={green:['ffffff','1a1a1a'],dark:['474747','cccccc'],blue:['2d3649','bec3ce'],amoled:['19191a','cccccc']}
test('0.8 manifest, install link and bundle exports match',()=>{
  const {reader,info}=mock()
  const entry=require('./versioning.json').sources[0]
  assert.equal(info.version,entry.version)
  assert.equal(info.name,entry.name)
  assert.equal(entry.intents,53)
  assert.equal(reader.constructor.name,entry.id)
  assert.equal(pixels(fs.readFileSync(entry.id+'/includes/'+entry.icon)).width,256)
  const html=fs.readFileSync('index.html','utf8')
  const deep=new URL(html.match(/href="(paperback:[^"]+)"/)[1].replace(/&amp;/g,'&'))
  assert.equal(deep.searchParams.get('url'),'https://condufunder.github.io/Ranobes-Reader')
  assert.equal(deep.searchParams.get('displayName'),entry.name)
})
test('search, direct novel links, pagination and details',async()=>{
  const {reader,calls}=mock({'/f/l.title=The+Lantern/':catalog,'/novels/':catalog,'/novels/page/2/':card(200,70),[id]:info})
  const hits=await reader.getSearchResults({title:'The Lantern'})
  assert.equal(hits.results[0].mangaId,id)
  assert.equal(hits.results[0].image,url+'/uploads/posts/thumb.jpg')
  assert.equal(hits.metadata.page,2)
  const novels=await reader.getViewMoreItems('novels')
  assert.equal(novels.results[0].title,'The Lantern')
  const last=await reader.getViewMoreItems('novels',novels.metadata)
  assert.equal(last.results[0].title,'Book 200')
  assert.equal(last.metadata,undefined)
  assert.equal(calls[2],'/novels/page/2/')
  const book=await reader.getMangaDetails(id)
  assert.equal(book.mangaInfo.titles[0],'The Lantern')
  assert.equal(book.mangaInfo.author,'Al')
  assert.equal(book.mangaInfo.status,'Ongoing')
  assert.equal(book.mangaInfo.desc,'Lines & stars')
  assert.equal(book.mangaInfo.image,url+'/uploads/posts/book.png')
  assert.equal((await reader.searchRequest({title:url+id})).results[0].mangaId,id)
})
const moreLink='<div class="navigation"><span class="page_next"><a href="/page/2/">next</a></span></div>'
const popularRoute='/f/sort=news_read/order=desc/'
const updated=(key,n,num,slug='book-v7123')=>'<div class="block story_line story_line-img"><a href="/'+slug+'-'+key+'/'+n+'.html"><i class="image cover"><img class="cover__img" src="/uploads/posts/'+key+'.webp"></i><h3 class="title small ellipses">Book '+key+'</h3><span class="subtitle ellipses">Chapter '+num+': A title</span><em class="small grey">5 minutes ago</em></a></div>'
const card=(key,stamp,views='1 200')=>'<article class="block story shortstory mod-poster"><figure class="cover"><img src="/uploads/posts/'+key+'.webp"></figure><h2 class="title"><a href="/novels/'+key+'-book-v7123.html">Book '+key+'</a></h2><div class="up_label"><time data-ago="'+stamp+'">recent</time></div><span class="meta_author" title="MTL">AI</span><span class="meta_author" title="Unique views: '+views+'">views</span></article>'
const feeds={
  '/updates/':updated(101,300,7.5,'the-lantern')+updated(101,299,7,'the-lantern')+updated(107,298,11)+moreLink,
  '/updates/page/2/':updated(107,297,10)+updated(108,296,1),
  [popularRoute]:card(107,100,'2 830 199')+card(110,110)+moreLink,
  [popularRoute+'page/2/']:card(110,110)+card(109,120,'870'),
  '/novels/':catalog
}
const sortTag=order=>({id:'order-'+order})
const keys=page=>Array.from(page.results,v=>v.mangaId)
test('Discover lists and empty searches respect the saved browsing preference',async()=>{
  const {reader,state,calls}=mock(feeds)
  const home=[]
  await reader.getHomePageSections(s=>home.push(s))
  assert.deepEqual(home.map(x=>x.title),['Latest Updates','Most Popular','All Novels','Test your reader'])
  assert.deepEqual(calls,['/updates/',popularRoute,'/novels/'])
  assert.ok(home[0].containsMoreItems && home[1].containsMoreItems)
  assert.equal(home[0].items.length,2)
  assert.equal(home[0].items[0].mangaId,id)
  assert.equal(home[0].items[1].mangaId,home[1].items[0].mangaId)
  assert.equal(home[0].items[0].subtitle,'Ch. 7.5 · 5 minutes ago')
  assert.equal(home[0].items[0].image,url+'/uploads/posts/101.webp')
  assert.equal(home[1].items[0].subtitle,'2,830,199 views')
  assert.equal(home[3].items[0].title,'Reader Preview')
  const ui=await getUI(reader)
  assert.equal((await ui.browse.value.get())[0],'latest')
  await ui.browse.value.set(['popular'])
  const next=mock(feeds,state).reader
  const page=await next.getSearchResults({title:''})
  assert.equal(page.results[0].title,'Book 107')
  const second=[]
  await next.getHomePageSections(s=>second.push(s))
  assert.deepEqual(second.map(x=>x.id),['popular','latest','novels','preview'])
  assert.equal((await next.getViewMoreItems('latest')).results[0].mangaId,id)
})
test('view-more keeps separate feeds, handles overlap, and ends on the last page',async()=>{
  const {reader,calls}=mock(feeds)
  for(const [order,base,expected] of [['latest','/updates/',108],['popular',popularRoute,109]]){
    const first=await reader.getViewMoreItems(order)
    const second=await reader.getViewMoreItems(order,first.metadata)
    assert.equal(calls.at(-1),base+'page/2/')
    assert.deepEqual(keys(second),['/novels/'+expected+'-book-v7123.html'])
    assert.equal(second.metadata,undefined)
  }
  const skipped=mock({...feeds,'/updates/page/2/':updated(107,293,6)+moreLink,'/updates/page/3/':updated(111,290,1)})
  const first=await skipped.reader.getViewMoreItems('latest')
  assert.equal((await skipped.reader.getViewMoreItems('latest',first.metadata)).results[0].title,'Book 111')
})
test('Sort by filters handle real chapter dates, total views and regular title search',async()=>{
  const {reader,calls}=mock({...feeds,'/f/l.title=Book+Name/':card(107,100)+moreLink,
    '/f/l.title=Book+Name/page/2/':card(110,500)+card(109,200),
    '/f/l.title=Book+Name/sort=news_read/order=desc/':card(108,300)})
  assert.deepEqual(Array.from((await reader.getTags())[0].tags,t=>t.id),['order-latest','order-popular','order-novels'])
  const sorted=order=>reader.getSearchResults({title:'Book Name',includedTags:[sortTag(order)]})
  assert.equal((await sorted('popular')).results[0].title,'Book 108')
  const byTime=await sorted('latest')
  assert.deepEqual(Array.from(byTime.results,x=>x.title),['Book 110','Book 109','Book 107'])
  assert.equal(byTime.metadata,undefined)
  assert.equal((await reader.getSearchResults({title:'Book Name'})).results[0].title,'Book 107')
  assert.equal(calls.at(-1),'/f/l.title=Book+Name/')
  await assert.rejects(reader.getSearchResults({includedTags:[sortTag('popular'),sortTag('latest')]}),/Choose one/)
  await reader.getSearchResults({includedTags:[sortTag('popular')]})
  assert.equal(calls.at(-1),popularRoute)
})
test('Latest title sort limits requests and continues to the next batch',async()=>{
  const path='/f/l.title=wide/'
  const routes={[path]:card(101,1)+moreLink}
  for(let i=2;i<=6;i++)routes[path+'page/'+i+'/']=card(100+i,i)+(i===6?'':moreLink)
  const {reader,calls}=mock(routes)
  const q={title:'wide',includedTags:[sortTag('latest')]}
  const page=await reader.getSearchResults(q)
  assert.equal(calls.length,5)
  assert.equal(page.metadata.page,6)
  assert.equal(page.results[0].title,'Book 105')
  const second=await reader.getSearchResults(q,page.metadata)
  assert.equal(second.metadata,undefined)
  assert.equal(second.results[0].title,'Book 106')
})
test('a broken feed leaves the others usable and verification stops extra requests',async()=>{
  const home=[]
  await mock({...feeds,'/updates/':{status:500}}).reader.getHomePageSections(s=>home.push(s.id))
  assert.deepEqual(home,['popular','novels','preview'])
  const {reader,calls}=mock({...feeds,'/updates/':{status:403}})
  await assert.rejects(reader.getHomePageSections(()=>{}),/site check/)
  assert.deepEqual(calls,['/updates/'])
})
test('newest first, decimal numbers, chapter zero, deduplication and dates',async()=>{
  const {reader,calls}=mock({'/chapters/101/':index(1,[3,2.5]),'/chapters/101/page/2/':index(2,[2.5,2,1]),'/chapters/101/page/3/':index(3,[0])})
  const [rows]=await Promise.all([reader.getChapters(id),reader.getChapters(id)])
  assert.deepEqual(Array.from(rows,r=>r.chapNum),[3,2.5,2,1,0])
  assert.equal(rows[0].name,'A "word" } in a title')
  assert.equal(rows[0].time.toISOString(),'2026-01-07T12:00:00.000Z')
  assert.equal(calls.length,3)
})
test('interrupted list resumes, long series never returns a silent partial list',async()=>{
  const routes={'/chapters/101/':index(1,[4,3],5,4),'/chapters/101/page/2/':index(2,[2],5,4),
    '/chapters/101/page/3/':index(3,[1],5,4),'/chapters/101/page/4/':{status:503}}
  const {reader,state}=mock(routes)
  await assert.rejects(reader.getChapters(id),/site check/)
  routes['/chapters/101/page/4/']=index(4,[0],5,4)
  const again=mock(routes,state)
  assert.equal((await again.reader.getChapters(id)).length,5)
  assert.ok(!again.calls.includes('/chapters/101/page/2/'))
  await assert.rejects(mock({'/chapters/101/':index(1,[1],9,1)}).reader.getChapters(id),/Only 1 of 9/)
  await assert.rejects(mock({'/chapters/101/':index(2,[1])}).reader.getChapters(id),/another chapter page/)
})
test('chapter DOM fallback and safe URLs',async()=>{
  const {reader,calls}=mock({'/chapters/101/':'<div class="chapters__container"><div class="cat_block"><a title="Chapter 7" href="'+head+'30.html">x</a></div></div>'})
  assert.equal((await reader.getChapters(id))[0].chapNum,7)
  await assert.rejects(reader.getChapterDetails(id,'https://example.com'+head+'20.html'),/Invalid/)
  await assert.rejects(reader.getChapterDetails(id,'/different-102/87.html'),/Refresh/)
  await assert.rejects(reader.getMangaDetails('//example.com/novels/101-abc.html'),/Invalid/)
  assert.equal(calls.length,1)
})
// Synthetic chapter entries, including the observed short first/last pages.
const jsonIndex=data=>'<script type="application/json" id="chapters-data">\n'+JSON.stringify(data)+
  '\n</script><script>window.__DATA__ = JSON.parse(document.getElementById("chapters-data").textContent)</script>'
const pageURL=page=>'/chapters/101/'+(page===1?'':'page/'+page+'/')
function longIndex(total=2787) {
  const pages=Math.floor(total/25)+1, tail=24, headCount=total-tail-(pages-2)*25
  const routes={}
  for(let page=1;page<=pages;page++){
    const length=page===1?headCount:page===pages?tail:25
    const start=page===1?total:total-headCount-(page-2)*25
    const chapters=Array.from({length},(_,i)=>row(start-i))
    routes[pageURL(page)]=jsonIndex({book_id:101,chapters,pages_count:String(pages),count_all:String(total),cstart:page,limit:25})
  }
  return routes
}
test('embedded chapter data works without a rendered DOM or executing site scripts',async()=>{
  const data={book_id:'101',book_link:url+id,chapters:[
    {title:'Chapter 2: Rain',link:'https://ranobes.top'+head+'30.html'},
    {title:'Chapter 1: Wind',id:'20'}
  ],pages_count:'1',count_all:'2'}
  const {reader}=mock({[pageURL(1)]:jsonIndex(data)})
  const rows=await reader.getChapters(id)
  assert.deepEqual(Array.from(rows,r=>r.id),[head+'30.html',head+'20.html'])
  assert.equal(rows[0].name,'Rain')
  const legacy=mock({[pageURL(1)]:'<script id="chapters-data">bad</script>'+index(1,[5],1,1)})
  assert.equal((await legacy.reader.getChapters(id))[0].chapNum,5)
  data.chapters[0].link='https://unrelated.example'+head+'30.html'
  await assert.rejects(mock({[pageURL(1)]:jsonIndex(data)}).reader.getChapters(id),/invalid chapter link/)
  data.book_id=987
  await assert.rejects(mock({[pageURL(1)]:jsonIndex(data)}).reader.getChapters(id),/another chapter page/)
})
test('a 2,787-entry index needs only three list requests and resolves every position correctly',async()=>{
  const routes=longIndex()
  const {reader,calls,state}=mock(routes)
  const chapters=await reader.getChapters(id)
  assert.equal(chapters.length,2787)
  assert.equal(new Set(chapters.map(c=>c.id)).size,2787)
  assert.deepEqual(calls,[pageURL(1),pageURL(2),pageURL(112)])
  assert.equal(chapters[0].chapNum,2787)
  assert.equal(chapters[2786].chapNum,1)
  // Resolve from a new instance, as when the library opens a saved chapter.
  const reopened=mock(routes,state)
  for(const num of [1,24,25,49,50,1375,2749,2750,2774,2775,2787]){
    const link=row(num).link.slice(url.length)
    routes[link]=article
    const slot=chapters[2787-num].id
    const detail=await reopened.reader.getChapterDetails(id,slot)
    assert.equal(detail.id,slot)
    assert.equal(reopened.calls.at(-1),link)
  }
  assert.equal(reopened.calls.filter(path=>path===pageURL(111)).length,1)
  for(let n=1;n<=2787;n++){
    const actual=await reopened.reader.resolvePosition('101',n)
    assert.equal(actual.id,row(n).link.slice(url.length))
  }
  assert.ok(Object.keys(JSON.parse(state.get('rr1_index')).saved).length<=8)
  await assert.rejects(reopened.reader.getChapterDetails(id,'rn-pos-101-2788'),/outside/)
  await assert.rejects(reopened.reader.getChapterDetails(id,'rn-pos-102-1000'),/another novel/)
})
test('adding a chapter preserves reading positions and a changed middle page fails safely',async()=>{
  const routes=longIndex()
  const {reader}=mock(routes)
  const oldChapters=await reader.getChapters(id)
  Object.assign(routes,longIndex(2788))
  const newChapters=await reader.getChapters(id)
  assert.equal(newChapters[1].id,oldChapters[0].id)
  assert.equal(newChapters[2787].id,oldChapters[2786].id)
  assert.equal((await reader.resolvePosition('101',2775)).id,row(2775).link.slice(url.length))
  routes[pageURL(3)]=jsonIndex({book_id:101,chapters:[row(2749)],pages_count:112,count_all:2788,cstart:3})
  await assert.rejects(reader.resolvePosition('101',2749),/index has changed/)
})
test('details use only the expanded synopsis and remove the toggle',async()=>{
  const description='<div class="moreless__short">A winter night...<a class="moreless__toggle">Read more</a></div>'+
    '<div class="moreless__full"><div>A winter night.<br>Two birds.</div><a class="moreless_btns">Collapse</a></div>'
  const {reader}=mock({[id]:info.replace('Lines &amp; stars',description)})
  assert.equal((await reader.getMangaDetails(id)).mangaInfo.desc,'A winter night. Two birds.')
})
test('article text, local persistence, unchanged ordinary images and opaque URLs',async()=>{
  const chapter=head+'20.html'
  const {reader,state,calls}=mock({[chapter]:article})
  const result=await reader.getChapterDetails(id,chapter)
  assert.equal(calls.length,1)
  const path=result.pages[0]
  assert.match(path,/^https:\/\/condufunder\.github\.io\/Ranobes-Reader\/RanobesReader\/includes\/sheet-192\.png\?rn=0-[a-z0-9]+-0$/)
  assert.deepEqual(saved(state).pages[0].map(x=>x[1]),['Ice and rain & stars.','Night','Day'])
  const later=mock({},state).reader
  assert.equal(pixels(await render(later,path)).width,1040)
  assert.equal((await render(later,url+'/uploads/posts/thumb.jpg')).toString(),'test')
  await (await getUI(reader)).clear.onTap()
  await assert.rejects(render(later,path),/expired/)
})
test('all four website palettes match decoded PNG endpoints, default and custom controls',async()=>{
  const {reader,Reader}=mock()
  const ui=await getUI(reader)
  assert.equal((await ui.theme.value.get())[0],'amoled')
  for(const [name,[paper,ink]] of Object.entries(colors)){
    await ui.theme.value.set([name])
    const detail=await reader.getChapterDetails('reader-preview','reader-preview')
    const bytes=await render(reader,detail.pages[0])
    const decoded=pixels(bytes)
    assert.ok(decoded.data.equals(pixels(Reader.preview(name)).data))
    assert.equal(decoded.data.subarray(0,3).toString('hex'),paper)
    assert.ok(decoded.data.includes(Buffer.from(ink+'ff','hex')))
    assert.ok(decoded.height>decoded.width*1.8)
  }
  await ui.theme.value.set(['custom'])
  await ui.bg.value.set('0a0b0c')
  await ui.fg.value.set('#123ABC')
  await assert.rejects(ui.fg.value.set('xx'),/hexadecimal/)
  const style=await reader.settings()
  assert.equal(style.fg,'#123abc')
  assert.equal(style.bg,'#0a0b0c')
})
test('native 0.8 response rendering works at all template sizes, including a dense page',async()=>{
  const chapter=head+'20.html'
  const {reader}=mock({[chapter]:'<div id="arrticle"><p>'+('Bright stars and cold air. '.repeat(220))+'</p></div>'})
  const ui=await getUI(reader)
  for(const [size,kib] of [['14',320],['18',192],['22',128]]) {
    await ui.size.value.set([size])
    const detail=await reader.getChapterDetails(id,chapter)
    const path=detail.pages[0]
    assert.ok(path.includes('sheet-'+kib+'.png?rn='))
    const bytes=await render(reader,path)
    assert.equal(bytes.length,kib*1024)
    assert.equal(bytes.subarray(-8,-4).toString(),'IEND')
    const decoded=pixels(bytes)
    assert.equal(decoded.width,2*Math.round(48*390/(2*Number(size))))
    assert.ok(decoded.data.equals(pixels(reader.constructor.preview('amoled','sans',size,'1.5',['Bright stars and cold air. '.repeat(220)])).data))
    const bad={request:{url:path},status:200,rawData:Buffer.from('bad')}
    await assert.rejects(reader.requestManager.interceptor.interceptResponse(bad),/truncated/)
    assert.equal(bad.rawData.toString(),'bad')
  }
})
test('different text sizes, long unbroken words and complete page order',async()=>{
  const chapter=head+'20.html'
  const words=Array.from({length:4000},(_,i)=>'Word'+i).join(' ')
  const {reader,state}=mock({[chapter]:'<div id="arrticle"><p>'+words+'</p><p>'+'M'.repeat(350)+'</p></div>'})
  const ui=await getUI(reader)
  await ui.size.value.set(['14'])
  const small=await reader.getChapterDetails(id,chapter)
  await ui.size.value.set(['24'])
  await ui.leading.value.set(['1.75'])
  await ui.face.value.set(['serif'])
  const large=await reader.getChapterDetails(id,chapter)
  assert.ok(large.pages.length>small.pages.length)
  const book=saved(state,1)
  const lines=book.pages.flat()
  assert.equal(lines.map(l=>l[1]).join('').replace(/ /g,''),words.replace(/ /g,'')+'M'.repeat(350))
  assert.ok(lines.every(([y])=>y>=book.margin+45 && y<book.height-book.margin))
  assert.ok(large.pages.every(p=>!small.pages.includes(p)))
  assert.equal(pixels(await render(reader,large.pages[large.pages.length-1])).width,book.width)
})
test('inline mode is local, the standard cache is bounded and false content is rejected',async()=>{
  const {reader,state,calls}=mock({[head+'20.html']:'<div id="arrticle"><script>no()</script></div>'})
  const ui=await getUI(reader)
  await ui.delivery.value.set(['inline'])
  const detail=await reader.getChapterDetails('reader-preview','reader-preview')
  assert.equal(calls.length,0)
  assert.equal(state.get('rr1_slot0'),undefined)
  assert.equal(pixels(Buffer.from(detail.pages[0].split(',')[1],'base64')).width,1040)
  await ui.delivery.value.set(['https'])
  const batch=await Promise.all(Array.from({length:9},()=>reader.getChapterDetails('reader-preview','reader-preview')))
  assert.equal([...state.keys()].filter(k=>k.startsWith('rr1_slot')).length,8)
  await assert.rejects(render(reader,batch[0].pages[0]),/expired/)
  await assert.rejects(reader.getChapterDetails(id,head+'20.html'),/no readable/)
})
