
import {connect,disconnect,stop,readPage,solveQuestions,describeError} from './deepseek.js';
const $=id=>document.getElementById(id);
const credential=$('key'),login=$('login'),workspace=$('workspace');
if(window.self!==window.top||!window.isSecureContext){
 document.body.textContent='请在浏览器中直接打开 HTTPS 自习室网址。';
 throw Error('Secure top-level browsing context required');
}
login.hidden=false;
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
       if(!busy)typeset(result).catch(()=>{});
       renderInput();
     }
   };
   document.head.appendChild(script);
 }
}
$('access').onsubmit=async e=>{
 e.preventDefault();
 if($('connect').disabled)return;
 $('error').textContent='';
 $('connect').disabled=credential.disabled=$('reveal').disabled=true;
 $('connect').textContent='正在验证…';
 try{
   await connect(credential.value.trim());
   hideKey();
   login.hidden=$('library').hidden=true;
   workspace.hidden=$('logout').hidden=false;
   loadMath();window.scrollTo(0,0);
 }catch(e){
   $('error').textContent=describeError(e);
 }finally{
   $('connect').disabled=credential.disabled=$('reveal').disabled=false;
   $('connect').textContent='验证并进入';
 }
};
$('cancel').onclick=stop;
$('logout').onclick=()=>{
 disconnect();hideKey();
 workspace.hidden=true;
 location.replace(location.pathname);
};
window.addEventListener('keyexpired',()=>{
 clearPhoto();showQuestions(null);input.value='';renderInput();
 clearMath(result);result.replaceChildren();$('answer').hidden=true;
 workspace.hidden=$('logout').hidden=true;
 login.hidden=$('library').hidden=false;
 $('error').textContent='密钥已失效，请重新验证。';
});
window.addEventListener('pagehide',()=>{
 disconnect();hideKey();workspace.hidden=true;
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
const result=$('result'),field=$('formula'),input=$('input'),preview=$('preview');
const ctx=preview.getContext('2d'),original=document.createElement('canvas');
const go=$('go'),read=$('recognize'),statusLine=$('status');
const solvePage=$('solvePage'),questions=$('questions');
let busy=false,pending=false,cropping=false,drag=null,working=null,attempted=false,timer;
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
 const batch=isBatch(),items=batch?selected():[input.value.trim()];
 const limit=batch?24000:4000,n=items.join('').length;
 const empty=!items.length||items.some(q=>!q);
 $('count').textContent=batch?'已选 '+items.length+' / '+questions.childElementCount+' 题':n+' / 4000';
 go.disabled=busy||pending||empty||n>limit||cropping;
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
  batch?'仅将勾选的题目文字合并发送一次，按 DeepSeek 的规则计费。':'仅发送上方文字，按 DeepSeek 的规则计费。每次独立提问。';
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
     controls();clearTimeout(update);
     update=setTimeout(()=>{previewText();typeset(math).catch(()=>{});},300);
   };
   row.querySelector('input').onchange=controls;
   questions.append(row);previewText();
 });
 typeset(questions).catch(()=>{});
}
$('select').onclick=()=>{
 const all=selected().length===questions.childElementCount;
 for(const box of questions.querySelectorAll('input'))box.checked=!all;
 controls();
};
$('manual').onclick=()=>{
 if(!confirm('清空已识别题目，改为手动输入？'))return;
 showQuestions(null);renderInput();input.focus();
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
 const file=e.target.files[0];if(!file||busy)return;
 e.target.value='';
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
   pending=false;$('answer').hidden=true;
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
   card.lastElementChild.textContent=part.text;
   result.append(card);
 }
 const missed=numbers.filter((_,i)=>!seen.has(i));
 if(missed.length)return '第 '+missed.join('、')+' 道可能漏答，请返回核对后单独勾选发送。';
 return '';
}
go.onclick=send;
async function send(){
 if(go.disabled)return;
 const batch=isBatch(),items=batch?selected():null;
 const numbers=Array.from(questions.querySelectorAll('input'),(box,i)=>box.checked?i+1:0).filter(Boolean);
 const question=batch?JSON.stringify(items):input.value.trim();
 busy=true;controls();$('answer').hidden=false;
 clearMath(result);result.textContent='';
 const progress=$('progress');
 progress.className='';
 progress.textContent=batch?'正在解答 '+items.length+' 道题，请保持页面打开…':'正在等待 DeepSeek 回答…';
 $('answer').scrollIntoView({block:'start'});
 let answer='';
 try{
   await solveQuestions(question,items?.length||0,part=>{
     answer+=part;
     result.append(part);
   });
   const warning=batch?splitSolutions(answer,items,numbers):'';
   progress.className=warning?'warning':'';
   progress.textContent=warning||(batch?'已收到 '+items.length+' 份解答。':'');
   await typeset(result).catch(()=>{});
 }catch(e){
   progress.className='warning';
   progress.textContent=describeError(e);
 }
 finally{busy=false;controls();}
};
