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
const blank=()=>({goal:2028,depth:'teach',colors:[],records:{}});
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
 return {goal:data.goal,depth:data.depth,colors:data.colors,records};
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
 };
 if(navigator.locks)await navigator.locks.request(p.id,commit);
 else commit();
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
 await queue;
 if(profile?.failed&&!confirm('部分进度未保存，仍然退出吗？建议先导出备份。'))return false;
 return true;
}
export function lock(){
 profile=null;Object.assign(state,blank());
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
export function initArchive(redraw,usesApiKey){
 for(let y=2027;y<=2050;y++)$('goal').add(new Option(y,y));
 $('goal').value=state.goal;
 $('goal').onchange=()=>{state.goal=Number($('goal').value);save();};
 $('depth').onchange=()=>{state.depth=$('depth').value;save();};
 $('switch').onclick=()=>$('logout').click();
 $('backup').onclick=async()=>{
   if(!profile)return;
   try{
     const content=await seal(profile,checked(state));
     const link=document.createElement('a');
     link.href=URL.createObjectURL(new Blob([content],{type:'application/json'}));
     link.download='MathSolver-'+new Date().toISOString().slice(0,10)+'.json';link.click();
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
     profile={id,key,salt,last:current};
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
