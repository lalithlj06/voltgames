const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
 try{
  const p=await browser.newPage({viewport:{width:360,height:700}})
  p.on('pageerror',console.error)
  await p.goto((process.env.BASE_URL||'http://127.0.0.1:3021')+'/price/')
  const results=await p.evaluate(async()=>{
    if(ITEMS.filter(it=>it.source).length<25)throw Error('missing store data')
    for(let i=0;i<100;i++){
      const ids=pickItems(10)
      if(new Set(ids).size!==10)throw Error("Repeated product")
      for(let j=0;j<=5;j++)if(new Set(ids.slice(j,j+5).map(id=>ITEMS[id].pack)).size!==5)throw Error("Repeated category")
    }
    for(let i=0;i<ITEMS.length;i+=6)await Promise.all(ITEMS.slice(i,i+6).map(async it=>{
      const photo=new Image();photo.src=it.photo;await photo.decode()
    }))
    return [[1,3,0,2],[-1,1,3,null],[null,null,null,null],[1,0],[1,1,1],[0,0,1,null]].map(offsets=>{
      let g=newGame(offsets.map(String),5,0,true)
      offsets.forEach((x,p)=>{if(x!==null)g=apply(g,{t:'guess',p,v:ITEM(g).price+x},1)})
      return apply(g,{t:'to'},50000).scores
    })
  })
  assert.deepEqual(results,[[3,1,5,2],[4,4,2,0],[0,0,0,0],[1,3],[3,3,3],[5,5,2,0]])
  console.log('Photos, mixed rounds, ties and timeouts passed')
  await p.click('#goPass')
  for(const [i,name] of ['Alice','Bob','Charles','Diana'].entries())await p.fill('#pn'+i,name)
  assert.equal(await p.locator('#pPack,#lPack').count(),0)
  await p.click('#pRounds [data-v="5"]')
  await p.click('#doPass')
  for(let r=0;r<5;r++){
    await p.waitForSelector('#qi0:visible')
    const [price,url]=await p.evaluate(()=>[ITEM(P).price,ITEM(P).source||null])
    assert.equal(await p.getAttribute('#listing','href'),null)
    await p.locator('#photo').evaluate(img=>img.decode())
    if(!r){await p.click('#photo');await p.waitForSelector('#zoom:visible');await p.click('#zoom button')}
    for(let i=0;i<4;i++){
      await p.fill('#qi'+i,String(price+[0,-5,10,100][i]))
      await p.press('#qi'+i,'Enter')
    }
    await p.waitForSelector('#nextBtn:visible')
    assert.deepEqual(await p.locator('#board .earned').allTextContents(),['+5','+3','+2','+1'])
    assert.equal(await p.getAttribute('#listing','href'),url)
    assert.match(await p.locator('#board .dp').first().innerText(),/Exact! \+1/)
    await p.click('#nextBtn')
  }
  await p.waitForSelector('#overlay:visible')
  assert.deepEqual(await p.locator('.final .tot').allTextContents(),['25 PT','15 PT','10 PT','5 PT'])
  console.log('Four players, five rounds, final totals passed')
 }finally{await browser.close()}
})()
