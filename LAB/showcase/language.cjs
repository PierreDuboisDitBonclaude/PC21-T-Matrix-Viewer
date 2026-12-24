'use strict';
// Translate authored captions at build time. Do not touch data, CSS, third-party code or identifiers.
const english=require('./english.json');
const used=new Set();
function translate(value){
 const de=value.trim();
 if(!Object.hasOwn(english,de))return value;
 used.add(de);
 return value.replace(de,()=>english[de])
}
function script(code){
 return code.split('\n').map(line=>line.trimStart().startsWith('//')?line:
   line.replace(/'((?:[^'\\]|\\.)*)'/g,(literal,text)=>{
    const en=translate(text);
    return text===en?literal:JSON.stringify(en)
   })).join('\n')
}
function template(html){
 const start=html.indexOf('<body>'),end=html.indexOf('<!--blocks-->');
 const head=html.slice(0,start).replace('lang="de"','lang="en"')
  .replace(/<title>([^<]*)<\/title>/,(_,title)=>'<title>'+translate(title)+'</title>');
 const body=html.slice(start,end)
  .replace(/(title|aria-label)="([^"]*)"/g,(_,name,caption)=>name+'="'+translate(caption)+'"')
  .replace(/>([^<>]+)</g,(_,t)=>'>'+translate(t)+'<');
 return head+body+script(html.slice(end))
}
function check(){
 const unused=Object.keys(english).filter(k=>!used.has(k));
 if(unused.length)throw Error('Unused translations: '+unused.join('; '))
}
module.exports={template,script,check};
