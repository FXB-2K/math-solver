export const endpoint='https://no-worries-study.1024708333.workers.dev';
const enc=new TextEncoder();
export async function request(path,token,body={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
 try{
  const r=await fetch(endpoint+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),credentials:'omit',redirect:'error',signal:ctrl.signal});
  const data=await r.json();
  if(!r.ok)throw Error(data.message||'云端暂不可用');
  return data;
 }catch(e){
  if(e instanceof TypeError||e.name==='AbortError'||e.name==='SyntaxError')throw Error('暂时无法连接云端。可使用本机离线解锁。');
  throw e;
 }finally{clearTimeout(timer);}
}
export async function proof(name,password){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',iterations:600000,hash:'SHA-256',salt:enc.encode('No worries login v1:'+name)},key,256);
 return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
}
