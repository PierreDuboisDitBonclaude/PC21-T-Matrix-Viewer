// The file is self-contained. Decompress base64 sections out of the DOM once.
function restoreT(scale,packed){
 const a=new Float32Array(packed.length);
 for(let i=0;i<a.length;i++)a[i]=scale[i>>6]*packed[i];
 return a;
}
function restorePair(packed){
 const a=new Float64Array(8*packed.length/6);
 for(let j=0,k=0;j<packed.length;j+=6,k+=8){
  a[k]=packed[j];a[k+1]=packed[j+1];
  a[k+2]=a[k+4]=packed[j+2];a[k+3]=a[k+5]=packed[j+3];
  a[k+6]=packed[j+4];a[k+7]=packed[j+5]
 }
 return a
}
// Invert byte planes, then the modular differences on the original bit patterns.
function unfilter(bytes,width,order){
 const length=bytes.length/width;
 const dst=new Uint8Array(bytes.length);
 for(let c=0;c<width;c++)for(let j=0;j<length;j++)dst[j*width+c]=bytes[c*length+j];
 const words=width===1?dst:width===2?new Uint16Array(dst.buffer):new Uint32Array(dst.buffer);
 for(let k=0;k<order;k++)for(let j=1;j<length;j++)words[j]+=words[j-1];
 return dst.buffer
}
async function unpack(p,doc=document){
 const types={i16:Int16Array,f32:Float32Array,f64:Float64Array,u8:Uint8Array};
 const list=[];
 function scan(x){
  if(x&&typeof x==='object')for(const [k,item] of Object.entries(x)){
   if(item?.block)list.push([x,k,item]);else scan(item)
  }
 }
 scan(p);
 async function next(){
  while(list.length){
   const [obj,key,{block,type,columns,order}]=list.pop();
   let str;
   if(globalThis.pc21Blocks){
    str=globalThis.pc21Blocks[block-1];
    if(!str)throw Error('PC21_data_*.js');
    globalThis.pc21Blocks[block-1]=null;
   }else{
    const el=doc.getElementById('b'+block);str=el.textContent;el.remove();
   }
   const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(str):binary(str);
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   const buf=await new Response(stream).arrayBuffer();
   let data=new types[type](order==null?buf:unfilter(new Uint8Array(buf),types[type].BYTES_PER_ELEMENT,order));
   if(columns>1){
    const row=new types[type](data.length),n=data.length/columns;
    for(let i=0;i<n;i++)for(let j=0;j<columns;j++)row[i*columns+j]=data[j*n+i];
    data=row
   }
   obj[key]=data
  }
 }
 await Promise.all([next(),next(),next()]);
 p.T=restoreT(p.gain,p.triangle);delete p.gain;delete p.triangle;
 for(const s of p.passes.signals)for(const n of [10,20,24,30,40])s['F'+n]=restorePair(s['F'+n]);
 return p
}
function binary(str){
 const v=atob(str),b=new Uint8Array(v.length);
 for(let i=0;i<v.length;i++)b[i]=v.charCodeAt(i);
 return b
}
if(typeof module!=='undefined')module.exports={restoreT,restorePair,unfilter,unpack};
