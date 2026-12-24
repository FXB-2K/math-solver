import {accountInfo,localIdentity,changePassword} from './archive.js?v=nw9';
const dates=new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Shanghai',hourCycle:'h23'});
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
export async function accountPanel({member,onUpdate,usesApiKey}={}){
 if(document.getElementById('accountPanel'))return;
 const identity=member||localIdentity();
 const pane=el('dialog');pane.id='accountPanel';pane.setAttribute('aria-labelledby','accountTitle');
 pane.innerHTML='<div class="bar"><h2 id="accountTitle">账号信息</h2><button class="plain" id="closeAccount">关闭</button></div>'+
 '<div id="accountSummary"></div><p id="accountResult" role="status"></p>'+
 '<details id="passwordDetails"><summary>修改密码</summary>'+
 '<form id="rotateForm" autocomplete="off">'+
 '<label>当前密码<input id="currentPassword" type="password" required minlength="8" maxlength="128" autocomplete="current-password"></label>'+
 '<label>新密码<input id="nextPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="8–128 位，请勿使用 API Key"></label>'+
 '<label>确认新密码<input id="repeatPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label>'+
 '<small id="rotateHelp"></small><button id="rotateSubmit">确认修改密码</button></form></details>';
 document.body.append(pane);
 const find=id=>pane.querySelector('#'+id),box=find('accountSummary'),out=find('accountResult'),form=find('rotateForm'),details=find('passwordDetails');
 const close=find('closeAccount');
 let pending=false;
 close.onclick=()=>pane.close();
 pane.oncancel=e=>{if(pending)e.preventDefault();};
 const cleanup=()=>{form.reset();pane.remove();window.removeEventListener('pagehide',cleanup);};
 pane.onclose=cleanup;window.addEventListener('pagehide',cleanup);
 details.ontoggle=()=>{if(!details.open&&!pending)form.reset();};
 details.querySelector('summary').onclick=e=>{if(pending)e.preventDefault();};
 function message(text,bad=false){out.textContent=text;out.classList.toggle('error',bad);}
 function show(u){
  box.replaceChildren();
  const header=el('div');header.className='accountHead';
  header.append(el('strong',u.name),el('small',u.disabled?'已停用':u.offline?'云端账号 · 离线解锁':member||u.cloud?'云端账号':'本机档案'));
  box.append(header);
  const dl=el('dl');
  function row(k,v){dl.append(el('dt',k),el('dd',v));}
  if(u.created){
   row('广场昵称',u.nickname||'尚未设置');
   row('注册时间',dates.format(u.created));
   row('最近登录',u.last_login?dates.format(u.last_login):'尚未登录');
   row('登录次数',(u.logins||0)+' 次');
   row('广场与反馈',(u.posts||0)+' 条帖子 · '+(u.tickets||0)+' 条反馈');
  }
  if(!member){
   row('考研目标',u.goal+' 年');
   row('本机学习记录',u.records+' 道题 · '+u.history+' 条历史');
  }
  box.append(dl);
  if(u.created){
   const ai=el('div');ai.className='accountQuota';
   ai.append(el('b','DeepSeek · '+(!u.cap?'未绑定':u.enabled?'已绑定':'已暂停')));
   if(u.cap){
    const meter=el('progress');meter.max=u.cap;meter.value=Math.min(u.used,u.cap);
    meter.setAttribute('aria-label','今日已用次数');
    ai.append(meter,el('div','今日已用 '+u.used+' / '+u.cap+' 次'+(u.enabled?'，剩余 '+Math.max(0,u.cap-u.used)+' 次':'')));
   }
   ai.append(el('small','时间为北京时间。绑定额度每日零点重置，个人密钥另计。'));box.append(ai);
  }
 }
 show(identity);pane.showModal();
 if(identity.disabled||identity.offline){
  details.hidden=true;message(identity.disabled?'账号已停用，恢复后才能修改密码。':'请联网登录后查看云端资料和修改密码。');return;
 }
 find('rotateHelp').textContent=(member?'请输入该成员的当前密码。':'')+'学习记录将用新密码重新加密。旧备份'+(member||identity.cloud?'和其他设备已有的离线副本':'')+'仍需原密码解锁。';
 if(!member&&identity.cloud){
  message('正在读取云端账号信息…');details.hidden=true;
  try{
   const info=await accountInfo();
   if(!pane.open)return;
   show(info);onUpdate?.();details.hidden=false;message('');
  }catch(e){message(e.message,true);return;}
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(pending)return;
  const old=find('currentPassword').value,next=find('nextPassword').value;
  if(next!==find('repeatPassword').value)return message('两次输入的新密码不一致。',true);
  if(old===next)return message('新密码不能与当前密码相同。',true);
  if(next.trim().length<8||next.length>128||/sk-[\w-]{8,}/i.test(next)||/^sk-/i.test(next)||usesApiKey?.(next))return message('请设置至少 8 位独立密码，不要填写 API Key。',true);
  if(member&&!confirm('确认修改成员「'+member.name+'」的登录密码？成员需要使用新密码联网登录。'))return;
  pending=true;close.disabled=true;form.querySelectorAll('button,input').forEach(n=>n.disabled=true);
  message('正在核对密码并重新加密，请勿退出。');out.scrollIntoView({block:'nearest'});
  try{
   const result=await changePassword(member?.name,old,next);
   details.open=false;form.reset();message(result);
  }catch(err){
   find('currentPassword').value='';
   message(err.message==='登录信息无效或账号已停用'?'当前密码无效、账号已停用或登录已失效。':err.message,true);
  }finally{
   pending=false;close.disabled=false;form.querySelectorAll('button,input').forEach(n=>n.disabled=false);
   if(pane.open)out.scrollIntoView({block:'nearest'});
  }
 };
}
