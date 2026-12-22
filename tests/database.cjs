// Development-only PostgreSQL and a minimal local Realtime transport for integration tests.
const {PGlite}=require('@electric-sql/pglite')
const {readFileSync}=require('node:fs')
const {randomUUID}=require('node:crypto')
const express=require('express')
const {WebSocketServer}=require('ws')
const assert=require('node:assert/strict')
async function start(){
 const db=new PGlite()
 const key=randomUUID()
 await db.exec(`create role anon; create role authenticated; create schema realtime;
 create function realtime.send(jsonb,text,text,boolean) returns void language sql as
 $$select pg_notify('volt_events',$3)$$;`)
 await db.exec(readFileSync('supabase/migrations/202612220001_volt_rooms.sql','utf8'))
 await db.query("insert into volt_private.gateway(digest) values(encode(sha256(convert_to($1,'UTF8')),'hex'))",[key])
 await db.exec('set role anon')
 const run=({gateway_key,room_id,operation,expected,next_state})=>db.query(
   'select public.volt_room_v2($1,$2,$3,$4,$5) as result',[gateway_key,room_id,operation,expected,next_state?JSON.stringify(next_state):null])
 await assert.rejects(run({gateway_key:'wrong',room_id:'test',operation:'read'}),/authentication failed/)
 await assert.rejects(db.query('select * from volt_private.rooms'),/permission denied/)
 Object.assign(process.env,{SUPABASE_URL:'http://127.0.0.1:3021',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VOLT_GATEWAY_SECRET:key})
 const app=express()
 app.use(express.json({limit:'2mb'}))
 app.post('/rest/v1/rpc/volt_room_v2',async(req,res)=>{
   const {rows}=await run(req.body)
   res.json(rows[0].result)
 })
 app.post('/api/rooms',require('../api/rooms'))
 app.use(express.static('public'))
 const server=app.listen(3021,'127.0.0.1',()=>console.log('Postgres ready on 3021'))
 const ws=new WebSocketServer({server})
 ws.on('connection',socket=>socket.on('message',buf=>{
   const msg=JSON.parse(buf)
   if(msg.event==='phx_join')socket.topic=msg.topic
   socket.send(JSON.stringify({...msg,event:'phx_reply',payload:{status:'ok',response:{}}}))
 }))
 await db.listen('volt_events',topic=>{
   for(const socket of ws.clients)if(socket.topic==='realtime:'+topic){
     socket.send(JSON.stringify({topic:socket.topic,event:'broadcast',payload:{type:'broadcast',event:'changed',payload:{}},ref:null}))
   }
 })
}
start().catch(e=>{console.error(e.message);process.exit(1)})
