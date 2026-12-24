const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r','');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
module.exports=function credits(html,en,viewer){
 const title=en?'Licences & source':'Lizenzen & Quellen';
 const sections=[['Model & viewer','NOTICE.txt'],['GNU GPL v3','COPYING'],['Three.js · MIT','LAB/temp/three.LICENSE'],['Lucide · ISC','LAB/temp/lucide.LICENSE'],['Feather · MIT','Feather.LICENSE']];
 const notices=sections.map(([name,file])=>'<details><summary>'+name+'</summary><pre>'+esc(read(file))+'</pre></details>').join('');
 const text=en?
 'Independent simulations, not measured aircraft data. The FlightGear PC-21 model was repaired, simplified and remeshed for this viewer (14–23 December 2026). No endorsement by FlightGear or the manufacturer.':
 'Unabhängige Simulationen, keine Messdaten. Das FlightGear-Modell PC-21 wurde für diese Darstellung repariert, vereinfacht und neu vernetzt (14.–23. Dezember 2026). Keine Bestätigung durch FlightGear oder den Hersteller.';
 const source=en?'Source code, editable meshes and instructions accompany both viewers in the same distribution. Keep the complete package together.':'Quellcode, bearbeitbare Netze und Bauanleitung liegen im selben Paket wie beide Viewer. Bitte das Paket vollständig weitergeben.';
 const btn='<button type="button" id="legalBtn" aria-haspopup="dialog" aria-label="'+title+'" title="'+title+'" onclick="document.getElementById(\'legalBox\').showModal()"><i data-lucide="info"></i><span>'+title+'</span></button>';
 const links='<p><a href="../README.md">README</a> · <a href="../build.cjs">build.cjs</a> · <a href="../geometry/PC-21.ac">AC3D</a> · <a href="../geometry/200.csv">200 MHz CSV</a>'+
  (viewer?' · <a href="../geometry/3.csv">3 GHz CSV</a>':'')+'</p>';
 const other=en?'<a lang="de" href="PC21_Praesentation.html">Deutsch</a>':'<a lang="en" href="PC21_Presentation_EN.html">English</a>';
 const dialog='<dialog id="legalBox" aria-labelledby="legalTitle"><form method="dialog"><strong id="legalTitle">'+title+'</strong><button autofocus aria-label="'+(en?'Close':'Schließen')+'"><i data-lucide="x"></i></button></form><p>'+text+'</p><p><b>GNU GPL v3 · '+(en?'No warranty':'Ohne Gewähr')+'</b></p><p>'+source+'</p>'+links+notices+'<p>'+other+'</p></dialog>';
 const css='<style>#legalBtn{display:flex;align-items:center;color:#006959;gap:5px;flex-shrink:0;padding:4px}#legalBtn svg{width:18px;height:18px}#legalBox{padding:0 20px 20px;max-width:min(650px,94vw);max-height:85dvh;color:#173640;border:0;border-radius:6px;line-height:1.55}#legalBox::backdrop{background:#10202888}#legalBox form{display:flex;align-items:center;justify-content:space-between;background:white;position:sticky;top:0;padding:12px 0;border-bottom:1px solid #ccd8da}#legalBox summary{cursor:pointer;padding:9px 0;color:#006959;font-weight:bold}#legalBox pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}#legalBox a{color:#006959}@media(max-width:1300px){#legalBtn span{display:none}header>span{display:none}}@media(max-width:430px){nav button svg{display:none}header{gap:2px;padding:0 3px}nav button{padding:0 3px}}</style>';
 return html.replace('</body>', '<script>'+pagesLinks.toString()+';pagesLinks()</script></body>').replace('</head>',()=>css+'</head>').replace('</header>',()=>btn+'</header>'+dialog)
}

function pagesLinks(){
 const m=/^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname),repo=location.pathname.split('/')[1];
 if(!m||!/^[a-z0-9_.,-]+$/i.test(repo))return;
 const base='https://github.com/'+m[1]+'/'+repo;
 for(const a of document.querySelectorAll('#legalBox a[href^="../"]')){
  a.href=base+'/blob/main/'+a.getAttribute('href').slice(3)
 }
 const p=document.createElement('p'),a=document.createElement('a');
 a.href=base+'/archive/refs/heads/main.zip';a.textContent=document.documentElement.lang==='de'?'Vollständiges Quellpaket (ZIP)':'Complete source package (ZIP)';
 p.append(a);document.querySelector('#legalBox form').after(p)
}
