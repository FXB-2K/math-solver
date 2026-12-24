import {cloudCall,online,logView} from './archive.js?v=nw9';
const $=id=>document.getElementById(id);
const labels={math:'数学',english:'英语',politics:'政治'};
const date=t=>new Date(t).toLocaleString('zh-CN',{hour12:false});
function el(tag,text='',cls=''){
 const x=document.createElement(tag);x.className=cls;x.textContent=text;return x;
}
function block(...items){const x=el('div','','flex');x.append(...items);return x;}
function choice(title,map,value){
 const x=el('select');x.setAttribute('aria-label',title);
 for(const [key,label] of Object.entries(map))x.add(new Option(label,key));
 if(Object.hasOwn(map,value))x.value=value;
 return x;
}
function field(label,max,value=''){
 const x=el('textarea');x.placeholder=label;x.setAttribute('aria-label',label);
 x.maxLength=max;x.rows=4;x.value=value||'';return x;
}
function card(...items){const x=el('article','','topic');x.append(...items);return x;}
function heading(title,content){const x=el('label',title,'caption');x.append(content);return x;}
export function initSocial({openQuestion}){
 const dialog=$('social'),body=$('socialBody'),msg=$('socialMessage');
 let version=0;
 const filters={subject:'',scope:'',search:'',sort:'new',offset:0};
 function notice(s){msg.textContent=s;dialog.scrollTop=0;}
 function start(title){
   watch?.disconnect();dialog.classList.remove('showFeed');
   if(title!=='题目讨论')savedFeed=null;
   version++;$('socialTitle').textContent=title;body.replaceChildren();msg.textContent='';
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=0;
   if(!online()){
    body.append(card(el('b','需要联网登录学习账号'),el('p','退出临时学习或离线档案，登录云端账号后即可使用广场和反馈。无需连接 DeepSeek。')));return false;
   }
   return true;
 }
 function task(fn){
   return async e=>{
    const target=e?.currentTarget;
    if(target?.disabled)return;
    if(target)target.disabled=true;
    try{await fn();}
    catch(err){if(dialog.open)notice(err.message||'操作未完成，请重试。');}
    finally{if(target)target.disabled=false;}
   };
 }
 function button(title,fn,cls='soft'){
   const b=el('button',title,cls);b.type='button';b.onclick=task(fn);return b;
 }
 function pages(offset,more,fn){
  const nav=block();
  if(offset)nav.append(button('上一页',()=>fn(offset-20)));
  if(more)nav.append(button('下一页',()=>fn(offset+20)));
  return nav;
 }
 $('socialClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{watch?.disconnect();savedFeed=null;backToFeed=null;version++;body.replaceChildren();});
 function questionEditor(data){
   const question=field('题目文字',18000,data.question);
   const batch=Array.isArray(data.batch)?data.batch:[];
   if(batch.length){
     const which=choice('选择一道题',Object.fromEntries(batch.map((q,i)=>[i,'第 '+(i+1)+' 题 · '+q.slice(0,30)])),0);
     which.onchange=()=>{question.value=batch[Number(which.value)];};
     which.onchange();body.append(heading('本次只提交所选题目',which));
   }
   body.append(heading('题目文字 · 可编辑',question));return question;
 }
 function check(...fields){
   for(const f of fields){
     if(f.value.length>f.maxLength)throw Error('请将「'+f.placeholder+'」缩短到 '+f.maxLength+' 字以内。');
     if(/sk-[\w-]{12,}/i.test(f.value))throw Error('请先移除密钥。');
   }
 }
 function post(data={}){
   if(!start('发布题目'))return;
   const sub=choice('发布科目',labels,data.subject||filters.subject||'math');
   body.append(heading('科目',sub));
   const q=questionEditor(data),note=field('哪里没看懂？也可以分享自己的思路。',6000);
   if(data.answer&&!data.batch){
    body.append(button('将答案片段填入说明',()=>{note.value=String(data.answer).slice(0,6000);note.focus();}));
   }
   body.append(heading('问题或思路 · 选填',note),
    el('small','所有已登录成员和以后加入的成员都能看到题目和说明。其他成员看不到你的账号名，管理员可查看作者。请删除姓名、联系方式等信息。不会上传照片或自动附带答案。'),
    block(button('确认发布',async()=>{
      check(q,note);if(!q.value.trim())throw Error('请先填写题目。');
      if(!confirm('确认将以上内容发布给全部成员？'))return;
      const {id}=await cloudCall('/post',{subject:sub.value,question:q.value,note:note.value});
      Object.assign(filters,{subject:sub.value,scope:'',search:'',offset:0,sort:'new'});
      await detail(id);notice('发布成功 · 可在「我发布的」查看');
    },'primary'),button('返回广场',()=>square())));
 }
 function feedback(data={}){
   if(!start('提交反馈'))return;
   const sub=choice('反馈科目',{general:'通用',...labels},data.subject);
   const kind=choice('问题类型',Object.fromEntries(['答案错误','步骤不清','识别有误','翻译问题','功能建议','举报','其他'].map(k=>[k,k])),data.kind||(!data.question?'功能建议':'答案错误'));
   body.append(block(button('查看我的反馈',()=>tickets())),block(sub,kind));
   const source=String(data.source||'').slice(0,160);
   if(source)body.append(el('small','来源 · '+source));
   const q=questionEditor(data),desc=field('请指出具体问题，例如第 3 步少了一个负号',4000);
   const excerpt=field('需要反馈的答案片段',3000,String(data.answer||'').slice(0,2500));
   if(data.answer){
     const toggle=el('input');toggle.type='checkbox';excerpt.hidden=true;
     toggle.onchange=()=>{excerpt.hidden=!toggle.checked;};
     const opt=el('label');opt.append(toggle,'附上答案片段（可编辑）');body.append(block(opt),excerpt);
   }else excerpt.hidden=true;
   body.append(heading('问题描述',desc),el('small','只发送给管理员。可编辑或清空题目，提交前请移除个人信息。'),
    button('提交给管理员',async()=>{
     check(q,desc,excerpt);if(!desc.value.trim())throw Error('请填写问题描述。');
     const content=desc.value.trim()+(excerpt.hidden?'':'\n\n答案片段\n'+excerpt.value);
     if(content.length>4000)throw Error('问题描述与答案片段合计最多 4000 字。');
     const {id}=await cloudCall('/feedback',{subject:sub.value,kind:kind.value,source,question:q.value,body:content});
     await tickets();notice('反馈 #'+id+' 已提交，回复会显示在这里。');
    },'primary'));
 }
 async function tickets(offset=0){
   if(!start('我的反馈'))return;
   const v=version;notice('正在读取反馈…');
   body.append(block(button('新建反馈',()=>feedback()),button('刷新',()=>tickets(offset))));
   const {rows,more}=await cloudCall('/tickets',{offset});if(version!==v)return;
   notice(rows.length?'':'还没有反馈。可以在真题、拍照识别和解答页面直接反馈。');
   for(const r of rows){
     const c=card(el('b','#'+r.id+' · '+r.kind+' · '+r.state),el('small',date(r.stamp)+'　'+r.source));
     if(r.question)c.append(el('p',r.question));
     c.append(el('p',r.body));
     if(r.response)c.append(el('b','管理员回复 · '+date(r.updated)),el('p',r.response));
     body.append(c);
   }
   body.append(pages(offset,more,tickets));
 }
 function star(r){
   const title=()=> (r.saved?'★ 已收藏 ':'☆ 收藏 ')+r.saves;
   const b=button(title(),async()=>{
     await cloudCall('/star',{id:r.id,value:!r.saved});r.saved=!r.saved;r.saves+=r.saved?1:-1;b.textContent=title();
     if(filters.scope==='saved'&&!r.saved&&$('socialTitle').textContent==='题目广场')await square();
   });return b;
 }
 function meta(r){
   const name=r.nickname||'同学';
   const header=el('div','','authorLine');
   const avatar=el('span',Array.from(name)[0],'portrait '+r.subject);
   const who=el('div','','who');
   who.append(el('b',name+(r.mine?' · 我':'')),el('small',date(r.stamp)+'　#'+r.id));
   header.append(avatar,who,el('span',(r.pinned?'置顶 · ':'')+labels[r.subject],'subjectLabel'));
   return header;
 }
 let watch,backToFeed,savedFeed;
 function compactReply(c){
   const line=el('div','','replyLine');
   line.append(el('b',(c.nickname||'同学')+(c.owner?' · 楼主':'')+(c.mine?' · 我':'')+'　'),el('span',c.body),el('small',date(c.stamp)));
   return line;
 }
 function feedCard(r){
   const topic=card(meta(r));topic.classList.add('moment');topic.dataset.post=r.id;
   const full=button(r.question,()=>detail(r.id),'topicTitle');
   topic.append(full);
   if(r.note)topic.append(el('div',r.note,'momentNote'));
   if(r.hidden){
     topic.append(el('small','管理员已隐藏，仅自己可查看'),button('删除此题',async()=>{
      if(confirm('永久删除该题及其讨论？')){await cloudCall('/removePost',{id:r.id});await square();}
     }));return topic;
   }
   const replies=el('div','','replies'),editor=el('div','','quickReply');
   const count=button('回复 '+r.answers,()=>{
     editor.hidden=!editor.hidden;
     if(!editor.hidden){comment.focus();editor.scrollIntoView({block:'nearest'});}
   },'plain');
   const more=button('查看全部 '+r.answers+' 条回复 ›',()=>detail(r.id),'plain');
   function renderReplies(){
    replies.replaceChildren(...(r.preview||[]).map(compactReply));
    replies.hidden=!r.answers;
    count.textContent='回复 '+r.answers;
    if(r.answers>3){more.textContent='查看全部 '+r.answers+' 条回复 ›';replies.append(more);}
   }
   const comment=field('写下你的思路或追问',3000);comment.rows=2;editor.hidden=true;
   const send=button('发表回复',async()=>{
    check(comment);const text=comment.value.trim();if(!text)throw Error('请先填写回复。');
    await cloudCall('/reply',{id:r.id,body:text});
    comment.value='';editor.hidden=true;
    const data=await cloudCall('/posts',{id:r.id,feed:true});
    if(!data.rows.length){topic.remove();return;}
    r.answers=data.rows[0].answers;r.preview=data.rows[0].preview;renderReplies();
    replies.scrollIntoView({block:'nearest'});
   },'primary');
   editor.append(comment,block(el('small','所有成员可见'),send));
   const actions=block(star(r),count,button('详情 ›',()=>detail(r.id),'plain'));
   actions.classList.add('momentActions');
   renderReplies();topic.append(actions,replies,editor);return topic;
 }
 async function square(){
   if(!start('题目广场'))return;
   dialog.classList.add('showFeed');
   const bar=block();bar.classList.add('boardTabs');
   for(const [value,label] of Object.entries({'':'全部',...labels})){
    const b=button(label,()=>filter({subject:value}));b.setAttribute('aria-pressed',String(value===filters.subject));bar.append(b);
   }
   const scope=choice('筛选题目',{'':'全部题目',open:'待解答',saved:'我的收藏',mine:'我发布的'},filters.scope);
   const sort=choice('排序',{new:'最新发布',popular:'最多收藏'},filters.sort);
   const query=el('input');query.type='search';query.placeholder='搜索题目或思路';query.maxLength=100;query.value=filters.search;
   const filter=changes=>{Object.assign(filters,{offset:0,search:query.value.trim(),...changes});return square();};
   scope.onchange=task(()=>filter({scope:scope.value}));sort.onchange=task(()=>filter({sort:sort.value}));
   const search=button('搜索',()=>filter({}));
   query.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)search.click();};
   const nick=el('input');nick.placeholder='设置广场昵称';nick.maxLength=16;nick.setAttribute('aria-label','广场昵称');
   const editName=el('details','','nickEdit');
   editName.append(el('summary','修改昵称'),el('small','昵称会显示在所有新旧题目与回复中。请勿填写手机号或登录账号。'),
     block(nick,button('保存昵称',async()=>{
      await cloudCall('/nickname',{nickname:nick.value.trim()});await square();
     })));
   const panel=el('details','','feedTools');
   panel.open=!!(filters.search||filters.scope||filters.sort==='popular');
   panel.append(el('summary','搜索与筛选'),block(query,search),block(scope,sort));
   const cover=el('div','','boardCover'),identity=el('div','','boardName');
   const mine=button('我的昵称',()=>{editName.open=!editName.open;if(editName.open)nick.focus();},'plain');
   identity.append(el('small','NO WORRIES  /  同学圈'),mine);
   cover.append(identity,button('＋ 发布',()=>post(),'primary'));
   const tools=block(panel,button('刷新',()=>square(),'plain'));tools.classList.add('feedControls');
   const list=el('div','','momentList'),tail=button('加载更多',()=>next(),'plain');
   body.append(cover,editName,bar,tools,list,tail);
   let busy=false,offset=0,more=true;
   const seen=new Set();
   async function next(){
    if(busy||!more||!list.isConnected)return;
    busy=true;tail.disabled=true;tail.textContent='正在读取题目…';
    try{
     const data=await cloudCall('/posts',{...filters,feed:true,offset});
     if(!list.isConnected)return;
     if(!offset){nick.value=data.nickname||'';mine.textContent=(data.nickname||'设置昵称')+'  ✎';}
     offset+=data.rows.length;more=data.more;
     for(const r of data.rows){
      if(seen.has(r.id))continue;
      seen.add(r.id);list.append(feedCard(r));
     }
     if(!seen.size){
      list.append(card(el('b',filters.scope==='saved'?'还没有符合条件的收藏':'暂时没有符合条件的题目'),el('small','拍照识别后选一道题发布，或从学习历史分享。')));
     }
     tail.textContent=more?'加载更多':seen.size?'已经到底了':'';
     tail.hidden=!seen.size;
     if(!more)watch?.disconnect();
    }catch(e){tail.textContent='加载失败 · 点此重试';throw e;}
    finally{busy=false;tail.disabled=!more;}
   }
   function observe(){
    watch?.disconnect();
    if(!more||!window.IntersectionObserver)return;
    watch=new IntersectionObserver(entries=>{
     if(entries.some(e=>e.isIntersecting))next().catch(()=>watch?.disconnect());
    },{root:dialog,rootMargin:'200px'});
    watch.observe(tail);
   }
   await next();
   if(list.isConnected)observe();
   backToFeed=()=>{observe();};
 }
 async function detail(id,offset=0){
   if(dialog.classList.contains('showFeed'))savedFeed={nodes:Array.from(body.childNodes),scroll:dialog.scrollTop};
   if(!start('题目讨论'))return;
   const v=version;
   body.append(block(button('‹ 广场',async()=>{
     if(!savedFeed)return square();
     const {nodes,scroll}=savedFeed,restore=backToFeed;
     if(!start('题目广场'))return;
     dialog.classList.add('showFeed');body.replaceChildren(...nodes);dialog.scrollTop=scroll;
     const card=listCard(id);
     if(card){
       const {rows:[r]}=await cloudCall('/posts',{id,feed:true});
       if(!r||filters.scope==='saved'&&!r.saved||filters.scope==='open'&&r.answers)card.remove();
       else card.replaceWith(feedCard(r));
     }
     if(dialog.classList.contains('showFeed'))restore?.();
   }),button('刷新讨论',()=>detail(id))));
   function listCard(key){return body.querySelector('[data-post="'+key+'"]');}
   const [{rows:[r]},comments]=await Promise.all([cloudCall('/posts',{id}),cloudCall('/replies',{id,offset})]);
   if(r&&v===version&&!offset)logView(r.subject+':post:'+id);
   if(v!==version)return;
   if(!r){notice('题目已移除。');return;}
   const report=(source,question)=>feedback({subject:r.subject,kind:'举报',source:'广场 #'+id+source,question});
   const actions=block(star(r),button('带去学习',()=>{if(openQuestion(r))dialog.close();}),button('举报',()=>report('',r.question),'plain'));
   if(r.mine)actions.append(button('删除此题',async()=>{
    if(confirm('删除这道题及所有讨论和收藏？')){await cloudCall('/removePost',{id});await square();}
   },'plain'));
   body.append(card(meta(r),el('p',r.question),el('p',r.note),actions));
   const input=field('写下解题过程或追问，所有成员可见',3000);
   body.append(heading('讨论 · '+r.answers,input),button('发表回复',async()=>{
    check(input);if(!input.value.trim())throw Error('请先填写回复。');
    await cloudCall('/reply',{id,body:input.value});await detail(id);
   },'primary'));
   for(const c of comments.rows){
     const action=c.mine?button('删除回复',async()=>{
      if(confirm('确定删除这条回复？')){await cloudCall('/removeReply',{id:c.id});await detail(id);}
     },'plain'):button('举报回复',()=>report(' · 回复 #'+c.id,c.body),'plain');
     body.append(card(compactReply(c),action));
   }
   body.append(pages(offset,comments.more,n=>detail(id,n)));
 }
 $('squareBtn').onclick=task(()=>{logView('mine:square');return square();});
 $('myStars').onclick=task(()=>{Object.assign(filters,{scope:'saved',search:'',subject:'',offset:0});return square();});
 $('feedbackBtn').onclick=()=>feedback();$('myTickets').onclick=task(()=>tickets());
 return {post,feedback};
}
