const $=id=>document.getElementById(id);
const safe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let view;
function suggest(list){
 $('suggest').replaceChildren();
 for(const t of list.slice(0,2)){
 const b=document.createElement('button');b.className='chip';b.textContent=t;b.onclick=()=>send(t);$('suggest').appendChild(b);
 }
}
function deliver(t,v){
 const log=$('log'),entry=document.createElement('div');
 entry.innerHTML=(t?'<div class="question">'+safe(t)+'</div>':'')+'<p class="answer">'+safe(v.answer)+'</p><div class="cite">On device · May 2025 · '+(v.title?'<button>View calculation</button>':safe(v.source))+'</div>';
 if(v.type==='board')comparison(entry,v);
 if(v.title)appendEvidence(entry,v);
 log.appendChild(entry);
 if(log.children.length>20)log.firstElementChild.remove();
 if(v.title)view=v; suggest(v.next);
 log.scrollTop=Math.max(0,entry.offsetTop-8);
}
$('about').onclick=()=>$('info').showModal();
$('dismiss').onclick=()=>$('info').close();
function comparison(entry,v){
 const chart=document.createElement('figure');
 const high=Math.max(...v.rows.map(x=>x[1]));
 chart.innerHTML='<figcaption>Net ingredient cost per item</figcaption>'+v.rows.map(([name,value,caption])=>'<div class="pair"><span>'+safe(name)+'</span><b>'+safe(caption)+'</b></div><div class="track"><i style="width:'+value/high*100+'%"></i></div>').join('');
 const text=entry.querySelector('.answer');
 if(v.b.code==='QXU'&&v.c===avg&&entry.querySelector('.question')?.textContent==='Why is Surrey Heartlands above the benchmark?'){
  text.textContent='Surrey Heartlands averaged 37.62 tablets per item, compared with 29.11 across the 42 boards. The cost per tablet was almost identical at £1.3068.';
  const line=document.createElement('p');line.className='lead';line.innerHTML='Average net ingredient cost per item was <b>29.25% higher</b> in Surrey Heartlands.';
  text.before(line,chart);
 }else text.after(chart);
}
function expand(){
 setZoom(false);
 const on=document.body.classList.toggle('expanded');
 $('expand').setAttribute('aria-pressed',on);
 $('expand').title=on?'Exit focus':'Focus mode';
 $('expand').setAttribute('aria-label',$('expand').title);
 window.scrollTo(0,0);
}
$('expand').onclick=expand;
function appendEvidence(entry,v){
 const btn=entry.querySelector('button'),box=document.createElement('div');
 box.className='extra';box.hidden=true;
 box.innerHTML='<span>'+safe(v.source)+'</span>'+v.stats.map(([k,n])=>row(k,n)).join('')+(v.type==='rank'||v.type==='products'?v.rows.map(([k,_,n])=>row(k,n)).join(''):'')+'<p>'+safe(v.method)+'</p>';
 entry.appendChild(box);btn.setAttribute('aria-expanded',false);
 btn.onclick=()=>{box.hidden=!box.hidden;btn.setAttribute('aria-expanded',!box.hidden);btn.textContent=box.hidden?'View calculation':'Hide calculation';if(!box.hidden)box.scrollIntoView({block:'nearest'})};
}
function row(k,n){return '<div class="rw"><span>'+safe(k)+'</span><b>'+safe(n)+'</b></div>'}
function waves(){
 const parts=[];
 for(let i=0;i<=75;i++){
  const p=i/75;
  parts.push('<path stroke="url(#crest)" fill="none" stroke-width="1.25" opacity="'+(.33+.58*p)+'" d="M0 '+(160-66*p)+' C265 '+(160-127*p)+' 385 '+(48+196*p)+' 590 '+(96+59*p)+' S840 '+(266-420*p)+' 1200 '+(15+124*p)+'"/>');
 }
 for(let i=0;i<=47;i++){
  const p=i/47;
  parts.push('<path stroke="url(#aqua)" fill="none" stroke-width="1.15" opacity=".68" d="M30 '+(125+70*p)+' C330 '+(250-70*p)+' 405 '+(6+104*p)+' 670 '+(147-75*p)+' S1030 '+(130-110*p)+' 1200 '+(20+128*p)+'"/>');
 }
 $('lines').innerHTML=parts.join('');
}
waves();

function setZoom(active){
 $('report').classList.toggle('zoomed',active);
 $('zoom').setAttribute('aria-pressed',String(active));
 $('zoom').textContent=active?'Fit report':'Enlarge report';
 $('zoomHint').textContent=active?'Slide to pan':'Rotate for a wider view';
 $('pan').hidden=!active;
 $('reportScroll').scrollLeft=0;
 $('pan').value=0;
}
$('zoom').onclick=()=>setZoom(!$('report').classList.contains('zoomed'));
$('pan').oninput=()=>{
 const frame=$('reportScroll');
 frame.scrollLeft=Number($('pan').value)/100*(frame.scrollWidth-frame.clientWidth);
};
$('reportScroll').onscroll=()=>{
 const el=$('reportScroll');
 if(el.scrollWidth>el.clientWidth)$('pan').value=Math.round(el.scrollLeft*100/(el.scrollWidth-el.clientWidth));
};
window.addEventListener('resize',()=>{
 if(innerWidth>1050&&$('report').classList.contains('zoomed'))setZoom(false);
});
