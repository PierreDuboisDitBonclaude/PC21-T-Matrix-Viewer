// Build a standalone file; no request to a server, dynamic library or external T file.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.resolve(__dirname,f),'utf8').replaceAll('\r','');
const viewer=true,study=true,prefix=viewer?'viewer-':study?'study-':'';
const proof=require('../../study.cjs')();
const {model,blocks}=JSON.parse(read('../temp/showcase/'+prefix+'packet.json'));
const gridData=JSON.parse(read('../temp/showcase/'+prefix+'audit.json'));
assert.deepEqual(model.release,proof);
assert(gridData.moving.relative<1e-4);
assert(gridData.flight.relative<1e-4 && gridData.flight.p95<.01);
if(viewer){
 assert(!model.release.approved&&model.release.scope==='local-dual-study');
 assert.equal(model.grid.length,2);
 assert.deepEqual(model.passes.moving.rates,gridData.moving.rates);
 assert.deepEqual(model.passes.moving.velocity,gridData.moving.velocity);
 assert.deepEqual(gridData.moving.height,[0,0,3800,1900,0]);
 assert.deepEqual(model.passes.moving.start.map(r=>r[2]),gridData.moving.height);
 for(const tx of [1,2])assert(gridData.grid[tx].maxDb<.0022&&gridData.grid[tx].maxPhase<.015);
}else if(study)assert(model.release.approved===false && model.release.scope==='local-200-study');
else assert(model.release.approved===true && model.release.global_mesh_convergence===true,
       'No release: check the convergence report.');
const language=require('./language.cjs');
const preview=process.argv.includes('--preview');
const dir='../../docs/';
const cache=JSON.parse(read(study?'../temp/showcase/limits.json':preview?'../temp/showcase/flight_ranges.json':'flight_ranges_checked.json'));
if(study)assert.equal(cache.matrix,proof.matrix);
else assert.equal(cache.src,model.sweepKey,'Flight data changed: rebuild the scale lookup first.');
const p=model.passes;
p.limits={};
for(const [i,r] of p.routes.entries())for(const n of [10,20,24,30,40])for(const pol of [0,1]){
 const key=[i,n,pol].join(':'),row=cache.results[key];
 if(preview&&!row)continue;
 assert.equal(row?.count,(r.time.length-1)*p.signals[i].stride+1,key);
 assert(row.limits.length===2&&row.limits.every(a=>a.length===6&&a.every(v=>Number.isFinite(v)&&v>0)));
 p.limits[key]=row.limits
}
// Both languages share the same local scripts. Works over file:// without fetch.
function shared(){
 let parts=[],group=[],size=0;
 function flush(){
  const data='// SPDX-License-Identifier: GPL-3.0-only\nwindow.pc21Blocks.push(...'+JSON.stringify(group)+');\n';
  const name='PC21_data_'+(parts.length+1)+'.js';
  assert(Buffer.byteLength(data)<100000000);
  const file=path.resolve(__dirname,dir+name);
  fs.writeFileSync(file+'.partial',data);fs.renameSync(file+'.partial',file);
  parts.push('<script src="'+name+'"></script>');group=[];size=0;
 }
 for(const block of blocks){
  if(size+block.length>72000000&&group.length)flush();
  group.push(block);size+=block.length;
 }
 if(group.length)flush();
 return '<script>window.pc21Blocks=[];</script>'+parts.join('\n');
}
const payload=viewer?shared():blocks.map((b,i)=>'<script type="application/octet-stream" id="b'+(i+1)+'">'+b+'</script>').join('\n');
const original=read('index.html');
const live=read('../pass_live.js').split('function loadLiveT()')[0];
const entries=['scales','air','data','../flight_core','plots','field','pass_pose','pass_analysis','pass_view','surface','lobe','help'];
const code=entries.map(file=>read(file+'.js')).join('\n;\n');
function publish(en){
let html=en?language.template(original):original;
if(study)html=html.replace('<h1>PC-21<span>',en?'<h1>PC-21 <small>Study</small><span>':'<h1>PC-21 <small>Prüfung</small><span>')
 .replace('</head>','<style>header h1 small{color:#8e4203;font-size:12px}@media(max-width:600px){header h1 small{display:block;font-size:10px}}</style></head>');
function insert(mark,text){
 assert(html.includes(mark),mark);
 html=html.replace(mark,()=>text);
}
for(const name of ['three160','lucide468']){
 const notice=read('../temp/'+name.replace(/\d+$/,'')+'.LICENSE');
 insert('/*'+name+'*/','/*\n'+notice+'*/\n'+read('../temp/'+name+'.min.js'))
}
insert('/*extra*/',read('../pass_view.css')+'\n'+read('presentation.css'));
insert('/*packet*/',read('packet.js'));
const cases=model.cases.map(c=>({...c,title:en?c.title.replace('T-Matrix','T-matrix'):c.title}));
insert('/*model*/',JSON.stringify({...model,cases}));
insert('/*scripts*/',live+'\n'+(en?language.script(code):code)+`
initSelection();bindHelp();setMode(false);
new ResizeObserver(resize).observe($('viewport'));resize();
`);
assert(!/PC21_T_Live\.js|Rumpffleck|Treffer der Vorhersage|1 GHz · Archiv|Schritt 360/.test(html));
new Function(html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>')));
insert('<!--blocks-->',payload);
html=require('../../credits.cjs')(html,en,viewer);
const file=path.resolve(__dirname,dir+(en?'PC21_Presentation_EN.html':'PC21_Praesentation.html'));
if(en)language.check();
const bytes=Buffer.byteLength(html);
assert(bytes<100000000,'Presentation must stay below 100 MB');
fs.writeFileSync(file+'.partial',html);
fs.renameSync(file+'.partial',file);
console.log(file,bytes+' bytes');
}
publish(true);
publish(false);
