const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=(process.env.BASE_URL||'http://127.0.0.1:3021')+'/top100/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
 try{
 const pages=await Promise.all(['HOST','GUEST'].map(async name=>{
   const p=await browser.newPage({viewport:{width:360,height:680}})
   p.setDefaultTimeout(16000)
   p.on('pageerror',e=>console.log(e.message))
   await p.goto(url)
   await p.fill('#nick',name)
   return p
 }))
 const [a,b]=pages
 assert.deepEqual(await a.evaluate(()=>{
   const errors=[]
   if(CATS.length!==14||MORE_RANKINGS.length!==8)errors.push('topic count')
   for(const c of MORE_RANKINGS){
     if(c.items.length!==100)errors.push(c.id)
     c.items.forEach(([name,aliases,,value],i)=>{
       for(const input of [name,...aliases]){
         if(!value||scoreAnswer(input,c.id).pts!==i+1)errors.push([c.id,input,i+1])
       }
     })
   }
   return errors
 }),[])
 console.log('All rankings and primary aliases passed')
 await a.click('#goCreate')
 const ids=new Set()
 for(const group of ['World','Movies','Business','Sports','Cricket']){
   await a.click('#groups button:text-is("'+group+'")')
   for(const id of await a.locator('.tile').evaluateAll(ts=>ts.map(t=>t.dataset.id))){
     await a.click('.tile[data-id="'+id+'"]')
     ids.add(id)
   }
   assert(await a.locator('#create').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 }
 assert.equal(ids.size,14)
 await a.click('[data-id="iplruns"]')
 await a.click('#rMinus')
 await a.click('#rMinus')
 await a.click('#doCreate')
 await a.waitForFunction(()=>/^[A-Z]{4}$/.test(document.querySelector('#lCode').textContent))
 await b.click('#goJoin')
 await b.fill('#codeIn',await a.textContent('#lCode'))
 await b.click('#doJoin')
 await b.waitForSelector('#lCode:visible')
 await a.click('#startBtn')
 for(const p of pages){
   await p.fill('#guess',p===a?'King Kohli':'Hitman')
   await p.click('#lockBtn')
 }
 for(const p of pages)await p.waitForFunction(()=>document.body.innerText.includes('9,336 runs')&&document.body.innerText.includes('7,329 runs'))
 await a.click('#nextBtn')
 for(const p of pages){
   await p.click('#chartBtn')
   assert.equal(await p.locator('#chart li').count(),100)
   assert.match(await p.innerText('#chart a:first-of-type'),/Cricsheet/i)
   await p.click('#chart button')
 }
 console.log('IPL multiplayer, results and chart passed')
 }finally{await browser.close()}
})()
