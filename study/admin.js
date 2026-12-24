import {request,diagnose,proof} from './cloud.js?v=4';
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
const time=n=>new Date(n).toLocaleString();
const subjects={math:'数学二',politics:'政治',english:'英语二',mine:'我的'};
const actions={quick:'拍照与输入',browse:'浏览题库',solve:'生成解答',reuse:'复用历史',photo:'识别照片',read:'精读',review:'复习',quiz:'练习'};
async function dashboard(){
 const d=await call('dashboard');
 $('loginAdmin').hidden=true;$('dashboard').hidden=false;
 $('total').textContent='成员 '+d.users.length+' / 10';
 for(const id of ['users','activityLog','shared'])$(id).replaceChildren();
 for(const u of d.users)row('users',u.name+(u.disabled?' · 已停用':''),'注册 '+time(u.created)+' · 最近连接 '+time(u.seen)+(u.consent?' · 分享已开启':''),u.disabled?'启用':'停用',async()=>{
   if(!confirm('更改该账号的云端访问权限？离线副本不受影响。'))return;
   await call('set',{name:u.name,disabled:!u.disabled});await dashboard();
 });
 for(const item of d.events){
   const [s,action,id]=item.action.split(':');
   row('activityLog',item.name+' · '+subjects[s]+' · '+(actions[action]||action+' 年 '+id),time(item.stamp));
 }
 if(!d.events.length)$('activityLog').textContent='暂无分享记录';
 for(const r of d.shared)row('shared',r.label,r.id+' · '+time(r.created),'下架',async()=>{
   if(confirm('确认下架此解析？')){await call('share',{id:r.id,remove:true});await dashboard();}
 });
}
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
$('invite').onclick=()=>run(async()=>{$('code').textContent=(await call('invite')).code;});
$('publish').onsubmit=e=>{e.preventDefault();if(!confirm('确认发布给全部成员？'))return;
 run(async()=>{await call('share',{id:$('paper').value,label:$('label').value,solution:$('solution').value});$('solution').value='';await dashboard();});};
window.onpagehide=()=>{secret='';$('dashboard').hidden=true;};
window.onpageshow=e=>{if(e.persisted)location.reload();};
