// Shared by the classic question bank, study room and Android offline assets.
(()=>{
 const base=new URL('../data/',document.currentScript.src);
 function src(fig){
  if(!/^(math|english)\/figures\/20\d\d-(\d{1,2}|wb)\.webp$/.test(fig.file))throw Error('配图路径无效');
  return new URL(fig.file,base).href;
 }
 function button(label,fn){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
 }
 function zoom(img){
  const dlg=document.createElement('dialog'),bar=document.createElement('div'),stage=document.createElement('div');
  const copy=img.cloneNode();
  dlg.className='nwZoom';dlg.setAttribute('aria-label',img.alt);
  let level=1;
  function scale(n){
   level=Math.max(1,Math.min(4,n));
   copy.style.width=level*100+'%';reset.textContent=Math.round(level*100)+'%';
   minus.disabled=level===1;plus.disabled=level===4;
  }
  const minus=button('缩小',()=>scale(level-.5)),reset=button('',()=>scale(1)),plus=button('放大',()=>scale(level+.5));
  reset.setAttribute('aria-label','恢复原始大小');
  bar.append(minus,reset,plus,button('关闭',()=>dlg.close()));
  copy.onclick=()=>scale(level===1?2:1);
  stage.append(copy);dlg.append(bar,stage);document.body.append(dlg);
  dlg.onclose=()=>dlg.remove();dlg.onclick=e=>{if(e.target===dlg)dlg.close();};
  dlg.showModal();scale(1);
 }
 function render(fig){
  const box=document.createElement('figure'),img=new Image(fig.width,fig.height);
  box.className='nwFig';
  img.alt=fig.title;
  const b=button('',()=>zoom(img)),cap=document.createElement('figcaption');
  cap.textContent=fig.title+' · 点击放大';
  b.setAttribute('aria-label','放大查看'+fig.title);
  img.onerror=()=>{
   img.hidden=true;b.textContent='配图未加载，点击重试';cap.textContent=fig.title;
   b.onclick=()=>box.replaceWith(render(fig));
  };
  img.src=src(fig);b.append(img);box.append(b,cap);return box;
 }
 window.NWFigures={src,render};
})();
