// Checks the production app through its public interface. Never reads or prints credentials.
const site=process.env.MUVE_SITE;
if(!site || !site.startsWith('https://') || new URL(site).origin!==site)
 throw Error('Set MUVE_SITE to your own HTTPS Worker origin without a trailing slash.');
async function post(path,data){
 const response=await fetch(site+'/api/'+path,{
  method:'POST',headers:{Origin:site,'Content-Type':'application/json'},
  body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(65000)
 });
 const body=await response.json().catch(()=>null);
 if(!response.ok||!body){
  const code=body?.error?.match?.(/returned HTTP (\d{3})/)?.[1] || String(response.status);
  const msg=({'401':'Check the key.','402':'Check credits.','403':'Check service access and origin.','404':'Check endpoint or model.','429':'Rate limited. Wait a minute and retry.'})[code];
  const hint=msg||(/time[d]? out/.test(body?.error)?'Request timed out.':'Check the deployment, model, service access and quota.');
  throw new Error('HTTP '+code+' · '+hint);
 }
 return body;
}
async function check(){
 let status=await post('status',{});
 for(let i=0;i<4&&status.version!=='1.2';i++){
  console.log('Waiting for release 1.2…');
  await new Promise(r=>setTimeout(r,3000));
  status=await post('status',{});
 }
 if(status.version!=='1.2'||!status.bindings)throw Error('MUVE 1.2 is not active at this URL. No provider tests were sent.');
 if(!status.limiter)throw Error('The LIMITER binding is missing. No provider tests were sent.');
 console.log('Worker 1.2 · LIMITER present');
 for(const [name,id] of [['NVIDIA','nvidia'],['OpenRouter','openrouter'],['LangSearch','langsearch']]){
  if(!status[id]){
   console.log(name+' · FAIL · '+(status.bindings[id]==='missing'?'Missing secret.':'Check key format.'));
   process.exitCode=1;continue;
  }
  try{
   const result=await post('ask',id==='langsearch'
     ?{engine:'search',web:true,question:'NHSBSA English Prescribing Dataset'}
     :{engine:id,question:'Please reply with the single word OK.'});
   if(!result.answer?.trim()||result.credit?.split(' · ')[0]!==name||(id==='langsearch'&&!result.sources?.length))
    throw Error('No usable reply from this provider.');
   console.log(name+' · PASS');
  }catch(e){process.exitCode=1;console.error(name+' · FAIL · '+e.message)}
 }
}
check().catch(e=>{process.exitCode=1;console.error('Worker check failed. '+e.message)});
