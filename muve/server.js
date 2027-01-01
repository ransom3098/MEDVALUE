'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {verify,answer,ProviderError}=require('./agent');
const {MAX_BODY,parseTurn,validNvidiaKey,configuredKeys,validRouterKey,validSearchKey}=require('./agent');
const files=['index.html','calculator.js','report.js','report.css','muve.js','muve.css'];
const mime={html:'text/html',js:'text/javascript',css:'text/css'};
function createServer(defaults={}){
 const configured={nvidia:validNvidiaKey(defaults.nvidia)?defaults.nvidia:'',openrouter:validRouterKey(defaults.openrouter)?defaults.openrouter:'',langsearch:validSearchKey(defaults.langsearch)?defaults.langsearch:''};
 const hasDefaults=Boolean(configured.nvidia||configured.openrouter||configured.langsearch);
 const sessions=new Map();
 const server=http.createServer(async(req,res)=>{
  const host='127.0.0.1:'+server.address().port;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  function output(status,obj){
   res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));
  }
  if(req.headers.host!==host)return output(403,{error:'Local access only.'});
  const file=req.url==='/'?'index.html':req.url.slice(1);
  if(req.method==='GET'&&files.includes(file)){
   res.writeHead(200,{'Content-Type':mime[file.split('.').pop()]+'; charset=utf-8'});
   return res.end(fs.readFileSync(path.join(__dirname,file)));
  }
  if(req.method!=='POST'||!['/api/connect','/api/ask','/api/disconnect','/api/status'].includes(req.url))return output(404,{error:'Unknown route.'});
  if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return output(403,{error:'Open the local MUVE page first.'});
  const ctl=new AbortController();res.on('close',()=>ctl.abort());
  const signal=AbortSignal.any([ctl.signal,AbortSignal.timeout(65000)]);
  let active;
  try{
   let raw='';req.setEncoding('utf8');
   for await(const chunk of req){raw+=chunk;if(raw.length>(req.url==='/api/ask'?MAX_BODY:18000))return output(413,{error:'Question too long.'})}
   const data=JSON.parse(raw);
   const now=Date.now();
   const id=req.headers.cookie?.match(/(?:^|; *)muve=([a-f0-9]{64})(?:;|$)/)?.[1];
   let current=sessions.get(id);
   const status=keys=>({nvidia:!!keys?.nvidia,openrouter:!!keys?.openrouter,langsearch:!!keys?.langsearch});
   function startSession(keys){
    if(id)sessions.delete(id);
    const sessionId=crypto.randomBytes(32).toString('hex');
    sessions.set(sessionId,{keys,expires:now+3600000});
    setTimeout(()=>sessions.delete(sessionId),3600000).unref();
    res.setHeader('Set-Cookie','muve='+sessionId+'; HttpOnly; SameSite=Strict; Max-Age=3600; Path=/api/');
    return sessions.get(sessionId);
   }
   if(req.url==='/api/status'){
    if(!current&&hasDefaults&&!req.headers.cookie?.includes('muve=offline'))current=startSession({...configured});
    return output(200,status(current?.expires>now?current.keys:null));
   }
   if(req.url==='/api/connect'){
    const {nvidia='',openrouter='',langsearch=''}=data;
    if((!nvidia&&!openrouter&&!langsearch)||(nvidia&&!validNvidiaKey(nvidia))||(openrouter&&!validRouterKey(openrouter))||(langsearch&&!validSearchKey(langsearch)))
      return output(400,{error:'Check the provider keys. Use a separate key for each provider.'});
    const keys={nvidia,openrouter,langsearch};
    const errors=await verify(keys,signal);
    if(signal.aborted)return res.end();
    if(keys.nvidia||keys.openrouter||keys.langsearch)startSession(keys);
    return output(200,{...status(keys),errors});
   }
   if(!current||now>=current.expires)return output(401,{error:'Session expired. Reconnect to use AI.'});
   if(req.url==='/api/disconnect'){
    sessions.delete(id);res.setHeader('Set-Cookie','muve=offline; HttpOnly; SameSite=Strict; Max-Age=3600; Path=/api/');return output(200,{ok:true});
   }
   if(current.busy)return output(429,{error:'Please wait for the previous request.'});
   active=current;active.busy=true;
   return output(200,await answer(current.keys,parseTurn(data),signal));
  }catch(err){
   if(err instanceof ProviderError)return output(502,{error:err.message});
   return output(400,{error:'Request not completed. Please try again.'});
  }finally{if(active)active.busy=false}
 });
 return server;
}
if(require.main===module){
 const server=createServer(configuredKeys(process.env).keys);
 let port=8764;
 function listen(){server.listen(port,'127.0.0.1')}
 server.on('error',err=>{
  if(err.code==='EADDRINUSE'&&port!==0){port=port===8764?8765:0;listen();return}
  console.error('Cannot start MUVE. Check local network permissions.',err.code);process.exitCode=1;
 });
 server.once('listening',()=>{
  const url='http://127.0.0.1:'+server.address().port+'/';
  console.log('MUVE ready at '+url+'\nKeep this terminal open. Press Control+C to stop.');
  if(process.platform==='darwin'&&process.argv.includes('--open')){
   require('node:child_process').execFile('/usr/bin/open',[url],error=>{
    if(error)console.log('Open the address above in your browser.');
   });
  }
 });
 listen();
}
module.exports={createServer};
