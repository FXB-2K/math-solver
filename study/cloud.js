const routes=['https://no-worries-study.1024708333.workers.dev','https://no-worries-fxb2k.pages.dev'];
let active;
const enc=new TextEncoder();
class ConnectionError extends Error {}
const native=typeof window!=='undefined'&&typeof window.NoWorries?.cloud==='function';
const calls=new Map();
if(native){
 window.nwCloudResult=(id,code,data)=>calls.get(id)?.(code,data);
 const opt=document.getElementById('nativeMode');
 if(opt){
  opt.parentElement.hidden=false;
  opt.checked=localStorage.getItem('nw.native')==='1';
  opt.onchange=()=>{localStorage.setItem('nw.native',opt.checked?'1':'0');active=undefined;document.getElementById('cloudReport').textContent='';};
 }
}
function nativeFetch(route,path,options){
 const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const {signal}=options;
 return new Promise((resolve,reject)=>{
  let stream;
  function finish(){calls.delete(id);signal.removeEventListener('abort',abort);}
  function abort(){window.NoWorries.abortCloud(id);fail('连接超时或已取消');}
  function fail(message){
   finish();const err=new ConnectionError(message);
   if(stream)stream.error(err);else reject(err);
  }
  if(signal.aborted)return abort();
  signal.addEventListener('abort',abort,{once:true});
  calls.set(id,(code,data)=>{
   if(code<0)return fail(({dns:'域名解析失败',tls:'安全连接失败',timeout:'连接超时',format:'响应异常'})[data]||'网络连接失败');
   if(code===1){finish();stream.close();return;}
   if(code===0){stream.enqueue(Uint8Array.from(atob(data),c=>c.charCodeAt(0)));return;}
   const body=new ReadableStream({start(c){stream=c;},cancel(){finish();window.NoWorries.abortCloud(id);}});
   resolve(new Response(body,{status:code,headers:{'Content-Type':data==='stream'?'text/event-stream':'application/json'}}));
  });
  try{
   if(!window.NoWorries.cloud(id,route.index,path,options.headers.Authorization||'',options.body))fail('系统通道暂不可用');
  }catch{fail('系统通道异常');}
 });
}
function transport(route,path,options){
 if(route.system)return nativeFetch(route,path,options);
 return fetch(routes[route.index]+path,{...options,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
}
function options(body,token,signal){
 return {method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal};
}
async function send(route,path,body,token,timeout){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);
 try{
  const r=await transport(route,path,options(body,token,ctrl.signal));
  if(!r.headers.get('content-type')?.includes('application/json'))throw new ConnectionError('响应异常（HTTP '+r.status+'）');
  const data=await r.json();
  if(!data||typeof data!=='object'||Array.isArray(data))throw new ConnectionError('响应格式异常');
  if(!r.ok)throw Error(data.message||'云端请求失败（HTTP '+r.status+'）');
  return data;
 }catch(e){
  if(ctrl.signal.aborted)throw new ConnectionError('连接超时');
  if(e instanceof TypeError)throw new ConnectionError('连接失败');
  if(e.name==='SyntaxError')throw new ConnectionError('响应格式异常');
  throw e;
 }finally{clearTimeout(timer);}
}
function candidates(){
 const web=routes.map((_,index)=>({index,system:false}));
 if(!native)return web;
 const system=routes.map((_,index)=>({index,system:true}));
 return document.getElementById('nativeMode')?.checked?system:[...web,...system];
}
async function probe(route){
 const result=await send(route,'/health',{},route.system?'':'connectivity-check',route.system?18000:13000);
 if(!result.ok||result.app!=='No worries'||!result.post)throw new ConnectionError('服务响应异常');
 return route;
}
function label(r){return (r.index?'备用线路':'主线路')+(r.system?'（系统）':'');}
function summarize(all,errors){
 return all.map((r,i)=>label(r)+' · '+(errors[i]?.message||'可用')).join('\n');
}
export async function diagnose(){
 const all=candidates(),res=await Promise.allSettled(all.map(probe));
 active=res.find(r=>r.status==='fulfilled')?.value;
 return summarize(all,res.map(r=>r.reason))+(active?'\n当前可用 · '+label(active):'\n请检查应用联网权限及 Wi-Fi 认证，或切换网络。');
}
async function choose(exclude){
 const all=candidates().filter(r=>!exclude||exclude.index!==r.index||exclude.system!==r.system);
 try{return await Promise.any(all.map(probe));}
 catch(e){throw new ConnectionError(summarize(all,e.errors||all.map(()=>Error('连接失败')))+'。请检查 Wi-Fi 或切换网络。');}
}
export async function request(path,token,body={}){
 if(path==='/paper'){
   const system=!!native&&document.getElementById('nativeMode')?.checked;
   try{return await send({index:1,system},path,body,token,35000);}
   catch(e){if(!native||!(e instanceof ConnectionError))throw e;return send({index:1,system:!system},path,body,token,35000);}
 }
 const auth=path==='/register'||path==='/login'||path==='/admin/dashboard';
 let route;
 try{route=(!active||auth)?await choose():active;}
 catch(e){
  active=undefined;
  if(path==='/register')throw Error('尚未提交注册。'+e.message);
  throw e;
 }
 active=route;
 const post=url=>send(url,path,body,token,25000);
 try{return await post(route);}
 catch(e){
  if(!(e instanceof ConnectionError))throw e;
  active=undefined;
  if(['/login','/admin/dashboard','/shared','/posts','/replies','/tickets','/status','/account','/passwordSource'].includes(path)){
   const other=await choose(route);
   const result=await post(other);active=other;return result;
  }
  if(path==='/password')throw Error('网络中断，无法确认改密结果。请联网用新密码登录核对，若未生效再用旧密码。');
  if(path==='/register')throw Error(e.message+'，无法确认注册结果。请先用同一账号和密码登录，确认后再决定是否重新注册。');
  throw Error(e.message+'，请检查网络和操作结果。');
 }
}
// Never retry a generation, even when the first response is lost.
export async function managedRequest(token,name,input,signal){
 const route=active||await choose();
 if(signal.aborted)throw Error('已取消。');
 let response;
 try{response=await transport(route,'/generate',options({name,input},token,signal));}
 catch{active=undefined;throw Error('无法连接账号绑定服务，未自动重试。');}
 if(!response.ok){
  const data=await response.json().catch(()=>({}));
  throw Error(data.message||'绑定服务暂时不可用，未自动重试。');
 }
 return response;
}
export async function proof(name,password){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',iterations:600000,hash:'SHA-256',salt:enc.encode('No worries login v1:'+name)},key,256);
 return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
}
