const assert=require('node:assert/strict');
const {ask,boards,boardTool,avg,quality,rank,budget,mix,bands,rate,findBoards,classify}=require('./calculator');
const surrey=ask('Why is Surrey Heartlands above benchmark?');
for(const b of boards){
 assert.equal(ask('Explain '+b.name).b?.code,b.code,b.name);
 assert.equal(ask('Explain '+b.code).b?.code,b.code,b.code);
}
for(const test of ['£49.16','29.25%','£38.03','37.62','29.11','£1.3068'])assert(surrey.answer.includes(test));
assert.equal(ask('Compare with Greater Manchester',surrey).c.code,'QOP');
assert.equal(ask('Compare Manchester vs Dorset').c.code,'QVV');
assert.equal(ask('Compare Manchester vs Dorset').b.code,'QOP');
assert.equal(ask('compare with Surrey',boardTool(boards.find(b=>b.code==='QVV'))).c.code,'QXU');
assert.equal(ask('why are 17 items unassigned?').type,'quality');
assert.equal(bands().rows.map(r=>r[1]).join(),'18,11,13');
assert.equal(ask('Which ICB spent the most?').rows[0][0],'North East and North Cumbria');
assert.equal(ask('Which ICB has the highest NIC per item?').rows[0][0],'Surrey Heartlands');
for(const str of ['heart failure patients','is this safe to take','June 2025','show december 2026','highest costs for 2025-03','password','metformin','Compare Surrey with Narnia','show me a pizza recipe','How many items in Dorset in 2024?','top items in Wales','what about 75% growth','budget over 0 months','10mg in Dorset','Who was the prime minister?'])assert.equal(ask(str).type,'note',str);
for(const [g,r,m,v] of [[0,0,12,'0.00%'],[5,0,12,'+5.00%'],[0,10,12,'-10.00%'],[5,10,12,'-5.50%'],[15,5,12,'+9.25%']]){
 const a=ask(g+'% item growth and '+r+'% cost reduction over '+m+' months');assert.equal(a.stats[2][1],v)
}
assert.match(ask('How many ICBs are above benchmark?').answer,/20 have/);
assert.match(ask('How many items in Greater Manchester?').answer,/44,938/);
assert.match(ask('Explain the dashboard').answer,/884,007/);
assert.match(ask('What is the cost of dapagliflozin?').answer,/31,855,877\.04/);
assert.match(ask('How many items in Dorset?').answer,/12,419/);
assert.match(ask('Show presentation shares').answer,/95\.73%/);
assert.match(ask('How much did we spend on Forxiga 10 mg?').answer,/229,975\.34/);
assert.match(ask('What if costs fall by 10% and demand rises by 5%?').answer,/5.50%/);
assert.equal(ask('What about 6 months?',budget()).m,6);
assert.equal(ask('What about 6 months?',budget()).g,5);
for(const q of ['What if we have a 10% cost increase?','show prescriptions for aspirin','What was spent on sildenafil?','25 mg tablets','what if item growth is 2.5%','what if 10% cost reduction and 5% growth in Manchester','what if we double demand?'])assert.equal(ask(q).type,'note',q);
for(const b of boards)for(const q of boardTool(b).next.slice(0,2))assert.notEqual(ask(q,boardTool(b)).type,'note',q)
for(const v of [mix(''),quality(),bands(),budget(),rank('most')])for(const q of v.next.slice(0,2))assert.notEqual(ask(q,v).type,'note',q)
assert.match(ask('Tell me more about that',ask('Show national totals')).answer,/Rates use the sum/);
assert.match(ask('How was this calculated?',surrey).answer,/8,138/);
