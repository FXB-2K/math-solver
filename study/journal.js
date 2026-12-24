import {printTools,solved} from './print.js?v=7';
import {state,save,notify,hasProfile,logEvent,logView} from './archive.js?v=nw8';
const $=id=>document.getElementById(id);
const labels={english:'英语二',politics:'政治',math:'数学二'};
const depths={answer:'答案',exam:'考试步骤',teach:'详细教学',draft:'草稿推演'};
const encoder=new TextEncoder();
export const subject=()=>document.querySelector('[data-tab][aria-pressed=true]')?.dataset.tab||'math';
export async function fingerprint(input){
 const bytes=input instanceof Blob?await input.arrayBuffer():encoder.encode(JSON.stringify(input));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
}
export function lookup(id){return state.history.find(x=>x.id===id);}
export function reused(row){
 row.hits=(row.hits||0)+1;
 logEvent(row.subject+':reuse');save();
 $('historyStatus').textContent='已读取历史 · 本次未调用 AI';
}
export function store(row){
 if(!row.text||!row.id||!row.title)return;
 const serialized=JSON.stringify(row);
 if(/sk-[A-Za-z0-9_-]{12,}/.test(serialized))return;
 const updated=[{...row,time:Date.now(),hits:0},...state.history.filter(h=>h.id!==row.id)];
 if(encoder.encode(JSON.stringify(updated)).length>930000){
   $('historyStatus').textContent='历史空间不足，请备份并删除旧记录。本次未保存。';notify($('historyStatus').textContent);return;
 }
 state.history=updated;save();
 $('historyStatus').textContent=hasProfile()?'已加入加密历史':'临时记录 · 退出后清除';
 logEvent(row.subject+':'+(row.kind==='photo'?'photo':row.kind==='lesson'?'read':row.kind==='quiz'?'quiz':'solve'),row.kind==='photo'?row.text:undefined);
}
export function describe(text,options,count){
 let title=text;
 try{
  const obj=JSON.parse(text);
  if(count)title=obj.join('\n');
  else title=obj.题目||obj.原题||obj.selected||text;
 }catch{}
 const sub=subject(),label=options.label||depths[options.depth]||(sub==='english'?'英语追问':'步骤追问');
 return {subject:sub,label,title:String(title),kind:options.depth?'solve':'extra',batch:count?JSON.parse(text):null,source:options.source||'',depth:options.depth||''};
}
function el(tag,text,cls=''){
 const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;
}
function button(text,fn,cls='soft'){
 const n=el('button',text,cls);n.onclick=fn;return n;
}
export function historyUI({typeset,restore,community}){
 const pane=$('historyPane'),list=$('sessions'),detail=$('savedAnswer');
 function show(){
   detail.replaceChildren();detail.hidden=true;list.hidden=false;list.replaceChildren();
   const term=$('historySearch').value.trim().toLowerCase(),filter=$('historyFilter').value;
   const rows=state.history.filter(row=>(!filter||filter===row.subject)&&[row.title,row.source,row.label,row.text].join(' ').toLowerCase().includes(term));
   const hits=state.history.reduce((sum,r)=>sum+r.hits,0);
   $('historyCount').textContent=rows.length+' 条记录 · 已复用 '+hits+' 次 · '+(hasProfile()?'加密保存':'临时使用，退出即清除');
   if(!rows.length)list.append(el('p',state.history.length?'没有匹配的记录。':'拍照识别、解题和精读后，可在这里免费回看。'));
   for(const row of rows){
     const item=button('',()=>view(row),'item');
     item.append(el('b',labels[row.subject]+' · '+row.label),el('div',(row.source?row.source+' · ':'')+row.title.slice(0,110)),el('small',new Date(row.time).toLocaleString()+' · 查看记录 ›'));
     list.append(item);
   }
 }
 async function view(row){
   logView(row.subject+':history');
   list.hidden=true;detail.hidden=false;detail.replaceChildren();
   const bar=el('div','','bar');
   bar.append(button('‹ 返回列表',show,'plain'),button('删除记录',()=>{
     if(!confirm('删除这条历史？以后再次生成可能收费。'))return;
     state.history=state.history.filter(h=>h.id!==row.id);save();show();
   },'plain'));
   detail.append(bar,el('h3',labels[row.subject]+' · '+row.label),el('small',new Date(row.time).toLocaleString()+' · 查看免费'));
   if(row.source)detail.append(el('b',row.source));
   if(row.kind!=='photo')detail.append(el('div',row.title,'copy'));
   const value=el('div',row.text,'copy');
   detail.append(value);
   const data={subject:row.subject,question:row.title,batch:row.batch,source:row.source||row.label,answer:row.kind==='photo'?'':row.text};
   const tools=el('div','','flex');
   tools.append(button('发布到广场',()=>community.post(data)),button('反馈此题',()=>community.feedback(data)));
   detail.append(tools);
   if(row.kind==='solve')detail.append(printTools(()=>solved(data)));
   if(['photo','lesson','solve'].includes(row.kind))detail.append(button(row.kind==='photo'?'恢复识别文字':row.kind==='lesson'?'恢复精读':'恢复完整解答',()=>{if(restore(row))pane.close();}));
   pane.scrollTop=0;
   if(row.subject==='math')await typeset(detail).catch(()=>{});
 }
 $('historyBtn').onclick=()=>{logView('history:browse');show();pane.showModal();};
 $('historyClose').onclick=()=>pane.close();
 $('historyFilter').onchange=$('historySearch').oninput=show;
}
