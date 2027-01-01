const test=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('./server');
const {parseTurn,answer,MODEL}=require('./agent');
const signal=new AbortController().signal;
const credentials={openrouter:['sk','or','v1','x'.repeat(64)].join('-'),langsearch:'sk-'+'example-search'};
const keys={...credentials};
const input={question:'Latest NHS dataset?',history:[],web:true};
const reply={code:200,data:{webPages:{value:[{name:'Example',url:'https://example.org/a',snippet:'Useful info.'},{name:'Bad',url:'http://example.org/b',snippet:'Bad.'}]}}};
const message=msg=>({choices:[{message:msg}]});
const replyText=content=>Response.json(message({content}));
const tool=(name,query)=>message({tool_calls:[{id:'call1',type:'function',function:{name,arguments:JSON.stringify({query})}}]});
test('OpenRouter uses LangSearch and returns verified citation IDs',async t=>{
 let n=0;
 t.mock.method(global,'fetch',async (url,opt)=>{
  const body=JSON.parse(opt.body);
  if(++n===1){
   assert.equal(url,'https://api.langsearch.com/v1/web-search');
   assert.equal(body.query,input.question);return Response.json(reply);
  }
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(opt.headers.Authorization,'Bearer '+credentials.openrouter);
  assert.equal(body.models[0],MODEL);
  assert.ok(body.models.length===2&&body.models.every(m=>m.startsWith('nvidia/')&&m.endsWith(':free')));
  assert.match(body.messages.at(-1).content,/Useful info/);
  return replyText('Answer [1] [9]');
 });
 const r=await answer(keys,input,signal);
 assert.equal(n,2);assert.deepEqual(r.sources,[{title:'Example',url:'https://example.org/a'}]);assert.equal(r.answer,'Answer [1]');
});
test('OpenRouter calls the MEDVALUE calculator',async t=>{
 let n=0;
 t.mock.method(global,'fetch',async (url,opt)=>{
  const body=JSON.parse(opt.body);
  assert.equal(body.models[0],'nvidia/nemotron-3.5-super-vl:free');
  if(++n===1)return Response.json(tool('medvalue','Explain Surrey'));
  assert.match(body.messages.at(-1).content,/29.25%/);
  return replyText('Surrey is 29.25% above benchmark.');
 });
 const r=await answer({openrouter:credentials.openrouter},{question:'Explain Surrey',web:false},signal);
 assert.equal(n,2);assert.match(r.credit,/MEDVALUE/);assert.equal(r.sources.length,0);
});
test('Text only chat rejects attachments, credentials and oversized histories',()=>{
 const image='data:image/jpeg;base64,/9j/abcd';
 assert.throws(()=>parseTurn({...input,web:false,image}));
 for(const bad of [{image},{image:'https://example.com',web:false},{history:Array(4).fill({q:'',a:''})},{question:'cfut_'+'x'.repeat(35)}])assert.throws(()=>parseTurn({...input,...bad}));
});
test('Empty search cannot create citations',async t=>{
 t.mock.method(global,'fetch',async url=>String(url).includes('langsearch')?Response.json({code:200,data:{webPages:{value:[]}}}):replyText('Claim [1]'));
 const r=await answer(keys,input,signal);assert.equal(r.sources.length,0);assert.match(r.answer,/No usable/);
});
test('Provider errors do not expose credentials',async t=>{
 t.mock.method(global,'fetch',async()=>new Response(credentials.openrouter,{status:403}));
 await assert.rejects(answer(keys,{question:'Hi'},signal),e=>e.message.includes('OpenRouter')&&!e.message.includes(credentials.openrouter));
});
test('Worker limits calls and accepts only its own site or the configured Pages origin',async t=>{
 t.mock.method(global,'fetch',async()=>replyText('Hello'));
 const worker=(await import('./worker.mjs')).default;
 const base='https://sample.workers.dev';
 const env={SITE_ORIGIN:'https://example.github.io',OPENROUTER_API_KEY:credentials.openrouter,LIMITER:{limit:async()=>({success:true})}};
 const post=(action,origin=base)=>worker.fetch(new Request(base+'/api/'+action,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({question:'Hi'})}),env);
 assert.deepEqual(await (await post('status')).json(),{version:'1.2',nvidia:false,openrouter:true,langsearch:false,limiter:true,bindings:{nvidia:'missing',openrouter:'configured',langsearch:'missing'}});
 assert.equal((await post('connect')).status,404);
 assert.equal((await post('ask','https://example.com')).status,403);
 assert.equal((await (await post('ask',env.SITE_ORIGIN)).json()).answer,'Hello');
 env.LIMITER.limit=async()=>({success:false});
 assert.equal((await post('ask')).status,429);
});
test('Only local, verified sessions can use the endpoints',async t=>{
 const local=global.fetch,server=createServer();
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 let cookie=''; const post=(op,data,origin=base)=>local(base+'/api/'+op,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
 t.mock.method(global,'fetch',async url=>String(url).includes('langsearch')?Response.json(reply):Response.json({data:{label:'ok'}}));
 assert.equal((await local(base+'/server.js')).status,404);
 assert.equal((await post('connect',credentials,'https://example.org')).status,403);
 assert.equal((await post('ask',input)).status,401);
 const result=await post('connect',credentials);
 assert.deepEqual(await result.json(),{nvidia:false,openrouter:true,langsearch:true,errors:[]});
 const header=result.headers.get('set-cookie');assert.match(header,/HttpOnly/);
 cookie=header.split(';')[0];
 assert.equal((await post('status',{})).status,200);
 assert.equal((await post('disconnect',{})).status,200);
 assert.equal((await post('ask',input)).status,401);
});
test('LangSearch alone returns clickable results with highlights and no model calls',async t=>{
 t.mock.method(global,'fetch',async (url,opt)=>{
  assert.equal(url,'https://api.langsearch.com/v1/web-search');
  assert.equal(JSON.parse(opt.body).contents.highlights,true);
  return Response.json({code:200,data:{webPages:{value:[{name:'Evidence',url:'https://example.org/data',highlights:['A <b>relevant</b> excerpt.']}]}}});
 });
 const result=await answer({langsearch:keys.langsearch},input,signal);
 assert.equal(result.credit,'LangSearch');
 assert.deepEqual(result.sources,[{title:'Evidence',url:'https://example.org/data',excerpt:'A relevant excerpt.'}]);
});
test('A failed OpenRouter connection leaves verified search available',async t=>{
 t.mock.method(global,'fetch',async url=>String(url).includes('langsearch')?Response.json(reply):new Response('',{status:403}));
 const config={...keys};
 const errors=await require('./agent').verify(config,signal);
 assert.equal(errors.length,1);assert.match(errors[0],/OpenRouter/);
 assert.deepEqual(config,{langsearch:keys.langsearch});
});
test('Search refuses queries containing access keys before calling a provider',async t=>{
 let calls=0;
 t.mock.method(global,'fetch',async()=>{calls++;return Response.json(reply)});
 for(const prefix of ['sk-','AQ.','AIza']){
  await assert.rejects(require('./agent').search(keys.langsearch,'look up '+prefix+'x'.repeat(30),signal),/query/);
 }
 assert.equal(calls,0);
});

test('Reversed credentials fail without contacting another provider',async t=>{
 let n=0;
 t.mock.method(global,'fetch',async()=>{n++;throw Error()});
 const cfg={openrouter:credentials.langsearch,langsearch:credentials.openrouter};
 const errors=await require('./agent').verify(cfg,signal);
 assert.equal(n,0);assert.equal(errors.length,2);assert.deepEqual(cfg,{});
});
test('Only the OpenRouter key endpoint sees the token during connection',async t=>{
 t.mock.method(global,'fetch',async(url,opt)=>{
  assert.equal(url,'https://openrouter.ai/api/v1/key');assert.equal(opt.method,'GET');
  assert.equal(opt.headers.Authorization,'Bearer '+credentials.openrouter);
  return Response.json({data:{label:'test'}});
 });
 assert.deepEqual(await require('./agent').verify({openrouter:credentials.openrouter},signal),[]);
});

test('Server environment credentials stay out of status and disconnect clears browser access',async t=>{
 const server=createServer(credentials);
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 const post=(op,cookie='')=>fetch(base+'/api/'+op,{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:'{}'});
 const status=await post('status');
 assert.deepEqual(await status.json(),{nvidia:false,openrouter:true,langsearch:true});
 const cookie=status.headers.get('set-cookie').split(';')[0];
 const disconnected=await post('disconnect',cookie);
 assert.equal((await post('ask',cookie)).status,401);
 assert.deepEqual(await (await post('status',disconnected.headers.get('set-cookie').split(';')[0])).json(),{nvidia:false,openrouter:false,langsearch:false});
});

test('ICB spending ranks on actual cost and labels NIC separately',()=>{
 const {spendingRank}=require('./calculator.js');
 for(const q of ['Which ICB spent the most?','Which ICB had the highest actual cost in May 2025? Show the actual cost and distinguish it from NIC.']){
  const r=spendingRank(q);
  assert.equal(r.chart,'Actual cost');
  assert.equal(r.rows[0][0],'North East and North Cumbria');
  assert.ok(r.answer.includes('£1,662,695.67')&&r.answer.includes('£1,750,854.08'));
 }
 assert.equal(spendingRank('Which ICB had the highest total NIC?').chart,'Total NIC');
 assert.equal(spendingRank('Which ICB had the highest spend in 2026?'),null);
});
const all={...credentials,nvidia:'nvapi-'+'m'.repeat(48)};
const direct='https://integrate.api.nvidia.com/v1/chat/completions';
test('Production environment trims paste whitespace and labels malformed bindings without disclosing keys',()=>{
 const {configuredKeys}=require('./agent');
 const {status,keys}=configuredKeys({NVIDIA_API_KEY:all.nvidia,OPENROUTER_API_KEY:'  Bearer '+all.openrouter+'\n',LANGSEARCH_API_KEY:all.langsearch});
 assert.deepEqual(keys,all);assert.equal(status.nvidia,true);
 for(const k of Object.values(all))assert.ok(!JSON.stringify(status).includes(k));
 assert.equal(configuredKeys({OPENROUTER_API_KEY:all.nvidia}).status.bindings.openrouter,'check format');
 assert.throws(()=>parseTurn({question:'tell me '+all.nvidia}));
 assert.throws(()=>parseTurn({question:'hey',engine:'other'}));
 assert.throws(()=>parseTurn({question:'hey',context:{page:2,board:'invalid'}}));
});
test('Automatic route uses the NVIDIA API and local calculator, without calling OpenRouter',async t=>{
 let n=0;
 t.mock.method(global,'fetch',async(url,opt)=>{
  const body=JSON.parse(opt.body);
  assert.equal(url,direct);assert.equal(opt.headers.Authorization,'Bearer '+all.nvidia);
  assert.equal(body.model,'nvidia/nemotron-3.5-super-vl-120b-a12b');assert.equal(body.stream,false);
  assert.equal(body.models,undefined);assert.equal(body.chat_template_kwargs.enable_thinking,false);
  if(++n===1)return Response.json(tool('medvalue','Explain Surrey'));
  assert.match(body.messages.at(-1).content,/29.25%/);return replyText('<think>internal</think>Surrey.');
 });
 const r=await answer(all,{question:'Explain Surrey'},signal);
 assert.equal(n,2);assert.match(r.credit,/NVIDIA.*MEDVALUE/);assert.equal(r.answer,'Surrey.');
});
test('LangSearch and both generation endpoints cooperate on failover with no cross-provider keys',async t=>{
 const urls=[];
 t.mock.method(global,'fetch',async(url,opt)=>{
  urls.push(url);
  if(url.includes('langsearch')){assert.equal(opt.headers.Authorization,'Bearer '+all.langsearch);return Response.json(reply)}
  assert.match(opt.body,/Useful info/);
  if(url===direct){assert.equal(opt.headers.Authorization,'Bearer '+all.nvidia);return new Response('',{status:429})}
  assert.equal(opt.headers.Authorization,'Bearer '+all.openrouter);return replyText('Evidence [1].');
 });
 const r=await answer(all,{question:'Latest NHS data?'},signal);
 assert.deepEqual(urls,['https://api.langsearch.com/v1/web-search',direct,'https://openrouter.ai/api/v1/chat/completions']);
 assert.equal(r.credit,'OpenRouter · LangSearch');assert.equal(r.sources.length,1);
});
test('Forced NVIDIA does not silently change providers',async t=>{
 t.mock.method(global,'fetch',async(url,opt)=>{
  assert.equal(url,direct);
  assert.equal(typeof JSON.parse(opt.body).messages.at(-1).content,'string');
  return new Response('invalid',{status:401});
 });
 await assert.rejects(answer(all,{question:'Hello',engine:'nvidia'},signal),/NVIDIA returned HTTP 401/);
});
test('Explicit OpenRouter receives computed context and follow-up turns',async t=>{
 t.mock.method(global,'fetch',async(url,opt)=>{
  assert.ok(url.includes('openrouter.ai'));
  const {messages}=JSON.parse(opt.body);assert.match(messages[0].content,/9.25%/);
  assert.equal(messages[1].content,'Hi');return replyText('Budget.');
 });
 const r=await answer(all,parseTurn({question:'Explain this',history:[{q:'Hi',a:'Hello'}],engine:'openrouter',context:{page:3,growth:15,cut:5,duration:12}}),signal);
 assert.match(r.credit,/OpenRouter/);
});
test('An automatic search tool call can use live evidence in a second NVIDIA turn',async t=>{
 let n=0;
 t.mock.method(global,'fetch',async(url,opt)=>{
  if(++n===1)return Response.json(tool('web_search','NHSBSA'));
  if(n===2){assert.ok(url.includes('langsearch'));return Response.json(reply)}
  assert.match(opt.body,/Useful info/);return replyText('Information [1].');
 });
 const result=await answer(all,{question:'Where is NHSBSA based?'},signal);
 assert.equal(n,3);assert.equal(result.credit,'NVIDIA · LangSearch');
});
test('Live searches fail visibly on bad credentials, with zero invented citations',async t=>{
 t.mock.method(global,'fetch',async()=>new Response('error',{status:401}));
 await assert.rejects(answer(all,input,signal),/LangSearch returned HTTP 401/);
});
test('Web evidence stays available when both chat providers are down',async t=>{
 t.mock.method(global,'fetch',async url=>url.includes('langsearch')?Response.json(reply):new Response('',{status:503}));
 const result=await answer(all,input,signal);
 assert.match(result.credit,/summary unavailable/);assert.equal(result.sources.length,1);
});
test('Provider redirects fail closed with a Workers-compatible request option',async t=>{
 let count=0;
 t.mock.method(global,'fetch',async(url,options)=>{
  count++;
  assert.equal(options.redirect,'manual');
  return Response.redirect('https://example.org/redirect',302);
 });
 await assert.rejects(answer(keys,{...input,engine:'search'},signal),/LangSearch returned HTTP 302/);
 assert.equal(count,1);
});
test('Research searches once, drafts with NVIDIA and reviews with OpenRouter',async t=>{
 const hosts=[];
 t.mock.method(global,'fetch',async(url,opts)=>{
  hosts.push(new URL(url).hostname);
  if(hosts.length===1)return Response.json(reply);
  assert.match(opts.body,/Useful info/);
  if(hosts.length===2)return replyText('Draft [1]');
  assert.match(opts.body,/Draft/);
  return replyText('Reviewed [1] [42]');
 });
 const result=await answer({...keys,nvidia:'nvapi-'+'n'.repeat(48)},parseTurn({question:'How does this work?',engine:'research'}),signal);
 assert.deepEqual(hosts,['api.langsearch.com','integrate.api.nvidia.com','openrouter.ai']);
 assert.equal(result.credit,'LangSearch · NVIDIA · OpenRouter');
 assert.equal(result.answer,'Reviewed [1]');
 assert.equal(result.sources.length,1);
});
test('Research disallows screenshots and identifies a failed review',async t=>{
 assert.throws(()=>parseTurn({engine:'research',question:'Check',image:'data:image/jpeg;base64,/9j/abc'}));
 t.mock.method(global,'fetch',async url=>url.includes('langsearch')?Response.json(reply):url.includes('openrouter')?new Response('',{status:429}):replyText('Only draft [1]'));
 const r=await answer({...keys,nvidia:'nvapi-'+'n'.repeat(48)},{question:'Check',engine:'research'},signal);
 assert.match(r.credit,/Review unavailable/);
 assert.equal(r.answer,'Only draft [1]');
});
test('Power BI loads directly as the sole dashboard with an equivalent external link',()=>{
 const html=require('node:fs').readFileSync(__dirname+'/index.html','utf8');
 assert.equal(html.match(/<iframe /g)?.length,1);
 assert.doesNotMatch(html,/type="file"|id="attach"/);
 assert.match(html,/pageName=a81441d220161d59b04b/);
 const report=html.match(/<iframe [^>]*src="([^"]+)"/)?.[1];
 assert.match(report,/^https:\/\/app\.powerbi\.com\/view\?r=ey/);
 assert.equal(html.match(/id="launch" [^>]*href="([^"]+)"/)?.[1],report);
 assert.doesNotMatch(html,/id="(?:local|canvas|tabs|toggle|liveTab)"/);
 assert.match(html,/id="chat" inert aria-hidden="true"/);
 assert.match(html,/id="askLink"/);
});
test('Cursor gesture recognises both directions and rejects straight lines, partial arcs and jitter',()=>{
 const src=require('node:fs').readFileSync(__dirname+'/muve.js','utf8');
 const circle=require('node:vm').runInNewContext('('+src.slice(src.indexOf('function circleGesture'),src.indexOf('let trail=[]'))+')');
 const path=(turn=1,r=32,dt=18)=>Array.from({length:41},(_,i)=>({t:dt*i,x:150+r*Math.sin(i*turn*Math.PI/20),y:67+r*Math.cos(i*turn*Math.PI/20)}));
 assert(circle(path()));assert(circle(path(-1)));
 assert(!circle(path(.6)));assert(!circle(path(1,5)));assert(!circle(path(1,35,80)));
 assert(!circle(path().map((p,i)=>({...p,x:2*i,y:3*i}))));
});

test('Auto answers the NIC suggestion locally even with an incorrect earlier turn',async t=>{
 const outbound=t.mock.method(global,'fetch',async()=>replyText('Network interface card'));
 const worker=(await import('./worker.mjs')).default;
 const origin='https://sample.workers.dev';
 const env={NVIDIA_API_KEY:all.nvidia,OPENROUTER_API_KEY:all.openrouter,LANGSEARCH_API_KEY:all.langsearch,LIMITER:{limit:async()=>({success:true})}};
 const response=await worker.fetch(new Request(origin+'/api/ask',{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
  body:JSON.stringify({engine:'auto',question:'What does NIC mean?',history:[{q:'NIC?',a:'National Insurance contributions.'}]})
 }),env);
 assert.equal(response.status,200);
 const result=await response.json();
 assert.equal(outbound.mock.callCount(),0);
 assert.match(result.answer,/^NIC stands for Net Ingredient Cost/);
 for(const value of ['£38.03','£33,622,881.40','884,007','£36.04'])assert.ok(result.answer.includes(value));
 assert.doesNotMatch(result.answer,/insurance|network|ICB/i);
 assert.match(result.credit,/MEDVALUE/);
 assert.deepEqual(result.sources,[]);
});

test('On-device definitions handle common variations without intercepting specific queries',()=>{
 const {ask,reportDefinition}=require('./calculator');
 for(const question of ['NIC?', 'What does N.I.C. stand for?', 'Explain NIC per item', 'What’s NIC here?', 'How is NIC per item calculated?', 'Define net ingredient cost']){
  assert.match(ask(question).answer,/Net Ingredient Cost/,question);
 }
 assert.match(ask('What does ICB mean?').answer,/^ICB stands for Integrated Care Board/);
 assert.match(ask('What does NIC per tablet mean?').answer,/£1.3068/);
 assert.match(ask('What is a prescription item?').answer,/product listed/);
 assert.match(ask('NIC vs actual cost').answer,/£36.04/);
 for(const q of ['What does NIC mean in computing?', 'NIC in payroll', 'NIC per item in Surrey', 'What is NIC for Forxiga 5 mg?', 'Which ICB has the highest NIC per item?', 'Latest NIC rates', 'What does NIC mean and what is the most expensive board?']){
  assert.equal(reportDefinition(q),null,q);
 }
 assert.equal(ask('NIC per item in Surrey').b.code,'QXU');
});

test('Explicit providers receive the report definition, and web searches use prescribing context',async t=>{
 const calls=[];
 t.mock.method(global,'fetch',async(url,opt)=>{
  const body=JSON.parse(opt.body);
  calls.push(url);
  if(url.includes('langsearch')){
   assert.match(body.query,/NHSBSA.*net ingredient cost/i);
   return Response.json(reply);
  }
  assert.match(body.messages[0].content,/NIC stands for Net Ingredient Cost/);
  assert.match(body.messages[0].content,/£38.03/);
  return replyText('Net Ingredient Cost');
 });
 for(const engine of ['nvidia','openrouter','auto']){
  const r=await answer(all,{engine,question:'What does NIC mean?',web:engine==='auto'},signal);
  assert.match(r.credit,/MEDVALUE/);
 }
 assert.equal(calls.length,4);
 assert.equal(calls[0],direct);
 assert.match(calls[1],/openrouter/);
 assert.match(calls[2],/langsearch/);
});
