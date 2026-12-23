const segmenter=globalThis.Intl?.Segmenter?new Intl.Segmenter('en',{granularity:'sentence'}):null;
export function split(text){
 const lines=[];
 for(const paragraph of text.trim().split(/\r?\n\s*\r?\n/)){
   const p=paragraph.replace(/\s*\r?\n\s*/g,' ');
   const parts=segmenter?Array.from(segmenter.segment(p),x=>x.segment):p.split(/(?<=[.?!])\s+/);
   let previous='';
   for(const raw of parts){
     const part=raw.trim();
     if(!part)continue;
     const abbreviated=/\b(?:Dr|Mr|Mrs|Ms|Prof|Rev|St|e\.g|i\.e)\.$/i.test(previous)
       ||(/\b(?:[A-Z]\.){1,3}$/.test(previous)&&/^[A-Z]/.test(part)&&!/^(?:I |It |They |The |He |She |We |This |But |And |In )/.test(part));
     if(previous&&!abbreviated)lines.push(previous);
     previous=previous&&abbreviated?previous+' '+part:part;
   }
   if(previous)lines.push(previous);
 }
 return lines;
}

// Recover only complete top-level fields and whole rows. Never complete a
// partial string, infer a missing word, or interpret model content as code.
export function parseReading(raw,reason){
 if(typeof raw!=='string'||!['stop','length'].includes(reason))throw Error('未收到完整的精读结果，请检查原文。未自动重试。');
 const s=raw.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'');
 try{return JSON.parse(s);}catch{}
 let quote=false,escape=false,lastField=0,lastRow=0;
 const stack=[];
 if(s.startsWith('{')){
   for(let i=0;i<s.length;i++){
     const ch=s[i];
     if(escape){escape=false;continue;}
     if(quote&&ch==='\\'){escape=true;continue;}
     if(ch==='"'){quote=!quote;continue;}
     if(quote)continue;
     if(ch==='{'||ch==='[')stack.push(ch);
     if(ch===']'||ch==='}'){
       if(stack.pop()!==(ch===']'?'[':'{'))break;
       if(!stack.length){lastField=i;break;}
       if(stack.length===2&&stack[1]==='[')lastRow=i+1;
       if(stack.length===1)lastField=i+1;
     }
     if(ch===','&&stack.length===1)lastField=i;
   }
 }
 for(const [end,tail] of [[lastRow,']}'],[lastField,'}']].sort((a,b)=>b[0]-a[0])){
   if(!end)continue;
   try{
     const partial=JSON.parse(s.slice(0,end)+tail);
     if(partial.translation||partial.chunks?.length)return {...partial,interrupted:true};
   }catch{}
 }
 throw Error('精读结果格式不完整，原文已保留。未自动重试。');
}
