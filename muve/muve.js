'use strict';
let session=false, routerReady=false, nvidiaReady=false, openrouterReady=false, searchReady=false, historyTurns=[], request, audio, sounds=false, pulseTimer, connecting;
const apiBase='';
const hosted=false;

const originOK=!hosted&&location.hostname==='127.0.0.1' && location.protocol==='http:';
function effect(done=false){
 const mark=$('mark');
 mark.classList.remove('pulse');void mark.offsetWidth;mark.classList.add('pulse');
 clearTimeout(pulseTimer);pulseTimer=setTimeout(()=>mark.classList.remove('pulse'),900);
 if(!sounds||!opened)return;
 try{
  audio??=new AudioContext();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
  const osc=audio.createOscillator(),env=audio.createGain(),now=audio.currentTime;
  osc.frequency.setValueAtTime(done?570:360,now);
  osc.frequency.exponentialRampToValueAtTime(done?730:495,now+.105);
  env.gain.setValueAtTime(.00001,now);
  env.gain.exponentialRampToValueAtTime(.026,now+.022);
  env.gain.exponentialRampToValueAtTime(.00001,now+(done?.29:.16));
  osc.connect(env).connect(audio.destination);osc.start(now);osc.stop(now+.31);
 }catch{setSound(false);$('hint').textContent='Audio unavailable in this browser.'}
}
function setSound(on){
 sounds=on;$('sound').setAttribute('aria-pressed',on);$('sound').title=on?'Mute sounds':'Turn sounds on';
 if(on)effect(true);
}
$('sound').onclick=()=>setSound(!sounds);
$('mark').onclick=()=>effect(true);
function setup(){
 if(hosted){$('hint').textContent='This feature needs a connection to the MUVE server.';return}
 if(!originOK){$('hint').textContent='Snapshot mode. Start MUVE with the local launcher for online tools.';return}
 $('feedback').textContent=originOK?'':'Start the local server to connect.';
 $('keys').hidden=!!session||!originOK;$('active').hidden=!session;
 $('settings').showModal();
}
$('connect').onclick=setup;
$('close').onclick=()=>$('settings').close();
$('settings').onclose=()=>{connecting?.abort();$('keys').reset()};
function online(){return routerReady&&$('engine').value!=='local'}
function providerName(){
 const engine=$('engine').value;
 if(engine==='research')return 'Research';
 if(engine==='nvidia')return 'NVIDIA';
 if(engine==='openrouter')return 'OpenRouter';
 return nvidiaReady&&openrouterReady?'NVIDIA → OpenRouter':nvidiaReady?'NVIDIA':'OpenRouter';
}
function webMode(on){
 const local=$('engine').value==='local',research=$('engine').value==='research';
 $('web').hidden=!searchReady||local||research;
 const preview=['127.0.0.1','localhost','[::1]'].includes(location.hostname)||location.protocol==='file:';
 $('hostlink').hidden=!preview||session;
 if(preview&&!session)$('hostlink').textContent='Open live MUVE for AI and web search ↗';
 const model=online()?providerName():'On device';
 const label=searchReady&&!local?' · LangSearch':'';
 $('web').setAttribute('aria-pressed',!!on);
 $('input').placeholder=on?'Search the web…':online()?'Ask MUVE…':'Ask about these figures…';
 $('hint').textContent=research?'LangSearch searches the web. NVIDIA drafts the answer and OpenRouter reviews it. Use public information only.':on?'LangSearch will receive the query. Use public information only.':online()?'Online providers may receive chat context and search terms. Leave out private details.':'Local answers use the May 2025 snapshot. Power BI filters stay in the report.';
 $('state').textContent=research?'Research · Web + two models':on?'LangSearch':model+(label||(!online()?' · May 2025':''));
}
$('engine').onchange=()=>{
 historyTurns=[];

 webMode(false);
};
$('web').onclick=()=>{
 if(!searchReady){setup();$('feedback').textContent=session?'Disconnect first to add LangSearch.':'Add your LangSearch key to enable web search.';return}
 webMode($('web').getAttribute('aria-pressed')!=='true');
 $('input').focus();
};
async function api(action,body,signal){
 const r=await fetch(apiBase+'/api/'+action,{credentials:hosted?'omit':'same-origin',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal,redirect:'error',cache:'no-store'});
 const data=await r.json();
 if(!r.ok){
  if(r.status===401)mode({});
  throw Error(data.error||'Could not reach the preview server.');
 }
 return data;
}
function mode(flags){
 nvidiaReady=!!flags.nvidia;openrouterReady=!!flags.openrouter;routerReady=nvidiaReady||openrouterReady;
 $('routing').hidden=!routerReady&&!flags.langsearch;
 $('engine').querySelector('[value=nvidia]').disabled=!nvidiaReady;
 $('engine').querySelector('[value=openrouter]').disabled=!openrouterReady;
 $('engine').querySelector('[value=research]').disabled=!(flags.langsearch&&nvidiaReady&&openrouterReady);
 $('engine').value='auto';
 searchReady=!!flags.langsearch;session=routerReady||searchReady;historyTurns=[];
 webMode(false);
 $('keys').hidden=session||!originOK;$('active').hidden=!session;
 $('providers').textContent=[nvidiaReady?'NVIDIA':'',openrouterReady?'OpenRouter':'',searchReady?'LangSearch':''].filter(Boolean).join(' and ')+' connected for up to one hour. Disconnect to replace your keys.';
}
$('keys').onsubmit=async e=>{
 e.preventDefault();
 const nvidia=$('nvidia').value.trim(),openrouter=$('openrouter').value.trim(),langsearch=$('langsearch').value.trim();
 if(!nvidia&&!openrouter&&!langsearch){$('feedback').textContent='Please enter at least one connection.';return}
 if(openrouter&&!/^sk-or-v1-[a-zA-Z0-9_-]{24,160}$/.test(openrouter)){
  $('feedback').textContent='Check the OpenRouter key in the OpenRouter field.';return
 }
 if(langsearch&&!/^sk-(?!or-)[!-~]{9,253}$/.test(langsearch)){$('feedback').textContent='Use only a LangSearch key in the LangSearch field.';return}
 $('save').disabled=true;$('feedback').textContent='Testing connections…';
 try{
  connecting=new AbortController();
  const result=await api('connect',{nvidia,openrouter,langsearch},AbortSignal.any([connecting.signal,AbortSignal.timeout(45000)]));
  const draft=$('input').value;
  mode(result);greet();$('input').value=draft;$('keys').reset();
  if(result.errors?.length)$('feedback').textContent=result.errors.join(' ');
  else $('settings').close();
 }catch(err){$('feedback').textContent=err.message}
 finally{connecting=null;$('save').disabled=false}
};
$('disconnect').onclick=async()=>{
 try{await api('disconnect',{});mode({});$('settings').close();greet()}
 catch(err){$('feedback').textContent=err.message}
};
function liveEntry(t){
 const item=document.createElement('div');
 item.innerHTML='<div class="question">'+safe(t)+'</div><p class="answer pending">Checking sources…</p><div class="cite"></div>';
 const log=$('log');log.append(item);
 if(log.children.length>20)log.firstElementChild.remove();
 log.scrollTop=item.offsetTop;return item;
}
function showResult(item,text,credit,sources=[]){
 const para=item.querySelector('.answer'),cite=item.querySelector('.cite');
 para.classList.remove('pending');para.replaceChildren();cite.textContent=credit;
 const cited=new Set();
 for(const part of text.split(/(\[\d+\])/g)){
  const n=Number(part.slice(1,-1)),source=sources[n-1];
  if(/^\[\d+\]$/.test(part)&&source&&source.url.startsWith('https://')){
   cited.add(n);
   const ref=document.createElement('a');ref.href=source.url;ref.target='_blank';ref.rel='noopener noreferrer';
   ref.textContent=part;ref.title=source.title;ref.setAttribute('aria-label','Source '+n+' · '+source.title);para.append(ref);
  }else para.append(part);
 }
 const more=document.createElement('details'),summary=document.createElement('summary');
 more.append(summary);
 for(const [i,s] of sources.entries()){
  const a=document.createElement('a');a.href=s.url;
  if(a.protocol!=='https:')continue;
  const group=cited.size&&!cited.has(i+1)?more:cite;
  a.textContent='['+(i+1)+'] '+s.title+' ↗';a.rel='noopener noreferrer';a.target='_blank';group.append(a);
  if(s.excerpt){const excerpt=document.createElement('small');excerpt.textContent=s.excerpt;group.append(excerpt)}
 }
 if(more.childElementCount>1){
  const count=more.childElementCount-1;
  summary.textContent=count+(count===1?' other search result':' other search results');
  cite.append(more);
 }
 $('log').scrollTop=item.offsetTop;
}
function busy(on){
 $('chat').classList.toggle('busy',on);
 for(const el of document.querySelectorAll('#suggest button,#connect,#engine,#web'))el.disabled=on;
 $('web').disabled=on;
 $('submit').textContent=on?'■':'↑';$('submit').title=on?'Stop':'Send';$('submit').setAttribute('aria-label',$('submit').title);
 $('input').required=!on;
}
async function send(t){
 t=t.trim();if(!t||request)return;
 if(/(?:AQ\.|AIza|sk-|nvapi-|cfat_|cfut_)[\w-]{20,}|\b[A-Za-z0-9_-]{40,}\b/.test(t)){
  $('hint').textContent='Please leave keys and personal details out of chat.';return;
 }
 $('welcome')?.remove();effect();

 const ctl=new AbortController();request=ctl;busy(true);
 let entry; const webRequested=$('web').getAttribute('aria-pressed')==='true';
 try{
  if(starting){
   entry=liveEntry(t);
   entry.querySelector('.pending').textContent='Connecting to MUVE…';
   await starting;
   if(ctl.signal.aborted){if(request===ctl)showResult(entry,'Stopped.','');return}
   entry.remove();entry=null;
  }
  const web=$('web').getAttribute('aria-pressed')==='true';
  if(web)webMode(false);
  const engine=$('engine').value;
  const direct=!web&&(engine==='local'||engine==='auto')&&(reportDefinition(t)||spendingRank(t));
  if(direct||(!online()&&!web)){
   const result=direct||ask(t,view);
   await new Promise(resolve=>setTimeout(resolve,115));
   if(ctl.signal.aborted){if(request===ctl)$('input').value=t;return}
   if(t.length>300){
    entry=liveEntry(t);showResult(entry,'Please shorten your question to 300 characters for the local report.','On device');
   }else{
    deliver(t,result);
    if(online())historyTurns=[...historyTurns,{q:t,a:result.answer.slice(0,1600)}].slice(-3);
   }
  }else{
   entry=liveEntry(t);
   entry.querySelector('.pending').textContent=engine==='research'?'Searching sources, drafting and reviewing…':web?'Checking web sources…':'Working on your question…';
   const result=await api('ask',{question:t,web,engine,history:historyTurns},AbortSignal.any([ctl.signal,AbortSignal.timeout(70000)]));
   if(ctl.signal.aborted)return;
   showResult(entry,result.answer,result.credit,result.sources);
   historyTurns=[...historyTurns,{q:t,a:result.answer.slice(0,1600)}].slice(-3);
   suggest(result.sources.length?['Show national totals','What does NIC mean?']:['Which ICB spent the most?','Why are 17 items unassigned?']);
  }
  effect(true);
 }catch(err){
  const fallback=!ctl.signal.aborted&&entry&&!webRequested&&$('engine').value==='auto'&&!/latest|today|current|news|web search/i.test(t)&&ask(t,view);
  if(fallback?.title){
   entry.remove();deliver(t,fallback);$('hint').textContent='Online service unavailable. This reply uses the local May report.';
  }else if(entry)showResult(entry,ctl.signal.aborted?'Stopped.':err.message,'No answer generated');
 }finally{if(request===ctl){request=null;busy(false)}}
}
$('ask').onsubmit=e=>{
 e.preventDefault();if(request){request.abort();return}
 const t=$('input').value;$('input').value='';send(t);
};
// The cross-origin Power BI frame owns report navigation and filter state.
const handle=$('handle'),chat=$('chat'),report=$('report');
let openedWithKeys=false,opened=false,overReport=false,overHandle=false,wake,sleep,rest,returnTo;
let dwell=850,showing=false,lastPoint=null,waiting=false,overChat=false;
const isTouch=()=>matchMedia('(hover: none), (pointer: coarse)').matches;
function hints(){
 $('log').innerHTML='<div id="welcome"><small>May 2025 · England</small><h3>Ask about the report</h3><p>I can explain the May figures and compare boards. I can’t see your Power BI filters, so include the board or presentation in your question.</p></div>';
 suggest(['Which ICB spent the most?', 'What does NIC mean?']);
}
function greet(){
 request?.abort();request=null;busy(false);webMode(false);historyTurns=[];view=null;$('log').replaceChildren();$('input').value='';
 hints();
}
function tuck(){
 clearTimeout(wake);clearTimeout(sleep);waiting=showing=false;
 handle.classList.remove('available');
}
function later(ms=4100){
 clearTimeout(sleep);
 sleep=setTimeout(()=>{if(!overHandle)tuck()},ms);
}
function offer(event){
 if(opened||!overReport||$('quiet').checked||isTouch()||document.hidden||document.querySelector('dialog[open]'))return;
 if(showing){later();return}
 if(waiting)return;
 const pos=[event.clientX,event.clientY];
 if(lastPoint&&Math.hypot(pos[0]-lastPoint[0],pos[1]-lastPoint[1])<32)return;
 waiting=true; lastPoint=pos;
 const nearEdge=pos[0]>innerWidth*.85;
 wake=setTimeout(()=>{
  waiting=false;
  if(!overReport||opened||$('quiet').checked)return;
  handle.classList.add('available');showing=true;later();dwell=850;
 },nearEdge?280:dwell);
}
report.onpointerenter=e=>{overReport=true;lastPoint=null;offer(e)};
report.onpointermove=offer;
report.onpointerleave=()=>{overReport=false;clearTimeout(wake);waiting=false;later(480)};
handle.onpointerenter=e=>{if(e.pointerType!=='touch'){overHandle=true;clearTimeout(sleep)}};
handle.onpointerleave=()=>{overHandle=false;later(470)};
function restLater(){
 clearTimeout(rest);
 if(!opened)return;
 rest=setTimeout(()=>{
  if(overChat||request||$('input').value||(openedWithKeys&&chat.contains(document.activeElement))){restLater();return}
  closeChat();
 },45000);
}
function openChat(e){
 openedWithKeys=!e||(e.type==="click"&&e.detail===0);
 if(opened)return;
 returnTo=document.activeElement;opened=true;tuck();handle.setAttribute('aria-expanded','true');
 chat.inert=false;chat.removeAttribute('inert');chat.setAttribute('aria-hidden','false');
 document.body.classList.add('chatOpen');effect();restLater();
 (isTouch()?$('hideChat'):$('input')).focus({preventScroll:true});
}
function closeChat(restore=false){
 if(!opened)return;
 opened=false;overChat=false;clearTimeout(rest);tuck();
 if(chat.contains(document.activeElement))document.activeElement.blur();
 document.body.classList.remove('chatOpen');chat.inert=true;chat.setAttribute('inert','');chat.setAttribute('aria-hidden','true');
 handle.setAttribute('aria-expanded','false');
 if(restore)(returnTo&&returnTo.isConnected&&returnTo!==document.body?returnTo:handle).focus({preventScroll:true});
}
handle.onclick=openChat;
$('askLink').onclick=openChat;
$('wake').onclick=openChat;
$('manual').onclick=()=>{$('info').close();openChat()};
$('hideChat').onclick=e=>closeChat(e.detail===0);
$('clear').onclick=()=>{greet();$('input').focus()};
chat.onpointerenter=e=>{overChat=e.pointerType!=='touch'};
chat.onkeydown=()=>restLater();
chat.onpointerdown=()=>restLater();
report.addEventListener('pointerup',e=>{
 if(e.pointerType==='touch'&&!opened&&!$('quiet').checked){
  handle.classList.add('available');showing=true;later(4800);
 }
});
document.addEventListener('pointermove',e=>{
 if(!opened&&!$('quiet').checked&&!isTouch()&&e.clientX>innerWidth-22&&e.clientY>160&&!document.querySelector('dialog[open]')){
  handle.classList.add('available');showing=true;later();
 }
});
chat.onpointerleave=()=>{overChat=false;restLater()};
document.addEventListener('pointerdown',e=>{
 if(opened&&!chat.contains(e.target)&&!handle.contains(e.target)&&!e.target.closest('dialog'))closeChat();
});
document.addEventListener('focusin',e=>{if(opened&&!chat.contains(e.target)&&!handle.contains(e.target)&&!e.target.closest('dialog'))restLater()});
window.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement?.tagName==='IFRAME')closeChat()},0));
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||e.repeat)return;
 if(e.altKey&&(e.code==='KeyM'||e.key.toLowerCase()==='m')){e.preventDefault();opened?closeChat(true):openChat()}
 else if(e.key==='Escape'){if(opened)closeChat(true);else if(showing)tuck();else if(document.body.classList.contains('expanded'))expand()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)tuck()});
function setQuiet(){
 document.body.classList.toggle('quiet',$('quiet').checked);tuck();
 try{localStorage.setItem('medvalue.quiet',String($('quiet').checked))}catch{}
}
try{$('quiet').checked=localStorage.getItem('medvalue.quiet')==='true'}catch{}
$('quiet').onchange=setQuiet;setQuiet();
greet();
if(originOK)$('connect').hidden=false;
// Don't lose a fast first question or discard a status response during a turn.
let starting=null;
if(hosted||originOK){
 $('state').textContent='Connecting…';
 starting=api('status',{},AbortSignal.timeout(9000)).then(flags=>{
  if(!session)mode(flags);
 }).catch(()=>{
  if(!session)webMode(false);
 }).finally(()=>{
  starting=null;
  if(!session)$('hint').textContent=$('hostlink').hidden?
   'Online tools are unavailable. Reload to reconnect or ask about the May report.' :
   'This preview answers May 2025 report questions only.';
 });
}

// A deliberate loop on the surrounding page opens chat. No overlay intercepts Power BI.
function circleGesture(points){
 if(points.length<12)return false;
 const first=points[0],last=points.at(-1);
 if(last.t-first.t<180||last.t-first.t>3000)return false;
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const left=Math.min(...xs),top=Math.min(...ys);
 const w=Math.max(...xs)-left,h=Math.max(...ys)-top;
 if(Math.min(w,h)<30||Math.max(w,h)>340||w/h<.58||w/h>1.72)return false;
 if(Math.hypot((first.x-last.x)/w,(first.y-last.y)/h)>.31)return false;
 let angle,turn=0,travel=0;
 for(const p of points){
  const dx=2*(p.x-left)/w-1,dy=2*(p.y-top)/h-1;
  const r=Math.hypot(dx,dy);
  if(r<.53||r>1.34)return false;
  const a=Math.atan2(dy,dx);
  if(angle!==undefined){
   const d=Math.atan2(Math.sin(a-angle),Math.cos(a-angle));
   if(Math.abs(d)>1.15)return false;
   turn+=d;travel+=Math.abs(d);
  }
  angle=a;
 }
 return Math.abs(turn)>5.68&&Math.abs(turn)<7.3&&Math.abs(turn)>.86*travel;
}
let trail=[];
function resetTrail(){trail=[]}
window.addEventListener('blur',resetTrail);
document.addEventListener('pointerdown',resetTrail);
document.addEventListener('pointerout',e=>{if(!e.relatedTarget||e.relatedTarget.tagName==='IFRAME')resetTrail()});
document.addEventListener('pointermove',e=>{
 if(opened||e.pointerType!=='mouse'||e.buttons||document.hidden||document.querySelector('dialog[open]'))return resetTrail();
 const last=trail.at(-1),pt={x:e.clientX,y:e.clientY,t:e.timeStamp};
 if(last&&pt.t-last.t>440)resetTrail();
 else if(last&&Math.hypot(last.x-pt.x,last.y-pt.y)<3)return;
 trail.push(pt);
 while(trail.length>140||pt.t-trail[0].t>3000)trail.shift();
 // Test multiple starting points so approaching the target does not spoil the loop.
 for(let i=trail.length-12;i>=0;i--){
  const start=trail[i];
  if(pt.t-start.t<180||Math.hypot(start.x-pt.x,start.y-pt.y)>95)continue;
  if(circleGesture(trail.slice(i))){resetTrail();openChat(e);break}
 }
},{passive:true});
if(window.visualViewport){
 const syncKeyboard=()=>{
  const viewport=window.visualViewport;
  chat.style.setProperty('--visibleHeight',viewport.height+'px');
  chat.style.setProperty('--keyboardInset',Math.max(0,innerHeight-viewport.height-viewport.offsetTop)+'px');
 };
 window.visualViewport.addEventListener('resize',syncKeyboard);
 window.visualViewport.addEventListener('scroll',syncKeyboard);
 syncKeyboard();
}
