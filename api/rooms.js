const Redis = require('ioredis')
const {createHash} = require('node:crypto')
let db
const caps = {top100:4,price:4,words:4,cricket:2,feud:2,numble:2}
const swap = `
if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end
if ARGV[2]=='' then redis.call('DEL',KEYS[1])
else redis.call('SET',KEYS[1],ARGV[2],'EX',21600) end
return 1`
function check(ok,message='Invalid request'){
  if(!ok) throw Object.assign(new Error(message),{status:400})
}
module.exports = async function rooms(req,res){
  res.setHeader('Cache-Control','private, no-store')
  try {
    check(req.method==='POST' && req.headers['content-type']?.startsWith('application/json'))
    const {game,code,pid,token,path,op,data,version}=req.body
    check([game,code,pid,token].every(v=>typeof v==='string'))
    check(Object.hasOwn(caps,game) && /^[A-Z]{4}$/.test(code) && /^p[a-z0-9]{1,32}$/.test(pid) && /^[\da-f-]{36}$/.test(token))
    check(typeof path==='string' && /^(?:|(?:players|ans|t|a|g|rm|rv|m)\/[a-zA-Z0-9_-]{1,90})$/.test(path))
    check(['read','create','set','delete'].includes(op))
    const url=process.env.REDIS_URL
    if(!url) return res.status(503).json({error:'Online rooms need REDIS_URL. Local play is available.'})
    db ||= new Redis(url,{maxRetriesPerRequest:1,connectTimeout:3500,commandTimeout:6000})
    const key='volt:v1:'+game+':'+code
    const owner=createHash('sha256').update(token).digest('hex')
    for(let attempt=0;attempt<8;attempt++){
      const raw=await db.get(key)
      const state=raw?JSON.parse(raw):{docs:{},owners:{},version:0}
      const {docs,owners}=state
      const room=docs['']
      if(op==='read'){
        if(version && version===state.version) return res.json({unchanged:true})
        if(owners[pid]!==owner || !docs['players/'+pid] || docs['players/'+pid].left){
          if(room) docs['']={code,phase:room.phase,maxp:room.maxp,createdAt:room.createdAt,updatedAt:room.updatedAt}
          for(const k in docs) if(k && !k.startsWith('players/')) delete docs[k]
        }
        return res.json({docs,version:state.version})
      }
      check(op==='delete'||(data && typeof data==='object' && JSON.stringify(data).length<80000 && !/[<>]/.test(JSON.stringify(data))))
      if(op==='create'){
        check(!room,'Code taken. Create another room.')
        check(!path && data.code===code && data.host===pid)
        check(data.phase===({numble:'WAITING',top100:'lobby'}[game]||'LOBBY'))
        owners[pid]=owner
      }else{
        check(room,'Room expired. Please create another.')
        if(path==='players/'+pid && op==='set' && (!docs[path]||docs[path].left && !data.left)){
          check(!owners[pid]||owners[pid]===owner)
          check(['LOBBY','WAITING','lobby'].includes(room.phase),'Game already started.')
          const count=Object.keys(docs).filter(k=>k.startsWith('players/')&&!docs[k].left).length
          check(count<Math.min(room.maxp||4,caps[game]),'Room full.')
          owners[pid]=owner
        }
        check(owners[pid]===owner,'Please rejoin the room.')
        if(path.startsWith('players/')){
          check(path==='players/'+pid)
          if(op==='set') check(typeof data.name==='string' && data.name.length<=20 && !data.id)
        }
        else if(path){
          check(op==='set' && docs['players/'+pid] && !docs['players/'+pid].left)
          const [kind,id]=path.split('/')
          check(({price:['a'],feud:['a'],top100:['ans'],numble:['rv','g','rm'],words:['m'],cricket:['t']})[game].includes(kind))
          if(['ans','rv','rm'].includes(kind)) check(id.endsWith('_'+pid))
          if(kind==='a') check(id.split('_')[1]===pid && room.order[data.p]===pid)
        }
        else if(op==='delete') check(room.host===pid)
        else {
          if(['feud','price','top100'].includes(game)) check(room.host===pid)
          check(data.code===code && (room.host===pid || data.host===room.host || (game==='words' && data.host===pid)))
        }
      }
      if(op==='delete') delete docs[path]
      else docs[path]=data
      state.version++
      const next=docs['']?JSON.stringify(state):''
      check(next.length<600000,'Room history full. Create a fresh room.')
      if(await db.eval(swap,1,key,raw||'',next)) return res.json({ok:true})
    }
    res.status(409).json({error:'Room busy. Try again.'})
  }catch(e){
    res.status(e.status||503).json({error:e.status?e.message:'Room service unavailable. Check Redis and retry.'})
  }
}
