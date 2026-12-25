import {library} from './book.js?v=nw10';
import {printTools,solved} from './print.js?v=10';
import {historyUI,reused} from './journal.js?v=nw9';
import {diagnose} from './cloud.js?v=nw9';
import {initSocial} from './social.js?v=nw9';

import {accountPanel} from './account-panel.js?v=9';
import {hasPersonalKey,connect,disconnect,stop,readPage,solveQuestions,savedAnswer,describeError,usesApiKey} from './teacher.js?v=nw9';
import {initArchive,finish,lock,notify,account,boundAccess} from './archive.js?v=nw9';
import {courses} from './courses.js?v=nw10';
import {initReading} from './reading.js?v=nw10';
const $=id=>document.getElementById(id);
const credential=$('key'),login=$('login'),workspace=$('workspace');
if(window.self!==window.top||!window.isSecureContext){
 document.body.textContent='请在浏览器中直接打开 HTTPS 自习室网址。';
 throw Error('Secure top-level browsing context required');
}
login.hidden=false;
if(window.NoWorries)$('library').hidden=true;
const root=document.documentElement;
function setTheme(dark){
 root.dataset.theme=dark?'dark':'light';
 $('theme').title=dark?'切换到浅色主题':'切换到深色主题';
 $('theme').setAttribute('aria-label',$('theme').title);
}
setTheme(matchMedia('(prefers-color-scheme: dark)').matches);
$('theme').onclick=()=>{
 setTheme(root.dataset.theme!=='dark');
 reading.reset();
};
if(location.hash==='#expired'){
 $('guest').open=true;$('error').textContent='密钥已失效，请重新验证。';history.replaceState(null,'',location.pathname);
}
function hideKey(){
 credential.value='';credential.type='password';
 $('reveal').textContent='显示';$('reveal').setAttribute('aria-pressed','false');
}
hideKey();
$('reveal').onclick=()=>{
 const reveal=credential.type==='password';
 credential.type=reveal?'text':'password';
 $('reveal').textContent=reveal?'隐藏':'显示';
 $('reveal').setAttribute('aria-pressed',String(reveal));
};
let mathLoaded=false;
function loadMath(){
 if(mathLoaded)return;
 mathLoaded=true;
 window.MathJax={tex:{inlineMath:[['\\(','\\)'],['$','$']],packages:{'[-]':['html','require','autoload']}},
   svg:{fontCache:'local'},options:{enableMenu:false},startup:{typeset:false}};
 for(const path of ['mathlive/mathlive.min.js','mathjax-tex-svg.js']){
   const script=document.createElement('script');
   script.src='../vendor/'+path;
   script.onload=()=>{
     if(path.startsWith('mathlive')){
       if(window.MathfieldElement){
         MathfieldElement.fontsDirectory=new URL('../vendor/mathlive/fonts',location.href).href;
         MathfieldElement.soundsDirectory=null;
       }
       renderInput();
     }else{
       typeset(questions).catch(()=>{});
       typeset($('material')).catch(()=>{});
       typeset($('mathExample')).catch(()=>{});
       if(!busy)typeset(result).catch(()=>{});
       renderInput();
     }
   };
   document.head.appendChild(script);
 }
}
function enter(){
 login.hidden=$('library').hidden=true;
 document.body.classList.remove('welcome');workspace.hidden=$('logout').hidden=false;
 $('keySlot').append($('access'));
 $('connect').textContent='验证密钥';
 if(boundAccess())showBound();
 loadMath();window.scrollTo(0,0);
}
function showBound(){
 $('setKey').textContent='DeepSeek · 已绑定';
 $('boundInfo').hidden=false;$('useBound').hidden=false;
 $('boundInfo').textContent='已使用账号绑定的 DeepSeek · 每日上限 '+boundAccess().cap+' 次。题目和图片经云端转发，不保存转发内容。';
}
$('accountInfo').onclick=()=>accountPanel({usesApiKey,onUpdate(){
 if(hasPersonalKey()){
  $('useBound').hidden=!boundAccess();return;
 }
 if(boundAccess())showBound();
 else{
  $('setKey').textContent='连接 DeepSeek';$('boundInfo').hidden=$('useBound').hidden=true;
 }
}}).catch(e=>notify(e.message));
$('useBound').onclick=()=>{disconnect();hideKey();showBound();$('keyPane').close();};
$('join').onclick=()=>{
 const signup=$('signup');signup.hidden=!signup.hidden;
 $('invite').required=!signup.hidden;
 $('passcode').autocomplete=signup.hidden?'current-password':'new-password';
 $('offline').hidden=!signup.hidden;
 $('authError').textContent='';
 $('signIn').textContent=signup.hidden?'登录':'创建账号并进入';
 $('join').textContent=signup.hidden?'注册账号':'返回登录';
};
async function sign(action){
 if($('signIn').disabled)return;
 const buttons=Array.from($('account').querySelectorAll('button')).concat($('connect'));
 buttons.forEach(b=>b.disabled=true);
 $('cloudReport').textContent='';
 $('authError').textContent=action==='offline'?'正在解锁…':action==='register'?'正在连接云端并创建账号…':'正在连接云端并登录…';
 try{
   await account(action,$('username').value,$('passcode').value,$('invite').value,false);
   $('account').reset();$('authError').textContent='';enter();syncGoal();reading.reset();
 }catch(e){$('authError').textContent=e.message;}
 finally{buttons.forEach(b=>b.disabled=false);}
}
$('account').onsubmit=e=>{e.preventDefault();sign($('signup').hidden?'login':'register');};
$('offline').onclick=()=>sign('offline');
$('testCloud').onclick=async()=>{
 $('testCloud').disabled=true;
 $('cloudReport').textContent='正在检测两条线路，不会提交账号信息…';
 try{$('cloudReport').textContent=await diagnose();}
 finally{$('testCloud').disabled=$('signIn').disabled;}
};
$('localEntry').onclick=()=>{
 $('account').reset();hideKey();enter();bank.visit('mine','quick');
 $('profileGate').scrollIntoView({block:'start'});
};
$('setKey').onclick=()=>{$('keyPane').showModal();credential.focus();};
$('keyClose').onclick=()=>$('keyPane').close();
$('keyPane').onclose=()=>{hideKey();$('error').textContent='';};
window.nwNewVersion=version=>{
 for(const id of ['loginUpdate','updates']){
   $(id).textContent='更新至 '+version;
   $(id).classList.add('newRelease');
 }
};
if(window.NoWorries?.checkUpdate){
 $('loginUpdate').hidden=false;
 $('loginUpdate').onclick=() =>window.NoWorries.checkUpdate(true);
 window.NoWorries.checkUpdate(false);
}
$('updates').onclick=async()=>{
 if(window.NoWorries?.checkUpdate){window.NoWorries.checkUpdate(true);return;}
 const out=$('updateInfo');out.textContent='正在检查版本…';
 try{
  const res=await fetch('https://fxb-2k.github.io/math-solver/study/version.json?t='+Date.now(),{cache:'no-store',credentials:'omit'});
  if(!res.ok)throw Error();
  const latest=await res.json();
  const current=window.NoWorries?.versionCode?.()||10;
  out.textContent=latest.code>current?'发现新版 '+latest.name+' · '+latest.notes+' ':'已是最新版本 1.6.1';
  if(latest.code>current){
    const a=document.createElement('a');a.href='https://fxb-2k.github.io/math-solver/study/No-worries.apk?v='+Number(latest.code);
    a.textContent='下载安卓更新';out.append(a);
  }
 }catch{out.textContent='暂时无法检查更新，请稍后重试。';}
};
$('access').onsubmit=async e=>{
 e.preventDefault();
 if($('connect').disabled)return;
 $('error').textContent='';
 $('connect').disabled=credential.disabled=$('reveal').disabled=true;
 $('connect').textContent='正在验证…';
 try{
   await connect(credential.value.trim());
   hideKey();
   if(workspace.hidden)enter();
   $('keyPane').close();$('setKey').textContent='已连接 · 换密钥';
   $('boundInfo').hidden=true;
 }catch(e){
   $('error').textContent=describeError(e);
 }finally{
   $('connect').disabled=credential.disabled=$('reveal').disabled=false;
   $('connect').textContent=workspace.hidden?'验证并进入':'验证密钥';
 }
};
$('cancel').onclick=stop;
$('logout').onclick=async()=>{
 if(!await finish())return;
 disconnect();hideKey();lock();
 workspace.hidden=true;
 location.replace(location.pathname);
};
window.addEventListener('keyexpired',()=>{
 if(boundAccess()){showBound();notify('个人密钥失效，已恢复账号绑定。未自动重试。');return;}
 if(!$('cloudTools').hidden||!$('profileActions').hidden){
   hideKey();$('setKey').textContent='重新连接 DeepSeek';$('keyPane').showModal();$('error').textContent='密钥已失效，请重新验证。';return;
 }
 workspace.hidden=true;hideKey();
 finish().finally(()=>{lock();location.replace(location.pathname+'?login#expired');});
});
window.addEventListener('pagehide',()=>{
 disconnect();hideKey();lock();workspace.hidden=true;
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
const result=$('result'),field=$('formula'),input=$('input'),preview=$('preview');
const ctx=preview.getContext('2d'),original=document.createElement('canvas');
const go=$('go'),read=$('recognize'),statusLine=$('status');
const solvePage=$('solvePage'),questions=$('questions');
let busy=false,pending=false,cropping=false,drag=null,working=null,attempted=false,timer;
let reference='',sourceName='';
let availability=0;
function answerOptions(){
 return {source:sourceName,depth:$('depth').value,reference,instruction:bank.subject()==='politics'?'分析考点，逐项解释选项或列出材料对应的答题要点。将参考答案与推断分开，不编造出处、频率、评分或最新政策。':''};
}
function checkSaved(){
 const version=++availability;
 if(go.disabled||busy)return;
 const batch=isBatch(),items=batch?selected():null,question=batch?JSON.stringify(items):input.value.trim();
 queueMicrotask(async()=>{
   if(version!==availability||go.disabled||busy)return;
   const {found}=await savedAnswer(question,items?.length||0,answerOptions());
   if(found&&version===availability&&!go.disabled){
     go.textContent='查看已存解答 · 免费';
     $('hint').textContent='题目、模式和参考资料一致，直接读取历史，不调用 AI。';
   }
 });
}
const hasImage=()=>!$('photo').hidden;
const isBatch=()=>!$('batch').hidden;
$('back').onclick=()=>$('review').scrollIntoView({block:'start'});
const selected=()=>Array.from(questions.querySelectorAll('.question'))
 .filter(row=>row.querySelector('input').checked)
 .map(row=>row.querySelector('textarea').value.trim());
function status(message,error=false){
 statusLine.className=error?'error':'';
 statusLine.textContent=message;
}
function controls(){
 for(const el of document.querySelectorAll('#subjects button,#modes button,#identity,#bank button,#bank select,#find,#reader button,#reader input,#reader textarea,#sentence,#depth,#answer button,#reference button,#candidates button'))el.disabled=busy;
 for(const id of ['theme','accountInfo','historyBtn','regenerate','setKey','squareBtn','feedbackBtn','shareInput','reportInput'])$(id).disabled=busy;
 $('prevSentence').disabled=busy||$('sentence').selectedIndex<=0;
 $('nextSentence').disabled=busy||$('sentence').selectedIndex>=$('sentence').length-1;
 const batch=isBatch(),items=batch?selected():[input.value.trim()];
 const limit=batch?24000:4000,n=items.join('').length;
 const empty=!items.length||items.some(q=>!q);
 $('count').textContent=batch?'已选 '+items.length+' / '+questions.childElementCount+' 题':n+' / 4000';
 go.disabled=busy||pending||empty||n>limit||cropping;
 $('match').disabled=go.disabled||items.length!==1;
 $('match').textContent=batch&&items.length!==1?'勾选一道题后可匹配真题':'匹配真题 · 本机检索';
 go.textContent=batch?'发送给 DeepSeek 解答选中 '+items.length+' 题':'发送给 DeepSeek 解题';
 $('select').textContent=items.length===questions.childElementCount?'取消全选':'全选';
 read.disabled=solvePage.disabled=busy||!hasImage()||cropping;
 if(!busy){
   read.textContent=attempted?'重新识别，先核对':'只识别，先核对';
   solvePage.textContent='整页识别并解题';
 }
 for(const id of ['file','camera','crop','rotate','reset','remove','select','manual'])$(id).disabled=busy;
 for(const el of questions.querySelectorAll('input,textarea'))el.disabled=busy;
 input.readOnly=busy;
 field.readOnly=busy;
 $('hint').className=n>limit||batch&&empty?'error':'';
 $('hint').textContent=n>limit?'超过 '+limit+' 字，请分批发送。':
  pending?'当前照片待识别。移除照片后可继续发送已有文字。':
  batch&&empty?'请勾选题目并补全空白题干。':
  reference?'将发送题目及所列真题参考资料，按 DeepSeek 的规则计费。':batch?'仅将勾选的题目文字合并发送一次，按 DeepSeek 的规则计费。':'优先读取相同题目和模式的历史解答。新解答按量计费。';
 checkSaved();
}
function detach(){
 $('inputFigure').replaceChildren();
 reference=sourceName='';$('reference').replaceChildren();$('reference').hidden=true;
 clearMath($('candidates'));$('candidates').replaceChildren();$('candidates').hidden=true;
}
function attach(source,ref){
 detach();sourceName=source;reference=ref;
 if(ref){
   const tag=document.createElement('strong');tag.textContent='随题参考 · '+source;
   const drop=document.createElement('button');drop.className='plain';drop.textContent='移除参考';
   drop.onclick=()=>{detach();controls();};
   const box=document.createElement('details'),summary=document.createElement('summary'),info=document.createElement('div');
   summary.textContent='查看将发送的资料';info.className='copy';info.textContent=ref;
   box.append(summary,info);$('reference').append(tag,document.createElement('br'),drop,box);
   $('reference').hidden=false;
 }
 controls();
}
function setQuestion(q,source,ref,figure){
 if(busy)return false;
 if((hasImage()||isBatch()||input.value.trim())&&!confirm('将替换当前题目和照片，继续吗？'))return false;
 clearPhoto();showQuestions(null);input.value=q;attach(source,ref);
 if(figure)$('inputFigure').append(NWFigures.render(figure));
 $('answer').hidden=true;delete $('answer').dataset.subject;status('已从真题库填入，可在下方核对后发送。');renderInput();
 return true;
}
async function typeset(node){
 if(window.MathJax && MathJax.startup && MathJax.startup.promise){
   await MathJax.startup.promise;
   if(MathJax.typesetPromise)await MathJax.typesetPromise([node]);
 }
}
function clearMath(node){
 if(window.MathJax && MathJax.typesetClear)MathJax.typesetClear([node]);
}
function showQuestions(items){
 clearMath(questions);questions.replaceChildren();
 $('batch').hidden=!items;$('single').hidden=!!items;
 $('reviewTitle').textContent=items?'识别到 '+items.length+' 道题':'输入题目';
 if(!items)return;
 input.value='';renderInput();
 items.forEach((text,i)=>{
   const row=document.createElement('div');row.className='question';
   row.innerHTML='<label><input type="checkbox" checked><span></span></label><textarea></textarea><div class="math"></div>';
   const title=row.querySelector('span'),edit=row.querySelector('textarea'),math=row.querySelector('.math');
   edit.value=text;edit.rows=Math.min(8,Math.max(2,text.split('\n').length+Math.floor(text.length/20)));
   edit.setAttribute('aria-label','核对第 '+(i+1)+' 道题');
   let update;
   function previewText(){
     const unclear=edit.value.includes('〔不清〕');
     title.textContent='第 '+(i+1)+' 道'+(unclear?' · 请核对条件':'');
     title.className=unclear?'warning':'';
     clearMath(math);
     math.textContent=edit.value.includes('$')?edit.value:'';
   }
   edit.oninput=()=>{
     detach();controls();clearTimeout(update);
     update=setTimeout(()=>{previewText();typeset(math).catch(()=>{});},300);
   };
   row.querySelector('input').onchange=()=>{detach();controls();};
   questions.append(row);previewText();
 });
 typeset(questions).catch(()=>{});
}
$('select').onclick=()=>{
 detach();
 const all=selected().length===questions.childElementCount;
 for(const box of questions.querySelectorAll('input'))box.checked=!all;
 controls();
};
$('manual').onclick=()=>{
 if(!confirm('清空已识别题目，改为手动输入？'))return;
 detach();showQuestions(null);renderInput();input.focus();
};
function renderInput(){
 controls();
 const v=input.value.trim();
 const mixed=/[\u4e00-\u9fff$]/.test(v);
 const box=$('mathPreview');
 clearTimeout(timer);
 box.hidden=!v||!mixed||!v.includes('$')||v.length>4000;
 if(!box.hidden){
   timer=setTimeout(()=>{
     if(window.MathJax && MathJax.typesetClear)MathJax.typesetClear([box]);
     box.textContent=v;typeset(box).catch(()=>{});
   },180);
 }
 field.hidden=!v||mixed||v.length>4000||typeof field.setValue!=='function';
 if(!field.hidden){
   try{field.setValue(v,{silenceNotifications:true});}catch(e){field.hidden=true;}
 }
}
function manual(){
 detach();
 if(pending){
   pending=false;
   status('已改为手动输入。发送时只使用下方文字。');
 }
 controls();
}
input.oninput=()=>{manual();renderInput();};
field.oninput=()=>{if(!field.hidden&&!busy){input.value=field.value;manual();}};
renderInput();
function cropMode(on){
 cropping=on;drag=null;
 if(working)ctx.drawImage(working,0,0);
 if(!on)working=null;
 preview.classList.toggle('cropping',on);
 $('crop').textContent=on?'取消框选':'框选题目';
 controls();
}
function changed(message){
 detach();
 pending=true;attempted=false;
 status(message);controls();
}
function restore(){
 cropMode(false);
 preview.width=original.width;preview.height=original.height;
 ctx.drawImage(original,0,0);
 changed('可直接识别整页。框选后只发送框内图片。');
}
function clearPhoto(){
 cropMode(false);
 $('photo').hidden=true;
 original.width=original.height=preview.width=preview.height=0;
 pending=attempted=false;
 status('已移除图片，保留下方文字。');controls();
}
$('remove').onclick=clearPhoto;
$('reset').onclick=restore;
$('rotate').onclick=()=>{
 cropMode(false);
 const copy=document.createElement('canvas');
 copy.width=preview.width;copy.height=preview.height;
 copy.getContext('2d').drawImage(preview,0,0);
 preview.width=copy.height;preview.height=copy.width;
 ctx.save();ctx.translate(preview.width,0);ctx.rotate(Math.PI/2);
 ctx.drawImage(copy,0,0);ctx.restore();copy.width=0;
 changed('已旋转，请点击开始识别。');
};
$('crop').onclick=()=>{
 if(cropping){cropMode(false);status('已取消框选。');return;}
 working=document.createElement('canvas');
 working.width=preview.width;working.height=preview.height;
 working.getContext('2d').drawImage(preview,0,0);
 cropMode(true);
 status('在照片上按住并拖动，松手后保留框内的题目。');
};
function pixel(e){
 const r=preview.getBoundingClientRect();
 return [Math.round(preview.width*Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))),
         Math.round(preview.height*Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)))];
}
function rect(e){
 const [x,y]=pixel(e);
 return [Math.min(x,drag.x),Math.min(y,drag.y),Math.abs(x-drag.x),Math.abs(y-drag.y)];
}
preview.onpointerdown=e=>{
 if(!cropping||drag||!e.isPrimary)return;
 const [x,y]=pixel(e);drag={x,y,id:e.pointerId};
 preview.setPointerCapture(e.pointerId);
};
preview.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const [x,y,w,h]=rect(e);
 ctx.drawImage(working,0,0);ctx.fillStyle='rgba(15,19,46,.48)';ctx.fillRect(0,0,preview.width,preview.height);
 if(w&&h)ctx.drawImage(working,x,y,w,h,x,y,w,h);
 ctx.strokeStyle='#7371ff';ctx.lineWidth=Math.max(2,preview.width/150);ctx.strokeRect(x,y,w,h);
};
preview.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const [x,y,w,h]=rect(e);
 const source=working;
 cropMode(false);
 if(w<18||h<10){status('选择范围太小，请重新框选。',true);return;}
 preview.width=w;preview.height=h;
 ctx.drawImage(source,x,y,w,h,0,0,w,h);
 changed('已框选。点击开始识别，只处理框内的内容。');
};
preview.onpointercancel=()=>{if(cropping){cropMode(false);status('框选取消，可重新选择。');}};
async function decode(file){
 // Use a regular image element first for phone browsers without createImageBitmap.
 let src;
 try{
   src=URL.createObjectURL(file);
   return await new Promise((resolve,reject)=>{
     const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;
   });
 }catch(e){
   if(typeof createImageBitmap==='function')return await createImageBitmap(file);
   throw e;
 }finally{if(src)URL.revokeObjectURL(src);}
}
async function pickFile(e){
 const file=e.target.files[0];
 e.target.value='';
 await preparePhoto(file);
}
async function preparePhoto(file){
 if(!file||busy)return;
 if(file.type&&!file.type.startsWith('image/')){status('请使用图片文件。',true);return;}
 busy=true;clearPhoto();status('正在准备照片…');
 try{
   const img=await decode(file);
   const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
   const k=Math.min(1,2000/Math.max(w,h));
   if(!w||!h||Math.min(w,h)*k<5)throw Error('size');
   original.width=Math.round(w*k);original.height=Math.round(h*k);
   const g=original.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,original.width,original.height);
   g.drawImage(img,0,0,original.width,original.height);
   if(img.close)img.close();
   $('photo').hidden=false;restore();
 }catch(e){
   clearPhoto();status('手机无法读取这张照片，请换用 JPG、PNG 或相册截图。',true);
 }finally{busy=false;controls();}
}
$('file').onchange=$('camera').onchange=pickFile;
const capture=$('capture');
capture.ondragover=e=>{e.preventDefault();capture.classList.add('dragging');};
capture.ondragleave=e=>{if(!capture.contains(e.relatedTarget))capture.classList.remove('dragging');};
capture.ondrop=e=>{
 e.preventDefault();capture.classList.remove('dragging');
 if(!busy)preparePhoto(e.dataTransfer.files[0]);
};
document.addEventListener('paste',e=>{
 if(busy||!capture.getClientRects().length)return;
 const file=e.clipboardData?.files[0];
 if(file?.type.startsWith('image/')){e.preventDefault();preparePhoto(file);}
});
async function encode(){
 for(const quality of [.95,.8,.6]){
   const blob=await new Promise(resolve=>preview.toBlob(resolve,'image/jpeg',quality));
   if(blob&&blob.size&&blob.size<=6000000)return blob;
 }
 throw Error('照片过大或无法转换，请框选题目后重试。');
}
read.onclick=()=>recognize(false);
solvePage.onclick=()=>recognize(true);
async function recognize(autoSolve){
 if(read.disabled)return;
 if((isBatch()||input.value.trim())&&!confirm('识别成功后将替换已有题目和解答，继续吗？'))return;
 let solve=false;
 busy=pending=attempted=true;controls();
 (autoSolve?solvePage:read).textContent='识别中…';
 status('DeepSeek 正在读取照片并分题，请稍候。');
 try{
     const items=await readPage(await encode());
     showQuestions(items);
     const unsure=items.some(q=>q.includes('〔不清〕'));
     solve=autoSolve&&!unsure;
     status('识别到 '+items.length+' 道题。'+(unsure?'有条件看不清，请先核对标记处再发送。':
       solve?'已合并提交解答。':'可修改题干、勾选需要解答的题目。'),unsure);
   detach();pending=false;$('answer').hidden=true;delete $('answer').dataset.subject;
   if(!solve)statusLine.scrollIntoView({block:'start'});
 }catch(e){
   status(describeError(e),true);
 }finally{busy=false;controls();}
 if(solve)await send();
}
function splitSolutions(answer,items,numbers){
 const markers=Array.from(answer.matchAll(/^[ \t#*]*【题目\s*(\d+)】[ \t*]*/gm));
 const seen=new Set();
 const parts=markers.map((m,i)=>({
   index:Number(m[1])-1,text:answer.slice(m.index+m[0].length,markers[i+1]?.index).trim()
 }));
 for(const p of parts)if(p.text&&items[p.index])seen.add(p.index);
 if(!parts.length||seen.size!==parts.length){
   return '无法核对解答题数，已保留原文。请对照题目检查是否漏答。';
 }
 result.replaceChildren();
 const intro=answer.slice(0,markers[0].index).trim();
 if(intro)result.append(document.createTextNode(intro));
 for(const part of parts){
   const card=document.createElement('article');card.className='solution';
   card.innerHTML='<strong></strong><details><summary></summary><div></div></details><div></div>';
   card.querySelector('strong').textContent='第 '+numbers[part.index]+' 道 · 解答';
   card.querySelector('summary').textContent='查看题目';
   card.querySelector('details div').textContent=items[part.index];
   renderSteps(card.lastElementChild,part.text,items[part.index]);
   card.append(printTools(()=>withDrafts({source:'第 '+numbers[part.index]+' 道',question:items[part.index],answer:part.text},card)));
   result.append(card);
 }
 const missed=numbers.filter((_,i)=>!seen.has(i));
 if(missed.length)return '第 '+missed.join('、')+' 道可能漏答，请返回核对后单独勾选发送。';
 return '';
}
go.onclick=()=>send();
let lastRequest='';
function requestKey(){return JSON.stringify([bank.subject(),isBatch()?selected():input.value.trim(),reference,$('depth').value]);}
$('regenerate').onclick=()=>{
 if(lastRequest!==requestKey()||pending){notify('题目、参考或模式已变，请使用当前题目的解答按钮。');return;}
 if(confirm('重新生成会调用 DeepSeek 并替换此版本的历史答案，继续吗？'))send(true);
};
async function run(job){
 if(busy)return;
 busy=true;controls();notify();
 try{await job();}
 catch(e){notify(describeError(e));}
 finally{busy=false;controls();}
}
function renderSteps(node,text,question){
 const political=bank.subject()==='politics';
 const sections=text.split(/^[ \t#*]*【步骤\s*\d+】[ \t*]*/gm);
 if(sections.length===1)sections.unshift('');
 node.textContent=sections.shift().trim();
 sections.filter(s=>s.trim()).forEach((s,i)=>{
   const box=document.createElement('div');box.className='step';
   const title=document.createElement('b');title.textContent=sections.length>1?'步骤 '+(i+1):'解答';
   const content=document.createElement('div');content.className='copy';content.textContent=s.trim();
   const choices=document.createElement('div');choices.className='flex';
   const extra=document.createElement('div');extra.className='copy';
   const cache=new Map();
   for(const [label,prompt] of [
     political?['提炼背诵要点','将这一段拆为原理、关键词、材料依据，区分原文与归纳，给一个填空自测，不能编造官方得分点。']:['展开计算草稿','仅展开指定步骤中的计算。逐行代入，每行只做一个小变形，给出验算。'],
     ['为什么这样做','解释指定步骤需要的基础知识、使用的公式及其条件，指出常见错误。'],
     ['还是没懂',political?'换一个生活中的例子，再解释原题依据。':'用更简单的数字举例，解释这一步，再回到原式。'],
     ['练一道','编一道同考点的原创练习，用明确的“参考答案”分隔题干和详解。']
   ]){
     const b=document.createElement('button');b.className='plain';b.textContent=label;
     b.onclick=()=>run(async()=>{
       clearMath(extra);extra.textContent='';
       if(!cache.has(label)){
         let value='';
         await solveQuestions(JSON.stringify({题目:question,上一步:i?sections[i-1]:'',指定步骤:s}),0,chunk=>{
           value+=chunk;extra.append(chunk);
         },{label,instruction:prompt+'无需重做整题。若发现原解有误请纠正。'});
         cache.set(label,value);
       }
       extra.textContent=cache.get(label);
       box.printExtras=[...cache].map(([key,val])=>'步骤 '+(i+1)+' · '+key+'\n'+val);
       if(label==='练一道'&&extra.textContent.includes('参考答案')){
         const [q,...a]=extra.textContent.split('参考答案');
         extra.textContent=q.trim();
         const d=document.createElement('details'),summary=document.createElement('summary');
         summary.textContent='查看参考答案';d.append(summary,a.join('参考答案'));extra.append(d);
       }
       await typeset(extra).catch(()=>{});
     });
     choices.append(b);
   }
   box.append(title,content,choices,extra);node.append(box);
 });
}
let answerContext={};
function withDrafts(context,root){
 const doc=solved(context),cards=[...root.querySelectorAll('.solution')];
 doc.items.forEach((item,i)=>{
  const scope=cards.length===doc.items.length?cards[i]:root;
  for(const step of scope.querySelectorAll('.step'))if(step.printExtras)item.steps.push(...step.printExtras);
 });
 return doc;
}
const downloads=printTools(()=>withDrafts(answerContext,result));
$('postAnswer').after(downloads);
async function send(regenerate=false){
 if(go.disabled)return;
 const batch=isBatch(),items=batch?selected():null;
 const numbers=Array.from(questions.querySelectorAll('input'),(box,i)=>box.checked?i+1:0).filter(Boolean);
 const question=batch?JSON.stringify(items):input.value.trim();
 answerContext={subject:bank.subject(),source:sourceName||'DeepSeek 解答',batch:items,question};
 busy=true;controls();$('answer').hidden=false;
 $('answer').dataset.subject=bank.subject();
 clearMath(result);result.textContent='';
 const progress=$('progress');
 progress.className='';
 progress.textContent=batch?'正在解答 '+items.length+' 道题，请保持页面打开…':'正在等待 DeepSeek 回答…';
 $('answer').scrollIntoView({block:'start'});
 let answer='';
 try{
   $('regenerate').hidden=true;
   const hit=await solveQuestions(question,items?.length||0,part=>{
     answer+=part;
     result.append(part);
   },{regenerate,...answerOptions()});
   const warning=batch?splitSolutions(answer,items,numbers):'';
   answerContext.answer=answer;
   if(!batch)renderSteps(result,answer,question);
   progress.className=warning?'warning':'';
   lastRequest=requestKey();$('regenerate').hidden=false;
   progress.textContent=(hit?'已复用历史 · 未调用 AI。':'')+(warning||(batch?'已收到 '+items.length+' 份解答。':'解答完成。'))+(sourceName?'已附参考 · '+sourceName:'')+' 下方追问会发送原题及相关步骤，按次调用。';
   await typeset(result).catch(()=>{});
 }catch(e){
   progress.className='warning';
   progress.textContent=describeError(e);
 }
 finally{busy=false;controls();}
};
const reading=initReading(run);
let shown=1;
function draft(n){
 shown=n;
 Array.from($('workings').children).forEach((step,i)=>step.hidden=i>=shown);
 $('nextDraft').textContent=n===5?'从头再看':'下一步 →';
 $('allDraft').hidden=n===5;
 if(n===1)$('miniFeedback').textContent='';
 $('workings').children[n-1].scrollIntoView({block:'nearest'});
}
$('nextDraft').onclick=()=>draft(shown===5?1:shown+1);
$('allDraft').onclick=()=>draft(5);
for(const b of $('miniQuiz').children)b.onclick=()=>{
 $('miniFeedback').textContent=b.textContent==='9'?'正确！(−6 ÷ 2)² = 9，因此 (x − 3)² + y² ≤ 9。':b.textContent==='3'?'还差一步，别忘了把一半的数平方。':'一次项系数为 −6，先除以 2，再平方。';
};
const community=initSocial({openQuestion(r){
 if(busy)return false;
 if(r.subject==='english'){
   if($('passage').value&&!confirm('将替换当前英文原文，继续吗？'))return false;
   bank.visit('english','quick');reading.open(r.question);$('reader').scrollIntoView();
 }else{
   if(r.question.length>4000)throw Error('单题输入最多 4000 字，请复制部分题目。');
   if(!setQuestion(r.question,'',''))return false;
   bank.visit(r.subject,'quick');status('已填入广场题目 #'+r.id+'，核对后可自行发送。');$('review').scrollIntoView();
 }
 return true;
}});
const openBook=library({loadMath,clearMath,typeset});
const bank=courses({openBook,run,setQuestion,typeset,clearMath,reading,attach,detach,community});
const currentInput=()=>({subject:bank.subject(),source:sourceName||'识别与输入',batch:isBatch()?selected():null,question:isBatch()?'':input.value.trim()});
$('shareInput').onclick=()=>community.post(currentInput());
$('reportInput').onclick=()=>community.feedback({...currentInput(),kind:'识别有误'});
$('reportAnswer').onclick=()=>community.feedback(answerContext);
$('postAnswer').onclick=()=>community.post(answerContext);
const englishContext=()=>({subject:'english',question:$('sentenceText').textContent||$('passage').value,source:'英语精读'});
$('shareEnglish').onclick=()=>community.post(englishContext());
$('reportEnglish').onclick=()=>community.feedback({...englishContext(),kind:'翻译问题',answer:$('natural')?.textContent});
$('match').onclick=()=>run(()=>bank.match(isBatch()?selected()[0]:input.value.trim()));
const syncGoal=()=>{$('goalText').textContent=$('goal').value;};
initArchive(()=>{syncGoal();reading.reset();bank.refresh();},usesApiKey);
$('goal').addEventListener('change',syncGoal);
$('depth').addEventListener('change',controls);
$('historyPane').addEventListener('close',controls);
$('subjects').addEventListener('click',controls);
$('modes').addEventListener('click',controls);
historyUI({typeset,community,restore(row){
 if(busy)return false;
 if(row.subject==='english'){
   if(row.kind==='lesson'&&!reading.restore(row))return false;
   if(row.kind==='photo')reading.open(row.text);
   bank.visit('english','quick');$('reader').scrollIntoView();reused(row);return true;
 }
 if((hasImage()||isBatch()||input.value.trim())&&!confirm('用历史记录替换当前题目和解答吗？'))return false;
 bank.visit(row.subject,'quick');clearPhoto();detach();showQuestions(row.batch||null);
 input.value=row.batch?'':row.title;renderInput();
 if(row.depth)$('depth').value=row.depth;
 $('answer').hidden=row.kind!=='solve';$('regenerate').hidden=true;
 clearMath(result);result.replaceChildren();delete $('answer').dataset.subject;
 if(row.kind==='solve'){
   answerContext={subject:row.subject,source:row.source||row.label,batch:row.batch,question:row.title,answer:row.text};
   $('answer').dataset.subject=row.subject;result.textContent=row.text;
   if(row.batch)splitSolutions(row.text,row.batch,row.batch.map((_,i)=>i+1));else renderSteps(result,row.text,row.title);
   $('progress').textContent='已恢复历史解答 · 未调用 AI。'+(row.source?'原参考资料为 '+row.source+'，再次生成前请重新选择参考。':'');
   typeset(result).catch(()=>{});$('answer').scrollIntoView();
 }else $('review').scrollIntoView();
 reused(row);return true;
}});
