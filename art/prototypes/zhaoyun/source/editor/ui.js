'use strict'
const $=id=>document.getElementById(id)
const {DIR,ZH,F,T,copy,defaults,parts,shiftFrames,validate,draw,rgba,problem,descendants}=rig
const storageKey='zhaoyun.running.anchor.v1'
let config=copy(defaults),saved=true,toastTimer
const query=new URLSearchParams(location.search)
let d=DIR.indexOf(query.get('dir')),n=Math.min(11,Math.max(0,parseInt(query.get('frame'),10)-1||0))
if(d<0)d=3
let key='right_hand',playing=false,compare=false,drag=null,hover=null,exporting=false
let zoom=0,pan=[0,0],last=0,time=0
const pad=i=>String(i+1).padStart(2,'0')
const active=()=>config.directions[DIR[d]]
const current=()=>active()[n]
const original=()=>defaults.directions[DIR[d]][n]
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1]
function message(text,hold=false){
 clearTimeout(toastTimer)
 $('toast').textContent=text;$('toast').hidden=false
 if(!hold)toastTimer=setTimeout(()=>$('toast').hidden=true,3300)
}
try{
 const stored=localStorage.getItem(storageKey)
 if(stored)config=validate(JSON.parse(stored))
}catch{saved=false;message('本机存档不可用。请用「保存 JSON」保留修改。')}

const view=$('view'),g=view.getContext('2d')
const historyBack=[],historyNext=[],thumbs=[],cells=[]
const cache=new Map()
let sheetDirty=true,sheetState=''
const currentId=(i,j)=>i*F+j
function bitmap(im){
 const c=document.createElement('canvas')
 c.width=im.w;c.height=im.h
 c.getContext('2d').putImageData(new ImageData(rgba(im),im.w,im.h),0,0)
 return c
}
function cel(i,j,base=false){
 const id=currentId(i,j)+(base?96:0)
 if(!cache.has(id)){
   const points=(base?defaults:config).directions[DIR[i]][j]
   const im=draw(i,j,points)
   cache.set(id,{im,canvas:bitmap(im)})
 }
 return cache.get(id)
}
const linked=()=>$('linkFrames').checked
const scope=()=>linked()?active().map((_,j)=>j):[n]
const targets=indices=>indices.map(j=>active()[j])
function invalidate(indices){
 for(const j of indices)cache.delete(currentId(d,j))
 sheetDirty=true
}
function changed(i,j){
 const frame=config.directions[DIR[i]][j]
 return Object.keys(frame).some(k=>!same(frame[k],defaults.directions[DIR[i]][j][k]))
}
// Keep the affected indices with the operation. Switching mode must never
// change which frames a drag, undo or redo restores.
function snapshot(indices=scope()){return {points:copy(targets(indices)),indices,d,n,key}}
function restore(s){
 const frames=copy(s.points)
 s.indices.forEach((j,i)=>{active()[j]=frames[i]})
 invalidate(s.indices)
}
function persist(){
 try{localStorage.setItem(storageKey,JSON.stringify(config));saved=true}catch{saved=false}
}
function record(prev){
 const unchanged=prev.config
   ? JSON.stringify(prev.config.directions)===JSON.stringify(config.directions)
   : JSON.stringify(prev.points)===JSON.stringify(targets(prev.indices))
 if(unchanged){refresh();return}
 historyBack.push(prev)
 if(historyBack.length>60)historyBack.shift()
 historyNext.length=0
 persist();refresh()
}
function undo(src,dst){
 if(!src.length||drag)return
 edit()
 const next=src.pop()
 if(next.config){
   dst.push({config,d,n,key})
   config=next.config;d=next.d;n=next.n;key=next.key
   cache.clear()
 }else{
   d=next.d;n=next.n;key=next.key
   dst.push(snapshot(next.indices))
   restore(next)
 }
 persist();buildParts();home();refresh()
}
function button(text,handler){
 const el=document.createElement('button')
 el.textContent=text;el.onclick=handler
 return el
}
function thumb(el,frame){
 const c=el.querySelector('canvas'),ctx=c.getContext('2d')
 ctx.clearRect(0,0,c.width,c.height)
 ctx.drawImage(frame,0,8,T,181,0,0,c.width,c.height)
}
for(const [i,id] of DIR.entries()){
 const el=button('',()=>direction(i));el.setAttribute('aria-label',ZH[i]);el.title=ZH[i]+' · '+id
 el.innerHTML='<canvas width="122" height="106"></canvas><span>'+ZH[i]+'<small>'+id+'</small></span>'
 $('dirs').append(el);thumbs.push(el)
}
for(let j=0;j<F;j++){
 const el=button('',()=>seek(j))
 el.setAttribute('aria-label','第 '+(j+1)+' 帧')
 el.innerHTML='<span class="cellNum">'+pad(j)+'</span><span class="cellXY"></span>'
 el.prepend(document.createElement('canvas'))
 $('timeline').append(el);cells.push(el)
}
function buildParts(){
 if(!current()[key])key='right_hand'
 $('part').replaceChildren()
 let group
 for(const [k,[name,parent,section]] of Object.entries(parts)){
   if(!current()[k])continue
   if(!group||group.label!==section){
     group=document.createElement('optgroup');group.label=section;$('part').append(group)
   }
   group.append(new Option(name,k))
 }
 $('count').textContent=Object.keys(current()).length+' 个挂点'
}
function explain(){
 const follow=key==='root'||$('follow').checked
 $('follow').disabled=key==='root'||descendants(key).size===1
 const hints={
   root:'整体平移当前角色，地面参考点保持固定。',
   right_hand:'护腕连到手心，长枪和红缨同步移动。',
   grip:'只移动长枪和红缨。对齐右手可避免脱手。',
   tip:'枪杆以握点为轴调整朝向和投影长度，枪尾自动对齐。',
   head:'马尾随头部一起移动。',
   armor:'头部、蓝巾与两臂随胸甲移动。腰部、腿和衣摆保持原位。',
   tassel:'调整红缨的系挂位置，不移动枪杆。',
   scarf:'调整两条蓝巾的共同系点。',
   hair:'调整马尾与发冠连接的位置。'
 }
 if(!follow&&key!=='root'&&descendants(key).size>1)return '仅改当前挂点。其余挂点保持原位。'
 const count=descendants(key).size-1
 return hints[key]||(count?'带动下方的 '+count+' 个子挂点。':'左右以角色自身为准。拖动可微调位置。')
}
function info(){
 const cur=current(),base=original(),pt=cur[key],ref=base[key]
 $('part').value=key
 const parent=parts[key][1]
 $('parent').textContent=parent?'上级 · '+parts[parent][0]:'固定参考点 104, 144'
 $('scopeHint').textContent=ZH[d]+' · '+(linked()?'全部帧':'仅 '+pad(n)+' 帧')
 $('reset').textContent=linked()?'还原多帧所选':'还原所选'
 $('reset').title=linked()?'恢复本方向全部 12 帧中的所选挂点':'恢复当前帧中的所选挂点'
 for(const [i,id] of ['x','y'].entries()){
   if(document.activeElement!==$(id)||playing)$(id).value=pt[i]
 }
 const sign=v=>v>0?'+'+v:v
 $('base').textContent='原坐标  '+ref.join(', ')
 $('delta').textContent='Δ '+sign(pt[0]-ref[0])+' / '+sign(pt[1]-ref[1])
 $('explain').textContent=explain()
 $('before').setAttribute('aria-pressed',compare)
 $('label').textContent=ZH[d]+'  '+DIR[d]+'   /   '+(compare?'原稿':playing?'奔跑':parts[key][0]+'   '+pt.join(', '))
 $('play').textContent=playing?'Ⅱ 暂停':'▶ 播放'
 $('frame').textContent=pad(n)+' / 12'
 $('undo').disabled=!historyBack.length;$('redo').disabled=!historyNext.length
 for(let i=0;i<F;i++)cells[i].setAttribute('aria-pressed',n===i)
 $('hint').textContent=compare?'原稿对照 · 再次点击返回编辑':playing?'点击画布暂停，导出时只包含角色':'拖动挂点调整 · 拖空白平移 · 滚轮缩放'
}
function refresh(){
 let updated=0
 for(let i=0;i<8;i++){
   const dirty=defaults.directions[DIR[i]].some((_,j)=>changed(i,j))
   if(dirty)updated++
   const el=thumbs[i];el.classList.toggle('dirty',dirty);el.setAttribute('aria-pressed',d===i)
   thumb(el,cel(i,0).canvas)
 }
 sheetDirty=true
 $('status').textContent=(updated?'已调整 '+updated+' 个方向':'原始挂点')+' · '+(saved?'本机自动保存':'请保存 JSON')
 info();paint()
}
function edit(){
 playing=false;compare=false;time=0;hover=null;$('tip').hidden=true
}
function home(){zoom=0;pan=[0,0];$('zoom').value='0'}
function direction(i){
 if(drag)return
 d=i;hover=null;home();buildParts();refresh()
}
function seek(i){
 if(drag)return
 playing=false;time=0;n=(i+F)%F
 focusPoint()
 info();paint()
}
function togglePlay(){
 if(drag)return
 playing=!playing;time=0;hover=null;$('tip').hidden=true;info();paint()
}
function change(fn,indices=scope()){
 if(drag||exporting)return
 edit()
 const prev=snapshot(indices)
 fn(indices)
 invalidate(indices)
 record(prev)
}
function follow(){return $('follow').checked}
function move(dx,dy){
 change(indices=>shiftFrames(targets(indices),key,dx,dy,follow()))
}
function resetPoint(){
 change(indices=>{
   const keys=follow()||key==='root'?descendants(key):[key]
   for(const j of indices){
     const frame=active()[j],base=defaults.directions[DIR[d]][j]
     for(const k of keys)if(frame[k])frame[k]=base[k].slice()
   }
 })
}
function scale(){
 const fit=Math.min((view.width-16)/204,(view.height-28)/154)
 return zoom||Math.max(1,fit)
}
function offset(){
 const s=scale()
 return [Math.round(view.width/2-104*s+pan[0]),Math.round(view.height/2-100*s+pan[1])]
}
function project(pt){
 const o=offset(),s=scale()
 return pt.map((v,i)=>o[i]+(v+.5)*s)
}
function circle(x,y,r,fill,border,line=1.5,ctx=g){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()
 ctx.lineWidth=line;ctx.strokeStyle=border;ctx.stroke()
}
function shown(){
 if(playing||compare||$('markers').value==='none')return []
 const set=descendants(key);set.add(parts[key][1])
 return Object.keys(current()).filter(k=>$('markers').value==='all'||set.has(k))
}
function paint(){
 // Selection and edit scope don't change the shared twelve-frame preview.
 const state=[d,key,follow(),compare,$('markers').value].join('|')
 if(state!==sheetState){sheetState=state;sheetDirty=true}
 if(!view.width||!view.height)return
 const {width:w,height:h}=view,s=scale(),[x,y]=offset(),pts=current()
 const {canvas,im}=cel(d,n,compare)
 g.clearRect(0,0,w,h)
 const grid=s>=5?s:8*s
 g.beginPath()
 for(let a=x%grid;a<=w;a+=grid){g.moveTo(a+.5,0);g.lineTo(a+.5,h)}
 for(let a=y%grid;a<=h;a+=grid){g.moveTo(0,a+.5);g.lineTo(w,a+.5)}
 g.strokeStyle='rgba(160,199,235,.075)';g.lineWidth=1;g.stroke()
 g.strokeStyle='#607da455';g.strokeRect(x+.5,y+.5,T*s,T*s)
 g.imageSmoothingEnabled=false;g.drawImage(canvas,x,y,T*s,T*s)
 const keys=shown()
 if(keys.length){
   const track=descendants(key)
   g.beginPath()
   for(const k of keys){
     const par=parts[k][1]
     if(par&&track.has(k)){g.moveTo(...project(pts[par]));g.lineTo(...project(pts[k]))}
   }
   g.setLineDash([4,4]);g.strokeStyle='#ffdb96bb';g.stroke();g.setLineDash([])
   for(const k of keys){
     if(k===key||k===hover)continue
     const [a,b]=project(pts[k])
     circle(a,b,4,'#10273be6','#081422',2.6)
     circle(a,b,3.5,'#10273be6',track.has(k)&&(follow()||key==='root')?'#ffcc76':'#7fe9fa',1.5)
   }
   if(hover&&key!==hover)circle(...project(pts[hover]),5,'#47bbce','#fff')
   const [a,b]=project(pts[key])
   circle(a,b,8,'#ffd18b22','#091827',4)
   circle(a,b,8,'#ffd18b22','#ffcf7d',2)
   circle(a,b,2.4,'#ffe1a6','#573414',1)
 }
 const alert=compare?'':frameWarning(im,pts)
 $('issue').textContent=alert;$('issue').hidden=!alert
}


function frameWarning(im,pts){
 const gap=Math.hypot(pts.right_hand[0]-pts.grip[0],pts.right_hand[1]-pts.grip[1])
 return problem(im,pts)||(gap>3?'长枪握点与右手分离，请检查连接。':'')
}

new ResizeObserver(()=>{sheetDirty=true}).observe($('timeline'))

// Use a single camera for the sequence. Keep the original framing and a margin
// for small adjustments. Only expand it when a moved part would leave the view.
function extent(frame,pts){
 if(frame.extent)return frame.extent
 const {p}=frame.im
 let x0=T,y0=T,x1=0,y1=0
 for(let i=0;i<p.length;i++)if(p[i]){
   const x=i%T,y=Math.floor(i/T)
   x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)
 }
 for(const [x,y] of Object.values(pts)){
   x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)
 }
 return frame.extent=[x0,y0,x1+1,y1+1]
}
function sheetCamera(w,h){
 const base=defaults.directions[DIR[d]]
 const box=[T,T,0,0]
 function include(rect,pad){
   for(let i=0;i<4;i++)box[i]=i<2?Math.min(box[i],rect[i]-pad):Math.max(box[i],rect[i]+pad)
 }
 for(let j=0;j<F;j++){
   include(extent(cel(d,j,true),base[j]),6)
   // Use the same zoom and origin on both sides of the original/edited toggle.
   include(extent(cel(d,j),active()[j]),0)
 }
 const [l,t,r,b]=box
 const s=Math.min((w-14)/(r-l),(h-14)/(b-t))
 return {s,x:(w-(l+r)*s)/2,y:(h-(t+b)*s)/2}
}

function sheetMarks(ctx,pts,{x,y,s},chain,moving){
 const at=k=>[x+(pts[k][0]+.5)*s,y+(pts[k][1]+.5)*s]
 const parent=parts[key][1]
 ctx.beginPath()
 for(const k of chain){
   const par=parts[k][1]
   if(pts[k]&&par){ctx.moveTo(...at(par));ctx.lineTo(...at(k))}
 }
 ctx.lineWidth=2.5;ctx.strokeStyle='#071424aa';ctx.stroke()
 ctx.lineWidth=1;ctx.strokeStyle='#f2f3f6';ctx.setLineDash([3,2]);ctx.stroke();ctx.setLineDash([])
 const dot=(k,r,fill,stroke,line)=>circle(...at(k),r,fill,stroke,line,ctx)
 for(const k of [parent,...chain]){
   if(k===key||!pts[k])continue
   const moves=moving&&chain.has(k)
   if(moves)dot(k,3,'#ffd18b','#0b1522',1.4)
   else{
     dot(k,3,'#10273b','#0b1522',2.5)
     dot(k,2.8,'#10273b','#7fe9fa',1.4)
   }
 }
 dot(key,5.3,'#11203666','#0b1522',3.6)
 dot(key,5.3,'transparent','#ffd18b',1.8)
 dot(key,1.7,'#ffe7a5','#291e13',.7)
}

// Keep overlays on the preview canvases only. The source cells are also
// used for GIF and atlas export. Paint at most once per display refresh.
function paintSheet(){
 const {width:w,height:h}=cells[0].querySelector('canvas').getBoundingClientRect()
 if(w<16||h<16)return
 sheetDirty=false
 const points=compare?defaults.directions[DIR[d]]:active()
 const frames=points.map((_,j)=>cel(d,j,compare))
 const camera=sheetCamera(w,h)
 const {x,y,s}=camera,dpr=window.devicePixelRatio||1
 const chain=descendants(key),moving=follow()||key==='root'
 const marks=$('markers').value!=='none'
 $('sheetPart').textContent=(compare?'原稿 · ':'')+parts[key][0]
 $('legend').hidden=!marks
 for(const [j,frame] of frames.entries()){
   const el=cells[j],c=el.querySelector('canvas'),pts=points[j]
   const cw=Math.round(w*dpr),ch=Math.round(h*dpr)
   if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch}
   const ctx=c.getContext('2d')
   ctx.setTransform(cw/w,0,0,ch/h,0,0)
   ctx.clearRect(0,0,w,h)
   ctx.imageSmoothingEnabled=false
   ctx.drawImage(frame.canvas,x,y,T*s,T*s)
   if(marks)sheetMarks(ctx,pts,camera,chain,moving)
   const alert=frameWarning(frame.im,pts)
   el.classList.toggle('warning',!!alert)
   el.classList.toggle('dirty',!compare&&changed(d,j))
   el.querySelector('.cellXY').textContent=pts[key].join(', ')
   el.title='第 '+pad(j)+' 帧 · '+parts[key][0]+' '+pts[key].join(', ')+' · '+(alert||'点击切换到此帧')
 }
}

function pointer(e){
 const r=view.getBoundingClientRect()
 return [e.clientX-r.left,e.clientY-r.top]
}
function nearest(pos){
 let best=null,r=12
 for(const k of shown()){
   const [x,y]=project(current()[k])
   const distance=Math.hypot(pos[0]-x,pos[1]-y)
   if(distance<r||(distance===r&&(key===k||(best==='grip'&&k==='right_hand'&&key!=='grip')))){best=k;r=distance}
 }
 return best
}
function zoomTo(v,pivot){
 const old=scale(),before=offset()
 zoom=v
 if(!v)home()
 else{
   const factor=scale()/old
   const after=offset()
   pan=pan.map((value,i)=>value+pivot[i]-(pivot[i]-before[i])*factor-after[i])
   $('zoom').value=String(zoom)
 }
 paint()
}
function focusPoint(){
 const [a,b]=project((compare?original():current())[key])
 if(a<16||a>view.width-16||b<16||b>view.height-16){
   pan[0]+=view.width/2-a;pan[1]+=view.height/2-b
 }
}
view.onpointerdown=e=>{
 if(e.button!==0||drag||exporting)return
 view.focus({preventScroll:true})
 if(playing){togglePlay();return}
 const start=pointer(e),hit=nearest(start)
 $('tip').hidden=true
 view.setPointerCapture(e.pointerId)
 if(hit){
   key=hit;edit()
   drag={start,id:e.pointerId,prev:snapshot(),s:scale(),follow:follow()}
 }else drag={start,id:e.pointerId,pan:pan.slice()}
 view.style.cursor='grabbing';info();paint()
}
view.onpointermove=e=>{
 const pos=pointer(e)
 if(!drag){
   hover=nearest(pos)
   view.style.cursor=hover?'move':playing?'pointer':'grab'
   const tip=$('tip')
   tip.hidden=!hover
   if(hover){
     tip.textContent=parts[hover][0]+'  '+current()[hover].join(', ')
     tip.style.left=Math.min(view.width-148,pos[0]+15)+'px'
     tip.style.top=Math.max(4,pos[1]-40)+'px'
   }
   paint();return
 }
 if(drag.id!==e.pointerId)return
 const delta=pos.map((v,i)=>v-drag.start[i])
 if(drag.pan)pan=drag.pan.map((v,i)=>v+delta[i])
 else{
   const [dx,dy]=delta.map(v=>Math.round(v/drag.s))
   if(dx===(drag.dx||0)&&dy===(drag.dy||0))return
   drag.dx=dx;drag.dy=dy
   restore(drag.prev)
   shiftFrames(targets(drag.prev.indices),drag.prev.key,dx,dy,drag.follow)
   info()
 }
 paint()
}
function release(e,cancel){
 if(!drag||drag.id!==e.pointerId)return
 const prev=drag.prev
 drag=null;view.style.cursor='grab'
 if(view.hasPointerCapture(e.pointerId))view.releasePointerCapture(e.pointerId)
 if(prev){
   if(cancel){restore(prev);refresh()}
   else record(prev)
 }
}
view.onpointerup=e=>release(e,false)
view.onlostpointercapture=view.onpointercancel=e=>release(e,true)
view.onpointerleave=()=>{hover=null;$('tip').hidden=true;paint()}
view.addEventListener('wheel',e=>{
 e.preventDefault()
 if(drag)return
 const values=[0,3,4,6,8].filter(v=>!v||v>Math.floor(Math.min((view.width-16)/204,(view.height-28)/154)))
 const next=e.deltaY<0?values.find(v=>v>scale()):values.reverse().find(v=>v<scale())
 if(next!==undefined)zoomTo(next,pointer(e))
},{passive:false})
view.ondblclick=()=>{home();paint()}
$('zoom').onchange=e=>zoomTo(Number(e.target.value),project(current()[key]))
$('markers').onchange=()=>{hover=null;paint()}
$('part').onchange=e=>{
 edit();key=e.target.value
 if($('markers').value==='none')$('markers').value='all'
 focusPoint();info();paint()
}
$('follow').onchange=()=>{info();paint()}
$('linkFrames').onchange=info
$('prev').onclick=()=>seek(n-1)
$('next').onclick=()=>seek(n+1)
$('play').onclick=togglePlay
$('before').onclick=()=>{compare=!compare;info();paint()}
$('undo').onclick=()=>undo(historyBack,historyNext)
$('redo').onclick=()=>undo(historyNext,historyBack)
$('reset').onclick=resetPoint
$('resetFrame').onclick=()=>change(()=>active()[n]=copy(original()),[n])
for(const el of document.querySelectorAll('[data-move]'))el.onclick=()=>move(...el.dataset.move.split(',').map(Number))
for(const [i,id] of ['x','y'].entries()){
 const field=$(id)
 field.onfocus=()=>{edit();info();paint();field.select()}
 field.onchange=()=>{
   const v=field.valueAsNumber
   if(Number.isInteger(v)&&v>=0&&v<T){
     const delta=v-current()[key][i]
     if(delta)move(i===0?delta:0,i===1?delta:0)
   }else message('请输入 0 至 207 的整数坐标。')
   field.value=current()[key][i]
 }
 field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
}
document.addEventListener('keydown',e=>{
 if(drag||exporting||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return
 const k=e.key.toLowerCase()
 if((e.ctrlKey||e.metaKey)&&['z','y','s'].includes(k)){
   e.preventDefault()
   $(k==='s'?'save':k==='y'||e.shiftKey?'redo':'undo').click()
   return
 }
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)togglePlay();return}
 const xy={arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]}[k]
 if(xy){e.preventDefault();move(...xy.map(v=>v*(e.shiftKey?5:1)))}
 if(k==='escape'){edit();home();info();paint()}
})
$('open').onclick=()=>{edit();info();paint();$('file').click()}
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
   if(file.size>2000000)throw Error('配置文件过大，请检查文件。')
   const next=validate(JSON.parse((await file.text()).replace(/^\uFEFF/,'')))
   const prev={config,d,n,key};config=next;edit();cache.clear();home();buildParts();record(prev)
   message('已载入 8 个方向的挂点，可撤销。')
 }catch(err){message('导入失败 · '+err.message)}
}
function download(name,content,type){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([content],{type}));link.download=name
 document.body.append(link);link.click();link.remove()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
const json=rig.serialize
$('save').onclick=()=>download('anchors.json',json(config),'application/json')
const yieldUI=()=>new Promise(done=>setTimeout(done,0))
function pngBytes(surface){
 return new Promise((resolve,reject)=>bitmap(surface).toBlob(async blob=>{
   if(blob)resolve(new Uint8Array(await blob.arrayBuffer()))
   else reject(Error('图集编码失败。'))
 },'image/png'))
}
async function exportRun(all){
 if(exporting||drag)return
 edit();info();paint()
 exporting=true
 const state=copy(config),dir=d,files={},frames=[]
 document.querySelector('main').inert=true;document.querySelector('header').inert=true
 try{
   for(const i of all?DIR.map((_,i)=>i):[dir]){
     const id=DIR[i]
     message('正在生成 '+ZH[i]+' 向 GIF…',true)
     await yieldUI()
     frames[i]=state.directions[id].map((frame,j)=>{
       const im=cel(i,j).im,issue=problem(im,frame)
       if(issue){
         direction(i);seek(j)
         throw Error(ZH[i]+'第 '+pad(j)+' 帧 · '+issue)
       }
       return im
     })
     files['run/'+id+'.gif']=rig.gif(frames[i])
   }
   if(all){
     message('正在打包八向 GIF、图集与挂点…',true);await yieldUI()
     const {atlas,manifest}=rig.atlasFor(state,frames)
     files['run-eight.png']=await pngBytes(atlas)
     files['anchors.json']=fflate.strToU8(json(state))
     files['atlas.json']=fflate.strToU8(json(manifest))
     const board=[]
     for(let j=0;j<F;j++){
       board.push(rig.preview(frames,j))
       if(j%3===0)await yieldUI()
     }
     files['eight-directions.gif']=rig.gif(board,2,false)
     download('ZhaoYun-run.zip',fflate.zipSync(files,{level:1}),'application/zip')
   }else download('ZhaoYun-'+DIR[dir]+'.gif',files['run/'+DIR[dir]+'.gif'],'image/gif')
   message(all?'已生成 8 张 GIF、总览、图集与挂点配置。':'已生成'+ZH[dir]+'向透明 GIF。')
 }catch(err){message('导出失败 · '+err.message)}
 finally{
   document.querySelector('main').inert=false;document.querySelector('header').inert=false;exporting=false
 }
}
$('single').onclick=()=>exportRun(false)
$('batch').onclick=()=>exportRun(true)
new ResizeObserver(()=>{
 view.width=view.clientWidth;view.height=view.clientHeight
 home();paint()
}).observe(view)
function tick(now){
 if(playing){
   time+=Math.min(100,now-last)*Number($('rate').value)
   if(time>=50){n=(n+Math.floor(time/50))%F;time%=50;info();paint()}
 }
 if(sheetDirty)paintSheet()
 last=now
 requestAnimationFrame(tick)
}
buildParts();refresh();requestAnimationFrame(tick)
