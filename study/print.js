// Local A4 worksheet renderer. Raw text goes into canvas / escaped Word runs only.
const scripts=new Map();
function load(file){
 if(!scripts.has(file))scripts.set(file,new Promise((ok,fail)=>{
  const s=document.createElement('script');s.src=file+'.min.js';s.onload=ok;
  s.onerror=()=>{scripts.delete(file);fail(Error('排版组件加载失败，请重试'));};document.head.append(s);
 }));
 return scripts.get(file);
}
const xml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const decode=uri=>Uint8Array.from(atob(uri.split(',')[1]),c=>c.charCodeAt(0));
const image=src=>new Promise((resolve,reject)=>{
 const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('图片排版失败'));i.src=src;
});
function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
async function formula(tex){
 for(let i=0;!window.MathJax?.tex2svgPromise&&i<100;i++)await new Promise(r=>setTimeout(r,80));
 if(!window.MathJax?.tex2svgPromise)throw Error('公式组件未加载，请联网重试。');
 await MathJax.startup.promise;
 const node=await MathJax.tex2svgPromise(tex,{display:false});
 const svg=node.querySelector('svg');
 if(!svg||node.querySelector('[data-mml-node="merror"]'))return {text:tex};
 const view=svg.viewBox.baseVal;
 if(!view.width||!view.height)return {text:tex};
 const k=Math.min(.012,468/view.width,570/view.height);
 const w=view.width*k,h=view.height*k;
 svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
 svg.setAttribute('width',Math.ceil(w*4));svg.setAttribute('height',Math.ceil(h*4));
 svg.setAttribute('color','#16273b');
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
 try{
  const img=await image(url);
  const c=canvas(img.width,img.height);c.getContext('2d').drawImage(img,0,0);
  return {w,h,img:c,bytes:decode(c.toDataURL()),ext:'png'};
 }finally{URL.revokeObjectURL(url);}
}
async function parts(s){
 const re=/\$\$([\s\S]*?)\$\$|\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|\$([^$\n]+)\$/g;
 const runs=[];let end=0;
 for(const m of s.matchAll(re)){
  if(m.index>end)runs.push({text:s.slice(end,m.index)});
  runs.push(await formula(m[1]||m[2]||m[3]||m[4]||''));
  end=m.index+m[0].length;
 }
 if(end<s.length)runs.push({text:s.slice(end)});
 return runs;
}
async function diagram(fig){
 const img=await image(NWFigures.src(fig));
 const c=canvas(img.naturalWidth,img.naturalHeight);
 c.getContext('2d').drawImage(img,0,0);
 const k=Math.min(366/c.width,324/c.height);
 return {w:c.width*k,h:c.height*k,img:c,bytes:decode(c.toDataURL()),ext:'png'};
}
async function scan(part){
 const src=await part.read(),img=await image(src);
 let bytes=decode(src),photo=img;
 if(part.crop){
  const [top,bottom]=part.crop;
  const c=canvas(img.width,Math.ceil(img.height*(bottom-top)));
  c.getContext('2d').drawImage(img,0,-Math.floor(img.height*top));
  photo=c;bytes=decode(c.toDataURL('image/jpeg',.94));
 }
 const k=Math.min(472/photo.width,675/photo.height);
 return {w:photo.width*k,h:photo.height*k,img:photo,bytes,ext:'jpg'};
}
const accent='106456',ink='152941';
async function pdf(title){
 await load('pdf-lib');
 const file=await PDFLib.PDFDocument.create();file.setTitle(title);
 const c=canvas(1785,2526),g=c.getContext('2d');g.scale(3,3);
 let y=0,page=0;
 const font=(size,bold)=>{g.font=(bold?'600 ':'')+size+'px "Microsoft YaHei","PingFang SC",sans-serif';};
 function start(){
  g.fillStyle='white';g.fillRect(0,0,595,842);
  g.fillStyle='#'+accent;font(10,true);g.fillText('No worries     /     '+title,52,39,490);
  g.fillStyle='#c9d9d6';g.fillRect(52,50,491,.7);
  g.fillStyle='#536877';font(9,false);g.fillText('学习讲义     /     '+(++page),453,810);
  y=69;
 }
 async function finish(){
  const pic=await file.embedJpg(decode(c.toDataURL('image/jpeg',.94)));
  file.addPage([595,842]).drawImage(pic,{x:0,y:0,width:595,height:842});
 }
 async function space(n){if(y+n>786){await finish();start();}}
 start();
 return {async row(runs,kind){
  const header=kind==='title',bold=!!kind,size=header?16:kind?12:11.5;
  if(header){await space(82);y+=6;}
  if(kind==='scan'){if(y>70){await finish();start();}}
  const line=[];let x=kind==='figure'?(491-runs[0].w)/2:0,h=size+4;
  async function flush(){
   if(!line.length)return;
   await space(h+4);font(size,bold);g.fillStyle='#'+(bold?accent:ink);
   for(const [left,r] of line){
    if(r.img)g.drawImage(r.img,52+left,y+(h-r.h)/2,r.w,r.h);
    else g.fillText(r.text,52+left,y+h/2+size*.34);
   }
   y+=h+5;x=0;h=size+4;line.length=0;
  }
  for(const run of runs){
   const chunks=run.img?[run]:Array.from(run.text.matchAll(/[A-Za-z0-9]+(?:[’'.,-][A-Za-z0-9]+)*%?|[\s\S]/gu),m=>m[0])
    .flatMap(t=>t.length>40?Array.from(t):[t]).map(text=>({text}));
   for(const r of chunks){
    if(r.text==='\n'){await flush();continue;}
    font(size,bold);
    const w=r.img?r.w+3:g.measureText(r.text).width;
    if(x+w>491&&!(x+w<=503&&/^[。，、；：？！）]$/.test(r.text||'')))await flush();
    if(!x&&r.text===' ')continue;
    line.push([x,r]);x+=w;h=Math.max(h,r.h||0);
   }
  }
  await flush();y+=header?7:4;
 },async bytes(){await finish();return file.save();}};
}
async function word(title){
 await load('fflate');
 const z={},rels=[],body=[];
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships';
 const write=(path,str)=>z[path]=fflate.strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+str);
 function links(path,lines){write(path,'<Relationships xmlns="'+ns+'package/2006/relationships">'+lines.join('')+'</Relationships>');}
 function pic(r){
  const id=rels.length+1,path='media/p'+id+'.'+r.ext,w=Math.round(r.w*12700),h=Math.round(r.h*12700);
  z['word/'+path]=r.bytes;
  rels.push('<Relationship Id="r'+id+'" Type="'+rel+'/image" Target="'+path+'"/>');
  return '<w:r><w:drawing><wp:inline><wp:extent cx="'+w+'" cy="'+h+'"/><wp:docPr id="'+id+'" name="Image '+id+'"/><a:graphic><a:graphicData uri="'+ns+'drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+id+'" name="image"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="r'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
 }
 function row(runs,kind){
  const heading=kind==='title',br=kind==='scan'&&body.length>1;
  const style='<w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Microsoft YaHei"/>'+(kind?'<w:b/>':'')+'<w:color w:val="'+(kind?accent:ink)+'"/><w:sz w:val="'+(heading?30:23)+'"/></w:rPr>';
  body.push('<w:p><w:pPr>'+(heading?'<w:keepNext/>':'')+(kind==='figure'?'<w:jc w:val="center"/>':'')+(br?'<w:pageBreakBefore/>':'')+'<w:spacing w:after="140" w:line="264" w:lineRule="auto"/></w:pPr>'+runs.map(r=>r.img?pic(r):'<w:r>'+style+'<w:t xml:space="preserve">'+xml(r.text).replaceAll('\n','</w:t><w:br/><w:t xml:space="preserve">')+'</w:t></w:r>').join('')+'</w:p>');
 }
 row([{text:'No worries    /    '+title}],'label');
 return {row,bytes(){
  write('[Content_Types].xml','<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  links('_rels/.rels',['<Relationship Id="d" Type="'+rel+'/officeDocument" Target="word/document.xml"/>']);
  links('word/_rels/document.xml.rels',rels);
  write('word/document.xml','<w:document xmlns:w="'+ns+'wordprocessingml/2006/main" xmlns:r="'+rel+'" xmlns:wp="'+ns+'drawingml/2006/wordprocessingDrawing" xmlns:a="'+ns+'drawingml/2006/main" xmlns:pic="'+ns+'drawingml/2006/picture"><w:body>'+body.join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="980" w:bottom="980" w:left="1080" w:right="1080"/></w:sectPr></w:body></w:document>');
  return fflate.zipSync(z,{level:0});
 }};
}
function download(bytes,name,ext){
 if(window.NoWorries?.beginFile){
  if(!NoWorries.beginFile(name,ext,bytes.length))throw Error('保存窗口正忙或文件超过 48 MB。');
  for(let i=0;i<bytes.length;i+=32768){
   if(!NoWorries.filePart(btoa(String.fromCharCode(...bytes.subarray(i,i+32768)))))throw Error('写入失败，请检查剩余空间。');
  }
  NoWorries.saveFile();return;
 }
 const type=ext==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
 const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');
 a.href=url;a.download=name+'.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),90000);
}
export function printTools(get){
 const box=document.createElement('div'),msg=document.createElement('small');box.className='outputTools';
 msg.setAttribute('role','status');
 for(const ext of ['docx','pdf']){
  const b=document.createElement('button');b.type='button';b.textContent=ext==='pdf'?'下载 PDF':'下载 Word';b.className='soft';
  b.onclick=async()=>{
   const buttons=box.querySelectorAll('button');buttons.forEach(n=>n.disabled=true);
   try{
    const {title,items,only}=get();
    if(!items?.length)throw Error('请先选择题目或卷面。');
    msg.textContent='准备排版…';
    const doc=await (ext==='pdf'?pdf:word)(title);
    for(const [i,q] of items.entries()){
     msg.textContent='排版中 '+(i+1)+' / '+items.length;
     if(q.read){await doc.row([await scan(q)],q.crop?'':'scan');continue;}
     await doc.row([{text:q.title}],'title');
     await doc.row(await parts(q.stem));
     if(q.figure){
      await doc.row([await diagram(q.figure)],'figure');
      if(q.figure.title.includes('非原卷'))await doc.row([{text:q.figure.title}]);
     }
     if(!only){
      if(q.ans)await doc.row(await parts('参考答案　'+q.ans.replace(/^答案\s*/,'')),'label');
      for(const [j,step] of (q.steps||[]).entries())await doc.row(await parts((q.numbered?'第 '+(j+1)+' 步　':'')+step));
      if(q.facts?.length)await doc.row(await parts('相关公式\n'+q.facts.join('\n')));
     }
    }
    download(await doc.bytes(),title.replace(/[\\/:*?"<>|]/g,'_').slice(0,60),ext);
    msg.textContent=window.NoWorries?.beginFile?'':'已生成，可打开文件打印。';
   }catch(e){msg.textContent=e.message||'导出失败，请重试';}
   finally{buttons.forEach(n=>n.disabled=false);}
  };
  box.append(b);
 }
 box.append(msg);return box;
}
export function solved(ctx){
 if(!ctx.answer)throw Error('请等待解答完成。');
 const title=ctx.source||'学习解答',batch=ctx.batch,answer=ctx.answer;
 const items=[{title:'题目与解答',stem:batch?.join('\n\n')||ctx.question,steps:[answer]}];
 if(!batch?.length)return {title,items};
 const tags=[...answer.matchAll(/^[ \t#*]*【题目\s*(\d+)】[ \t*]*/gm)];
 if(tags.length!==batch.length||new Set(tags.map(t=>+t[1])).size!==batch.length||tags.some(t=>!batch[+t[1]-1]))return {title,items};
 return {title,items:tags.map((m,i)=>({title:'第 '+m[1]+' 道',stem:batch[+m[1]-1],steps:[answer.slice(m.index+m[0].length,tags[i+1]?.index).trim()]}))};
}
