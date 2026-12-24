const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.BASE_URL||'http://127.0.0.1:3000'
async function run(browser,game){
 const pages=[],errors=[]
 try{
 for(const name of ['ALICE','BOB']){
 const p=await browser.newPage({viewport:{width:390,height:844}})
 pages.push(p)
 p.setDefaultTimeout(14000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 p.on('response',async r=>{if(r.status()>=400 && r.url().includes('/api'))console.log(game,await r.text())})
 await p.goto(base+'/'+game+'/')
 await p.fill('#nick',name)
 }
 const [a,b]=pages
 await a.click('#goCreate')
 if(game==='top100')await a.click('#doCreate')
 await a.waitForSelector('#lCode:visible')
 await a.waitForFunction(()=>/^[A-Z]{4}$/.test(document.querySelector('#lCode').textContent))
 const code=await a.textContent('#lCode')
 assert.ok(require('../public/room-words.js').includes(code))
 if(process.env.TEST_INVITES){
 await b.goto(base+"/"+game+"/#room="+code)
 await b.fill("#nick","BOB")
 await b.waitForFunction(expected=>document.querySelector("#codeIn").value===expected,code)
 assert.equal(await b.inputValue("#codeIn"),code)
 await b.click("#goJoin")
 }else{
 await b.click("#goJoin")
 await b.fill('#codeIn',code)
 await b.click('#doJoin')
 }
 await b.waitForSelector('#lCode:visible')
 await a.waitForFunction(()=>document.body.innerText.includes('BOB'))
 await b.reload()
 await b.waitForSelector("#lCode:visible")
 await b.waitForFunction(expected=>document.querySelector("#lCode").textContent===expected,code)
 assert.equal(await b.textContent("#lCode"),code)
 if(game==='numble'){
 for(const p of pages){await p.fill('#lSec',p===a?'1234':'4321');await p.click('#readyBtn')}
 }
 await a.click(game==='top100'?'#startBtn':'#beginBtn')
 for(const p of pages)await p.waitForSelector('#lCode',{state:'hidden'})
 await a.waitForTimeout(1700)

 const active=selector=>Promise.any(pages.map(async p=>{await p.waitForSelector(selector);return p}))
 if(game==='cricket'){
 const caller=await active('[data-act=odd]:enabled')
 await caller.click('[data-act=odd]')
 await Promise.all(pages.map((p,i)=>p.click('#ctl [data-n="'+(i+1)+'"]:enabled')))
 for(const p of pages){
   await p.waitForSelector('#h1 .num svg')
   assert.deepEqual(await p.locator('.hands .num b').allTextContents(),['1','2'])
 }
 const winner=await active('[data-act=bat]:enabled')
 await winner.click('[data-act=bat]')
 for(const [left,right] of [[3,4],[5,6]]){
   await Promise.all(pages.map((p,i)=>p.click('#ctl [data-n="'+(i?right:left)+'"]:enabled')))
   for(const p of pages)await p.waitForFunction(pair=>Array.from(document.querySelectorAll('.hands .num b'),b=>Number(b.textContent)).join()===pair.join(),[left,right])
 }
 }
 if(game==='price'){
 for(const p of pages)await p.locator('#photo').evaluate(img=>img.decode())
 assert.equal(await a.getAttribute('#photo','src'),await b.getAttribute('#photo','src'))
 for(const p of pages){await p.fill('#gIn',p===a?'100':'250');await p.click('#gGo')}
 for(const p of pages){
   await p.waitForSelector('#nextCard:visible')
   assert.deepEqual(await p.locator('#board .earned').allTextContents(),['+2','+1'])
 }
 assert.equal(await a.innerText('#pTag'),await b.innerText('#pTag'))
 }
 if(game==='top100'){
 for(const p of pages){await p.fill('#guess',p===a?'China':'India');await p.click('#lockBtn')}
 for(const p of pages)await p.waitForFunction(()=>document.body.innerText.includes('RESULTS'),null,{timeout:22000})
 }
 if(game==='numble'){
 const turn=await active('#gPad [data-k="1"]:enabled')
 for(const k of [...(turn===a?'4321':'1234'),'GO'])await turn.click('#gPad [data-k="'+k+'"]')
 for(const p of pages)await p.waitForSelector('#againBtn',{timeout:10000})
 }
 if(game==='feud'){
 await b.click('.buzz:enabled')
 await b.waitForSelector('#ans:visible')
 await a.waitForSelector('#buzzArea',{state:'hidden'})
 }
 if(game==='words'){
 const actor=(await a.innerText('body')).includes('YOUR TURN')?a:b
 await actor.click('[data-i="44"]')
 await actor.click('#kb [data-k="A"]')
 await actor.click('#kb [data-k="GO"]')
 for(const p of pages)await p.waitForFunction(()=>document.body.innerText.includes('1/100'))
 }
 console.log(game,'passed')
 assert.deepEqual(errors,[])
 }catch(e){
 process.exitCode=1
 console.error(game,e.message.slice(0,170),errors.slice(0,3))
 for(const p of pages)console.error((await p.innerText('body')).slice(0,240))
 }finally{for(const p of pages)await p.close()}
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox']})
 try{await Promise.all(['cricket','numble','feud','price','words','top100'].map(g=>run(browser,g)))}finally{await browser.close()}
})()
