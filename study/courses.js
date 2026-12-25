import {worksheet} from './book.js?v=nw10';
import {printTools} from './print.js?v=10';
import {state,mark,notify,cloudCall,logView} from './archive.js?v=nw9';
import {solveQuestions,structured} from './teacher.js?v=nw9';
import {fingerprint,lookup,reused,store} from './journal.js?v=nw9';

const $=id=>document.getElementById(id);
const subjects={math:'数学二',english:'英语二',politics:'政治'};
const indexes={},downloads=new Map();
const keyOf=(subject,q)=>[subject,q.y,q.no??q.id].join(':');
const titleOf=q=>q.no?'第 '+q.no+' 题 · '+q.title:q.title;
const clean=v=>String(v||'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/?(b|em|span)(\s[^>]*)?>/g,'').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&').trim();
const fullStem=q=>clean(q.stem)+(q.figure?.description?'\n图示说明：'+clean(q.figure.description):'');
function chartText(q){
 if(!q.chart)return '';
 const caption=q.figure?.title||'图表数据';
 return '\n'+caption+(q.chartEstimate?'（估读值，请按原图描述趋势）':'')+'\n'+
   q.chart.map(([label,n,unit])=>label+'  '+(q.chartEstimate?'约 ':'')+n+(unit||'%')).join('\n');
}
function el(tag,text='',cls=''){
 const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;
}
function button(label,click,cls='soft'){
 const b=el('button',label,cls);b.type='button';b.onclick=click;return b;
}
function details(title,text){
 const d=el('details');d.append(el('summary',title));
 if(text)d.append(el('div',text,'copy'));
 return d;
}
async function load(sub,path){
 const url='../data/'+sub+'/'+path+'.json?v=10';
 if(!downloads.has(url)){
   downloads.set(url,fetch(url,{credentials:'omit'}).then(r=>{
     if(!r.ok)throw Error();return r.json();
   }).catch(()=>{downloads.delete(url);throw Error('未能载入公开题库，请检查网络，重新选择科目。');}));
 }
 return downloads.get(url);
}
function studyControls(id){
 const row=el('div','','flex');
 const star=button('',()=>{mark(id,'star');sync();});
 const review=button('',()=>{mark(id,state.records[id]?.wrong?'done':'review');sync();});
 const done=button('已学会',()=>{mark(id,'done');sync();},'plain');
 function sync(){
   const record=state.records[id];
   star.textContent=record?.star?'取消收藏':'收藏';
   review.textContent=record?.wrong?'移出待巩固':'加入待巩固';
   done.textContent=record?.due>Date.now()?'已学会 ✓':'已学会';
 }
 row.append(star,review,done);sync();return {row,sync};
}
function exercise(id,options,answer,explanation,after){
 const box=el('div','','exercise'),many=answer.length>1;
 if(options.every(o=>!o[1]))box.classList.add('compact');
 const feedback=el('div','','copy');
 const inputs=[];
 const group=id||'generated-quiz';
 for(const [letter,label] of options){
   const line=el('label'),input=el('input');
   input.type=many?'checkbox':'radio';input.name=group;input.value=letter;
   line.append(input,letter+(label?'　'+label:''));inputs.push(input);box.append(line);
 }
 const check=button('核对答案',()=>{
   const choice=inputs.filter(i=>i.checked).map(i=>i.value).sort().join('');
   if(!choice){feedback.textContent='请先选择答案。';return;}
   const right=choice===answer.split('').sort().join('');
   if(id)mark(id,right?'right':'miss');
   feedback.className='copy '+(right?'correct':'warn');
   feedback.textContent=(right?'回答正确':'参考答案为 '+answer+(id?'，已加入错题。':'。'))+'\n'+explanation;
   check.hidden=true;inputs.forEach(i=>i.disabled=true);
   after?.();
   const retry=button('重新练习',()=>{
     retry.remove();feedback.textContent='';check.hidden=false;
     inputs.forEach(i=>{i.checked=false;i.disabled=false;});
   },'plain');
   box.append(retry);
 });
 box.append(check,feedback);return box;
}
function normalized(s){
 return s.normalize('NFKC').toLowerCase().replace(/\\(?:displaystyle|big|left|right|quad|qquad)/g,'')
   .replace(/\\(?:dfrac|tfrac)/g,'frac').replace(/\\leq?|≤/g,'≤').replace(/\\geq?|≥/g,'≥')
   .replace(/\\iint/g,'∬').replace(/\\int/g,'∫').replace(/[^\p{L}\p{N}+=<>∫∬≤≥-]/gu,'');
}
function pairs(s){
 const result=new Set();
 for(let i=0;i<s.length-1;i++)result.add(s.slice(i,i+2));
 return result;
}
export function courses({openBook,run,setQuestion,typeset,clearMath,reading,attach,detach,community}){
 let sub='math',mode='quick',serial=0;
 const year=$('year'),find=$('find'),paper=$('paper'),material=$('material');
 const years={},queries={},selected={};
 const bank=()=>mode==='browse';
 let lastInput='math';
 async function match(text){
   const s=sub,box=$('candidates'),needle=normalized(text);
   detach();box.hidden=false;box.textContent='正在对照本站历年真题…';
   if(needle.length<4){box.textContent='请再补充一些题干信息。';return;}
   const all=await index(s),years=[...new Set(all.map(q=>q.y))];
   const results=await Promise.allSettled(years.map(y=>load(s,'y'+y)));
   const tokens=pairs(needle),matches=[];
   for(const result of results){
     if(result.status!=='fulfilled')continue;
     const {y,qs}=result.value;
     for(const q of qs){
       const full=normalized(clean(q.stem)),hay=pairs(full);
       let overlap=0;
       for(const token of tokens)if(hay.has(token))overlap++;
       const exact=full===needle;
       const score=exact?2:2*overlap/(hay.size+tokens.size);
       if(score>=.32)matches.push({score,q,y,exact});
     }
   }
   matches.sort((a,b)=>b.score-a.score);
   const misses=results.filter(r=>r.status==='rejected').length;
   box.textContent=(misses?misses+' 个年份暂未载入。':'')+(matches.length?'按题干相似度列出，请核对数字和条件后再引用。':'暂无相似题，可直接发送给 DeepSeek。');
   for(const {q,y,exact} of matches.slice(0,3)){
     const name=y+' 年'+subjects[s]+' · 第 '+q.no+' 题';
     const ref=[name,fullStem(q),'参考答案：'+clean(q.ans),...q.steps.map(clean)].join('\n');
     const d=details(name+(exact?' · 文字相似':' · 候选'),clean(q.stem));
     if(q.figure)d.append(NWFigures.render(q.figure));
     d.open=exact;
     d.append(button('引用这道题的解析',()=>{
       attach(name,ref);mark([s,y,q.no].join(':'),'view');
     }));
     box.append(d);
   }
   await typeset(box).catch(()=>{});
 }
 function nav(){
   const mine=sub==='mine';
   $('realEntry').hidden=$('mockEntry').hidden=$('pageTurn').hidden=sub!=='math';
   $('course').hidden=mine;$('mine').hidden=!mine;
   for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(sub===b.dataset.tab));
   $('quick').textContent=sub==='english'?'拍照与精读':'拍照与输入';
   $('mathExample').hidden=sub!=='math'||bank();
   $('focusText').textContent={
     math:'数学二 · 逐步推演，核对每一步计算',
     english:'英语二 · 拆解长难句，读懂语境和表达',
     politics:'政治 · 回看历年考点，练习答题要点',
     mine:'个人档案 · 学习进度与今日复习'
   }[sub];
   $('quick').setAttribute('aria-pressed',String(!bank()));$('browse').setAttribute('aria-pressed',String(bank()));
   $('bank').hidden=!bank();$('reader').hidden=sub!=='english'||bank();
   $('photoInput').hidden=bank()||sub==='english';
   $('depthRow').hidden=sub!=='math';
   $('answer').hidden=mine||bank()||sub==='english'||!$('result').textContent||$('answer').dataset.subject!==sub;
 }
 async function index(s){
   if(!indexes[s])indexes[s]=(await load(s,'index')).items;
   return indexes[s];
 }
 async function visit(s,m,target){
   sub=s;mode=m;notify();nav();logView(s+':'+m);
   if((s==='math'||s==='politics')&&!bank()){
     if(s!==lastInput){detach();$('match').disabled=$('go').disabled||(!$('batch').hidden&&$('questions').querySelectorAll('input:checked').length!==1);}
     lastInput=s;
   }
   const token=++serial;
   if(sub==='mine'){await refresh();return;}
   if(!bank())return;
   $('bankTitle').textContent=subjects[s]+'真题';
   $('frequency').hidden=true;$('frequency').open=false;$('frequent').replaceChildren();
   $('scope').textContent='本站公开题库';
   clearMath(material);material.textContent='正在载入题库…';
   year.replaceChildren();paper.replaceChildren();$('coverage').textContent='';
   find.placeholder=s==='english'?'检索篇名或题型':'考点、标题或题号';
   find.value=target?'':queries[s]||'';
   try{
     const all=await index(s);
     if(token!==serial)return;
     const values=[...new Set(all.map(q=>q.y))].sort((a,b)=>b-a);
     if(s!=='english'){
       const totals=new Map();
       for(const q of all)for(const tag of new Set(q.topics))totals.set(tag,(totals.get(tag)||0)+1);
       $('frequency').hidden=false;
       for(const [tag,n] of [...totals].sort((a,b)=>b[1]-a[1]).slice(0,16)){
         $('frequent').append(button(tag+' · '+n+' 题',()=>{
           year.value='';find.value=tag;$('frequency').open=false;filter(null,tag);
         },'tag'));
       }
     }
     year.add(new Option('全部年份',''));
     values.forEach(y=>year.add(new Option(y+' 年',y)));
     year.value=target?.split(':')[1]??years[s]??String(values[0]);
     filter(target);
   }catch(e){if(token===serial)material.textContent=e.message;}
 }
 function filter(target,exactTag){
     const s=sub;
   if(!indexes[s]||!bank()||!year.options.length)return;
   const search=find.value.trim().toLowerCase().split(/\s+/);
   queries[s]=find.value;years[s]=year.value;
   const list=indexes[s].filter(q=>{
     if(year.value&&q.y!==Number(year.value))return false;
     if(exactTag)return q.topics.includes(exactTag);
     const text=[q.y,q.title,q.short,q.sec,q.type,...(q.topics||[])].join(' ').toLowerCase();
     return search.every(w=>/^(?:第)?\d{1,2}题?$/.test(w)?q.no===parseInt(w.replace('第','')):text.includes(w));
   }).sort((a,b)=>b.y-a.y);
   paper.replaceChildren();
   for(const q of list)paper.add(new Option(q.y+' · '+titleOf(q),keyOf(s,q)));
   const chosen=target?.split(':').slice(0,3).join(':')||selected[s];
   if(list.some(q=>keyOf(s,q)===chosen))paper.value=chosen;
   $('scope').textContent='本站公开题库 · '+indexes[s].length+(s==='english'?' 节':' 题');
   $('coverage').textContent='匹配 '+list.length+' 项。'+(s==='math'?'2024、2025 年仅收录第 17–22 题。':s==='politics'?'按当年语境复习，时政及表述以最新大纲为准。':'2010–2024 年，译文和解析仅供参考。');
   display(target);
 }
 async function display(target){
   const s=sub,id=paper.value,token=++serial;
   clearMath(material);material.replaceChildren();
   $('prevQ').disabled=paper.selectedIndex<=0;
   $('nextQ').disabled=paper.selectedIndex===paper.options.length-1;
   if(!id){material.textContent='没有匹配项，请缩短关键词或选择全部年份。';return;}
   selected[s]=id;
   const [,y,no]=id.split(':');
   try{
     const raw=await load(s,'y'+y);
     if(serial!==token)return;
     const q=(raw.qs||raw.sections).find(x=>String(x.no??x.id)===no);
     if(!q)throw Error('没有找到该题的正文。');
     $('reader').hidden=true;
     const source=y+' 年'+subjects[s]+' · '+(q.short||'第 '+q.no+' 题');
     material.append(el('h3',source),el('small',q.title+' · '+q.pts+' 分'));
     const tools=studyControls(id);
     const info={subject:s,source:id+' · '+source,question:q.stem?fullStem(q):q.chart?q.dir+chartText(q):clean(q.title||source),answer:clean(q.ans)};
     tools.row.append(button('反馈此题',()=>community.feedback(info)),button('发到广场',()=>community.post(info)));
     material.append(tools.row);
     logView(id);
     if(!$('cloudTools').hidden&&!$('syncNow').disabled){
       const shared=el('div');material.append(shared);
       cloudCall('/shared',{id}).then(async data=>{
         if(!data.solution||token!==serial)return;
         shared.append(details('共享解析 · '+data.label+' · 查看免费',data.solution));
         await typeset(shared);
       }).catch(()=>{});
     }
     if(s==='english')english(q,id,source);
     else question(q,id,source,tools);
     if(target&&target.split(':').length===4){
       const exerciseNode=document.getElementById('item-'+target);
       if(exerciseNode){exerciseNode.open=true;exerciseNode.scrollIntoView({block:'start'});}
     }
     await typeset(material).catch(()=>{});
   }catch(e){if(serial===token)material.textContent=e.message;}
 }
 function question(q,id,source,tools){
   const subject=sub;
   const stem=fullStem(q),ans=clean(q.ans),steps=q.steps.map(clean);
   const topics=el('div','','flex');
   for(const topic of q.topics){
     topics.append(button(topic,()=>{year.value='';find.value=topic;filter(null,topic);$('bank').scrollIntoView();},'tag'));
   }
   material.append(topics,el('div',clean(q.stem),'sourceText'));
   if(q.figure){
     material.append(NWFigures.render(q.figure));
     if(q.figure.description)material.append(details('查看图示文字说明',clean(q.figure.description)));
   }
   const match=ans.match(/^(?:答案)?\s*[（(]?([ABCD]{1,4})/);
   if(['单选','多选','选择'].includes(q.sec)&&match){
     material.append(exercise(id,['A','B','C','D'].map(x=>[x,'']),match[1],'',tools.sync));
   }
   const reference=source+'\n'+stem+'\n参考答案：'+ans+'\n题库解析：\n'+steps.join('\n');
   const actions=el('div','','flex');
   {
     actions.append(button('带解析去解题',()=>{
       const old=lastInput;lastInput=subject;
       if(!setQuestion(stem,source,reference,q.figure)){lastInput=old;return;}
       mark(id,'view');visit(subject,'quick');$('review').scrollIntoView();
     },'primary'));
     actions.append(button('仅填入原题',()=>{
       if(!setQuestion(stem,'','',q.figure))return;
       mark(id,'view');visit(subject,'quick');$('review').scrollIntoView();
     }));
   }
   if(subject==='math'){
     material.append(printTools(()=>({title:source,items:[{...worksheet(q,id.split(':')[1]),steps:[...steps]}]})));
     tools.row.append(button('从本题连看',()=>openBook('real',id.split(':')[1],q.no)));
   }
   const notes=details('查看题库答案与解析',ans);
   notes.ontoggle=()=>{if(notes.open)mark(id,'view');};
   for(const [i,step] of steps.entries()){
     const line=el('div','','step');
     line.append(el('b','第 '+(i+1)+' 步'),el('div',step,'copy'));
     const extra=el('div','','copy');
     const expand=button(subject==='math'?'AI 展开本步草稿':'AI 解释这一点',()=>run(async()=>{
       if(extra.dataset.ready){extra.hidden=!extra.hidden;return;}
       extra.textContent='';
       await solveQuestions(JSON.stringify({来源:source,题目:stem,前一步:steps[i-1],本步:step}),0,part=>extra.append(part),
         {source,label:'第 '+(i+1)+' 步 · '+(subject==='math'?'草稿':'考点'),instruction:subject==='math'?'仅解释本步。列出所用公式和成立条件，再像写草稿一样逐行代入，每行只做一次变形并验算。发现错误请指出。':'解释本条考点与题干的对应关系，区分史实与推断，不编造出处。'});
       if(subject==='math')steps[i]=step+'\n补充草稿\n'+extra.textContent;
       extra.dataset.ready='yes';await typeset(extra);
     }),'plain');
     if(subject==='math')expand.textContent+=' · 按量计费';
     line.append(expand,extra);notes.append(line);
   }
   const facts=(q.fxs||[]).map(clean);
   if(facts.length)notes.append(details(subject==='math'?'相关公式':'知识点',facts.join('\n')));
   if(q.kp?.length)notes.append(details('题库整理的答题要点 · 非官方评分标准',q.kp.map(k=>k[0]).join('\n')));
   const generated=el('div');
   actions.append(button('AI 举一反三',()=>run(async()=>{
     const quizId=await fingerprint(['quiz',id,reference]),cached=lookup(quizId);
     const quiz=cached?.quiz||await structured('参考题干和题库解析，原创一道同考点单选练习，确保仅一项正确。不要复制题干或冒充真题。输出 {"stem":"题干","options":["选项内容","选项内容","选项内容","选项内容"],"answer":"B","why":"详细理由"}。数学公式用 $...$。',reference);
     if(!quiz||!quiz.stem||!Array.isArray(quiz.options)||quiz.options.length!==4||! /^[A-D]$/.test(quiz.answer)||!quiz.why)throw Error('生成题格式不完整，请重试。');
     if(cached)reused(cached);
     else store({id:quizId,subject,source,kind:'quiz',label:'举一反三',title:quiz.stem,quiz,text:quiz.options.map((v,i)=>'ABCD'[i]+' '+v).join('\n')+'\n参考答案 '+quiz.answer+'\n'+quiz.why});
     clearMath(generated);generated.replaceChildren(el('h3','AI 原创练习 · 请核对'),el('div',quiz.stem,'copy'),
       exercise('',quiz.options.map((x,i)=>['ABCD'[i],x]),quiz.answer,quiz.why,()=>typeset(generated)));
     await typeset(generated);generated.scrollIntoView({block:'nearest'});
   })));
   material.append(actions,el('small','查看题库免费。AI 讲解发送题干和相关步骤，举一反三发送题干与解析，均按量计费。'),generated,notes);
   if(subject==='math'){
     notes.open=true;notes.ontoggle=null;mark(id,'view');
     material.insertBefore(notes,actions);
     const move=el('div','','flex');
     move.append(button('上一题',()=>$('prevQ').click()),button('下一题 →',()=>$('nextQ').click(),'primary'));
     move.firstChild.disabled=$('prevQ').disabled;move.lastChild.disabled=$('nextQ').disabled;
     material.insertBefore(move,actions);
   }
   const linked=indexes[subject].filter(x=>keyOf(subject,x)!==id)
     .map(x=>({x,tags:x.topics.filter(t=>q.topics.includes(t))})).filter(x=>x.tags.length)
     .sort((a,b)=>b.tags.length-a.tags.length||b.x.y-a.x.y);
   if(linked.length){
     const related=details('相同考点真题 · '+linked.length+' 道');
     related.append(el('small','按本站题目标签精确匹配，点击可回看原题。'));
     for(const {x,tags} of linked)related.append(button(x.y+' 年第 '+x.no+' 题 · '+tags.join('、'),()=>{
       visit(subject,'browse',keyOf(subject,x));$('bank').scrollIntoView();
     },'item'));
     material.append(related);
   }
 }
 function english(q,id,source){
   const intro=el('small',q.dir);material.append(intro);
   if(q.intro)material.append(el('p',q.intro,'copy'));
   const openReading=(text,task='')=>{
     mark(id,'view');$('reader').hidden=false;
     reading.open(text,task,task?q.figure:null);$('reader').scrollIntoView({block:'start'});
   };
   for(const [i,p] of (q.paras||q.blocks||[]).entries()){
     const block=el('div','','step');
     const text=el('div',p.en,'sourceText');text.lang='en';
     block.append(el('b',p.no?'第 '+p.no+' 题':'第 '+(i+1)+' 段'),text,
       button('逐句精读',()=>openReading(p.en),'soft'),details('对照译文',p.zh));
     material.append(block);
   }
   if(q.tail)material.append(el('p',q.tail,'copy'));
   const prompt=q.dir+(q.intro?'\n'+q.intro:'');
   if(q.figure)material.append(NWFigures.render(q.figure));
   if(q.chart){
     material.append(details(q.chartEstimate?'查看参考读数（约数）':'查看图表数据',chartText(q).trim()));
     material.append(printTools(()=>({title:source,items:[{title:q.title,stem:prompt,figure:q.figure,steps:q.sample?['参考范文\n'+q.sample]:[]}]})));
   }
   if(q.sample){
     material.append(button('写一篇，请 AI 批改',()=>openReading('',prompt+chartText(q))),
       details('查看题库范文',q.sample),details('写作建议',(q.tips||[]).join('\n')));
   }
   for(const item of (q.items?.length?q.items:q.blocks||[])){
     const itemId=id+':'+item.no;
     const d=details('第 '+item.no+' 题 · '+(item.stem||'选择答案'));
     d.id='item-'+itemId;
     const opts=item.opts?.map((v,i)=>['ABCD'[i],v])||q.subs;
     d.ontoggle=()=>{if(d.open)logView(itemId);};
     d.append(exercise(itemId,opts,item.ans,item.exp),button('反馈第 '+item.no+' 题',()=>community.feedback({source:itemId,subject:'english',question:item.stem||item.en||source,answer:item.ans})));material.append(d);
   }
   if(q.note)material.append(details('本节提示',q.note));
 }
 async function refresh(){
   const stamp=++serial;
   const list=Object.entries(state.records).sort((a,b)=>b[1].time-a[1].time);
   const attempts=list.reduce((sum,[,r])=>sum+r.attempts,0);
   const right=list.reduce((sum,[,r])=>sum+r.correct,0);
   $('summary').replaceChildren();
   const stats=el('div','','stats');
   for(const [label,n] of [['练习次数',attempts],['答对次数',right],['待巩固',list.filter(([,r])=>r.wrong).length]]){
     const block=el('div');block.append(el('b',n),label);stats.append(block);
   }
   $('summary').append(stats);
   for(const box of ['today','mistakes','recent','favorites','skills','plan'])$(box).replaceChildren();
   try{
     await Promise.all(Object.keys(subjects).map(index));
   }catch(e){notify(e.message);}
   if(serial!==stamp)return;
   for(const s of Object.keys(subjects)){
     if(!indexes[s])continue;
     const errors=list.filter(([id,r])=>id.startsWith(s+':')&&r.wrong).sort((a,b)=>a[1].due-b[1].due);
     const done=new Set(list.filter(([,r])=>r.attempts||r.due).map(([id])=>id.split(':').slice(0,3).join(':')));
     const newest=indexes[s].slice().sort((a,b)=>b.y-a.y);
     const next=newest.find(q=>!done.has(keyOf(s,q))&&(s!=='english'||q.id.startsWith('t')))||newest.find(q=>!done.has(keyOf(s,q)));
     const target=errors[0]?.[0]||(next&&keyOf(s,next));
     if(!target)continue;
     const [,y,n,item]=target.split(':');
     const q=newest.find(v=>String(v.y)===y&&String(v.no??v.id)===n);
     if(!q)continue;
     const label=(errors.length?'复习':'练习')+' · '+subjects[s]+' '+y+' · '+titleOf(q)+(item?' 第 '+item+' 题':'');
     $('plan').append(button(label,()=>{visit(s,'browse',target);$('subjects').scrollIntoView();},'item'));
   }
   const scores=new Map();
   for(const [id,r] of list){
     if(!r.attempts)continue;
     const [s,y,n]=id.split(':');
     const q=indexes[s]?.find(v=>String(v.y)===y&&String(v.no??v.id)===n);
     if(!q)continue;
     for(const label of new Set(q.topics||[q.short.replace(/^Text \d+$/,'阅读理解')])){
       const key=subjects[s]+' · '+label;
       const t=scores.get(key)||{a:0,c:0,id};
       t.a+=r.attempts;t.c+=r.correct;scores.set(key,t);
     }
   }
   if(!scores.size)$('skills').append(el('small','先完成题库中的选择题，再来查看。'));
   else $('skills').append(el('small','按正确率从低到高排列。只统计题库客观题，重复作答也计入，点击可复习最近练习的一题。'));
   for(const [name,t] of [...scores].sort((a,b)=>a[1].c/a[1].a-b[1].c/b[1].a)){
     $('skills').append(button(name+'　'+t.c+' / '+t.a+' 次正确',()=>visit(t.id.split(':')[0],'browse',t.id),'item'));
   }
   function fill(box,records,hint){
     if(!records.length)$(box).append(el('small',hint));
     for(const [id,r] of records){
       const [s,y,n,item]=id.split(':');
       const q=indexes[s]?.find(v=>String(v.y)===y&&String(v.no??v.id)===n);
       const label=subjects[s]+' · '+y+' · '+(q?titleOf(q):n)+(item?' · 第 '+item+' 题':'');
       const b=button(label,()=>{visit(s,'browse',id);$('subjects').scrollIntoView();},'item');
       if(r.attempts)b.append(el('small','答对 '+r.correct+' / '+r.attempts+' 次'));
       $(box).append(b);
     }
   }
   fill('today',list.filter(([,r])=>r.due&&r.due<=Date.now()).sort((a,b)=>a[1].due-b[1].due).slice(0,8),'答错的题当天复习，答对或标记已学会的题三天后再练。每天优先显示最早到期的 8 项。');
   fill('mistakes',list.filter(([,r])=>r.wrong),'真题答错后自动收录，也可以手动标记。');
   fill('favorites',list.filter(([,r])=>r.star),'在题库里点击收藏即可加入。');
   fill('recent',list.slice(0,12),'答题、查看数学或政治解析、英语精读后显示。');
 }
 for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{
   const scrolled=window.scrollY>0;
   visit(b.dataset.tab,b.dataset.tab==='math'?'quick':'browse');
   if(scrolled)window.scrollTo(0,0);
 };
 $('identity').onclick=()=>visit('mine','quick');
 $('quick').onclick=()=>visit(sub,'quick');
 $('browse').onclick=()=>visit(sub,'browse');
 find.oninput=year.onchange=()=>filter();
 function move(offset){
   const next=paper.selectedIndex+offset;
   if(next<0||next>=paper.options.length)return;
   paper.selectedIndex=next;display();$('bank').scrollIntoView();
 }
 $('prevQ').onclick=()=>move(-1);$('nextQ').onclick=()=>move(1);
 paper.onchange=()=>display();
 return {refresh,match,visit,subject:()=>sub};
}
