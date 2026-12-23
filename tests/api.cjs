const assert=require('node:assert/strict')
const {randomUUID,randomInt}=require('node:crypto')
const base=process.env.BASE_URL||'http://127.0.0.1:3000'
const words=require('../public/room-words.js')
let code='ZZZZ'
const players=['pa','pb','pc'].map(pid=>({pid,token:randomUUID()}))
async function call(i,op,path='',data,game='cricket'){
 const response=await fetch(base+'/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
 body:JSON.stringify({...players[i],game,code,op,path,data})})
 return response.json()
}
;(async()=>{
 const create=()=>call(0,'create','',{code,host:'pa',phase:'LOBBY'})
 const join=i=>call(i,'set','players/'+players[i].pid,{name:players[i].pid})
 assert.ok((await create()).error)
 for(let attempt=0;attempt<20;attempt++){
   code=words[randomInt(words.length)]
   if((await call(0,'read')).docs['']===undefined) break
 }
 assert.ok((await create()).ok)
 assert.ok((await create()).error)
 assert.ok((await join(0)).ok)
 const joins=await Promise.all([join(1),join(2)])
 assert.equal(joins.filter(j=>j.ok).length,1)
 const guest=joins[0].ok?1:2
 assert.ok((await call(guest,'delete','players/pa')).error)
 assert.ok((await call(guest,'delete')).error)
 assert.deepEqual((await call(0,'read','',null,'price')).docs,{})
 assert.ok((await call(0,'delete')).ok)
 console.log('Duplicate code, capacity race, isolation and permissions passed')
})()
