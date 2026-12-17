// Rebuild all output in one directory. Explicit coordinates always require a
// separate target directory to protect the shipped animation.
const fs=require('node:fs'),path=require('node:path')
const {PNG}=require('pngjs'),rig=require('./load.cjs')
const {DIR,defaults,validate,draw,atlasFor,rgba,preview,gif,problem}=rig
const flag=k=>process.argv.includes(k)?process.argv[process.argv.indexOf(k)+1]:null
const root=path.resolve(__dirname,'..'),input=flag('--anchors'),output=flag('--out')
if(process.argv.includes('--anchors')&&(!input||!output || path.resolve(output).toLowerCase()===root.toLowerCase()))
  throw Error('指定 --anchors 后请用 --out 指定独立输出目录。')
const dir=output?path.resolve(output):root
const config=input?validate(JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''))):defaults
const frames=DIR.map((id,d)=>config.directions[id].map((frame,n)=>{
  const im=draw(d,n,frame),issue=problem(im,frame)
  if(issue)throw Error(id+' 第 '+(n+1)+' 帧 · '+issue)
  return im
}))
const {atlas,manifest}=atlasFor(config,frames)
fs.mkdirSync(path.join(dir,'run'),{recursive:true})
const save=(file,bytes)=>fs.writeFileSync(path.join(dir,file),bytes)
for(const [d,id] of DIR.entries())save('run/'+id+'.gif',gif(frames[d]))
save('run-eight.png',PNG.sync.write({width:atlas.w,height:atlas.h,data:Buffer.from(rgba(atlas))}))
save('atlas.json',JSON.stringify(manifest,null,2)+'\n')
save('anchors.json',rig.serialize(config))
save('eight-directions.gif',gif(frames[0].map((_,n)=>preview(frames,n)),2,false))
console.log('8 × 12 frames → '+dir)
