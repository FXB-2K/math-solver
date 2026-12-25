import {store,lookup,reused} from './journal.js?v=nw9';
import {structured,solveQuestions,readPage} from './teacher.js?v=nw9';
import {split,parseReading} from './reading-input.js?v=4';
import {state,save,notify} from './archive.js?v=nw9';
import {alignLesson,alignTranslation,repairLesson,roles} from './alignment.js?v=4';

const $=id=>document.getElementById(id);
const defaults=()=>document.documentElement.dataset.theme==='dark'?
 ['#ff9e95','#66d9ae','#94bfff','#f4cd75','#daacff','#ffb3de','#ffc586','#79ddea','#babfdb']:
 ['#bb3032','#116d4b','#225bbd','#886000','#793ab3','#a82971','#aa470e','#076b78','#53637b'];
const example='One big challenge in keeping unsafe aging drivers off the road is convincing them that it is time to turn over the key.';
const demo=alignLesson({
 translation:'要让存在驾驶安全隐患的老年司机不再开车，一大难题是说服他们该交出车钥匙了。',
 chunks:[
  ['One big challenge','主语','一大难题',2,'主语的核心是 challenge。One 表示其中之一，big 强调难度。'],
  ['in keeping unsafe aging drivers off the road','定语','让存在驾驶安全隐患的老年司机不再开车',3,'in 后接动名词短语，限定是哪方面的难题。keep + 宾语 + off the road 表示让某人远离道路，此处指不再开车。'],
  ['is','谓语','是',1,'先找主句的系动词 is。后一个 is 在 that 引导的从句里。主句骨架是 One big challenge is convincing them ...'],
  ['convincing them','表语','说服他们',4,'convincing 是动名词，作表语。them 回指上面的老年司机。'],
  ['that','连接','不单译',5,'convince someone that ... 意为说服某人相信某事。that 引出要让他们相信的内容，不指代物品。'],
  ['it is time','宾语','是时候了',6,'这是宾语从句的主干。it 是形式上的主语，无需译为“它”。is 是从句的谓语。'],
  ['to turn over the key.','定语','交出车钥匙',7,'it is time to do 表示“该做某事了”。to 标记不定式，turn over 合起来表示交出，key 根据驾驶语境译作车钥匙。']
 ],
 natural:[[2,'要让存在驾驶安全隐患的老年司机不再开车，'],[1,'一大难题'],[3,'是'],[4,'说服他们'],[6,'该'],[7,'交出车钥匙'],[6,'了。']],
 note:'先交代难题的范围，再说难题是什么。that 没有单独的译词，it is time 译成“该……了”，把动作放在中间。'
},example);
const translate=`只翻译 selected 中的句子。before 和 after 仅用于理解语境。
第一项 translation 必须先独立写出准确、流畅、有完整标点的中文译文。先理解谁做什么、时间、目的、修饰关系，再按中文习惯表达。保留否定、条件、指代和填空编号。可调整语序、转换被动、合译或省译虚词。禁止按英语词序、语块释义或编号拼句。通读中文，检查语意完整、搭配自然。
例如 The books we read for fun are often the ones we remember best. 可译为“我们为了消遣而读的书，往往给我们留下最深的印象。”
最后才给译文配色。natural 按 translation 从左到右切分，逐字照抄，包括标点。每段标注对应英文语块在 chunks 中从 1 开始的位置，与分析序号无关。可重复或省略编号。无法准确对应就填 []，不得为配色改写译文。
note 用初学者听得懂的话，结合译文解释关键语序、固定搭配和省译原因。不要提及字段名、编号或输出要求。`;
const task=translate+`
输出 JSON {"translation":"完整中文译文","chunks":[{"en":"原文连续语块","role":"成分","zh":"语境释义","order":1,"reason":"中文理由"}],"natural":[[语块位置,"译文原样片段"]],"note":"翻译讲解"}。
每个语块都必须有非空的 en，只复制选中句中的连续英文。无单独译词时 zh 写“不单译”。不得增加空行、隐含词、单独的标点或解释行。chunks 按 selected 原文排列，不得改动或遗漏单词、大小写、标点，不得重叠。每块通常 1 到 7 词。保留缩写和完形填空的数字，不补关系词或填空答案。成分限谓语、主语、宾语、定语、状语、表语、补语、连接、其他。分析序号是 1 到块数的整数排列，先找主句谓语，再找主语和宾表，最后处理修饰和从句，结合实际句型调整。逐块解释判断依据，指出从句内部主谓、修饰对象、代词指代、熟词语境义、介词、助动词和固定搭配，每个不单译的词也要解释。遇歧义说明不确定。`;
const translateOnly=translate+`
仅重新翻译，chunks 已提供英文语块列表。输出 JSON {"translation":"完整中文译文","natural":[[语块位置,"译文原样片段"]],"note":"翻译讲解"}。`;
const patchTask=`只讲解 target 中的连续原文，selected 为所在整句，before、after 仅供理解语境。
输出 JSON {"chunks":[{"en":"原文连续语块","role":"成分","zh":"语境释义","order":1,"reason":"中文理由"}]}。严格依次覆盖 target 中的全部单词，只能照抄，不补词，不输出其他位置。按语法拆分，成分限主语、谓语、宾语、定语、状语、表语、补语、连接、其他。结合位置说明语法、搭配及省译。分析顺序从 1 开始。`;
function node(tag,text='',cls=''){
 const el=document.createElement(tag);el.textContent=text;el.className=cls;return el;
}
function button(label,action,cls){
 const el=node('button',label,cls);el.onclick=action;return el;
}
export function initReading(run){
 const passage=$('passage'),sentence=$('sentence'),lesson=$('lesson'),cache=new Map(),failed=new Set();
 const preview=$('articlePreview');
 function removePhoto(){
   if(preview.src)URL.revokeObjectURL(preview.src);
   preview.removeAttribute('src');preview.hidden=$('articleActions').hidden=true;
 }
 $('removeArticle').onclick=removePhoto;
 $('articleCamera').onchange=$('articleFile').onchange=e=>{
   const file=e.target.files[0];if(!file)return;e.target.value='';
   removePhoto();
   preview.onload=()=>{preview.hidden=$('articleActions').hidden=false;};
   preview.onerror=()=>{removePhoto();notify('照片无法读取，请换用 JPG 或 PNG。');};
   preview.src=URL.createObjectURL(file);
 };
 $('transcribe').onclick=()=>run(async()=>{
   if((passage.value||hasDraft())&&!confirm('识别成功后会覆盖当前原文和习作，继续吗？'))return;
   const w=preview.naturalWidth,h=preview.naturalHeight,scale=Math.min(1,2200/Math.max(w,h));
   const canvas=document.createElement('canvas');
   canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
   const g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);
   g.drawImage(preview,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.91));
   if(!blob||blob.size>6000000)throw Error('图片过大，请裁剪后重试。');
   const text=await readPage(blob,true);
   $('attempt').value='';attempts.clear();open(text);
   notify('已识别英文，请先对照图片检查文字，再选择句子分析。');
 });
 let lines=[],data=null,stage=1,writing='',current=0;
 const palette=roles.map((role,i)=>{
   const label=node('label'),picker=node('input');picker.type='color';picker.value=defaults()[i];
   picker.oninput=()=>{state.colors=palette.map(p=>p.value);draw();};
   picker.onchange=save;label.append(picker,role);$('colors').append(label);return picker;
 });
 function draw(){
   lesson.replaceChildren();if(!data)return;
   const c=data.chunks;
   const total=c.length+1,all=stage>c.length,hide=$('hideZh').checked;
   const color=x=>palette[roles.indexOf(x[1])]?.value||'var(--muted)';
   const flow=node('div','','flex'),chunks=node('div','','chunks');
   const select=n=>{stage=n;draw();};
   const ordered=c.slice().sort((a,b)=>a[3]-b[3]);
   for(let i=0;i<total;i++){
     const b=button(i===c.length?'整句译文':(i+1)+' '+ordered[i][1],()=>select(i+1),'soft stage');
     if(i<c.length)b.style.color=color(ordered[i]);
     if(i+1===stage)b.classList.add('active');
     flow.append(b);
   }
   for(const x of c){
     const chunk=button('',()=>select(x[3]),'chunk');
     if(all||$('showAll').checked||x[3]===stage)chunk.style.color=color(x);
     if(x[3]===stage)chunk.classList.add('active');
     chunk.append(node('i',x[3]+' · '+x[1]),node('b',x[0]));
     if(!hide)chunk.append(node('span',x[2]));
     chunks.append(chunk);
   }
   const explain=node('div','','guide');
   if(all){
     explain.append(node('b','整句译文'));
     if(hide)explain.append(node('small','已隐藏译文，可在下方设置中恢复。'));
     else if(!data.translation)explain.append(node('small','AI 未提供完整译文，已保留语块讲解。'));
     else{
       const t=node('p');t.id='natural';
       for(const [i,text] of data.natural){
         const sp=node('span',text);sp.style.color=color(c[i-1]);t.append(sp);
       }
       if(!data.natural.length)t.textContent=data.translation;
       explain.append(t);
       if(data.natural.length)explain.append(node('small','译文对应的语块编号 · '+data.natural.map(([i])=>c[i-1][3]).join(' → ')));
       else explain.append(node('small','语块与译文未能逐一对应，整句暂不标色。'));
       if(data.note)explain.append(node('p',data.note));
     }
     if(!hide&&data!==demo){
       explain.append(button(data.translation?'重新翻译整句 · 按量计费':'补译整句 · 按量计费',()=>run(async()=>{
         const input=payload(),id=JSON.stringify(input),previous=data;
         const result=await structured(translateOnly,{...input,chunks:c.map(x=>x[0])},parseReading);
         const next=alignTranslation(result,c.length);
         if(c.some(x=>x[5]))next.natural=[];
         if(!next.translation)throw Error('未收到完整译文，已保留原有内容。未自动重试。');
         if(data!==previous||id!==JSON.stringify(payload()))return;
         data={...previous,...next};remember(id,data);draw();
       }),'plain'));
     }
   }else{
     const x=ordered[stage-1];
     explain.append(node('b',stage+' · '+x[1]+'　'+x[0]),node('p',x[4]));
     if(x[5]){
       explain.append(button('补讲这部分 · 按量计费',()=>run(async()=>{
         const input=payload(),id=JSON.stringify(input),previous=data,index=c.indexOf(x);
         const response=await structured(patchTask,{...input,target:x[0],left:c[index-1]?.[0],right:c[index+1]?.[0]},parseReading);
         const next=repairLesson(previous,index,response);
         if(data!==previous||id!==JSON.stringify(payload()))return;
         data=next;remember(id,data);draw();
       }),'plain'));
     }
   }
   const nav=node('div','','bar');
   const prev=button('上一步',()=>select(Math.max(1,stage-1)),'soft');
   prev.hidden=stage===1;
   nav.append(prev,node('small',stage+' / '+total),button(stage===total?'从头再读':'下一步 →',()=>select(stage===total?1:stage+1)));
   const tips=node('small',(data===demo?'2024 年英语二 Text 3 第 1 段 · 示例讲解':'AI 标注 · 请对照原文核实')+'。从 1 开始看语法。英文下方是语块释义，点「整句译文」看自然中文。');
   if(data.warning)lesson.append(node('small',data.warning));
   const pending=c.filter(x=>x[5]);
   if(pending.length){
     const jump=button(pending.length+' 处待补讲 · 查看原文',()=>select(pending[0][3]),'soft');
     lesson.append(jump,node('small','已保留可核对的内容。查看免费，点击补讲才会另行计费。'));
   }
   lesson.append(tips,flow,chunks,explain,nav);
   const wordBox=node('details');
   wordBox.append(node('summary','逐词追问 · 按语境看词义'));
   const list=node('div','','flex'),out=node('div','','copy');
   const words=lines[current].match(/[A-Za-z]+(?:[’'-][A-Za-z]+)*/g)||[];
   words.forEach((w,i)=>{
     const b=button(w,()=>run(async()=>{
       for(const other of list.children)other.setAttribute('aria-pressed',String(b===other));
       const k=JSON.stringify(['word',payload(),i]);
       out.textContent='';
       if(!cache.has(k)){
         let text='';
         await solveQuestions(JSON.stringify({...payload(),word:w,wordNumber:i+1}),0,p=>{out.append(p);text+=p;},
          {instruction:'按英文单词顺序定位指定词，解释本句词性、字典常见义、语境义、搭配、指代和翻译处理（包括省译原因）。给一个对比例句。纯文本，简短。'});
         cache.set(k,text);
       }
       out.textContent=cache.get(k);
     }),'word');
     list.append(b);
   });
   wordBox.append(node('small','点击单词将单独请求 DeepSeek，发送该词、所在句及相邻语境，按量计费。'),list,out);
   lesson.append(wordBox);
 }
 const payload=()=>({selected:lines[current],before:(lines[current-1]||'').slice(-1200),after:(lines[current+1]||'').slice(0,1200)});
 function remember(id,value){
   store({id:'lesson:'+id,kind:'lesson',subject:'english',label:'逐句精读',title:lines[current],lesson:value,
     text:[value.translation,...value.chunks.map(x=>x[0]+' · '+x[1]+' · '+x[2]+'\n'+x[4]),value.note].join('\n')});
 }
 const attempts=new Map();
 function hasDraft(){
   return !!$('attempt').value.trim()||Array.from(attempts).some(([i,value])=>i!==current&&value.trim());
 }
 function choose(){
   notify();
   current=sentence.selectedIndex;
   $('prevSentence').disabled=current<=0;
   $('nextSentence').disabled=current>=lines.length-1;
   $('attempt').value=attempts.get(current)||'';
   const line=lines[current]||'';
   $('sentenceText').textContent=line;
   data=line===example?demo:lookup('lesson:'+JSON.stringify(payload()))?.lesson;
   stage=data?.chunks.every(x=>x[5])&&data.translation?data.chunks.length+1:1;draw();
   $('analyze').textContent=data?'重新查看分析 · 免费':failed.has(JSON.stringify(payload()))?'重新分析 · 会再次计费':'分析这句话';
   $('correction').textContent='';
 }
 function parse(){
   const bySentence=new Map();
   const activeDraft=$('attempt').value;
   attempts.set(current,activeDraft);
   for(const [i,draft] of attempts)if(draft&&lines[i])bySentence.set(lines[i],draft);
   const previous=lines[current];
   lines=split(passage.value);
   attempts.clear();
   lines.forEach((s,i)=>{if(bySentence.has(s))attempts.set(i,bySentence.get(s));});
   sentence.replaceChildren(...lines.map((s,i)=>new Option((i+1)+' / '+lines.length+'　'+s.slice(0,75),i)));
   if(lines.includes(previous))sentence.selectedIndex=lines.indexOf(previous);
   else if(activeDraft&&lines.length){
     sentence.selectedIndex=Math.min(Math.max(current,0),lines.length-1);
     if(!attempts.has(sentence.selectedIndex))attempts.set(sentence.selectedIndex,activeDraft);
   }
   choose();
   if(!lines.length)$('attempt').value=activeDraft;
 }
 function open(text,taskText='',figure){
   if(hasDraft()&&!confirm('切换内容会清空当前习作，继续吗？'))return;
   $('attempt').value='';
   attempts.clear();lines=[];current=0;
   writing=taskText;passage.value=writing||text;
   $('writingFigure').replaceChildren();
   if(figure)$('writingFigure').append(NWFigures.render(figure));
   passage.readOnly=!!writing;
   for(const id of ['sentenceNav','sentenceText','analyze'])$(id).hidden=!!writing;
   $('reader').querySelector('label[for=sentence]').hidden=!!writing;
   $('translationPractice').open=!!writing;
   $('reader').querySelector('h2').textContent=writing?'作文训练':'逐句精读';
   if(writing){
     lines=[];current=0;data=null;draw();$('correction').textContent='';
   }else parse();
 }
 $('sample').onclick=()=>open(example);
 passage.oninput=()=>{
   if(writing)return;
   parse();
 };
 sentence.onchange=()=>{
   attempts.set(current,$('attempt').value);
   choose();
 };
 function move(delta){
   const i=sentence.selectedIndex+delta;
   if(i<0||i>=lines.length)return;
   sentence.selectedIndex=i;sentence.onchange();
 }
 $('prevSentence').onclick=()=>move(-1);
 $('nextSentence').onclick=()=>move(1);
 $('blankReading').onclick=()=>open('');
 $('analyze').onclick=()=>run(async()=>{
   if(!lines[current])throw Error('请先粘贴英文或选取一段真题。');
   if(lines[current].length>1600)throw Error('这段超过 1600 字，请分句后再分析。');
   const input=payload(),id=JSON.stringify(input);
   if(data&&data!==demo){
     const row=lookup('lesson:'+id);if(row)reused(row);
   }
   if(!data){
     $('analyze').textContent='正在分析句子…';
     let value;
     try{
       value=alignLesson(await structured(task,input,parseReading),input.selected);
     }catch(e){
       failed.add(id);
       $('analyze').textContent='重新分析 · 会再次计费';
       throw e;
     }
     if(id!==JSON.stringify(payload()))return;
     failed.delete(id);data=value;remember(id,data);
   }
   stage=data.chunks.every(x=>x[5])&&data.translation?data.chunks.length+1:1;draw();$('analyze').textContent='重新查看分析 · 免费';lesson.scrollIntoView({block:'start'});
 });
 $('critique').onclick=()=>run(async()=>{
   const attempt=$('attempt').value.trim();
   if(!attempt||!(writing||lines[current]))throw Error('请先选中句子或作文题，再填写你的作答。');
   if(attempt.length>5000)throw Error('请将习作缩短至 5000 字以内。');
   const out=$('correction');out.textContent='';
   await solveQuestions(JSON.stringify({原题:writing||lines[current],作答:attempt}),0,p=>out.append(p),
     {instruction:'批改用户的英语二'+(writing?'作文，检查任务覆盖、语法和表达，逐处提供修改理由和一个改写例句。':'英译汉，标出漏译、语法关系和语序问题，给出自然译文及一条练习建议。')+'不要宣称是官方评分。'});
 });
 function reset(){
   palette.forEach((p,i)=>p.value=state.colors[i]||defaults()[i]);draw();
 }
 $('resetColor').onclick=()=>{state.colors=[];save();reset();};
 $('hideZh').onchange=$('showAll').onchange=draw;
 choose();
 function restore(row){
   const context=JSON.parse(row.id.slice(7));
   if(hasDraft()&&!confirm('打开历史会替换当前习作，继续吗？'))return false;
   attempts.clear();$('attempt').value='';open(context.selected);
   lines=[context.before,context.selected,context.after].filter(Boolean);
   passage.value=lines.join('\n');
   sentence.replaceChildren(...lines.map((s,i)=>new Option((i+1)+' / '+lines.length+'　'+s.slice(0,75),i)));
   sentence.selectedIndex=context.before?1:0;choose();return true;
 }
 return {open,reset,restore};
}
