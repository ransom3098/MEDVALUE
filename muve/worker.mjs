import agent from './agent.js';
const {configuredKeys,parseTurn,MAX_BODY,ProviderError,answer}=agent;

async function readTurn(request){
 const reader=request.body?.getReader();
 if(!reader||Number(request.headers.get('Content-Length'))>MAX_BODY)throw Error();
 let size=0,text='';
 const decoder=new TextDecoder();
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  size+=value.length;
  if(size>MAX_BODY){await reader.cancel();throw Error()}
  text+=decoder.decode(value,{stream:true});
 }
 return parseTurn(JSON.parse(text+decoder.decode()));
}
export default {
 async fetch(request,env){
  const url=new URL(request.url),origin=request.headers.get('Origin');
  const headers={'Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
  const send=(status,obj)=>Response.json(obj,{status,headers});
  if(!['/api/status','/api/ask'].includes(url.pathname))return send(404,{error:'Unknown route.'});
  if(!origin||(origin!==url.origin&&!(env.SITE_ORIGIN&&origin===env.SITE_ORIGIN&&origin.startsWith('https://'))))return send(403,{error:'Open the MUVE website.'});
  headers['Access-Control-Allow-Origin']=origin;
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type'}});
  if(request.method!=='POST'||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return send(400,{error:'Expected a JSON question.'});
  const {keys,status}=configuredKeys(env);
  if(url.pathname==='/api/status')return send(200,{...status,limiter:!!env.LIMITER});
  if(!env.LIMITER)return send(503,{error:'Usage limits are unavailable.'});
  try{
   const {success}=await env.LIMITER.limit({key:request.headers.get('CF-Connecting-IP')||'shared'});
   if(!success)return send(429,{error:'Please wait a minute before asking another question.'});
  }catch{return send(503,{error:'Cannot check usage limits.'})}
  let turn;
  try{turn=await readTurn(request)}catch{return send(400,{error:'Check your text question. Leave credentials out of chat.'})}
  try{
   const signal=AbortSignal.timeout(60000);
   return send(200,await answer(keys,turn,signal));
  }catch(e){return send(502,{error:e instanceof ProviderError?e.message:'MUVE could not complete this request.'})}
 }
};
