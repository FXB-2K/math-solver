import {online,cloudCall,logView} from './archive.js?v=nw9';
import {printTools} from './print.js?v=10';
const $=id=>document.getElementById(id);
function node(tag,text='',cls=''){const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;}
function btn(text,click){const b=node('button',text,'soft');b.type='button';b.onclick=click;return b;}
const clean=v=>String(v||'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/?(b|em|span)(\s[^>]*)?>/g,'').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&').trim();
export const worksheet=(q,y)=>({title:y+' 年 · 第 '+q.no+' 题　'+q.title,figure:q.figure,stem:clean(q.stem),ans:clean(q.ans),steps:q.steps.map(clean),numbered:true,facts:(q.fxs||[]).map(clean)});
const legacy='https://fxb-2k.github.io/math-solver/index.html?app=1&tab=tiku';
async function read(path){
 const res=await fetch(path,{credentials:'omit'});if(!res.ok)throw Error('题库暂时不可用，请稍后重试。');return res.json();
}
export function library({loadMath,clearMath,typeset}){
 const pane=$('book'),list=$('leaves'),tools=$('bookTools'),pick=$('edition'),hint=$('bookHint'),bar=$('bookBar');
 new ResizeObserver(()=>pane.style.setProperty('--shelf',(bar.offsetHeight+12)+'px')).observe(bar);
 let serial=0,observer,current,mocks,kind,visibility;
 const dwell=new Map();
 // Loaded or prefetched pages are not visits. Only count visible content after a short pause.
 function watchReading(){
  if(!online()||!pane.open)return;
  const seen=new WeakSet();
  visibility=new IntersectionObserver(entries=>{
   for(const {target:card,isIntersecting} of entries){
    clearTimeout(dwell.get(card));dwell.delete(card);
    if(!isIntersecting||seen.has(card))continue;
    const check=()=>{
     dwell.delete(card);
     if(!card.isConnected||!pane.open)return;
     const rect=card.getBoundingClientRect(),lo=bar.getBoundingClientRect().bottom;
     if(Math.min(rect.bottom,innerHeight)-Math.max(lo,rect.top)<55)return;
     if(document.hidden||card.querySelector('img[hidden]')){
      dwell.set(card,setTimeout(check,650));return;
     }
     seen.add(card);logView(card.dataset.visit);
    };
    dwell.set(card,setTimeout(check,750));
   }
  },{root:pane,rootMargin:'-'+(bar.offsetHeight+45)+'px 0px -55px 0px'});
  for(const card of list.children)visibility.observe(card);
 }
 // The public legacy site receives no account identifiers or credentials.
 let channel,channelId;
 window.addEventListener('pagehide',()=>channel?.close());
 for(const a of document.querySelectorAll('.legacyLink')){
  a.href=legacy;if(window.NoWorries)a.target='_self';
  a.addEventListener('click',()=>{
   if(!online())return;
   logView('math:legacy');
   if(window.NoWorries||!window.BroadcastChannel)return;
   if(!channel){
    channelId=crypto.randomUUID();
    channel=new BroadcastChannel('nw-reader-'+channelId);
    channel.onmessage=({data})=>{
     if(typeof data==='string'&&/^(math|english|politics):20\d\d:[a-z0-9]{1,8}$/.test(data))logView(data);
    };
   }
   a.href=legacy+'#nw-reader='+channelId;
  });
 }
 function clear(){
  visibility?.disconnect();for(const timer of dwell.values())clearTimeout(timer);dwell.clear();
  ++serial;observer?.disconnect();clearMath(list);list.replaceChildren();tools.replaceChildren();
  hint.textContent='';pane.scrollTop=0;
 }
 pane.onclose=()=>{clear();document.documentElement.classList.remove('inBook');};
 $('bookExit').onclick=()=>pane.close();
 $('bookTop').onclick=()=>pane.scrollTop=0;
 $('bookReal').onclick=()=>open('real');
 $('bookMock').onclick=()=>open('mock');
 $('realEntry').onclick=()=>open('real');
 $('mockEntry').onclick=()=>open('mock');
 $('loginRead').onclick=()=>open('real');
 pick.onchange=()=>show();
 async function open(type,y,n){
  clear();kind=type;pick.replaceChildren();pick.hidden=true;
  if(!pane.open){pane.showModal();document.documentElement.classList.add('inBook');}
  const id=serial;
  $('bookReal').setAttribute('aria-pressed',type==='real');
  $('bookMock').setAttribute('aria-pressed',type==='mock');
  if(type==='mock'&&!online()){
   hint.textContent='模拟卷仅限已登录的云端成员。请先联网登录，再打开「模拟卷」。';
   tools.append(btn('返回登录',()=>pane.close()));return;
  }
  hint.textContent='正在打开题库…';
  try{
   if(type==='real'){
    loadMath();
    const index=await read('../data/math/index.json');
    if(id!==serial)return;
    const years=[...new Set(index.items.map(q=>q.y))].sort((a,b)=>b-a);
    for(const value of years)pick.add(new Option(value+' 年数学二',value));
    if(years.includes(+y))pick.value=y;
   }else{
    mocks=await read('papers.json');
    if(id!==serial)return;
    for(const v of mocks.sort((a,b)=>+b.code.slice(0,2)-Number(a.code.slice(0,2))))pick.add(new Option(v.title,v.code));
   }
   pick.hidden=false;await show(n);
  }catch(e){if(serial===id)hint.textContent=e.message;}
 }
 async function show(n){
  clear();const id=serial;
  hint.textContent='正在加载…';current=pick.value;
  try{
   if(kind==='mock')return mock(mocks.find(v=>v.code===current),id);
   const {qs,y}=await read('../data/math/y'+current+'.json?v=10');
   if(id!==serial)return;
   const rows=qs.map(q=>worksheet(q,y)),checks=[];
   hint.textContent=(y>=2024?'仅收录第 17–22 题':'共 '+rows.length+' 题')+' · 向下滑动连看，解析不调用 AI。勾选后仅导出选中题目。';
   if(n)hint.textContent='已定位到第 '+Number(n)+' 题。使用题目下方按钮可单独导出，顶部按钮可导出所选题目。';
   const all=btn('收起解析',()=>{
    const expand=all.textContent==='展开解析';
    list.querySelectorAll('details').forEach(d=>d.open=expand);
    all.textContent=expand?'收起解析':'展开解析';
   });
   const only=node('input'),label=node('label');only.type='checkbox';label.append(only,'只导出题目');
   const count=btn('整卷',()=>{checks.forEach(c=>c.checked=false);sync();});
   function sync(){const total=checks.filter(c=>c.checked).length;count.textContent=total?'清除已选 '+total:'整卷 '+rows.length+' 题';count.disabled=!total;}
   const jump=node('select');jump.setAttribute('aria-label','跳转题号');
   jump.add(new Option('跳题',''));
   jump.onchange=()=>{if(jump.value)$(jump.value).scrollIntoView();jump.value='';};
   tools.append(jump,all,count,label,printTools(()=>{
    const items=rows.filter((_,i)=>checks[i].checked);
    return {title:y+' 年数学二 · '+(only.checked?'练习':'题目与解析'),items:items.length?items:rows,only:only.checked};
   }));
   for(const [i,q] of qs.entries()){
    const row=rows[i],card=node('article','','leaf'),head=node('div','','leafHead');
    card.dataset.visit='math:'+y+':'+q.no;card.id='sheet-'+q.no;jump.add(new Option('第 '+q.no+' 题',card.id));
    const label=node('label'),c=node('input');c.type='checkbox';c.onchange=sync;checks.push(c);
    c.checked=String(n)===String(q.no);
    label.append(c,'第 '+q.no+' 题');head.append(label,node('small',q.sec+' · '+q.pts+' 分'));
    card.append(head,node('h3',q.title),node('div',row.stem,'leafStem'));
    if(row.figure)card.append(NWFigures.render(row.figure));
    const notes=node('details');notes.open=true;
    notes.append(node('summary','答案与分步解析'),node('div',row.ans,'leafAnswer'));
    for(const [i,s] of row.steps.entries()){
     const line=node('div','','leafStep');line.append(node('b',String(i+1).padStart(2,'0')),node('div',s));notes.append(line);
    }
    if(row.facts.length)notes.append(node('div','相关公式\n'+row.facts.join('\n'),'leafFacts'));
    card.append(notes,printTools(()=>({title:y+' 年数学二 第 '+q.no+' 题',items:[row],only:only.checked})));
    list.append(card);
   }
   sync();
   if(online())logView('math:book');
   for(let tries=0;!window.MathJax?.startup?.promise&&tries<100&&serial===id;tries++)await new Promise(ok=>setTimeout(ok,80));
   if(serial!==id)return;
   if(!window.MathJax?.typesetPromise)await window.MathJax?.startup?.promise;
   if(!window.MathJax?.typesetPromise){hint.textContent='公式组件未就绪，请重试。';return;}
   for(const card of list.children){
    if(id!==serial)return;
    await typeset(card);
    for(const math of card.querySelectorAll('mjx-container')){
     const svg=math.querySelector('svg');
     if(svg&&svg.clientWidth>math.clientWidth&&math.clientWidth>0){
      math.style.fontSize=Math.max(.78,(math.clientWidth-2)/svg.clientWidth)+'em';
      if(math.scrollWidth>math.clientWidth+1)math.classList.add('longMath');
     }
    }
    if(n&&card.id==='sheet-'+n)card.scrollIntoView();
    await new Promise(ok=>setTimeout(ok,0));
   }
   if(serial===id)watchReading();
  }catch(e){if(id===serial)hint.textContent=e.message;}
 }
 function mock(v,id){
  const rows=[],clips=[],checks=[];
  const selected=btn('整卷',()=>{clips.length=0;checks.forEach(c=>c.checked=false);sync();});
  const preview=node('div','','clips');
  const jump=node('select');jump.setAttribute('aria-label','卷面跳页');
  jump.add(new Option('跳页',''));jump.onchange=()=>{if(jump.value)$(jump.value).scrollIntoView();jump.value='';};
  const name=i=>(i<v.split?'试题 '+(i+1):'解析 '+(i-v.split+1));
  function sync(){
   const n=checks.filter(c=>c.checked).length+clips.length;
   selected.disabled=!n;selected.textContent=n?'清除已选 '+n:'整卷 '+rows.length+' 页';
   preview.replaceChildren();
   clips.forEach((r,i)=>preview.append(btn(name(r.idx)+' 选段 ×',()=>{clips.splice(i,1);sync();})));
  }
  hint.textContent='原卷 '+v.split+' 页 · 解析 '+(v.pages.length-v.split)+' 页。默认导出整卷，也可勾页或添加题目和解析选段。';
  tools.append(btn('试题',()=>list.firstElementChild.scrollIntoView()),btn('解析',()=>list.children[v.split].scrollIntoView()),jump,selected,
   printTools(()=>{
    const items=[...rows.filter((_,i)=>checks[i].checked),...clips].sort((a,b)=>a.idx-b.idx);
    return {title:v.title+' 数学二',items:items.length?items:rows};
   }),preview);
  observer=new IntersectionObserver(events=>{
   for(const entry of events)if(entry.isIntersecting){
    const row=rows[Number(entry.target.dataset.idx)];
    if(row&&serial===id){observer.unobserve(entry.target);row.read().catch(()=>{});}
   }
  },{root:pane,rootMargin:'480px 0px'});
  for(const [idx,[w,h]] of v.pages.entries()){
   const leaf=node('article','','leaf facsimile'),head=node('div','','leafHead'),check=node('input'),label=node('label');
   leaf.dataset.visit='math:mock:'+v.code+':'+(idx<v.split?'q:'+(idx+1):'a:'+(idx-v.split+1));
   leaf.dataset.idx=idx;leaf.id='scan-'+idx;jump.add(new Option(name(idx),leaf.id));
   check.type='checkbox';checks.push(check);check.onchange=sync;
   label.append(check,name(idx));head.append(label,node('small',v.title));
   const photo=node('div','','scanPage'),img=node('img'),note=node('div','正在载入卷面…','scanNote');
   img.width=w;img.height=h;img.alt=name(idx);photo.style.aspectRatio=w+'/'+h;img.hidden=true;photo.append(img,note);
   let pending;
   const row={idx,read(){
    if(serial!==id||!online())return Promise.reject(Error('请重新登录后再打开试卷。'));
    if(pending)return pending;
    pending=cloudCall('/paper',{page:v.code+'-'+(idx+1)}).then(({jpg})=>{
     if(id!==serial||!online()||!jpg)throw Error('请重新打开试卷。');
     img.src='data:image/jpeg;base64,'+jpg;img.hidden=false;note.hidden=true;return img.src;
    }).catch(e=>{
     pending=null;note.replaceChildren(node('div',e.message),btn('重新载入',()=>row.read().catch(()=>{})));throw e;
    });
    return pending;
   }};
   rows.push(row);
   const edit=node('div','','cropTools'),shade=node('div','','cropShade');
   edit.hidden=shade.hidden=true;photo.append(shade);
   function range(value,text){
    const r=node('input');r.type='range';r.min=0;r.max=1000;r.value=value;
    r.setAttribute('aria-label',text);r.oninput=()=>draw(r);
    const lbl=node('label',text);lbl.append(r);edit.append(lbl);return r;
   }
   const from=range(0,'上边界'),to=range(1000,'下边界');
   function draw(r){
    if(+from.value+15>+to.value){if(r===from)from.value=+to.value-15;else to.value=+from.value+15;}
    shade.style.top=from.value/10+'%';shade.style.bottom=(1000-to.value)/10+'%';
   }
   const toggle=btn('框选本页',()=>{
    if(photo.classList.contains('zoomScan'))zoom.click();
    edit.hidden=shade.hidden=!edit.hidden;draw();toggle.textContent=edit.hidden?'框选本页':'取消框选';
   });
   edit.append(btn('加入导出',()=>{
    clips.push({...row,crop:[from.value/1000,to.value/1000]});toggle.click();sync();
   }));
   const zoom=btn('放大',()=>{
    if(!edit.hidden)toggle.click();
    const on=photo.classList.toggle('zoomScan');zoom.textContent=on?'还原':'放大';
   });
   head.append(zoom,toggle);leaf.append(head,photo,edit);list.append(leaf);observer.observe(leaf);
  }
  sync();watchReading();
 }
 const query=new URLSearchParams(location.search);
 if(query.has('book'))open('real',query.get('book'),query.get('q'));
 return open;
}
