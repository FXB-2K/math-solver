import {request,proof,managedRequest} from './cloud.js?v=nw9';
// Local, encrypted learning records. The API credential never enters this module.
const $=id=>document.getElementById(id);
const utf8=new TextEncoder(),decoder=new TextDecoder();
const random=n=>crypto.getRandomValues(new Uint8Array(n));
function encode(buffer){
 const data=new Uint8Array(buffer);
 let raw='';
 for(let i=0;i<data.length;i+=16384)raw+=String.fromCharCode(...data.subarray(i,i+16384));
 return btoa(raw);
}
function decode(value){
 return Uint8Array.from(atob(value),c=>c.charCodeAt(0));
}
const blank=()=>({goal:2028,depth:'teach',colors:[],records:{},history:[]});
export const state=blank();
let profile=null,queue=Promise.resolve();
export function notify(message=''){
 $('notice').hidden=!message;$('notice').textContent=message;
}
const idPattern=/^(math|politics|english):20\d\d:(?:\d{1,2}|cloze|t[1-4]|tr|pb|wa|wb)(?::\d{1,2})?$/;
function checked(data){
 if(!Number.isInteger(data.goal)||data.goal<2027||data.goal>2050||
    !['answer','exam','teach','draft'].includes(data.depth)||
    !Array.isArray(data.colors)||data.colors.length>10||data.colors.some(c=>!/^#[0-9a-f]{6}$/i.test(c))||
    !data.records||typeof data.records!=='object'||Array.isArray(data.records))throw Error();
 const records={};
 for(const [id,r] of Object.entries(data.records)){
   if(!idPattern.test(id)||!r||!Number.isSafeInteger(r.time))throw Error();
   records[id]={time:r.time,star:!!r.star,wrong:!!r.wrong,
     attempts:Number.isSafeInteger(r.attempts)?r.attempts:0,
     correct:Number.isSafeInteger(r.correct)?r.correct:0,
     due:Number.isSafeInteger(r.due)?r.due:0};
 }
 return {goal:data.goal,depth:data.depth,colors:data.colors,records,history:Array.isArray(data.history)?data.history.filter(h=>h&&typeof h.title==='string'&&typeof h.id==='string'&&typeof h.text==='string'&&Number.isSafeInteger(h.time)):[]};
}
async function derive(secret,salt){
 const material=await crypto.subtle.importKey('raw',utf8.encode(secret),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},
   material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(p,data){
 const iv=random(12);
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(p.id)},p.key,utf8.encode(JSON.stringify(data)));
 return JSON.stringify({version:1,salt:encode(p.salt),iv:encode(iv),data:encode(bytes)});
}
async function write(p,data){
 const raw=await seal(p,data);
 const commit=()=>{
   if(p!==profile)return;
   if(localStorage.getItem(p.id)!==p.last)throw Error('档案已在其他页面修改。请导出当前备份，再重新登录。');
   localStorage.setItem(p.id,raw);p.last=raw;
   if(p.cloud)localStorage.setItem(p.id+'.dirty','1');
 };
 if(navigator.locks)await navigator.locks.request(p.id,commit);
 else commit();
 if(p===profile&&p.cloud){
   clearTimeout(p.timer);
   p.timer=setTimeout(()=>sync(p),900);
   $('syncStatus').textContent=p.token?'已保存在本机，正在等待同步':'离线保存中，联网登录后可同步';
 }
}
export function save(){
 if(!profile)return;
 const p=profile,data=checked(state);
 queue=queue.then(()=>write(p,data)).catch(e=>{
   p.failed=true;
   notify(e.message.includes('其他页面')?e.message:'档案保存失败，请立即导出备份，检查浏览器存储空间。');
 });
}
export async function finish(){
 if(views.size)await Promise.race([Promise.allSettled([...views]),new Promise(ok=>setTimeout(ok,1800))]);
 await queue;
 if(profile?.cloud&&profile.token&&localStorage.getItem(profile.id+'.dirty')){
   await sync(profile);
   if(localStorage.getItem(profile.id+'.dirty')&&!confirm('仍有未同步的记录，已保留在本机。继续退出吗？'))return false;
 }
 if(profile?.failed&&!confirm('部分进度未保存，仍然退出吗？建议先导出备份。'))return false;
 return true;
}
export function lock(){
 clearTimeout(profile?.timer);profile=null;Object.assign(state,blank());
 $('password').value=$('alias').value=$('restoreFile').value='';
}
export function mark(id,action){
 if(!idPattern.test(id))return;
 const r=state.records[id]??={attempts:0,correct:0};
 r.time=Date.now();
 if(action==='star')r.star=!r.star;
 if(action==='right'||action==='miss'){
   r.attempts++;
   if(action==='right')r.correct++;
 }
 if(action==='right'||action==='done'){r.wrong=false;r.due=Date.now()+3*86400000;}
 if(action==='miss'||action==='review'){r.wrong=true;r.due=Date.now();}
 save();
}
export function hasProfile(){return !!profile;}
export function cloudCall(path,body={}){
 const p=profile;
 if(!p?.token)return Promise.reject(Error('请先登录云端账号。'));
 return request(path,p.token,{...body,name:p.name});
}
export function online(){return !!profile?.token;}
export function boundAccess(){return profile?.token&&profile.ai;}
export function boundRequest(body,signal){
 if(!boundAccess())throw Error('请先登录已绑定 DeepSeek 的账号。');
 return managedRequest(profile.token,profile.name,body,signal);
}
const views=new Set();
export function logView(action){
 if(!online())return;
 const pending=cloudCall('/event',{action:'view:'+action}).catch(()=>{}).finally(()=>views.delete(pending));
 views.add(pending);
}
export function logEvent(action,text){
 if(profile?.consent&&profile.token)cloudCall('/event',{action,...(profile.scans&&action.endsWith(':photo')?{text}:{} )}).catch(()=>{});
}
async function sync(p){
 if(!p?.token||p!==profile)return;
 clearTimeout(p.timer);
 if(p.syncing){await p.syncing;if(p!==profile||!localStorage.getItem(p.id+'.dirty'))return;}
 const raw=p.last;
 if(!raw||!localStorage.getItem(p.id+'.dirty'))return;
 p.syncing=(async()=>{
   try{
    const {rev}=await request('/sync',p.token,{name:p.name,rev:p.rev,box:raw});
    p.rev=rev;
    if(localStorage.getItem(p.id)===p.last){
      localStorage.setItem(p.id+'.rev',String(rev));
      if(p.last===raw)localStorage.removeItem(p.id+'.dirty');
    }
    if(profile===p)$('syncStatus').textContent='已同步 · '+new Date().toLocaleTimeString();
   }catch(e){if(profile===p)$('syncStatus').textContent='本机已保存。'+e.message;}
 })();
 await p.syncing;p.syncing=null;
}
// Provision an empty compatible archive without logging the administrator in as the member.
async function credentialHash(token){
 const hash=await crypto.subtle.digest('SHA-256',utf8.encode(token));
 return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function initialMember(name,password){
 name=name.trim().normalize('NFC');
 if(!name||name.length>32||password.trim().length<8||password.length>128||/^sk-/i.test(name)||/^sk-/i.test(password)||/[\u0000-\u001f\u007f]/.test(name))
  throw Error('请填写账号和至少 8 位独立密码，请勿使用 API Key。');
 const salt=random(16),id='nw.cloud.1.'+encode(await crypto.subtle.digest('SHA-256',utf8.encode(name)));
 const [token,key]=await Promise.all([proof(name,password),derive(password,salt)]);
 const verifier=await credentialHash(token);
 return {name,verifier,box:await seal({id,key,salt},blank())};
}

export function localIdentity(){
 const p=profile;
 if(!p)throw Error('请先登录或解锁档案。');
 return {name:p.name,cloud:!!p.cloud,offline:!!p.cloud&&!p.token,goal:state.goal,history:state.history.length,records:Object.keys(state.records).length};
}
export async function accountInfo(){
 const p=profile,info=localIdentity();
 if(!p.token)return info;
 const server=await cloudCall('/account');
 if(profile!==p)throw Error('账号已切换，请重新打开。');
 p.ai=server.enabled?{cap:server.cap,used:server.used}:null;
 return {...info,...server};
}
async function rekey(member,oldPassword,nextPassword){
 const p=member?null:profile;
 if(!member&&!p)throw Error('请先登录。');
 const name=member||p.name,cloud=!!member||p.cloud;
 if(p?.cloud&&!p.token)throw Error('请先联网登录后再修改密码。');
 if(p?.failed)throw Error('本机档案有未保存的内容，请先备份后重新登录。');
 const id=p?.id||'nw.cloud.1.'+encode(await crypto.subtle.digest('SHA-256',utf8.encode(name)));
 const token=cloud?await proof(name,oldPassword):'';
 if(p?.token&&p.token!==token)throw Error('当前密码不正确。');
 if(p?.cloud){
  await sync(p);
  if(localStorage.getItem(id+'.dirty'))throw Error('请先完成同步，未改密。');
 }
 if(member&&localStorage.getItem(id+'.dirty'))throw Error('此浏览器有该账号未同步的内容，请先由成员同步。');
 const source=member?await request('/passwordSource',token,{name}):{box:p.last,rev:p.rev};
 // Preserve the full payload, including any fields not yet understood by this client.
 let data;
 try{
  const box=JSON.parse(source.box),original=await derive(oldPassword,decode(box.salt));
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(box.iv),additionalData:utf8.encode(id)},original,decode(box.data));
  data=JSON.parse(decoder.decode(raw));checked(data);
 }catch{throw Error('当前密码错误或档案无法解密，未改密。');}
 const salt=random(16);
 const [key,newToken]=await Promise.all([derive(nextPassword,salt),cloud?proof(name,nextPassword):'']);
 const box=await seal({key,id,salt},data);
 const verifier=cloud?await credentialHash(newToken):null;
 async function commit(){
  if(p&&(profile!==p||p.last!==source.box||localStorage.getItem(id)!==source.box||localStorage.getItem(id+'.dirty')))
   throw Error('本机档案发生变化。请先同步并重新登录。');
  let rev;
  if(cloud){
   try{
    ({rev}=await request('/password',token,{name,rev:source.rev,box,verifier}));
   }catch(e){
    if(!e.message.includes('无法确认改密结果'))throw e;
    // A disconnected response may mean the server committed successfully. Only read back.
    try{
     const check=await request('/passwordSource',newToken,{name});
     if(check.box!==box)throw Error();
     rev=check.rev;
    }catch{throw e;}
   }
  }
  if(localStorage.getItem(id)===source.box&&!localStorage.getItem(id+'.dirty')){
   try{
    localStorage.setItem(id,box);
    if(cloud)localStorage.setItem(id+'.rev',String(rev));
   }catch{
    if(!cloud)throw Error('本机存储空间不足，未修改密码。');
    if(p)p.failed=true;
    return '云端密码已更新，本机缓存写入失败，请用新密码重新登录。';
   }
  }else if(p){
   if(!cloud)throw Error('本机档案已更新，未修改密码。');
   p.failed=true;
   return '云端密码已更新，本机还有其他修改，请先备份再用新密码登录。';
  }
  if(p&&profile===p)Object.assign(p,{key,salt,last:box,...(cloud?{token:newToken,rev}:{})});
  return cloud?'已修改密码并重新加密档案。其他设备请使用新密码联网登录。':'已修改本机档案密码。';
 }
 return navigator.locks?await navigator.locks.request(id,commit):await commit();
}
export function changePassword(member,oldPassword,nextPassword){
 if(member)return rekey(member,oldPassword,nextPassword);
 const work=queue.then(()=>rekey(null,oldPassword,nextPassword));
 queue=work.catch(()=>{});
 return work;
}

export async function account(action,name,password,invite,consent){
 name=name.trim().normalize('NFC');
 if(!name||name.length>32||password.trim().length<8||/^sk-/i.test(name)||/^sk-/i.test(password))throw Error('请填写账号和至少 8 位独立密码，不要输入 API Key。');
 const id='nw.cloud.1.'+encode(await crypto.subtle.digest('SHA-256',utf8.encode(name)));
 const current=localStorage.getItem(id),dirty=localStorage.getItem(id+'.dirty');
 if(action==='register'){
   invite=invite.trim().toLowerCase();
   if(!/^[a-f0-9]{32}$/.test(invite))throw Error('请完整粘贴管理员生成的 32 位一次性邀请码。');
 }
 const offline=action==='offline',token=offline?'':await proof(name,password);
 let raw=current,rev=Number(localStorage.getItem(id+'.rev')),data=blank(),salt=random(16),key,scans=false,ai=null;
 if(action==='register'){
   if(current)throw Error('本机已有同名账号，请直接登录。');
   key=await derive(password,salt);
   raw=await seal({key,id,salt},data);
   ({rev}=await request('/register',token,{name,invite:invite.trim(),consent,box:raw}));
 }else{
   if(!offline){
     let remote;
     try{remote=await request('/login',token,{name});}
     catch(e){
       if(current&&/连接|超时|响应/.test(e.message))throw Error(e.message+' 本机已有此账号的记录，可离线解锁。');
       throw e;
     }
     consent=!!remote.consent;
     ai=remote.ai||null;
     scans=consent&&!!remote.scans;
     if(dirty&&current&&rev!==remote.rev&&remote.box!==current){
       if(!confirm('本机和云端都有未合并的修改。确定使用云端版本覆盖本机吗？取消后可离线解锁并导出备份。'))throw Error('已取消覆盖，本机记录保留。');
       raw=remote.box;
     }else if(!dirty||!current)raw=remote.box;
     rev=remote.rev;
   }else if(!raw)throw Error('这台设备还没有此账号的离线记录，请先联网登录一次。');
   try{
     const box=JSON.parse(raw);salt=decode(box.salt);key=await derive(password,salt);
     data=checked(JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(box.iv),additionalData:utf8.encode(id)},key,decode(box.data)))));
   }catch{throw Error('档案解锁失败，请核对账号和密码。');}
 }
 localStorage.setItem(id,raw);localStorage.setItem(id+'.rev',String(rev));
 if(raw!==current)localStorage.removeItem(id+'.dirty');
 profile={cloud:true,id,key,salt,last:raw,name,token,rev,consent:!offline&&consent,scans,ai};
 if(!offline)logView('mine:login');
 Object.assign(state,data);
 $('identity').textContent=name+' · 我的';$('owner').textContent=name;
 $('goal').value=state.goal;$('depth').value=state.depth;
 $('profileGate').hidden=true;$('profileActions').hidden=false;
 $('cloudTools').hidden=false;$('consent').checked=profile.consent;
 $('scans').checked=scans;$('scans').disabled=!profile.consent;
 $('consent').disabled=$('syncNow').disabled=$('deleteAccount').disabled=offline;
 $('syncStatus').textContent=offline?'离线解锁 · 记录仅保存在本机':'已连接云端 · 加密同步';
 if(dirty&&!offline)await sync(profile);
}
export function initArchive(redraw,usesApiKey){
 for(let y=2027;y<=2050;y++)$('goal').add(new Option(y,y));
 $('goal').value=state.goal;
 $('goal').onchange=()=>{state.goal=Number($('goal').value);save();};
 $('depth').onchange=()=>{state.depth=$('depth').value;save();};
 $('syncNow').onclick=async()=>{
   await queue;
   if(!profile?.token)return;
   await sync(profile);
   if(!localStorage.getItem(profile.id+'.dirty')){
     try{
       const remote=await cloudCall('/status');
       $('syncStatus').textContent=remote.rev===profile.rev?'已与云端一致':'云端有更新，请退出后重新登录。';
     }catch(e){notify(e.message);}
   }
 };
 $('consent').onchange=$('scans').onchange=async()=>{
   const p=profile,consent=$('consent').checked,scans=consent&&$('scans').checked;
   $('consent').disabled=$('scans').disabled=true;
   try{
    await cloudCall('/consent',{consent,scans});Object.assign(p,{consent,scans});
    notify(!consent?'已清除额外分享的操作和识别文字，站内浏览记录仍保留。':scans?'已开启识别文字分享。':'已开启额外操作分享，不包含识别文字。');
   }catch(err){notify(err.message);}
   finally{
    $('consent').checked=p.consent;$('scans').checked=p.scans;
    $('consent').disabled=false;$('scans').disabled=!p.consent;
   }
 };
 $('deleteAccount').onclick=async()=>{
   if(!confirm('永久删除此账号、学习记录、反馈、广场帖子及其讨论、收藏和本机副本？其他设备上的离线副本需另行清理。'))return;
   try{
    await queue;await cloudCall('/delete');
    for(const suffix of ['','.dirty','.rev'])localStorage.removeItem(profile.id+suffix);
    lock();location.reload();
   }catch(e){notify(e.message);}
 };
 $('switch').onclick=()=>$('logout').click();
 $('backup').onclick=async()=>{
   if(!profile)return;
   try{
     const content=await seal({...profile,id:profile.id.replace(/^nw\.cloud\.1\./,'ms.study.1.')},checked(state));
     if(window.NoWorries?.backup){window.NoWorries.backup(content);return;}
     const link=document.createElement('a');
     link.href=URL.createObjectURL(new Blob([content],{type:'application/json'}));
     link.download='No-worries-'+new Date().toISOString().slice(0,10)+'.json';link.click();
     setTimeout(()=>URL.revokeObjectURL(link.href),10000);
   }catch{notify('导出失败，请重试。');}
 };
 $('profileForm').onsubmit=async event=>{
   event.preventDefault();notify();
   const action=event.submitter?.id||'unlock';
   const name=$('alias').value.trim().normalize('NFC');
   const secret=$('password').value;
   if(!name||secret.trim().length<8||usesApiKey(name)||usesApiKey(secret)||/^sk-/i.test(name)||/^sk-/i.test(secret)){
     notify('请输入档案名和独立的至少 8 位密码，不可使用 API Key。');return;
   }
   const buttons=Array.from($('profileForm').querySelectorAll('button'));
   if(buttons[0].disabled)return;
   buttons.forEach(b=>b.disabled=true);
   try{
     const id='ms.study.1.'+encode(await crypto.subtle.digest('SHA-256',utf8.encode(name)));
     const current=localStorage.getItem(id);
     if(action!=='unlock'&&current){notify('已有同名档案。请解锁，或改用其他名称建立档案。');return;}
     let raw=current;
     if(action==='restore'){
       const file=$('restoreFile').files[0];
       if(!file||file.size>1500000){notify('请选择 1.5 MB 以内的加密备份。');return;}
       raw=await file.text();
     }
     if(action!=='create'&&!raw){notify('本浏览器未找到该档案。请检查名字或导入备份。');return;}
     if(action!=='create'&&Object.keys(state.records).length&&!confirm('解锁后会替换临时学习进度，继续吗？'))return;
     let data=checked(state),salt=random(16),key;
     if(action==='create'){
       key=await derive(secret,salt);
     }else{
       const box=JSON.parse(raw);
       if(box.version!==1)throw Error();
       salt=decode(box.salt);
       const iv=decode(box.iv);
       if(salt.length!==16||iv.length!==12)throw Error();
       key=await derive(secret,salt);
       const content=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:utf8.encode(id)},key,decode(box.data));
       data=checked(JSON.parse(decoder.decode(content)));
     }
     if($('workspace').hidden)return;
     profile={id,key,salt,last:current,name};
     if(action!=='unlock')await write(profile,data);
     Object.assign(state,data);
     $('identity').textContent=name+' · 我的档案';$('owner').textContent=name;
     $('goal').value=state.goal;$('depth').value=state.depth;
     $('profileGate').hidden=true;$('profileActions').hidden=false;
     $('profileForm').reset();redraw();
   }catch(e){
     profile=null;
     notify(e.name==='QuotaExceededError'||e.name==='SecurityError'?'浏览器存储不可用，请检查设置。':'未能打开档案，请核对档案名、密码和备份是否正确。');
   }finally{
     $('password').value='';buttons.forEach(b=>b.disabled=false);
   }
 };
}
