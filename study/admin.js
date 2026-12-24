import {request,diagnose,proof} from './cloud.js?v=nw9';
import {accountPanel} from './account-panel.js?v=9';
import {initialMember} from './archive.js?v=nw9';
// Deployment-specific public salt. Longer than any permitted member name.
const adminScope='admin:278a0ef5d44d30f21a6fe335012fcc4a';
const $=id=>document.getElementById(id);
let secret='';
if(window.top!==window.self)throw Error('请直接打开管理中心');
const call=(path,data)=>request('/admin/'+path,secret,data);
let checking=false,working=false;
async function checkConnection(){
 if(checking||working)return;
 checking=true;$('check').disabled=true;
 $('connection').textContent='正在检测主线路和备用线路…';
 try{$('connection').textContent=await diagnose();}
 catch{$('connection').textContent='检测失败，请检查网络后再试。';}
 finally{checking=false;$('check').disabled=working;}
}
$('check').onclick=checkConnection;
$('enter').disabled=false;
checkConnection();
function el(tag,text,cls=''){const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;}
function row(id,title,subtitle,action,fn){
 const n=el('div','','entryRow'),desc=el('div','');desc.append(el('b',title),el('small',subtitle));n.append(desc);
 if(action){const b=el('button',action,'soft');b.onclick=()=>run(fn);n.append(b);}
 $(id).append(n);
}
async function run(fn){
 if(working)return;
 working=true;
 $('message').textContent='';
 const buttons=document.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
 try{await fn();}catch(e){$('message').textContent=e.message;window.scrollTo(0,0);}
 finally{working=false;buttons.forEach(b=>b.disabled=false);$('check').disabled=checking;}
}
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const time=n=>n?clock.format(n):'尚未连接';
const subjects={math:'数学二',politics:'政治',english:'英语二',mine:'我的'};
const actions={quick:'拍照与输入',browse:'浏览题库',solve:'生成解答',reuse:'复用历史',photo:'识别照片',read:'精读',review:'复习',quiz:'练习'};

const tabs=Array.from(document.querySelectorAll('[data-panel]'));
let panel='members',members=[],offset=0;
Object.assign(actions,{square:'题目广场',login:'进入自习室',legacy:'打开旧版题库',history:'查看学习历史详情',book:'打开数学整卷'});
Object.assign(subjects,{general:'通用',history:'学习历史'});
function button(text,fn,cls='soft'){
 const n=el('button',text,cls);n.type='button';n.onclick=()=>run(fn);return n;
}
function group(...items){const g=el('div','','flex');g.append(...items);return g;}
function article(title,desc){
 const x=el('article','');x.append(el('b',title),el('small',desc));return x;
}
function options(id,first,items){
 const old=$(id).value;
 $(id).replaceChildren(new Option(first,''),...items.map(([value,title])=>new Option(title,value)));
 if(items.some(([v])=>v===old))$(id).value=old;
}
function binding(u){
 const box=el('details','','binding');
 box.append(el('summary',u.suffix?'DeepSeek · '+(u.enabled?'已绑定':'已暂停')+'　•••• '+u.suffix+'　今日 '+u.used+' / '+u.cap:'绑定 DeepSeek API Key'));
 const key=el('input',''),cap=el('input','');
 key.type='password';key.autocomplete='off';key.placeholder=u.suffix?'更换时填写新密钥':'粘贴 sk- 开头的密钥';key.maxLength=243;
 key.setAttribute('aria-label','DeepSeek API Key');
 cap.type='number';cap.min=1;cap.max=10000;cap.value=u.cap||30;cap.required=true;
 const label=el('label','每天最多调用次数（1 至 10000）');label.append(cap);
 async function apply(action,enabled){
  const data={name:u.name,action,enabled,cap:cap.valueAsNumber};
  if(action!=='remove'&&!cap.reportValidity())return;
  if(action==='set'){
   if(!/^sk-[\w-]{12,240}$/.test(key.value.trim()))throw Error('请填写完整的 DeepSeek 密钥。');
   if(!confirm('确认授权「'+u.name+'」使用这把密钥？费用由密钥所属账户承担。'))return;
   data.key=key.value.trim();
  }else if(action==='remove'&&!confirm('解除「'+u.name+'」的绑定并删除平台保存的密钥？'))return;
  key.value='';
  await call('ai',data);await overview();
  $('message').textContent='已更新 '+u.name+' 的 DeepSeek 设置。绑定后请通知成员重新登录。';
 }
 const controls=group(button(u.suffix?'验证并更换':'验证并绑定',()=>apply('set',true),'primary'));
 if(u.suffix)controls.append(button('保存上限',()=>apply('edit',!!u.enabled)),button(u.enabled?'暂停绑定':'恢复绑定',()=>apply('edit',!u.enabled)),button('解除绑定',()=>apply('remove'),'plain'));
 box.append(el('small','仅管理员可设置，平台加密保存，不回显完整密钥。按北京时间零点重置。请求发出后计次，失败也可能占用次数。整页识别并解题通常计两次。次数上限不能保证金额上限。'),key,label,controls);
 box.ontoggle=()=>{if(!box.open)key.value='';};
 return box;
}
options('postSubject','全部科目',Object.entries(subjects).slice(0,3));
options('activitySub','全部科目',Object.entries(subjects).filter(([s])=>s!=='general'));
function showMembers(){
 const term=$('memberSearch').value.trim().toLowerCase();
 $('users').replaceChildren();
 for(const u of members.filter(m=>[m.name,m.nickname].some(value=>value?.toLowerCase().includes(term)))){
   const x=article(u.name+'　'+(u.disabled?'已停用':'正常'),'注册 '+time(u.created)+'　最近连接 '+(u.seen?time(u.seen):'尚未登录'));
   x.append(el('small','最近登录 '+(u.last_login?time(u.last_login):'暂无记录')+'　登录 '+(u.logins||0)+' 次　档案版本 '+u.rev));
   const line=el('div','','memberStats');
   for(const s of ['发帖 '+u.posts,'反馈 '+u.tickets,'站内浏览 '+u.visits,'真题浏览 '+u.viewed,...(u.consent?['识别 '+u.photos,'解题 '+u.solves,u.share_scans?'已分享识别文字':'未分享识别文字']:['额外操作分享关闭'])])line.append(el('span',s));
   if(u.last_view)x.append(el('small','最近浏览 '+time(u.last_view)));
   x.append(line,group(
    button('账号信息与改密',()=>accountPanel({member:u})),
    button('查看动态',()=>{$('activityUser').value=u.name;$('activityDate').value=$('activitySub').value=$('activityMode').value='';return selectPanel('activity');}),
    button('查看反馈',()=>{$('ticketUser').value=u.name;$('ticketState').value='';return selectPanel('tickets');}),
    button(u.disabled?'恢复账号':'停用账号',async()=>{
     if(!confirm('更改「'+u.name+'」的云端访问权限？离线副本不受影响。'))return;
     await call('set',{name:u.name,disabled:!u.disabled});await dashboard();
    },'plain')));
   if(u.nickname)x.append(el('small','广场昵称 · '+u.nickname));
   x.append(binding(u));$('users').append(x);
 }
 if(!$('users').childElementCount)$('users').append(el('p',members.length?'没有匹配的账号。':'还没有注册成员，生成邀请码邀请朋友加入。'));
}
async function overview(){
 const d=await call('dashboard');
 members=d.users;
 $('loginAdmin').hidden=true;$('dashboard').hidden=false;
 $('total').textContent='成员 '+members.length+' / 10';
 $('metrics').replaceChildren();
 for(const [label,num] of [['注册成员',members.length],['近 7 天连接',members.filter(m=>Date.now()-m.seen<7*86400000).length],['待跟进反馈',d.stats.pending],['公开题目',d.stats.posts]]){
   const x=el('div','');x.append(el('small',label),el('b',num));$('metrics').append(x);
 }
 $('inviteInfo').textContent='未使用且有效 '+d.stats.invites+' 个 · 一次有效，24 小时后过期';
 for(const id of ['ticketUser','activityUser'])options(id,'全部成员',members.map(u=>[u.name,u.name]));
 $('shared').replaceChildren();
 for(const r of d.shared)row('shared',r.label,r.id+' · '+time(r.created),'下架',async()=>{
   if(confirm('确认下架此解析？')){await call('share',{id:r.id,remove:true});await dashboard();}
 });
 showMembers();
}
async function dashboard(){await overview();await selectPanel(panel,offset);}
function pagination(target,more,at,fn){
 const g=group();g.classList.add('paging');
 if(at>0)g.append(button('上一页',()=>fn(at-20)));
 if(more)g.append(button('下一页',()=>fn(at+20)));
 target.append(g);
}
function activity(r){
 const auto=r.action.startsWith('view:');
 const [s,a,no,part,page]=r.action.replace(/^view:/,'').split(':');
 let label=actions[a]||a+' 年 · '+(/^\d+$/.test(no)?'第 '+no+' 题':no)+(part?' · 第 '+part+' 题':'');
 if(a==='mock')label=(no.startsWith('27')?'张宇':'李艳芳')+' 20'+no.slice(0,2)+' 第 '+no[2]+' 卷 · '+(part==='a'?'解析':'试题')+'第 '+page+' 页';
 if(a==='post')label='浏览广场帖子 #'+no;
 if(s==='mine'&&a==='quick')label='个人档案';
 if(s==='history'&&a==='browse')label='查看记录列表';
 const x=article(r.name+' · '+(subjects[s]||s)+' · '+label,time(r.stamp)+'　'+(auto?'站内浏览':'成员分享'));
 if(a==='post')x.append(button('查看该帖',()=>{$('postQuery').value='#'+no;$('postSubject').value=$('postScope').value='';return selectPanel('posts');}));
 if(a==='photo')x.append(r.body?el('p',r.body):el('small','仅分享识别操作，无题目文字。'));
 if(no&&/^(math|english|politics)$/.test(s)&&/^20\d\d$/.test(a)){
   const d=el('details',''),preview=el('div','','record');
   d.append(el('summary','查看真题内容'),preview);
   d.ontoggle=async()=>{
    if(!d.open||preview.textContent)return;
    preview.textContent='正在读取…';
    try{
     const res=await fetch('../data/'+s+'/y'+a+'.json'),raw=await res.json();
     const q=(raw.qs||raw.sections).find(v=>String(v.no??v.id)===no);
     const item=part&&(q.items||q.blocks||[]).find(i=>String(i.no)===part);
     preview.textContent=[q.title,item?.stem||item?.en||q.stem||q.dir,...(q.paras||q.blocks||[]).map(p=>p.en)].filter(Boolean).join('\n');
    }catch{preview.textContent='未能读取题库，请按编号核对。';}
   };
   x.append(d);
 }
 return x;
}
function ticket(r){
 const x=article('#'+r.id+' · '+r.kind+' · '+r.state,r.name+'　'+subjects[r.subject]+'　'+time(r.stamp));
 if(r.source)x.append(el('small',r.source));
 if(r.question)x.append(el('p',r.question));
 x.append(el('b','成员反馈'),el('p',r.body));
 const state=el('select',''),answer=el('textarea','');
 state.setAttribute('aria-label','处理状态');
 for(const s of ['待处理','处理中','已解决','已关闭'])state.add(new Option(s,s));
 state.value=r.state;answer.maxLength=3000;answer.placeholder='回复成员，说明处理情况或正确步骤';answer.value=r.response;
 x.append(answer,group(state,button('保存并回复',async()=>{
  if(!confirm('保存处理状态和回复？提交反馈的成员可见。'))return;
  await call('respond',{id:r.id,state:state.value,response:answer.value});await dashboard();
  $('message').textContent='已更新反馈 #'+r.id+'，成员可在「我的反馈」查看。';
 },'primary')));
 return x;
}
function post(r){
 const x=article('#'+r.id+' · '+subjects[r.subject]+(r.hidden?' · 已隐藏':'')+(r.pinned?' · 已置顶':''),r.author+'　'+time(r.stamp)+'　收藏 '+r.saves+'　回复 '+r.answers);
 x.append(el('p',r.question));if(r.note)x.append(el('p',r.note));
 const list=el('div','');
 async function replies(at=0){
  const {rows,more}=await call('replies',{id:r.id,offset:at});list.replaceChildren();
  if(!rows.length)list.textContent='暂无回复';
  for(const c of rows){
   const entry=article('回复 #'+c.id+' · '+c.author,time(c.stamp));entry.append(el('p',c.body),button('删除回复',async()=>{
     if(!confirm('永久删除此回复？'))return;
     await call('removeReply',{id:c.id});await replies(at);
   },'plain'));list.append(entry);
  }
  pagination(list,more,at,replies);
 }
 async function moderate(action,value){await call('moderate',{id:r.id,action,value});await dashboard();}
 x.append(group(button('查看回复',()=>replies()),button(r.pinned?'取消置顶':'置顶',()=>moderate('pin',!r.pinned)),
   button(r.hidden?'恢复显示':'隐藏题目',()=>moderate('hide',!r.hidden),'plain')),list);
 return x;
}
async function selectPanel(id,at=0){
 panel=id;offset=at;
 for(const b of tabs){const active=b.dataset.panel===id;b.setAttribute('aria-pressed',String(active));$(b.dataset.panel).hidden=!active;}
 if(id==='members'||id==='solutions')return;
 const search=$('postQuery').value.trim();
 const [list,params,render]={
  activity:['activityLog',{name:$('activityUser').value,subject:$('activitySub').value,mode:$('activityMode').value,date:$('activityDate').value},activity],
  tickets:['ticketList',{name:$('ticketUser').value,state:$('ticketState').value},ticket],
  posts:['postList',{subject:$('postSubject').value,scope:$('postScope').value,...(/^#\d+$/.test(search)?{id:Number(search.slice(1))}:{search})},post]
 }[id];
 const box=$(list);box.replaceChildren();box.scrollTop=0;
 const {rows,more}=await call(id,{...params,offset});
 for(const r of rows)box.append(render(r));
 if(!rows.length)box.append(el('p',id==='activity'?'暂无匹配记录。新版网站或 APP 联网登录后开始记录站内浏览。':'暂无符合条件的记录。'));
 pagination(box,more,at,n=>selectPanel(id,n));
}
for(const t of tabs)t.onclick=()=>run(()=>selectPanel(t.dataset.panel));
for(const id of ['activityUser','activitySub','activityMode','activityDate','ticketUser','ticketState','postSubject','postScope'])$(id).onchange=()=>run(()=>selectPanel(panel));
$('resetActivity').onclick=()=>run(()=>{
 for(const id of ['activityDate','activityUser','activityMode','activitySub'])$(id).value='';
 return selectPanel('activity');
});
$('showPass').onclick=()=>{
 const show=$('newPass').type==='password';
 $('newPass').type=show?'text':'password';$('showPass').textContent=show?'隐藏密码':'显示密码';
};
function resetCreate(){
 $('createMember').reset();$('newPass').type='password';$('showPass').textContent='显示密码';
}
$('createBox').ontoggle=()=>{if(!$('createBox').open)resetCreate();};
$('createMember').onsubmit=e=>{
 e.preventDefault();if(working)return;
 run(async()=>{
  const name=$('newName').value.trim().normalize('NFC'),key=$('newKey').value.trim(),cap=$('newCap').valueAsNumber;
  if(key&&!/^sk-[\w-]{12,240}$/.test(key))throw Error('请检查 DeepSeek API Key 格式。');
  if(!confirm('创建账号「'+name+'」'+(key?'，同时绑定 DeepSeek，每日 '+cap+' 次，费用由密钥所属账户承担':'')+'？请确认已记好密码，后台无法找回。'))return;
  const form=$('createMember');form.querySelectorAll('input').forEach(n=>n.disabled=true);
  $('createSubmit').textContent=key?'验证并创建中…':'创建中…';
  try{
   const data=await initialMember(name,$('newPass').value);
   $('newKey').value='';
   const result=await call('create',{...data,...(key?{key,cap}:{})});
   resetCreate();$('createBox').open=false;$('memberSearch').value=name;
   $('message').textContent='账号「'+name+'」已创建'+(result.bound?'并绑定 DeepSeek':'')+'，可直接登录。';
   try{await overview();}catch{$('message').textContent+='列表未刷新，请点击刷新。';}
  }finally{form.querySelectorAll('input').forEach(n=>n.disabled=false);$('createSubmit').textContent='确认创建';}
 });
};
$('postFind').onsubmit=e=>{e.preventDefault();run(()=>selectPanel('posts'));};
$('memberSearch').oninput=showMembers;
async function papers(){
 const s=$('subject').value;$('paper').replaceChildren();
 const data=await (await fetch('../data/'+s+'/index.json')).json();
 if(s!==$('subject').value)return;
 for(const q of data.items.slice().sort((a,b)=>b.y-a.y)){
   const id=q.no??q.id;
   $('paper').add(new Option(q.y+' · '+id+' · '+q.title,[s,q.y,id].join(':')));
 }
}
$('subject').onchange=()=>run(papers);
$('secret').oninput=()=>{$('message').textContent='';};
$('sign').onsubmit=e=>{
 e.preventDefault();
 if(working)return;
 const value=$('secret').value.trim();
 if(value.length<8||/^sk-/i.test(value)){
   $('message').textContent='请输入至少 8 位管理员密码，请勿使用 DeepSeek 密钥。';
   $('secret').select();return;
 }
 $('secret').value='';
 run(async()=>{
   $('enter').textContent='正在验证…';
   try{secret=await proof(adminScope,value);await dashboard();}
   catch(err){
     secret='';
     if(err.message==='登录信息无效或账号已停用')throw Error('云端已连接，管理员密码错误。请检查大小写后重试。');
     throw err;
   }finally{$('enter').textContent='进入后台';}
   try{await papers();}
   catch{$('paper').replaceChildren();throw Error('已登录，题库列表加载失败。可继续管理成员，或切换科目重新加载。');}
 });
};
$('refresh').onclick=()=>run(dashboard);
$('leave').onclick=()=>location.reload();
$('invite').onclick=()=>run(async()=>{$('code').textContent=(await call('invite')).code;await overview();});
$('publish').onsubmit=e=>{e.preventDefault();if(!confirm('确认发布给全部成员？'))return;
 run(async()=>{await call('share',{id:$('paper').value,label:$('label').value,solution:$('solution').value});$('solution').value='';await dashboard();});};
window.onpagehide=()=>{resetCreate();secret='';$('dashboard').hidden=true;};
window.onpageshow=e=>{if(e.persisted)location.reload();};
