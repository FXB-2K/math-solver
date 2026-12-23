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
 if(nonempty(row))return [row];
 return [[row?.en,row?.text,row?.english,row?.original,row?.phrase,row?.英文].find(nonempty),
   row?.role??row?.type??row?.成分,row?.zh??row?.translation??row?.cn??row?.中文,
   row?.order??row?.step??row?.序号,row?.reason??row?.explanation??row?.explain??row?.理由];
}

// Allow a quote or opening bracket to stay with the next phrase.
function boundary(text,prev,next){
 const gap=text.slice(prev.end,next.start);
 const open=gap.match(/[(“‘「【\[]+$/u);
 return next.start-(open?.[0].length||0);
}

// Keep only whole rows that have the same placement in every optimal alignment.
// A duplicate "the", missing negative, or extra row cannot shift later explanations.
function placements(source,rows){
 const n=source.length,m=rows.length;
 const matches=[],best=Array.from({length:m+1},()=>new Uint16Array(n+1));
 for(let i=m-1;i>=0;i--){
   const words=rows[i].words,k=words.length,hit=matches[i]=new Uint8Array(n);
   for(let j=n-1;j>=0;j--){
     let score=Math.max(best[i+1][j],best[i][j+1]);
     if(k&&j+k<=n&&words.every((w,t)=>w.word===source[j+t].word)){
       hit[j]=1;score=Math.max(score,k+best[i+1][j+k]);
     }
     best[i][j]=score;
   }
 }
 let reachable=new Uint8Array(n+1);reachable[0]=1;
 const spans=[];
 for(let i=0;i<m;i++){
   const next=new Uint8Array(n+1),k=rows[i].words.length;
   let skipped=false,start=-1,ambiguous=false;
   for(let j=0;j<=n;j++){
     if(!reachable[j])continue;
     const score=best[i][j];
     if(score===best[i][j+1])reachable[j+1]=1;
     if(score===best[i+1][j]){skipped=true;next[j]=1;}
     if(matches[i][j]&&score===k+best[i+1][j+k]){
       if(start>=0)ambiguous=true;
       start=j;next[j+k]=1;
     }
   }
   if(!skipped&&!ambiguous&&start>=0)spans.push({i,start,end:start+k});
   reachable=next;
 }
 return {spans,matchedWords:best[0][0]};
}

export function alignLesson(data,text){
 const source=tokens(text),raw=Array.isArray(data)?data:data?.chunks??data?.phrases??data?.segments;
 if(!source.length||text.length>1600||raw?.length>320)throw Error('无法核对语块，请检查原文或分句后再分析。');
 const rows=(Array.isArray(raw)?raw:[]).map(row=>{
   const [en,label,zh,order,reason]=annotation(row);
   return {words:nonempty(en)?tokens(en):[],label,zh,order,reason};
 });
 const {spans,matchedWords}=placements(source,rows),map=new Map(),chunks=[],warnings=[];
 if(!matchedWords&&rows.some(row=>row.words.length))
   throw Error('AI 返回的英文无法与原文可靠对应，未套用讲解。未自动重试。');
 const cut=i=>i===0?0:i===source.length?text.length:boundary(text,source[i-1],source[i]);
 const slice=(a,b)=>text.slice(cut(a),cut(b)).trim();
 let cursor=0;
 function gap(end){
   if(cursor<end)chunks.push([slice(cursor,end),'待补讲','暂缺',NaN,'这部分尚未核对成功，已按原文保留。',true]);
 }
 for(const {i,start,end} of spans){
   gap(start);
   const {label,zh,order,reason}=rows[i],role=roleOf(label);
   const explanation=nonempty(reason)?reason.trim():'暂无语法说明。';
   const incomplete=!nonempty(zh)||!nonempty(reason)||!nonempty(label);
   map.set(i+1,chunks.length+1);
   chunks.push([slice(start,end),role,nonempty(zh)?zh.trim():'未提供对译',asIndex(order),
     role==='其他'&&nonempty(label)&&label!=='其他'?label+' · '+explanation:explanation,incomplete]);
   cursor=end;
 }
 gap(source.length);
 const translated=alignTranslation(data,rows.length,map);
 if(!spans.length&&!translated.translation)throw Error('未收到可用的语块或整句译文。已保留原文，未自动重试。');
 const unmatched=rows.some((r,i)=>r.words.length&&!map.has(i+1));
 if(unmatched||chunks.length!==spans.length||chunks.some(x=>x[5])||rows.some((r,i)=>!r.words.length&&!nonempty(annotation(raw[i])[0])))translated.natural=[];
 if(unmatched)warnings.push('部分 AI 片段与原文不符，已跳过。');
 if(data?.interrupted)warnings.push('返回内容不完整，只展示已收到的完整部分。');
 const ordered=chunks.filter(x=>x[1]!=='待补讲');
 if(ordered.some(x=>!Number.isFinite(x[3]))||new Set(ordered.map(x=>x[3])).size!==ordered.length){
   const priority=['谓语','主语','宾语','表语','补语'];
   const rank=x=>priority.includes(x[1])?priority.indexOf(x[1]):priority.length;
   ordered.sort((a,b)=>rank(a)-rank(b));
   warnings.push('已按语法成分整理分析顺序。');
 }else ordered.sort((a,b)=>a[3]-b[3]);
 ordered.push(...chunks.filter(x=>x[1]==='待补讲'));
 ordered.forEach((x,i)=>x[3]=i+1);
 return {chunks,unmatched,warning:warnings.join(''),...translated};
}

// A repair is transactional: never replace existing material with a worse answer.
export function repairLesson(lesson,index,response){
 const original=lesson.chunks[index];
 if(!original?.[5])throw Error('这部分已有完整讲解。');
 const patch=alignLesson(response,original[0]);
 if(patch.chunks.some(x=>x[5])||patch.unmatched)
   throw Error('补讲内容仍不完整，已保留原有结果。未自动重试。');
 const chunks=lesson.chunks.map(x=>x.slice());
 const count=patch.chunks.length-1;
 for(const x of chunks)if(x[3]>original[3])x[3]+=count;
 for(const x of patch.chunks)x[3]+=original[3]-1;
 chunks.splice(index,1, ...patch.chunks);
 return {...lesson,chunks,natural:[],warning:''};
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
