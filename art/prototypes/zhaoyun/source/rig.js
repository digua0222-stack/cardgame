// Shared by Node and the self-contained editor. Source PNGs are only required at build time.
'use strict'
function createRig({A,H,full,assets,GIFEncoder}){
const {sin,cos,hypot,round:ri,floor,ceil,abs,min,max,PI,sqrt}=Math
const tau=PI*2, U=Math.SQRT1_2, T=208, O=[104,144], F=12, dt=50
const DIR=['N','NE','E','SE','S','SW','W','NW'], ZH=['北','东北','东','东南','南','西南','西','西北']
const rgb=[[0,0,0]]
function pal(s){ return s.split(' ').map(h=>rgb.push(h.match(/../g).map(b=>parseInt(b,16)))-1) }
const [K,I]=pal('0f0d20 1c1937'), iron=pal('22203e 444064 76769b a9acce d1d9ee f0f5ff ffffff'),
 gold=pal('512735 995327 e39833 ffc955 ffe497 fff7d7'), navy=pal('14132f 201f44 323464 494f85 737cb1 9caad8'),
 blue=pal('050f44 052064 002f9c 0248d6 1265fa 549fff'),
 red=pal('620923 910f23 ca1122 ff3529 ff6b43 ffa254'), hair=pal('0c0b1c 19162b 25213c 34304c 484364 655980'),
 skin=pal('632f31 9e4b37 d57c52 f5a970 ffc797 ffe0b6'), cream=pal('312957 6f6d99 a4a6c8 d4d6ee fff6e4 fffdf1'),
 [white,jet,sky,pale,line,accent,cel,marker]=pal('fffdf7 0b1020 172338 556f8d 233551 f6ba62 324b68 6bceff')
pal('372134 594056 86728b 2d2a44 413b5c b4b1ce 908cab f4f1ff c4cae3 ffeabb fff3d6 f8c35c 6a502f ca8240 c67a57 b45d44 db8960 e79c76 eaa37d 9d6054 613c46 190f25 222034 2d2741 3e364e 53465e 001349 042a89 0035b9 0053e7 4572e0 2e3f71 131834 3b3b69 13102a 0a0a15 300e16 535378 888bb0 181027 120f22 2e2a46 544f6e fdaf75 ffb987 ffd1a8 132955 595981 585776 79749a cdd0e6 f9f9ff 2d3765 363764 252854 1d264a d7d5e5 9091b2 ffe17c b77b3e 846143')
const mix=(a,b,t)=>a+(b-a)*t, add=([x,y],u,v)=>[x+u,y+v], lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t)), rnd=a=>a.map(ri)
function nearest(r,g,b){
 let best=Infinity,id=0;for(let j=1;j<rgb.length;j++){
 const c=rgb[j],e=(c[0]-r)**2+1.2*(c[1]-g)**2+(c[2]-b)**2
 if(e<best){id=j;best=e}
 }return id
}
function surface(w,h,c=0){return {w,h,p:new Uint8Array(w*h).fill(c)}}
let dst
function px(x,y,c){
 x=ri(x);y=ri(y)
 if(x<0||y<0||x>=dst.w||y>=dst.h){dst.clipped=true;return}
 dst.p[y*dst.w+x]=c
 if(dst.bounds){
   const b=dst.bounds
   if(x<b[0])b[0]=x;if(y<b[1])b[1]=y
   if(x>b[2])b[2]=x;if(y>b[3])b[3]=y
 }
}
function blit(im,x,y,s=1){
 x=ri(x);y=ri(y)
 im.p.forEach((c,i)=>{if(!c)return;let a=x+i%im.w*s,b=y+floor(i/im.w)*s
 for(let j=0;j<s;j++)for(let k=0;k<s;k++)px(a+k,b+j,c)})
}
function ln(c,a,b){let n=max(1,ceil(max(abs(b[0]-a[0]),abs(b[1]-a[1]))));for(let j=0;j<=n;j++)px(mix(a[0],b[0],j/n),mix(a[1],b[1],j/n),c)}
function stroke(c,...p){for(let i=1;i<p.length;i++)ln(c,p[i-1],p[i])}
function poly(c,...p){
 const lo=min(...p.map(q=>ri(q[1]))),hi=max(...p.map(q=>ri(q[1])))
 for(let y=lo;y<=hi;y++){
 let crossings=[]
 for(let i=0;i<p.length;i++){
 let [a,b]=p[i],[u,v]=p[(i+1)%p.length]
 if((b>y)!=(v>y))crossings.push(mix(a,u,(y-b)/(v-b)))
 }
 crossings.sort((a,b)=>a-b)
 for(let i=0;i+1<crossings.length;i+=2)for(let x=ceil(crossings[i]);x<=floor(crossings[i+1]);x++)px(x,y,c)
 }
 stroke(c,...p,p[0])
}
function ellipse(c,[x,y],a,b=a){
 for(let j=-floor(b);j<=b;j++){
 let w=floor((a+.25)*sqrt(1-(j/(b+.35))**2))
 for(let k=-w;k<=w;k++)px(x+k,y+j,c)
 }}
function coords(a,b){
 let x=b[0]-a[0],y=b[1]-a[1],d=hypot(x,y)||1
 return (t,v=0)=>[a[0]+t*x-v*y/d,a[1]+t*y+v*x/d]
}
// Keep one cycle of the most expensive flowing details. Their shapes depend
// only on direction, frame and origin. Reuse the pixels while unrelated joints
// are dragged, retaining the normal depth and outline pass for every pose.
const details=new Map()
function detail(p,id,[x,y],fn){
 const slot=id+':'+p.n
 const last=details.get(slot)
 if(last&&last.d===p.d&&last.x===x&&last.y===y)return composite(last.layer)
 const layer=cluster(fn)
 details.set(slot,{d:p.d,x,y,layer})
}
function cluster(fn){
 const old=dst
 dst=surface(old.w,old.h)
 dst.bounds=[old.w,old.h,-1,-1]
 fn()
 const layer=dst
 dst=old
 composite(layer)
 return layer
}
function composite({w,h,p,bounds:[l,t,r,b],clipped}){
 const old=dst
 if(clipped||l===0||r===w-1||t===0||b===h-1)old.clipped=true
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
   const i=y*w+x
   if(!p[i])continue
   if(x&&!p[i-1])old.p[i-1]=K
   if(x<w-1&&!p[i+1])old.p[i+1]=K
   if(y&&!p[i-w])old.p[i-w]=K
   if(y<h-1&&!p[i+w])old.p[i+w]=K
   old.p[i]=p[i]
 }
}
// Each direction has its own unmodified atlas cell, sampled once at sprite scale.
const torsoRects=[[456,89,342,266],[908,76,293,279],[953,460,201,295],[890,871,300,293],[456,896,342,272],[63,871,301,293],[100,460,201,295],[53,76,294,279]]
const headRects=[[495,45,260,304],[915,35,270,309],[892,447,299,307],[915,865,275,329],[494,870,267,335],[57,865,279,329],[62,447,299,306],[70,35,274,309]]
function sprite(src,[l,t,w,h],width,height){
 const im=surface(width,height);let dx=w/width,dy=h/height
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
 let r=0,g=0,b=0,a=0,filter=src===H?.098:.126
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
 let n=4*(floor(l+(x+.5+filter*i)*dx)+floor(t+(y+.5+filter*j)*dy)*src.width),p=src.data[n+3]
 r+=src.data[n]*p;g+=src.data[n+1]*p;b+=src.data[n+2]*p;a+=p
 }
 if(a>255*10)im.p[x+y*width]=nearest(r/a,g/a,b/a)
 }
 return im
}
const heads=assets?.heads||headRects.map((r,d)=>sprite(H,r,[27,28,30,28,27,28,30,28][d],[31,31,31,33,33,33,31,31][d]))
const armor=assets?.armor||torsoRects.map((r,d)=>sprite(A,r,[54,47,32,48,54,48,32,47][d],[42,43,42,40,37,40,42,43][d]))


// Screen north is away. Forward, anatomical right and height are in actor units.
// The projection is fixed, so a foot traveling along the ground stays on the same plane.
function pose(d,n){
 let t=tau*n/F,fx=sin(d*PI/4),fy=-cos(d*PI/4),phase=cos(t+.03)
 let Z=[49,46,47,50,53,52][n%6],sway=1.6*cos(t-.58)
 let P=(f,r,z)=>[O[0]+f*fx-r*fy,O[1]+U*(f*fy+r*fx-z)]
 let B=(f,r,z)=>P(f,r+sway,z+Z)
 let stride=phase*4.5
 let waist=B(1,0,5), upper=B(7,0,36)
 let leg=s=>{
 const j=(n+(s==1?0:6))%12
 let [f,h,a]=[[17,5,0],[7,5,0],[-3,5,0],[-13,6,.1],[-23,10,.51],[-31,15,1.03],[-35,24,1.34],[-29,32,1.47],[-15,29,1.28],[2,23,.91],[18,18,.35],[24,11,-.06]][j]
 let r=s*7.8+sway,x=s*phase*2.4,z=Z
 let u=f-x,v=h-z,L=hypot(u,v),m=sqrt(max(0,26.6**2-L*L/4))/L
 let kx=x+u/2-v*m,kz=z+v/2+u*m
 let ankle=P(f,s*7.2,h),toe=P(f+11*cos(a),s*8.1,h-1-10*sin(a))
 return {s,hip:B(x,s*7.8,0),knee:P(kx,r+s*1.1,kz),ankle,toe,depth:fx*r+fy*(f+kx)*.5,lead:cos(t+(s===1?0:PI)),h,kx,kz,f,a}
 }
 let arm=s=>{
 const q=-s*phase, r=19*s, shoulderF=7+q*4, shoulderZ=32
 let f=s===1?1+q*11+(d===7?10:d===6?3:d===3?6:0):11+q*20, z=s===1?4+q*4.2:14+q*12+2*q*q
 let v=z-shoulderZ,u=f-shoulderF,L=hypot(u,v)
 // elbow bends back; fist and weapon grip share one anchor
 let m=sqrt(max(0,19.6**2-(L*.5)**2))/L
 let ef=shoulderF+.5*u+v*m, ez=shoulderZ+.5*v-u*m
 let wristR=(s===1?(d===7?21:26):20-6*q)*s
 return {s,q,shoulder:B(shoulderF,r,shoulderZ),elbow:B(ef,s*22,ez),hand:B(f,wristR,z),depth:fx*r+fy*(f+ef)*.5,grip:[f,wristR,z],f,ef}
 }
 return {P,B,t,d,n,fx,fy,Z,phase,sway,waist,upper,arms:[arm(1),arm(-1)],legs:[leg(1),leg(-1)]}
}
function tube(a,b,ra,rb,p,light=1){
 let f=coords(a,b),q=(b[1]-a[1]-.5*(b[0]-a[0]))>=0?1:-1
 let l=(t,v)=>f(t,v*q*mix(ra,rb,t))
 let g=(i,...v)=>poly(p[min(p.length-1,max(0,i))],...v.map(z=>l(...z)))
 g(0,[0,-1],[1,-1],[1,1],[0,1])
 g(1,[0,-.68],[.65,-.6],[1,-.85],[1,1],[0,1])
 g(2,[0,.1],[.3,-.39],[.8,-.2],[1,-.33],[1,.87],[.3,.95],[0,.65])
 g(3,[0,.4],[.48,.06],[1,.42],[.86,.73],[.44,.86],[0,.78])
 if(light)g(4,[.12,.48],[.42,.16],[.64,.35],[.33,.7])
 return l
}
function band(q,t,w,r,p){
 const b=(c,l,h)=>poly(c,q(t,l*r),q(t,h*r),q(t+w,h*r),q(t+w,l*r))
 b(p[0],-1,1);b(p[2],-.66,1);b(p[3],-.3,.84);b(p[5],.14,.54)
}
function drawLeg(leg,pose){
 const {hip:A,knee:B,ankle:C,toe:D,s,a}=leg
 let q=coords(A,B)
 cluster(()=>{
 ellipse(navy[0],A,8);ellipse(navy[1],B,6)
 let l=tube(A,B,8,6,navy,0)
 poly(navy[2],l(.25,.85),l(.55,1.15),l(.9,.9),l(.74,.23))
 poly(navy[3],l(.25,.85),l(.55,1.15),l(.82,.86),l(.68,.72))
 poly(navy[0],l(.72,-.9),l(.85,.43),l(.6,-.45))
 poly(navy[1],l(.56,.92),l(.72,.42),l(.83,.6))
 })
 function boot(){
 cluster(()=>{
 ellipse(navy[0],C,5,4);ellipse(navy[1],D,4,3)
 let l=tube(C,D,5,3,navy,0)
 poly(navy[0],l(0,-1),l(1.2,-.92),l(1.33,-.32),l(.36,-.48))
 stroke(gold[2],l(.04,.85),l(.38,.22),l(.88,.12),l(1.2,.4))
 stroke(gold[4],l(.18,.76),l(.39,.29),l(.64,.22))
 ln(iron[3],l(.84,.64),l(1,.54))
 })
 }
 if(pose.fy<.5 || leg.a>.6)boot()
 cluster(()=>{
 const l=tube(B,C,5.6,3.8,navy)
 const p=(c,...pts)=>poly(c,...pts.map(z=>l(...z)))
 p(iron[1],[.08,-.85],[.57,-.62],[.73,.13],[.58,.87],[.15,1])
 p(iron[3],[.08,-.56],[.57,-.36],[.67,.25],[.48,.84],[.11,.92])
 p(iron[5],[.11,.19],[.24,-.04],[.58,.15],[.57,.43],[.17,.58])
 p(iron[6],[.14,.36],[.27,.17],[.42,.35])
 ln(iron[2],l(.25,-.4),l(.55,-.12))
 band(l,.72,.08,1.04,gold)
 band(l,.83,.1,1,iron)
 })
 if(pose.fy>=.5 && leg.a<=.6)boot()
 cluster(()=>{
 ellipse(iron[0],B,5,4)
 ellipse(gold[2],add(B,0,-1),5,3)
 ellipse(gold[4],add(B,-1,-2),3,2)
 ellipse(iron[1],add(B,0,1),4,3)
 ellipse(iron[3],add(B,-1,0),3,2)
 ln(iron[6],add(B,-3,0),add(B,-1,-2))
 })
}
function sleeve({shoulder:a,elbow:b}){
 cluster(()=>{
 ellipse(cream[1],b,6,5)
 let l=tube(a,b,6.5,6.2,cream)
 poly(cream[2],l(.45,.6),l(.8,1.23),l(1,.94),l(.81,.3))
 poly(cream[4],l(.45,.74),l(.8,1.23),l(.92,.96),l(.81,.76))
 poly(cream[1],l(.79,-.9),l(1,.47),l(.97,-1.05))
 ln(cream[0],l(.78,-1),l(.96,.14))
 })
}
function bracer({elbow:a,hand:b}){
 cluster(()=>{
 let l=tube(a,b,5.5,3.6,navy)
 band(l,.04,.1,1.06,gold)
 poly(iron[1],l(.19,-.6),l(.69,-.49),l(.87,.25),l(.68,.96),l(.18,.8))
 poly(iron[3],l(.2,-.22),l(.68,-.26),l(.82,.3),l(.53,.8),l(.19,.64))
 poly(iron[6],l(.18,.37),l(.34,.02),l(.68,.03),l(.46,.52))
 band(l,.74,.1,1.1,gold)
 })
}
function fist([x,y],s){
 x=ri(x);y=ri(y)
 const key={k:K,a:skin[0],b:skin[1],c:skin[2],d:skin[3],e:skin[4],f:skin[5]}
 const rows=['  kkkkk  ',' kfeeeek ','kfeeeddak','kedddddbk','kdcdeecak','kdbddccbk',' kcbcbak ','  kaakk  ']
 rows.forEach((l,j)=>[...l].forEach((c,i)=>{if(c!=' ')px(x+(i-4)*s,y+j-4,key[c])}))
}


// Articulated ivory coat tails, split lamellar tassets and central tabard.
function coat(p,s){
 const {B,t,n,fx,fy}=p
 let away=fy<-.8, profile=abs(fx)>.95, front=fy>.8
 let a=B(-1,7*s,3),b=B(-15,14*s,-5),e=B(-35,s*16,-10)
 const beat=sin(2*t+s+.2)
 if(away){
 b=B(-10,16*s,0); e=B(-19+beat*3,s*(22+3*cos(2*t+s)),-7+4*beat)
 }else if(front){
 b=B(-14,s*19,-17);e=B(-23,s*(26+2*cos(2*t+s)),-36+5*beat)
 }else if(profile){
 b=B(-19,10*s,-7);e=B(-(s*fx>0?38:47)+4*cos(2*t+s),11*s,-9+6*beat)
 }else{
 let near=fx*s>0
 b=B(-16,s*14,-10)
 e=B(-36+4*cos(2*t+s),s*(near?14:19),fy<0?1+6*beat:-24+6*beat)
 }
 const key=side(s)+"coat"
 a=p.nodes[key];b=p.move(key,b);e=p.move(key,e)
 let len=max(1,hypot(e[0]-a[0],e[1]-a[1])),nx=(a[1]-e[1])/len,ny=(e[0]-a[0])/len
 const r=(v,w)=>{
 let u=1-v,center=[0,1].map(j=>u*u*a[j]+2*u*v*b[j]+v*v*e[j])
 let wave=sin(v*6-2*t-s)*v*2.8
 let rr=w*(5.4+1.6*sin(PI*v))+wave
 return add(center,nx*rr,ny*rr)
 }
 cluster(()=>{
 let g=(col,...pts)=>poly(col,...pts.map(z=>r(...z)))
 g(blue[1],[0,-1],[.71,-.75],[1.18,-.4],[1.02,.1],[.91,.9],[0,1])
 g(blue[3],[.28,.24],[1.08,-.25],[.96,.05],[.99,.45],[.77,.56])
 g(cream[1],[0,-1],[.35,-.9],[.8,-1.08],[1,-.94],[.9,.07],[.97,.9],[.75,.76],[.46,1.09],[0,1])
 g(cream[3],[0,-.71],[.46,-.4],[.97,-.81],[.84,.14],[.92,.8],[.72,.58],[.44,.88],[0,.68])
 g(cream[4],[0,-.1],[.45,-.35],[.85,-.36],[.73,.05],[.9,.74],[.61,.49],[.36,.77])
 g(cream[5],[.42,.48],[.54,.13],[.8,.21],[.71,.22],[.79,.42])
 stroke(gold[3],r(0,.77),r(.45,1),r(.74,.68),r(.96,.88),r(.89,.08),r(.99,-.82))
 stroke(gold[5],r(.46,.87),r(.74,.58),r(.91,.73))
 stroke(cream[2],r(.83,-.46),r(.73,-.54),r(.68,-.11),r(.74,.25),r(.79,.04),r(.76,-.13))
 ln(cream[5],r(.1,.25),r(.49,.48))
 })
}
function plate(p,leg){
 let {s,kx,kz}=leg,{fx,fy,B,Z,t}=p
 let a=B(.6,s*9,4),b=B(kx*.56-3,s*13,(kz-Z)*.57-5)
 if(fy<-.9)b=B(-3,s*13,-12)
 const key=side(s)+"plate"
 a=p.nodes[key];b=p.move(key,b)
 let w=6.5+abs(fx)*2
 let point=(u,v)=>add(lerp(a,b,u),v*w*(1+u*.3),v*w*s*fx*.28-u*u*2*v*v)
 cluster(()=>{
 for(let j=2;j>=0;j--){
 let a=j*.295,b=a+.4
 let face=(c,l,r,m,n)=>poly(c,point(l,m),point(l,n),point(r,n),point(r,m))
 face(iron[0],a,b,-1,1)
 face(iron[2],a,b-.05,-.88,.86)
 face(iron[4],a+.05,b-.1,-.85,.42)
 face(iron[6],a+.12,b-.13,-.67,.07)
 for(let v of [-.52,-.1,.29,.65]){
 ln(iron[1],point(a+.07,v),point(b-.04,v-.1))
 ln(iron[5],point(a+.15,v+.12),point(b-.12,v+.02))
 }
 if(j==2){face(gold[2],b-.08,b,-1,1);ln(gold[4],point(b-.07,-.79),point(b-.07,.42))}
 ln(gold[3],point(a,s*.88),point(b,s*.88))
 }
 })
}
function tabard(p){
 let {B,fx,fy,t,phase}=p
 let a=B(fy>0?8:-8,0,4),b=B(fy>0?6:-12,phase*5,fy>0?-23+2*cos(t*2):-11+3*cos(t*2))
 a=p.nodes.tabard;b=p.move("tabard",b)
 const f=(t,v)=>add(lerp(a,b,t),v*(5+1.2*t)-sin(PI*t)*phase*2, -abs(v)*3*t)
 cluster(()=>{
 poly(cream[1],f(0,-1),f(0,1),f(1,1),f(1,0),f(1,-1))
 poly(cream[4],f(0,-.9),f(.63,.3),f(1,.76),f(1,0),f(1,-.83))
 stroke(gold[3],f(.1,-1),f(1,-1),f(1,0),f(1,1),f(.1,1))
 stroke(cream[2],f(.73,-.5),f(.86,0),f(.73,.42),f(.7,.15))
 for(let s of [-1,1]){
 poly(blue[1],f(0,s*.08),f(0,s*.79),f(.65,s*1.16),f(.84,s*.63))
 poly(blue[3],f(0,s*.16),f(0,s*.63),f(.62,s*.86),f(.78,s*.64))
 ln(blue[4],f(.15,.42*s),f(.67,.66*s))
 }
 })
}
// Tapered flowing locks. Curves are sampled afresh for each exposure.
function streamer(a,b,bend,amp,phase,width,p,kind){
 let dx=b[0]-a[0],dy=b[1]-a[1],L=hypot(dx,dy)||1,nx=-dy/L,ny=dx/L
 let N=max(14,ri(L))
 let q=(t,v)=>{
 let z=sin(t*PI)*bend+amp*(sin(phase-7*t)*min(1,t*2.3))
 let r=width*(.61+.43*sin(PI*t))*(t>.67?1-(t-.67)*2.92:1)
 return add(lerp(a,b,t),nx*(z+v*r),ny*(z+v*r))
 }
 function fill(c,u,v,i=0,j=1){
 for(let k=ri(i*N);k<ri(j*N);k++)poly(c,q(k/N,u),q(k/N,v),q((k+1)/N,v),q((k+1)/N,u))
 }
 fill(p[0],-1,1)
 fill(p[1],-.82,.91)
 fill(p[2],-.85,.52,0,.93)
 fill(p[3],-.73,.18,.07,.86)
 fill(p[4],-.63,-.33,.26,.53)
 if(kind==='hair'){
 fill(p[1],-.16,.32,.1,.74)
 fill(p[2],-.16,.25,.44,.68)
 fill(p[3],.54,.69,.27,.88)
 for(let j=0;j<13;j++)ln(p[1],q(.41+j*.045,-1.04-.18*sin(j*.36)),q(.41+(j+1)*.045,-1.04-.18*sin((j+1)*.36)))
 }else if(kind==='silk'){
 fill(p[3],.55,.9,.38,.83)
 fill(p[4],.62,.85,.51,.71)
 }
}
function ribbons(p,neck){
 let {t,fx,fy}=p,sg=fx<0?-1:1
 for(const s of [-1,1]){
 let a=add(neck,s*5,-1),dx=-fx*(s==1?54:44)-s*fy*(s==1?20:26)
 if(fy>.9)dx=-s*(s===1?38:43)
 let z=add(neck,dx+2.7*cos(t+s),-fy*32+s*6+7+2*cos(t*2+s))
 if(fy>.9)z[1]+=9
 detail(p,'scarf'+s,a,()=>streamer(a,z,sg*s*5,3.9,2*t+s*1.44,6.6,blue,'silk'))
 }
}
function ponytail(p,knot){
 let {t,fx,fy}=p,sg=fx<0?-1:1
 let a=add(knot,-fx*40+fy*(5+5.5*cos(t-.5))+1.8*sin(2*t),-fy*28+9+3*sin(2*t-1))
 if(fy>0.95)a=add(a,6,-5)
 if(fy<-.95)a=add(a,-4,1)
 detail(p,'hair',knot,()=>{
 streamer(knot,add(a,3*sg,3.6),sg*3,3,2*t-.6,5.5,hair,'hair')
 streamer(knot,add(a,-3*sg,-1.5),sg*7,2.9,2*t+.6,6.1,hair,'hair')
 })
}


// The entire pole rotates about the same point as the right fist.
function lance(p){
 const {t,fx,fy,arms}=p
 let hand=arms[0].hand,off=(p.d===7?-.32:p.d===3?-.18:abs(fy)>.9?.095:0)+.026*sin(t+.9)
 let dx=fx-fy*off,dy=(fy+fx*off-([2,6,7].includes(p.d)?.24:.145)-.060*cos(t-.8)-.022*cos(t*2))*U
 if(p.nodes){
   const orig=raw[p.d][p.n]
   hand=p.nodes.grip
   dx+=((p.nodes.tip[0]-orig.tip[0])-(hand[0]-orig.grip[0]))/83
   dy+=((p.nodes.tip[1]-orig.tip[1])-(hand[1]-orig.grip[1]))/83
 }
 let L=hypot(dx,dy)||1,nx=-dy/L,ny=dx/L
 let k=(nx+ny>0?-1:1)
 const v=(u,a=0)=>add(hand,u*dx+nx*a*k,u*dy+ny*a*k)
 return {v,hand}
}
function weapon(p){
 const {fx,fy,t}=p,{v,hand}=lance(p)
 function bar(c,a,b,h,j){poly(c,v(a,h),v(b,h),v(b,j),v(a,j))}
 function collar(a,b,r){
 bar(gold[0],a,b,-r,r)
 bar(gold[2],a+.5,b-.4,-r*.59,r)
 ln(gold[4],v(a,.33*r),v(b,.33*r))
 ln(gold[5],v(a,.68*r),v(b-.9,.68*r))
 }
 let a=p.nodes.tassel,end=add(a,-fx*19+fy*9+2*sin(2*t),-fy*14+10+3*cos(2*t))
 if(fy>.9)end=add(end,-26,-8)
 if(p.d===3 || p.d===5)end=add(end,fx*5,16)
 if(p.d===6)end=add(end,-10,6)
 if(p.d===7)end=add(end,-20,-4)
 if(fy<-.9)end=add(end,22,0)
 if(p.d===1)end=add(end,7,5)
 detail(p,'tassel',a,()=>{
 streamer(a,add(end,-3,2),-3,1.8,2*t+.8,3.6,red)
 streamer(a,add(end,2,-1),-2.8,2.3,2*t,4.2,red)
 streamer(a,add(end,4,-5),-3.2,1.3,2*t+.2,2.3,red)
 })
 cluster(()=>{
 bar(navy[0],-63,66,-1,1)
 ln(navy[2],v(-63,0),v(64,0));ln(iron[3],v(-62,.9),v(64,.9))
 for(let i of [-51,-22,20,44])collar(i,i+1.6,1.46)
 collar(-65,-61,2);collar(-60,-58,1.6)
 bar(iron[3],55,64,-1.1,1.1)
 collar(56,58.5,2);collar(61,63.7,2.4)
 const blade=(c,...z)=>poly(c,...z.map(u=>v(...u)))
 blade(iron[0],[63,0],[67,-4.4],[83,0],[67,4.4])
 blade(iron[2],[63,0],[67,-3.4],[82,0],[67,3.6])
 blade(iron[4],[63,0],[67,3.8],[82,0])
 blade(iron[6],[65,.8],[67,3.8],[82,0],[70,1])
 stroke(iron[5],v(66,-2.9),v(68,-3.4),v(81,0))
 ln(iron[1],v(63,0),v(78,0))
 ln(iron[6],v(67,.74),v(82,0))
 })
}
// Named sockets use actual tile coordinates. Keep fractional rest coordinates
// internally so opening and saving a file does not change the original pixels.
const parts = {
  root:['整体定位',null,'整体'],
  armor:['胸甲','root','上身'],
  head:['头部','armor','上身'],
  hair:['马尾','head','上身'],
  scarf:['蓝巾','armor','上身'],
  right_shoulder:['右肩','armor','右臂与长枪'],
  right_elbow:['右肘','right_shoulder','右臂与长枪'],
  right_hand:['右手','right_elbow','右臂与长枪'],
  grip:['长枪握点','right_hand','右臂与长枪'],
  tip:['枪尖','grip','右臂与长枪'],
  tassel:['红缨','tip','右臂与长枪'],
  left_shoulder:['左肩','armor','左臂'],
  left_elbow:['左肘','left_shoulder','左臂'],
  left_hand:['左手','left_elbow','左臂'],
  right_hip:['右髋','root','下肢'],
  right_knee:['右膝','right_hip','下肢'],
  right_ankle:['右踝','right_knee','下肢'],
  right_toe:['右靴尖','right_ankle','下肢'],
  left_hip:['左髋','root','下肢'],
  left_knee:['左膝','left_hip','下肢'],
  left_ankle:['左踝','left_knee','下肢'],
  left_toe:['左靴尖','left_ankle','下肢'],
  right_coat:['右衣摆','root','腰部'],
  left_coat:['左衣摆','root','腰部'],
  right_plate:['右裙甲','root','腰部'],
  left_plate:['左裙甲','root','腰部'],
  tabard:['中襟','root','腰部']
}
const side=s=>s>0?'right_':'left_'
function rest(d,n){
 const p=pose(d,n),{fx,fy,waist:[x,y],legs,arms,t,phase,B}=p
 const head=add([x,y],fx*(12+cos(2*t))+.85*phase,-43+7*fy+.6*cos(t*2))
 const {v,hand}=lance(p)
 const out={root:O,armor:add([x,y],fx*3-1.25*phase*fy,1.15*phase*fx),
   head,hair:add(head,-fx*10,-6-6*fy),scarf:add([x,y],fx*6,-28+fy*4),
   grip:hand,tip:v(83),tassel:v(61,-1)}
 for(const a of arms)for(const k of ['shoulder','elbow','hand'])out[side(a.s)+k]=a[k]
 for(const l of legs){
   for(const k of ['hip','knee','ankle','toe'])out[side(l.s)+k]=l[k]
   out[side(l.s)+'coat']=B(-1,7*l.s,3)
   out[side(l.s)+'plate']=B(.6,l.s*9,4)
 }
 if(abs(fy)>.5)out.tabard=B(fy>0?8:-8,0,4)
 return out
}
const map=(obj,fn)=>Object.fromEntries(Object.entries(obj).map(([key,val])=>[key,fn(val,key)]))
const raw=DIR.map((_,d)=>Array.from({length:F},(_,n)=>rest(d,n)))
const defaults={schema:'zhaoyun-anchors/1',tile:[T,T],origin:O,frame_ms:dt,
  coordinates:'[x,y] integer pixels from top left of each tile. Right +X, down +Y. Directions are independent. Each array starts at frame 01. Values are absolute after parent movement.',
  parts:map(parts,([name,parent,group])=>({name,parent,group})),
  directions:Object.fromEntries(DIR.map((id,d)=>[id,raw[d].map(r=>map(r,rnd))]))}
const copy=o=>JSON.parse(JSON.stringify(o))
function serialize(obj){
 return JSON.stringify(obj,null,2).replace(/\[\s*(-?\d+),\s*(-?\d+)\s*\]/g,'[$1, $2]')+'\n'
}
function validate(input){
 if(input?.schema!==defaults.schema || input.tile?.join?.(',')!=='208,208' ||
    input.origin?.join?.(',')!=='104,144'||input.frame_ms!==dt)
   throw Error('请选择赵云编辑器导出的挂点 JSON（208 × 208，50 ms）。')
 const result=copy(defaults)
 for(const id of DIR){
   const arr=input.directions?.[id]
   if(!Array.isArray(arr)||arr.length!==F)throw Error(id+' 需要 12 帧数据。')
   result.directions[id].forEach((frame,n)=>{
     for(const key of Object.keys(frame)){
       const v=arr[n]?.[key]
       if(!Array.isArray(v)||v.length!==2||!v.every(i=>Number.isInteger(i)&&i>=0&&i<T))
         throw Error(id+' 第 '+(n+1)+' 帧的'+parts[key][0]+'需要 0 至 207 的整数坐标。')
       frame[key]=v.slice()
     }
   })
 }
 return result
}
function descendants(key){
 const set=new Set([key])
 for(const [id,[,parent]] of Object.entries(parts))if(set.has(parent))set.add(id)
 return set
}
// Clamp the common displacement against all targeted points before moving any frame.
// The tassel sits 61/83 of the way from the grip to the blade tip.
function shift(frame,key,dx,dy,follow){
 return shiftFrames([frame],key,dx,dy,follow)
}
function shiftFrames(frames,key,dx,dy,follow){
 const keys=follow||key==='root'?descendants(key):new Set([key])
 let lo=[-T,-T],hi=[T,T]
 for(const frame of frames)for(const k of keys){
   if(!frame[k])continue
   for(let i=0;i<2;i++){
     lo[i]=max(lo[i],-frame[k][i]);hi[i]=min(hi[i],T-1-frame[k][i])
   }
 }
 const delta=[dx,dy].map((v,i)=>min(hi[i],max(lo[i],ri(v))))
 for(const frame of frames)for(const k of keys)if(frame[k]){
   // Use differences of rounded positions to avoid accumulating error when nudging.
   // tip precedes tassel in the child traversal, so frame.tip is already at the new position.
   frame[k]=add(frame[k],...delta.map((v,i)=>{
     if(key!=='tip'||k!=='tassel')return v
     const end=frame.tip[i]-frame.grip[i]
     return ri(end*61/83)-ri((end-v)*61/83)
   }))
 }
 return delta
}
function resolved(d,n,frame=defaults.directions[DIR[d]][n]){
 const p=pose(d,n),base=defaults.directions[DIR[d]][n]
 const delta=(key)=>frame[key].map((v,i)=>v-base[key][i])
 const move=(key,v)=>add(v,...delta(key))
 p.nodes=map(raw[d][n],(val,key)=>move(key,val))
 p.move=move
 p.waist=move('root',p.waist)
 for(const a of p.arms)for(const k of ['shoulder','elbow','hand'])a[k]=p.nodes[side(a.s)+k]
 for(const l of p.legs)for(const k of ['hip','knee','ankle','toe'])l[k]=p.nodes[side(l.s)+k]
 return p
}


function draw(d,n,frame){
 dst=surface(T,T)
 let p=resolved(d,n,frame),{fx,fy,waist:[x,y],legs,arms,t,phase}=p
 const head=heads[d],chest=armor[d]
 const {head:hc,scarf:neck,hair:knot,armor:mount}=p.nodes
 let armFront=a=>a.s*fx>.25 || (fy>.9 && (a.s==1||a.f>6))
 let front=a=>{bracer(a);if(a.s==1)weapon(p);fist(a.hand,a.s)}
 let inFront=legs.slice().sort((a,b)=>a.depth-b.depth)
 if(fy>0)ponytail(p,knot)
 for(const a of arms)if(!armFront(a)){sleeve(a);front(a)}
 if(fy>=0)ribbons(p,neck)
 for(const leg of inFront)if(fy>=0 && leg.s*fx<.5 || abs(fx)>.9)coat(p,leg.s)
 for(const leg of inFront)drawLeg(leg,p)
 ellipse(I,add([x,y],0,4),14,7)
 for(const leg of inFront){
 if(fy<0 || (leg.s*fx>.5 && abs(fx)<.9))coat(p,leg.s)
 plate(p,leg)
 }
 if(abs(fy)>.5)tabard(p)
 for(const a of arms)if(armFront(a))sleeve(a)
 cluster(()=>blit(chest,mount[0]-chest.w/2,mount[1]-chest.h+4))
 if(fy<0)ribbons(p,neck)
 if(abs(fx)>.95){ellipse(blue[1],add(neck,-fx*6,-6),10,6);ellipse(blue[2],add(neck,-fx*3,-6),11,5);ln(blue[3],add(neck,-fx*7,-5),add(neck,fx*2,-7))}
 if(abs(fy)<.1)ponytail(p,knot)
 cluster(()=>blit(head,hc[0]-head.w/2,hc[1]-head.h/2))
 if(fy<0)ponytail(p,knot)
 for(const a of arms)if(armFront(a))front(a)
 dst.butt=rnd(lance(p).v(-65))
 return dst
}
const portrait=assets?.portrait||sprite(full,[0,0,full.width,full.height],129,147)
const [brass,gilt,tick,dusk,shade,bg1,bg2,bg3,bg4,bg5,bg6,bg7,bg8,bg9,shadow]=pal('826842 c39c62 56515a 111c30 0f192b 111e33 142239 16263e 192a43 1b2d47 1d314d 203551 223955 253c59 091526')
const cw=600,ch=520,cx=cw/2,cy=ch/2
function ring(c,r){
 for(let j=0;j<8*r;j++)px(cx+cos(tau*j/(8*r))*r,cy+sin(tau*j/(8*r))*r,c)
}
function diamond(x,y,c,r=3){
 poly(c,[x,y-r],[x+r,y],[x,y+r],[x-r,y])
}
function preview(frames,n){
 dst=surface(cw,ch,dusk)
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
 let r=hypot((x-cx)/cx,(y-cy)/cy)
 px(x,y,bg1+max(0,8-floor(r*7)))
 }
 for(let x=24;x<cw;x+=24)for(let y=18;y<ch;y+=24){
 if((x/24+(y-18)/24)%2===1){px(x,y,cel)}
 }
 for(let sx of [-1,1])for(let sy of [-1,1]){
 let q=(x,y)=>[cx+(cx-1-x)*sx,cy+(cy-1-y)*sy]
 stroke(tick,q(cx-1,8),q(17,8),q(8,17),q(8,cy-1))
 stroke(gilt,q(42,8),q(25,8),q(8,25),q(8,42))
 stroke(brass,q(20,12),q(12,12),q(12,20))
 diamond(...q(10,10),accent,2)
 }
 ellipse(shade,[cx,cy],79,79)
 ring(tick,79);ring(brass,73)
 for(let j=0;j<64;j++){
 let a=j*PI/32,z=r=>[cx+r*sin(a),cy-r*cos(a)]
 ln(j%4?tick:gilt,z(76),z(j%4?77:80))
 if(j%8===0){
 let [x,y]=z(80);diamond(x,y,shade,7);diamond(x,y,gilt,4);diamond(x,y,brass,2)
 ln(brass,z(87),z(94));px(...z(96),gilt)
 }
 }
 ellipse(shadow,[cx,cy+62],49,7)
 blit(portrait,cx-64,cy-75)
 const centers=[[cx,93],[cw-118,97],[cw-122,cy],[cw-116,ch-99],[cx,ch-98],[116,ch-99],[122,cy],[118,97]]
 centers.forEach(([x,y],d)=>{
 let [u,v]=[x,y+46+(d===0?-3:0)]
 ellipse(shade,[u,v],30,9)
 ellipse(shadow,[u,v],25-(n%6>3?3:0),6)
 blit(frames[d][n],u-O[0],v-O[1])
 })
 return dst
}
function gif(list,s=2,transparent=true){
 const g=GIFEncoder()
 for(let n=0;n<list.length;n++){
 let im=list[n];dst=surface(s*im.w,s*im.h);blit(im,0,0,s)
 g.writeFrame(dst.p,dst.w,dst.h,{palette:n?undefined:rgb,delay:dt,transparent,transparentIndex:0,dispose:transparent?2:1,repeat:0})
 }
 g.finish();return g.bytes()
}
function problem(im,frame){
 if(im.clipped)return '部件超出画布，请向内移动。'
 const distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1])
 if(distance(frame.tip,frame.grip)<12)return '枪尖距离握点过近。'
 return ''
}
function rgba(im){
 const pixels=new Uint8ClampedArray(4*im.w*im.h)
 for(let i=0;i<im.p.length;i++){
   const k=im.p[i]
   if(!k)continue
   const c=rgb[k],j=i*4
   pixels[j]=c[0];pixels[j+1]=c[1];pixels[j+2]=c[2];pixels[j+3]=255
 }
 return pixels
}
function atlasFor(config,frames){
 let manifest={texture:'run-eight.png',tile:[T,T],origin:O,camera:{projection:'orthographic',down_angle_degrees:45},sample_fps:1000/dt,cycle_ms:dt*F,loop:true,
   coordinates:'Logical pixels from tile top left. +x right, +y down. Origin is the ground point under the runner. Compass rows begin north and rotate clockwise. Spear is held in the anatomical right hand. Grip can be occluded.',
   gif_scale:2, directions:{}}
 const atlas=surface(F*T,8*T)
 for(let d=0;d<8;d++){
   const id=DIR[d],file='run/'+id+'.gif'
   const dir=manifest.directions[id]={name:ZH[d],gif:file,run:[]}
   frames[d].forEach((im,n)=>{
     dst=atlas;blit(im,n*T,d*T)
     const nodes=config.directions[id][n]
     dir.run.push({rect:[n*T,d*T,T,T],duration_ms:dt,
       right_hand:nodes.right_hand,tip:nodes.tip,butt:im.butt,
       support:n%6>=4?'air':n<6?'right':'left'})
   })
 }
 return {atlas,manifest}
}

return {rgb,DIR,ZH,T,O,F,dt,draw,preview,gif,surface,parts,defaults,copy,serialize,validate,shift,shiftFrames,descendants,atlasFor,rgba,problem,assets:{heads,armor,portrait}}
}
if(typeof module!=='undefined'&&module.exports)module.exports=createRig
