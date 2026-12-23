import {structured,solveQuestions,readPage} from './teacher.js';
import {state,save,notify} from './archive.js';
import {alignLesson,roles} from './alignment.js';

const $=id=>document.getElementById(id);
const defaults=matchMedia('(prefers-color-scheme: dark)').matches?
 ['#ff9e95','#66d9ae','#94bfff','#f4cd75','#daacff','#ffb3de','#ffc586','#79ddea','#babfdb']:
 ['#bb3032','#116d4b','#225bbd','#886000','#793ab3','#a82971','#aa470e','#076b78','#53637b'];
const example='One big challenge in keeping unsafe aging drivers off the road is convincing them that it is time to turn over the key.';
const demo={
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
};
const task='只拆解 selected 中的一个句子。before 和 after 仅作语境，不得把其中的单词放进 chunks。请给初学者讲解，不翻译邻句。输出 JSON {"chunks":[["原文连续语块","成分","对应译文",分析序号,"中文理由"]],"natural":[[原文语块位置,"自然中文片段"]],"note":"语序与省译说明"}。chunks 按原文排列，不得改动或遗漏单词、大小写、标点，不得重叠。每块通常 1 到 7 词。保留原文缩写和完形填空的数字，不擅自补入省略的关系词或填空答案。成分限谓语、主语、宾语、定语、状语、表语、补语、连接、其他。分析序号是 1 到块数的整数排列，先找主句谓语，再找主语和宾表，最后处理修饰和从句，结合实际句型调整。逐块解释判断依据，指出从句内部主谓、修饰对象、代词指代、熟词语境义、介词、助动词和固定搭配，每个不单译的词也要解释。遇歧义说明不确定。natural 按自然中文顺序排列，用 chunks 中位置从1开始关联颜色（不是分析序号），如第一个语块的译文写作 [1,"学生"]，所有片段拼成带标点的完整译文，可略去不单译的块或重复位置。';
function split(text){
 const groups=text.trim().split(/\n+/);
 const segmenter=globalThis.Intl?.Segmenter?new Intl.Segmenter('en',{granularity:'sentence'}):null;
 return groups.flatMap(p=>segmenter?Array.from(segmenter.segment(p),x=>x.segment.trim()):p.split(/(?<=[.?!])\s+/)).filter(Boolean);
}
function node(tag,text='',cls=''){
 const el=document.createElement(tag);el.textContent=text;el.className=cls;return el;
}
function button(label,action,cls){
 const el=node('button',label,cls);el.onclick=action;return el;
}
export function initReading(run){
 const passage=$('passage'),sentence=$('sentence'),lesson=$('lesson'),cache=new Map();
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
   if((passage.value||$('attempt').value)&&!confirm('识别成功后会覆盖当前原文和习作，继续吗？'))return;
   const w=preview.naturalWidth,h=preview.naturalHeight,scale=Math.min(1,2200/Math.max(w,h));
   const canvas=document.createElement('canvas');
   canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
   const g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);
   g.drawImage(preview,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.91));
   if(!blob||blob.size>6000000)throw Error('图片过大，请裁剪后重试。');
   const text=await readPage(blob,true);
   $('attempt').value='';open(text);
   notify('已识别英文，请先对照图片检查文字，再选择句子分析。');
 });
 let lines=[],data=null,stage=1,writing='',current=0;
 const palette=roles.map((role,i)=>{
   const label=node('label'),picker=node('input');picker.type='color';picker.value=defaults[i];
   picker.oninput=()=>{state.colors=palette.map(p=>p.value);draw();};
   picker.onchange=save;label.append(picker,role);$('colors').append(label);return picker;
 });
 function draw(){
   lesson.replaceChildren();if(!data)return;
   const c=data.chunks,hasTranslation=!!(data.natural.length||data.translation);
   const total=c.length+Number(hasTranslation),all=stage>c.length,hide=$('hideZh').checked;
   const color=x=>palette[roles.indexOf(x[1])].value;
   const flow=node('div','','flex'),chunks=node('div','','chunks');
   const select=n=>{stage=n;draw();};
   const ordered=c.slice().sort((a,b)=>a[3]-b[3]);
   for(let i=0;i<total;i++){
     const b=button(i===c.length?(data.natural.length?'重排':'译文'):(i+1)+' '+ordered[i][1],()=>select(i+1),'soft stage');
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
     explain.append(node('b',data.natural.length?'中文重排 · '+data.natural.map(([i])=>c[i-1][3]).join(' → '):'参考译文'));
     if(!hide){
       const t=node('p');t.id='natural';
       for(const [i,text] of data.natural){
         const sp=node('span',text);sp.style.color=color(c[i-1]);t.append(sp);
       }
       if(!data.natural.length)t.textContent=data.translation;
       explain.append(t);
     }
     if(data.note)explain.append(node('p',data.note));
   }else{
     const x=ordered[stage-1];
     explain.append(node('b',stage+' · '+x[1]+'　'+x[0]),node('p',x[4]));
   }
   const nav=node('div','','bar');
   const prev=button('上一步',()=>select(Math.max(1,stage-1)),'soft');
   prev.hidden=stage===1;
   nav.append(prev,node('small',stage+' / '+total),button(stage===total?'从头再读':'下一步 →',()=>select(stage===total?1:stage+1)));
   const tips=node('small',(data===demo?'2024 年英语二 Text 3 第 1 段 · 示例讲解':'AI 标注 · 请对照原文核实')+'。从 1 开始，点编号或英文查看解释。');
   if(data.warning)lesson.append(node('small',data.warning,'warn'));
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
 function choose(){
   notify();
   current=sentence.selectedIndex;
   const line=lines[current]||'';
   $('sentenceText').textContent=line;
   data=line===example?demo:cache.get(JSON.stringify(payload()));
   stage=1;draw();
   $('analyze').textContent=data?'重新查看分析 · 免费':'分析这句话';
   $('correction').textContent='';
 }
 function parse(){
   lines=split(passage.value);
   sentence.replaceChildren(...lines.map((s,i)=>new Option((i+1)+' / '+lines.length+'　'+s.slice(0,75),i)));
   choose();
 }
 function open(text,taskText=''){
   if($('attempt').value.trim()&&!confirm('切换内容会清空当前习作，继续吗？'))return;
   $('attempt').value='';
   writing=taskText;passage.value=writing||text;
   passage.readOnly=!!writing;
   for(const id of ['sentence','sentenceText','analyze'])$(id).hidden=!!writing;
   $('reader').querySelector('label[for=sentence]').hidden=!!writing;
   $('translationPractice').open=!!writing;
   $('reader').querySelector('h2').textContent=writing?'作文训练':'逐句精读';
   parse();
 }
 $('sample').onclick=()=>open(example);
 passage.oninput=()=>{
   if(writing)return;
   for(const id of ['sentence','sentenceText','analyze'])$(id).hidden=false;
   $('reader').querySelector('label[for=sentence]').hidden=false;
   $('reader').querySelector('h2').textContent='逐句精读';
   parse();
 };
 sentence.onchange=choose;
 $('blankReading').onclick=()=>open('');
 $('analyze').onclick=()=>run(async()=>{
   if(!lines[current])throw Error('请先粘贴英文或选取一段真题。');
   if(lines[current].length>1600)throw Error('这段超过 1600 字，请分句后再分析。');
   const input=payload(),id=JSON.stringify(input);
   if(!data){
     $('analyze').textContent='正在分析句子…';
     let value;
     try{
       value=alignLesson(await structured(task,input),input.selected);
     }catch(e){
       $('analyze').textContent='重新分析 · 会再次计费';
       throw e;
     }
     if(id!==JSON.stringify(payload()))return;
     data=value;cache.set(id,data);
   }
   stage=1;draw();$('analyze').textContent='重新查看分析 · 免费';lesson.scrollIntoView({block:'start'});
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
   palette.forEach((p,i)=>p.value=state.colors[i]||defaults[i]);draw();
 }
 $('resetColor').onclick=()=>{state.colors=[];save();reset();};
 $('hideZh').onchange=$('showAll').onchange=draw;
 return {open,reset};
}
