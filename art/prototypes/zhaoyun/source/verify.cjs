// npm install --no-save pngjs@7 gifenc@1.0.3 gifuct-js@2.1.2
const fs=require('fs'),path=require('path'), {PNG}=require('pngjs'),{parseGIF,decompressFrames}=require('gifuct-js')
const ok=require('node:assert/strict'),hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex')
const root=path.join(__dirname,'..')
const folder=process.argv[2]?path.resolve(process.argv[2]):root
process.chdir(folder)
const rig=require('./load.cjs')
const points=rig.validate(JSON.parse(fs.readFileSync('anchors.json','utf8')))
let info=JSON.parse(fs.readFileSync('atlas.json','utf8'))
let atlas=PNG.sync.read(fs.readFileSync(info.texture)),hero=PNG.sync.read(fs.readFileSync(path.join(root,'zhaoyun.png')))
const T=info.tile[0],scale=info.gif_scale
ok.equal(atlas.width,T*12);ok.equal(atlas.height,T*8)
function frames(file,w,h){
 let g=parseGIF(fs.readFileSync(file))
 ok.equal(g.lsd.width,w);ok.equal(g.lsd.height,h)
 let app=g.frames.find(f=>f.application)?.application
 ok.equal(app.id,'NETSCAPE2.0')
 ok.deepEqual(Array.from(app.blocks),[1,0,0])
 let list=decompressFrames(g,true)
 ok.equal(list.length,12)
 ok.equal(new Set(list.map(f=>hash(f.patch))).size,12)
 for(let f of list){
 ok.equal(f.delay,50)
 ok.deepEqual([f.dims.top,f.dims.left,f.dims.width,f.dims.height],[0,0,w,h])
 }
 ok.equal(list.reduce((v,f)=>v+f.delay,0),info.cycle_ms)
 return list
}
function islands(buf){
 let groups=[]
 for(let i=0;i<buf.length;i++)if(buf[i]){
 let pending=[i],size=0
 buf[i]=0
 while(pending.length>0){
 const j=pending.pop();size++
 for(let m of [j-1,j+1,j-T,j+T,j-T+1,j-T-1,j+T+1,j+T-1])if(buf[m]){
 pending.push(m);buf[m]=0
 }
 }
 groups.push([size,i%T,Math.floor(i/T)])
 }
 return groups.sort((a,b)=>b[0]-a[0])
}
const out={portrait:[hero.width,hero.height],atlas:[atlas.width,atlas.height],size:info.tile,framesPerDirection:12,cycle_ms:info.cycle_ms,stage:[],directions:{}}
ok.equal(hero.data[3],0);ok(hero.data[4*(600*hero.width+600)+3]>245)
const dirs=['N','NE','E','SE','S','SW','W','NW']
ok.deepEqual(Object.keys(info.directions),dirs)
for (const [d,dir] of Object.entries(info.directions)){
 let list=frames(dir.gif,T*scale,T*scale),x1=T,y1=T,x2=0,y2=0,lo=Infinity,hi=0
 const isolated=[]
 let maxJump=0
 for(let n=0;n<12;n++){
 let f=list[n],a=dir.run[n],b=dir.run[(n+1)%12]
 ok.equal(f.transparentIndex,0);ok.equal(f.disposalType,2)
 ok.equal(a.duration_ms,f.delay);ok.deepEqual(a.rect,[n*T,dirs.indexOf(d)*T,T,T])
 let mask=new Uint8Array(T*T)
 let count=0
 const rgba=(x,y)=>4*((y+a.rect[1])*atlas.width+x+a.rect[0])
 for(let y=0;y<T;y++)for(let x=0;x<T;x++){
 let i=rgba(x,y)
 if(atlas.data[i+3]===255){
 count++
 mask[x+y*T]=1
 x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y)
 }else ok.equal(atlas.data[i+3],0)
 for(let u=0;u<scale;u++)for(let v=0;v<scale;v++){
 let j=4*((y*scale+u)*T*scale+x*scale+v)
 for(let c=0;c<4;c++)if(atlas.data[i+c]!==f.patch[j+c])throw Error('GIF mismatch '+[d,n,x,y,u,v,c])
 }
 }
 for(let anchor of ['tip','butt','right_hand']){
 let [x,y]=a[anchor]
 ok.equal(mask[x+y*T],1,d+' '+n+' '+anchor)
 maxJump=Math.max(maxJump,Math.hypot(x-b[anchor][0],y-b[anchor][1]))
 }
 const frame=points.directions[d][n]
 ok.deepEqual(a.right_hand,frame.right_hand)
 ok.deepEqual(a.tip,frame.tip)
 const im=rig.draw(dirs.indexOf(d),n,frame)
 ok.equal(rig.problem(im,frame),'')
 ok.deepEqual(a.butt,im.butt)
 const check=rig.rgba(im)
 for(let y=0;y<T;y++){
   const start=rgba(0,y)
   ok(atlas.data.subarray(start,start+T*4).equals(Buffer.from(check.buffer,y*T*4,T*4)))
 }
 const [x,y]=frame.grip,[p,q]=a.tip,[u,v]=a.butt
 const delta=Math.abs((x-p)*(v-q)-(y-q)*(u-p))/Math.hypot(u-p,v-q)
 ok(delta<1.4)

 let groups=islands(mask)
 if(groups.length>1)isolated.push([n,groups.slice(1)])
 hi=Math.max(hi,count);lo=Math.min(lo,count)
 }
 ok(x1>0 && x2<T-1 && y1>0 && y2<T-1)
 let r=out.directions[d]={bounds:[x1,y1,x2,y2],pixels:[lo,hi],maxAnchorStep:+maxJump.toFixed(2),isolated}
 console.log(d,JSON.stringify(r))
}
const stage=frames('eight-directions.gif',1200,1040)
out.stage=[stage[0].dims.width,stage[0].dims.height,stage.length]
out.decodedMatch=96
console.log(out.stage,out.portrait,out.atlas)
fs.writeFileSync(folder===root?'source/verification.json':'verification.json',JSON.stringify(out,null,2)+'\n')
