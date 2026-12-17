// Build the one-file offline editor. No fetch / import needed on file://.
const fs=require('node:fs'),path=require('node:path'),{assets}=require('./load.cjs')
const read=(f)=>fs.readFileSync(path.resolve(__dirname,f),'utf8')
const gifDir=path.dirname(require.resolve('gifenc'))
const zipDir=path.dirname(require.resolve('fflate'))
const encoder=read(gifDir+'/gifenc.js').replace(/\/\/# sourceMappingURL=.*$/m,'')
const zip=read(zipDir+'/../umd/index.js')
const packed=JSON.stringify(assets,(k,v)=>v instanceof Uint8Array?Buffer.from(v).toString('base64'):v)
const bundle=[
 '/*! gifenc 1.0.3\n'+read(gifDir+'/../LICENSE.md')+'*/',
 'const GIFEncoder=(()=>{const exports={};\n'+encoder+'\nreturn exports.GIFEncoder})()',
 '/*! fflate 0.8.2\n'+read(zipDir+'/../LICENSE')+'*/',
 zip,read('rig.js'),
 'const rig=createRig({GIFEncoder,assets:JSON.parse(\''+packed+'\',(k,v)=>k==="p"?Uint8Array.from(atob(v),c=>c.charCodeAt(0)):v)})'
].join(';\n')
const html=read('editor/template.html')
 .replace('/* CSS */',()=>read('editor/style.css'))
 .replace('/* ENGINE */',()=>bundle)
 .replace('/* EDITOR */',()=>read('editor/ui.js'))
fs.writeFileSync(path.join(__dirname,'../editor.html'),html)
