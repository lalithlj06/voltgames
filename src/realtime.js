import {RealtimeClient} from '@supabase/realtime-js'

export function connect({url,apikey,topic},refresh,status){
  const client=new RealtimeClient(url.replace(/^http/,'ws')+'/realtime/v1',{
    params:{apikey},vsn:'1.0.0'
  })
  const channel=client.channel('volt:'+topic)
  channel.on('broadcast',{event:'changed'},refresh).subscribe(state=>{
    status(state==='SUBSCRIBED')
  })
  return ()=>{ client.removeChannel(channel).finally(()=>client.disconnect()) }
}
