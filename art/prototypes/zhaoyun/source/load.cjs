const fs=require('node:fs'),path=require('node:path')
const {PNG}=require('pngjs'),{GIFEncoder}=require('gifenc')
const read=f=>PNG.sync.read(fs.readFileSync(path.resolve(__dirname,f)))
module.exports=require('./rig.js')({A:read('armor.png'),H:read('heads.png'),full:read('../zhaoyun.png'),GIFEncoder})
