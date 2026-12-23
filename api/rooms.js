const roomWords=new Set(require('../public/room-words.js'))
const {createHash,randomUUID} = require('node:crypto')

async function rpc(room_id,operation,expected=null,next_state=null){
  const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,VOLT_GATEWAY_SECRET}=process.env
  const response=await fetch(SUPABASE_URL+'/rest/v1/rpc/volt_room_v2',{
    method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({gateway_key:VOLT_GATEWAY_SECRET,room_id,operation,expected,next_state}),
    signal:AbortSignal.timeout(5500)
  })
  if(!response.ok) throw Error('Database request failed')
  return response.json()
}
const caps = {top100:4,price:4,words:4,cricket:2,feud:2,numble:2}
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
    const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:apikey,VOLT_GATEWAY_SECRET:secret}=process.env
    if(!url||!apikey?.startsWith('sb_publishable_')||!secret) return res.status(503).json({error:'Supabase rooms unavailable. Local play is available.'})
    const key='volt:v1:'+game+':'+code
    const owner=createHash('sha256').update(token).digest('hex')
    for(let attempt=0;attempt<8;attempt++){
      const {revision,state:stored}=await rpc(key,'read')
      const state=stored||{docs:{},owners:{},version:0,topic:randomUUID()}
      const {docs,owners}=state
      const room=docs['']
      if(op==='read'){
        if(version && version===state.version) return res.json({unchanged:true})
        const member=owners[pid]===owner && docs['players/'+pid] && !docs['players/'+pid].left
        if(!member){
          if(room) docs['']={code,phase:room.phase,maxp:room.maxp,createdAt:room.createdAt,updatedAt:room.updatedAt}
          for(const k in docs) if(k && !k.startsWith('players/')) delete docs[k]
        }
        return res.json({docs,version:state.version,realtime:member?{url,apikey,topic:state.topic}:undefined})
      }
      check(op==='delete'||(data && typeof data==='object' && JSON.stringify(data).length<80000 && !/[<>]/.test(JSON.stringify(data))))
      if(op==='create'){
        check(roomWords.has(code),'Refresh the game to get a four-letter word.')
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
      if(await rpc(key,'swap',revision,docs['']?state:null)) return res.json({ok:true})
    }
    res.status(409).json({error:'Room busy. Try again.'})
  }catch(e){
    res.status(e.status||503).json({error:e.status?e.message:'Room service unavailable. Please retry.'})
  }
}
