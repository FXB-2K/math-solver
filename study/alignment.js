// The original sentence owns the displayed words and punctuation. The model
// only supplies boundaries and annotations for those words.
export const roles=['谓语','主语','宾语','定语','状语','表语','补语','连接','其他'];
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const asIndex=x=>Number.isInteger(x)?x:typeof x==='string'&&/^\d+$/.test(x.trim())?Number(x):NaN;
function roleOf(value){
 const name=nonempty(value)?value.trim():'';
 if(roles.includes(name))return name;
 if(/^(?:连词|连接词|并列连词|从属连词|引导词|关系词)$/.test(name))return '连接';
 if(/^(?:系动词|动词谓语|谓语动词|被动语态谓语)$/.test(name))return '谓语';
 if(/^(?:宾补|主补|宾语补足语|主语补足语)$/.test(name))return '补语';
 return name.match(/(主语|谓语|宾语|定语|状语|表语|补语)(?:从句|短语|部分|中心词)?$/)?.[1]||'其他';
}

function tokens(text){
 // Keep internal apostrophes, numbers and signs. In particular, "it's" and
 // "its" must never be treated as the same word.
 const re=/\p{N}+(?:[.,]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:['’‘][\p{L}\p{M}\p{N}]+)*|[%&+=<>$£€]/gu;
 return Array.from(text.matchAll(re),m=>({
   word:m[0].normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'"),
   start:m.index,end:m.index+m[0].length
 }));
}

function annotation(row){
 if(Array.isArray(row))return row;
 return [row?.en??row?.text,row?.role,row?.zh??row?.translation,row?.order,row?.reason??row?.explanation];
}

// Allow a quote or opening bracket to stay with the next phrase.
function boundary(text,prev,next){
 const gap=text.slice(prev.end,next.start);
 const open=gap.match(/[(“‘「【\[]+$/u);
 return next.start-(open?.[0].length||0);
}

export function alignLesson(data,text){
 const source=tokens(text),rows=data?.chunks;
 if(!Array.isArray(rows)||!rows.length||rows.length>240||!source.length)
   throw Error('AI 没有返回可用的语块。原文已保留，未自动重试。');
 const chunks=[],map=new Map(),warnings=[];
 let cursor=0,offset=0,missingInfo=false;
 for(const [i,row] of rows.entries()){
   const [en,label,zh,order,reason]=annotation(row);
   if(!nonempty(en))throw Error('第 '+(i+1)+' 个语块缺少英文，无法对照原文。未自动重试。');
   const words=tokens(en);
   if(!words.length)continue;
   for(const item of words){
     if(source[cursor]?.word!==item.word){
       const where=source[cursor]?('“'+text.slice(source[cursor].start,source[cursor].end)+'”附近'):'句末';
       throw Error('AI 返回的单词与原文在'+where+'不一致。已保留原文，未自动重试。');
     }
     cursor++;
   }
   const end=cursor===source.length?text.length:boundary(text,source[cursor-1],source[cursor]);
   const role=roleOf(label);
   const explanation=nonempty(reason)?reason.trim():'这一块缺少语法说明，可展开下方逐词追问。';
   const gloss=nonempty(zh)?zh.trim():'未提供对译';
   if(!nonempty(zh)||!nonempty(reason)||!nonempty(label))missingInfo=true;
   map.set(i+1,chunks.length+1);
   chunks.push([text.slice(offset,end).trim(),role,gloss,asIndex(order),
     role==='其他'&&nonempty(label)&&label!=='其他'?label+' · '+explanation:explanation]);
   offset=end;
 }
 if(cursor!==source.length){
   throw Error('AI 漏掉了原文末尾的“'+text.slice(source[cursor].start).slice(0,45)+'”。未自动重试。');
 }
 if(missingInfo)warnings.push('部分语块缺少对译或说明，已标出。');
 const ordered=chunks.slice();
 if(ordered.some(x=>!Number.isFinite(x[3]))||new Set(ordered.map(x=>x[3])).size!==ordered.length){
   // A broken sequence should not discard correct text. Keep a deterministic
   // reading order and clearly distinguish it from the model's own guidance.
   const priority=['谓语','主语','宾语','表语','补语'];
   const rank=x=>priority.includes(x[1])?priority.indexOf(x[1]):priority.length;
   ordered.sort((a,b)=>rank(a)-rank(b));
   warnings.push('分析序号不完整，已按语法成分重新编号。');
 }else ordered.sort((a,b)=>a[3]-b[3]);
 ordered.forEach((x,i)=>x[3]=i+1);
 return {chunks,warning:warnings.join(''),...alignTranslation(data,rows.length,map)};
}

export function alignTranslation(data,count,map){
 // A list of valid chunk IDs can still spell a scrambled sentence. Only the
 // independently written translation determines the text and its order.
 const translation=nonempty(data?.translation)?data.translation.trim():nonempty(data?.natural)?data.natural.trim():'';
 const parts=Array.isArray(data?.natural)?data.natural.map(p=>Array.isArray(p)?p:[p?.index,p?.text]):[];
 let natural=[];
 if(translation&&parts.length&&parts.every(p=>nonempty(p[1]))&&parts.map(p=>p[1]).join('')===translation){
   const ids=parts.map(p=>asIndex(p[0]));
   const zeroBased=ids.includes(0)&&ids.every(i=>i>=0&&i<count);
   const positions=ids.map(i=>i+(zeroBased?1:0)).map(i=>map?map.get(i):i>=1&&i<=count?i:null);
   if(positions.every(Boolean))natural=parts.map((p,i)=>[positions[i],p[1]]);
 }
 return {natural,translation,note:nonempty(data?.note)?data.note.trim():''};
}
