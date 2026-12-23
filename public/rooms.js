function roomStore(pid){
  const game=location.pathname.split('/')[1]
  const token=localStorage.getItem('volt-key')||crypto.randomUUID()
  localStorage.setItem('volt-key',token)
  const listeners=new Set()
  let timer, busy=false, version, lastCode, pending=false
  let subscription=null
  function detach(){
    const old=subscription
    subscription=null
    old?.close?.()
  }
  function watch(config){
    if(!config){detach();return}
    if(subscription?.topic===config.topic)return
    detach()
    const active=subscription={topic:config.topic,connected:false}
    import('/realtime.js').then(({connect})=>{
      if(subscription!==active)return
      active.close=connect(config,()=>{
        if(subscription===active && !document.hidden)schedule(35)
      },connected=>{
        if(subscription!==active)return
        active.connected=connected
        schedule()
      })
    }).catch(()=>{if(subscription===active)detach()})
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()})
  window.addEventListener('online',()=>schedule())
  async function request(code,path,op,data,version){
    const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({game,code,pid,token,path,op,data,version}),signal:AbortSignal.timeout(9500)})
    const result=await res.json()
    if(!res.ok) throw Error(result.error||'Connection failed')
    return result
  }
  function snapshot(docs,path,collection){
    const doc=k=>({id:k.split('/').pop(),exists:!!docs[k],data:()=>structuredClone(docs[k])})
    return collection?{docs:Object.keys(docs).filter(k=>k.startsWith(path+'/')).map(doc)}:doc(path)
  }
  function schedule(delay=0){
    clearTimeout(timer)
    if(!listeners.size)return
    if(busy){pending=true;return}
    timer=setTimeout(poll,delay)
  }
  async function poll(){
    const code=[...listeners][0]?.code
    if(!code)return
    busy=true
    let delay=0
    try{
      const result=await request(code,'','read',null,lastCode===code?version:null)
      if(![...listeners].some(l=>l.code===code) || result.unchanged)return
      watch(result.realtime)
      lastCode=code
      version=result.version
      for(const l of [...listeners]){
        if(code!==l.code||!listeners.has(l)) continue
        const s=snapshot(result.docs,l.path,l.collection)
        const signature=JSON.stringify(l.collection?s.docs.map(d=>[d.id,d.data()]):s.data())||'null'
        if(signature!==l.previous){
          l.previous=signature
          try{l.cb(s)}catch(e){console.error(e)}
        }
      }
    }catch(e){delay=2400;for(const l of listeners)l.error?.(e)}
    finally{busy=false;schedule(pending?0:delay||(document.hidden?30000:subscription?.connected?15000:1200));pending=false}
  }
  let chain=Promise.resolve()
  function ref(full,collection=false){
    const [,code,...rest]=full.split('/')
    const path=rest.join('/')
    function write(op,data){
      const job=chain.then(()=>request(code,path,op,data))
      chain=job.catch(()=>{}).finally(()=>schedule())
      return job
    }
    return {
      get:async()=>snapshot((await request(code,'','read')).docs,path,collection),
      create:data=>write('create',data),set:data=>write('set',data),delete:()=>write('delete'),
      onSnapshot(cb,error){
        const l={code,path,collection,cb,error}
        listeners.add(l);version=null;schedule()
        return ()=>{
          listeners.delete(l)
          if(!listeners.size){clearTimeout(timer);detach();version=null}
        }
      }
    }
  }
  return {doc:path=>ref(path),collection:path=>ref(path,true)}
}

// Draw distinct candidates so an occupied room cannot be picked twice.
function roomCodes(){
  const pool=ROOM_WORDS.slice()
  const picks=crypto.getRandomValues(new Uint32Array(16))
  return Array.from(picks,n=>pool.splice(n%pool.length,1)[0])
}
// Shared invite links and room prefill.
const VOLT = {};
(() => {
  VOLT.invite = code => location.origin + location.pathname.replace(/index\.html$/, "") + "#room=" + code;
  VOLT.copyInvite = async (title, code, toast) => {
    const t = `Play ${title} with me on VOLT! Room code: ${code}\n${VOLT.invite(code)}`;
    try { await navigator.clipboard.writeText(t); toast("Invite copied. Paste it to your friend."); } catch (e) { toast("Room code: " + code); }
  };
  VOLT.invited = (location.hash.match(/^#room=([A-Za-z]{4})$/) || [])[1];
  if (VOLT.invited) VOLT.invited = VOLT.invited.toUpperCase();
  VOLT.boot = roomKey => {         /* called by each game once its buttons are wired up */
    const code = VOLT.invited; if (!code) return;
    try { if (localStorage.getItem(roomKey) !== code) localStorage.removeItem(roomKey); } catch (e) {}
    history.replaceState(null, "", location.pathname + location.search);
    const $ = s => document.querySelector(s), jb = $("#goJoin"), cb = $("#goCreate");
    $("#codeIn").value = code; jb.textContent = "Join room " + code; jb.classList.remove("alt"); cb.classList.add("alt");
    jb.addEventListener("click", () => { if (!$("#join").hidden && $("#codeIn").value === code) $("#doJoin").click(); });
    const back = () => { jb.textContent = "Join room"; jb.classList.add("alt"); cb.classList.remove("alt"); $("#codeIn").value = ""; };
    $("#joinBack").addEventListener("click", back, { once: true });
    new MutationObserver((_, o) => { if (!$("#lobby").hidden || !$("#game").hidden) { back(); o.disconnect(); } }).observe($("#lobby"), { attributes: true, attributeFilter: ["hidden"] });
  };
})();
// A link opened over the same game only changes the fragment.
window.addEventListener('hashchange', () => {
  if (/^#room=[a-z]{4}$/i.test(location.hash) && !document.querySelector('#home').hidden) location.reload()
})
