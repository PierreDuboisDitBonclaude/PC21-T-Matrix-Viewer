// SPDX-License-Identifier: GPL-3.0-only
// Reproduce the bilingual research viewer from the distributed numerical inputs.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname);
assert.equal(require('node:os').endianness(),'LE');
require('./study.cjs')();
if(process.argv.includes('--check')){console.log('Study inputs verified.');return}
if(process.argv.includes('--restore')){console.log('matrix/q295_N40.mat verified.');return}
process.argv.push('--viewer');
fs.mkdirSync('docs',{recursive:true});
for(const [id,count] of [[200,30218],[3,37332]]){
 const csv=fs.readFileSync('geometry/'+id+'.csv','utf8').trim().split(/\r?\n/);
 assert.equal(csv.length,count*16);
 const xyz=new Float32Array(count*48);
 for(let i=0;i<csv.length;i++){
  const values=csv[i].split(',');
  assert(values.length===3&&values.every(v=>v.trim()&&Number.isFinite(Number(v))));
  xyz.set(values.map(Number),3*i)
 }
 fs.writeFileSync('LAB/temp/showcase/'+id+'ctrl.raw',xyz)
}
require('./LAB/showcase/bundle.cjs');
require('./LAB/showcase/publish.cjs');
