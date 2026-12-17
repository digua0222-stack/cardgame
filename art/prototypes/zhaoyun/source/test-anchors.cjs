// Behavioral checks independent of the HTML UI. Run with node source/test-anchors.cjs.
const assert=require('node:assert/strict')
const r=require('./load.cjs')
const {DIR,defaults,copy,shift,validate,draw,serialize}=r
const original=JSON.stringify(defaults)
assert.deepEqual(validate(JSON.parse(serialize(defaults))),defaults)
assert.deepEqual(validate(require('../anchors.json')),defaults)
const broken=copy(defaults)
broken.directions.S[3].right_hand[1]=300
assert.throws(()=>validate(broken),/右手/)
const moved=copy(defaults)
const delta=(p,q)=>p.map((v,i)=>v-q[i])
const affected=new Set()
for(const [i,id] of DIR.entries()){
  const frames=moved.directions[id],base=defaults.directions[id]
  for(let j=0;j<12;j++){
    const prior=copy(frames)
    shift(frames[j],'right_hand',2,-2,true)
    for(let k=0;k<12;k++)if(k!==j)assert.deepEqual(frames[k],prior[k])
    for(const k of Object.keys(frames[j])){
      const follows=['right_hand','grip','tip','tassel'].includes(k)
      assert.deepEqual(delta(frames[j][k],base[j][k]),follows?[2,-2]:[0,0])
    }
    const a=draw(i,j,base[j]),b=draw(i,j,frames[j])
    assert(!r.problem(b,frames[j]))
    assert.notDeepEqual(a.p,b.p)
    assert.deepEqual(delta(b.butt,a.butt),[2,-2])
    for(const key of Object.keys(base[j])){
      if(affected.has(key))continue
      const f=copy(base[j])
      shift(f,key,3,-3,false)
      if(!Buffer.from(a.p).equals(draw(i,j,f).p))affected.add(key)
    }
  }
  for(const other of DIR.slice(i+1))assert.deepEqual(moved.directions[other],defaults.directions[other])
  const singled=copy(frames)
  shift(singled[4],'head',1,2,true)
  for(let j=0;j<12;j++){
    if(j!==4)assert.deepEqual(singled[j],frames[j])
    else{
      assert.deepEqual(delta(singled[j].head,frames[j].head),[1,2])
      assert.deepEqual(delta(singled[j].hair,frames[j].hair),[1,2])
      assert.deepEqual(singled[j].scarf,frames[j].scarf)
    }
  }
  const tipA=copy(base),tipB=copy(base)
  for(let k=0;k<4;k++)shift(tipA[0],'tip',1,-1,true)
  shift(tipB[0],'tip',4,-4,true)
  assert.deepEqual(tipA,tipB)
  shift(tipB[0],'tip',-4,4,true)
  assert.deepEqual(tipB,base)
}
assert.deepEqual(affected,new Set(Object.keys(r.parts)))

// Mixing modes must preserve individual adjustments and all gait offsets.
const mixed=copy(defaults)
const east=mixed.directions.E
shift(east[0],'right_hand',-2,1,true)
const independent=copy(east)
r.shiftFrames(east,'right_hand',3,-1,true)
for(const [j,frame] of east.entries()){
  for(const name in frame){
    const follows=['right_hand','grip','tip','tassel'].includes(name)
    assert.deepEqual(delta(frame[name],independent[j][name]),follows?[3,-1]:[0,0])
  }
}
const saved=copy(east)
shift(east[1],'right_hand',-1,2,true)
for(const j of east.keys())if(j!==1)assert.deepEqual(east[j],saved[j])
const parentOnly=copy(east)
r.shiftFrames(east,'head',2,0,false)
east.forEach((f,j)=>{
  assert.deepEqual(f.hair,parentOnly[j].hair)
  assert.deepEqual(delta(f.head,parentOnly[j].head),[2,0])
})
for(const id of DIR)if(id!=='E')assert.deepEqual(mixed.directions[id],defaults.directions[id])
const beforeLimit=copy(east)
const applied=r.shiftFrames(east,'tip',200,0,true)
assert(applied[0]<200)
east.forEach((f,j)=>assert.deepEqual(delta(f.tip,beforeLimit[j].tip),applied))
validate(mixed)
console.log('Linked and independent edits: gait, child toggle, shared limits and direction isolation passed.')

// During a live drag each direction reuses one cycle of detail layers. Check
// the warm result against the same edit drawn for the first time.
for(const [d,id] of DIR.entries()){
  const frames=copy(defaults.directions[id])
  for(const [j,f] of frames.entries())draw(d,j,f)
  const cold=require('./rig.js')({assets:r.assets})
  for(const [j,f] of frames.entries()){
    const key=['right_hand','head','scarf','root','tassel','left_knee'][j%6]
    shift(f,key,2,-3,true)
    const live=draw(d,j,f),first=cold.draw(d,j,f)
    assert.deepEqual(live.p,first.p)
    assert.equal(live.clipped,first.clipped)
  }
}
console.log('Live preview: all 96 warm renders match fresh poses.')

// Reproduce the reported regression. Round-trip a single edit through JSON
// and compare every other frame's coordinates and rendered pixels.
const single=copy(defaults)
shift(single.directions.SE[0],'right_hand',3,-3,true)
const edited=validate(JSON.parse(serialize(single)))
for(const [d,id] of DIR.entries())for(let n=0;n<r.F;n++){
  const before=defaults.directions[id][n],after=edited.directions[id][n]
  const pixels=draw(d,n,after).p,reference=draw(d,n,before).p
  if(id==='SE'&&n===0){
    assert.notDeepEqual(after,before)
    assert.notDeepEqual(pixels,reference)
  }else{
    assert.deepEqual(after,before)
    assert.deepEqual(pixels,reference)
  }
}
console.log('Single SE 01 edit: 95 other frames identical in coordinates and pixels.')
const bad=copy(defaults.directions.E[0]);bad.head=[0,0]
assert(r.problem(draw(2,0,bad),bad))
assert.equal(JSON.stringify(defaults),original)
console.log('PASS: 27 controls, isolation, following, single-frame edits, bounds, JSON round trip and 96 grip alignments.')
