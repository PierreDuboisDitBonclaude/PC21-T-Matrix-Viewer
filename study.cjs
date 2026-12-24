// SPDX-License-Identifier: GPL-3.0-only
// The manifest records an experimental snapshot. Integrity is not a convergence test.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const read=f=>fs.readFileSync(path.join(__dirname,f));
const hash=b=>createHash('sha256').update(b).digest('hex');
let result;
module.exports=function study(){
 if(result)return result;
 const s=JSON.parse(read('study.json'));
 assert.equal(s.model,'EMForm');assert.equal(s.scope,'local-dual-study');
 assert.equal(s.approved,false);assert.equal(s.global_mesh_convergence,false);
 assert.equal(s.currents,false);
 assert.equal(s.mlfmm.name,'Vfine');assert.equal(s.mlfmm.localChecks,33);
 assert.deepEqual(s.mlfmm.steps,[120,240,340,420]);
 assert.equal(hash(read('geometry/3.csv')),s.mlfmm.mesh);
 assert.equal(hash(read('geometry/200.csv')),s.mesh);
 for(const [name,digest] of Object.entries(s.inputs))assert.equal(hash(read(name)),digest,name);
 const mat='matrix/q295_N40.mat',file=path.join(__dirname,mat);
 const bytes=Buffer.concat([1,2,3].map(i=>read(mat+'.part'+i)));
 assert.equal(hash(bytes),s.matrix,'Full matrix checksum mismatch');
 if(fs.existsSync(file))assert.equal(hash(read(mat)),s.matrix,mat);
 else if(process.argv.includes('--restore'))fs.writeFileSync(file,bytes,{flag:'wx'});
 result=s;return s
};
