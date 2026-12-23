const routes=['https://no-worries-study.1024708333.workers.dev','https://no-worries-fxb2k.pages.dev'];
let active;
const enc=new TextEncoder();
class ConnectionError extends Error {}
async function send(route,path,options,timeout){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);
 try{
  const r=await fetch(route+path,{...options,credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl.signal});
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
// Race only public health checks. Registration and other writes must never be replayed.
async function probe(route){
 try{
  const result=await send(route,'/health',{},6500);
  if(result.ok===true&&result.app==='No worries')return {route,ok:true};
  return {route,error:'服务异常'};
 }catch(e){return {route,error:e instanceof ConnectionError?e.message:'服务异常'};}
}
function report(results){
 return results.map((r,i)=>(i?'备用线路':'主线路')+' · '+(r.ok?'可用':r.error)).join('　');
}
export async function diagnose(){
 const results=await Promise.all(routes.map(probe));
 active=results.find(r=>r.ok)?.route;
 return report(results)+(active?'\n已自动选择可用线路。':'\n请切换 Wi-Fi 或流量，并检查联网权限。');
}
async function choose(){
 const checks=routes.map(probe);
 const first=await Promise.race(checks);
 if(first.ok)return first.route;
 const results=await Promise.all(checks),available=results.find(r=>r.ok);
 if(available)return available.route;
 throw new ConnectionError(report(results)+'。请切换 Wi-Fi 或流量后重试。');
}
export async function request(path,token,body={}){
 const auth=path==='/register'||path==='/login'||path==='/admin/dashboard';
 let route;
 try{
  route=(!active||auth)?await choose():active;
 }catch(e){
  active=undefined;
  if(path==='/register')throw Error('尚未提交注册。'+e.message);
  throw e;
 }
 const post=url=>send(url,path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)},20000);
 active=route;
 try{return await post(route);}
 catch(e){
  if(!(e instanceof ConnectionError))throw e;
  active=undefined;
  if(['/login','/admin/dashboard','/shared'].includes(path)){
   const other=routes.find(r=>r!==route);
   if((await probe(other)).ok){
    const result=await post(other);
    active=other;
    return result;
   }
  }
  if(path==='/register')throw Error(e.message+'，无法确认注册结果。请先用同一账号和密码登录，确认后再决定是否重新注册。');
  throw Error(e.message+'，请检查网络和操作结果。');
 }
}
export async function proof(name,password){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',iterations:600000,hash:'SHA-256',salt:enc.encode('No worries login v1:'+name)},key,256);
 return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
}
