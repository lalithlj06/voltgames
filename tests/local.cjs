const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
 try{
 const page=await browser.newPage({viewport:{width:360,height:680}})
 page.setDefaultTimeout(4500)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(r.url().includes('/api/'))errors.push(r.url())})
 const base=process.env.BASE_URL||'http://127.0.0.1:3000'
 for(const game of ['numble','price','feud','words','cricket','top100']){
 await page.goto(base)
 assert.equal(await page.locator('a.game').count(),6)
 await page.click('a[href*="'+game+'/"]')
 await page.click('#goPass')
 await page.fill('#pn0','ALICE')
 await page.fill('#pn1','BOB')
 const start=game==='top100'?'#doCreate':'#doPass'
 await page.click(start)
 await page.waitForSelector(start,{state:'hidden'})
 console.log(game,'local setup passed')
 }
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
