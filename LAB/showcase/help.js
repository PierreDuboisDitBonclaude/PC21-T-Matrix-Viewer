// Context belongs to the lower monostatic comparison, not to the receiver chart above.
function bindHelp(){
 const bubble=$('hint');
 let target=null,pinned=false;
 const close=()=>{bubble.hidden=true;target=null;pinned=false};
 function show(el,content){
  const pos=el.getBoundingClientRect();
  target=el;bubble.textContent=content();bubble.hidden=false;
  const w=bubble.offsetWidth,h=bubble.offsetHeight;
  bubble.style.left=Math.max(9,Math.min(innerWidth-w-9,pos.left))+'px';
  bubble.style.top=(pos.bottom+h+14<innerHeight?pos.bottom+7:Math.max(7,pos.top-h-7))+'px'
 }
 function help(node,msg,context=true){
  const el=typeof node==='string'?$(node):node;
  const icon=document.createElement('button');icon.type='button';icon.className='explain';
  icon.setAttribute('aria-label','Information: '+([...el.childNodes].find(n=>n.textContent?.trim())?.textContent.trim()||'Diagramm'));
  icon.innerHTML='<i data-lucide="circle-help"></i>';icon.setAttribute('aria-describedby','hint');
  if(el.classList.contains('plotHead')){
   const caption=document.createElement('span');caption.className='caption';caption.append(el.firstChild,icon);el.prepend(caption)
  }else if(el.id==='traceHead'){
   const caption=document.createElement('span');caption.className='caption';caption.append($('traceTitle'),icon);el.prepend(caption)
  }else if(el.querySelector('select'))el.insertBefore(icon,el.querySelector('select'));
  else el.append(icon);
  const content=()=>(context&&route?' '+route.pair.trim()+'\n\n':'')+(typeof msg==='function'?msg():msg);
  const hover=()=>{if(!pinned)show(icon,content)};
  el.onpointerenter=hover;el.onpointerleave=()=>{if(!pinned&&target===icon)close()};
  icon.onfocus=hover;icon.onblur=()=>{if(target===icon)close()};
  icon.onclick=e=>{
   e.preventDefault();e.stopPropagation();
   if(target===icon&&pinned)close();else{show(icon,content);pinned=true}
  };
 }
 const quantity=()=>[
  'Radarquerschnitt in dBsm. Blau durchgezogen: A. Orange gestrichelt: B. Beide Signale stammen aus derselben Flugbahn.',
  'Logarithmischer Unterschied: 10 log₁₀(σA / σB). Positive Werte bedeuten, dass A stärker ist. 1 dB entspricht dem Faktor 1,259.',
  'Phasenwinkel von A · B* in Grad, auf ±180° begrenzt. Bei Gesamtempfang gilt das komplexe Skalarprodukt beider Polarisationen. Ohne Laufwegphase.',
  '100 · (σA − σB) / max(σB, Pegelgrenze). Der Nenner ist nach unten begrenzt, damit tiefe Nullstellen die Prozentwerte nicht dominieren.',
  'Vorzeichenbehaftete Differenz σA − σB in m². Kein Betrag: −20 m² heißt, A ist um 20 m² kleiner. 80 statt 100 m² ergeben −20 m², aber nur −0,97 dB.'
  ][$('quantity').selectedIndex];
 help('quantityHead',quantity);
 help($('stretch').parentElement,'Alle drei Vergleiche verwenden dieselbe Skala. P95: Die Grenzen sind ± dem größten raumwinkelgewichteten 95. Perzentil der absoluten Differenzen. Größere Werte behalten die Randfarbe. Ohne P95 gelten das gemeinsame Minimum und Maximum.',false);
 help('scaleChoice','Die drei Differenzkarten haben immer dieselbe Skala. Dieses Häkchen verbindet zusätzlich die Empfangskanäle Gesamt, H und V. Bei der Phase gilt das nur für H und V. Im 3D-Feld wird auch der RCS-Radius gemeinsam skaliert.',false);
 help($('passValue').parentElement,'Der Streubetrag |F| in Metern ist die Amplitude des Fernfelds relativ zur einfallenden Welle, ohne den Faktor 1/r. Der Radarquerschnitt ist σ = 4π |F|². Die Farbgrenzen gelten für die gesamte Flugbahn. Die Phase bleibt zwischen −180° und +180°.',false);
 help('diagramChoice',quantity);
 help('pearsonHead','Pearson r vergleicht den Verlauf der dB-Pegel im Zeitfenster nach Abzug der Mittelwerte. Grün: ohne Versatz. Violett: höchstes r im Suchbereich. Grau: zu geringe Pegelstreuung für eine robuste Deutung.');
 help('lagHead',()=> 'Gleitende Kreuzkorrelation der dB-Pegel: Pearson für A(t) und B(t + τ). Die Farbe zeigt r von −1 bis +1, die Linie das beste τ. Aktuelle Suche: ±'+f(route.lag.step*40)+' s. Das ist keine Erkennungswahrscheinlichkeit.');
 const profilesText={
  spread:'Wie stark schwankt der Pegel L in dB um seinen eigenen Mittelwert? Für A und B getrennt im Fenster: SD = √M[(L − M[L])²]. M ist der gewichtete Mittelwert.',
  sweep:'Zurückgelegter Winkel der Beleuchtungsrichtung im Flugzeugkoordinatensystem innerhalb des Fensters. Ein flacher Pegel kann trotz großer Winkeländerung auftreten.',
  similar:'Gleiche Zeitpunkte, lineare RCS a und b. Kosinus = M[ab] / √(M[a²] M[b²]), mit gewichtetem Mittel M. Proportionale Kurven ergeben 1. Für die Felder zeigt |ρ| die Stärke der Übereinstimmung, Re(ρ) bezieht den Phasenversatz ein.',
  rms:'Quadratischer Mittelwert mit anschließender Wurzel für die dB-Differenz A − B im Fenster. Gegensätzliche Abweichungen heben sich nicht auf.',
  field:'100 · ‖F_A − F_B‖ / ‖F_B‖. Dieser Feldfehler berücksichtigt Betrag und Phase. Der Bezug ist B.',
  bias:'Phasenversatz von A gegenüber B: Δφ = arg M[F_A · F_B*]. M mittelt im Fenster mit den gewählten Gewichten, * bedeutet komplex konjugiert. Bei schwacher Korrelation ist der Winkel wenig aussagekräftig.'
 };
 for(const [key,msg] of Object.entries(profilesText))help($(key+'Keys').parentElement,msg);
 help(document.querySelector('label[for="flatLimit"]'),'Wenn die Standardabweichung mindestens eines der beiden dB-Pegel im Fenster unter dieser Grenze liegt, erscheint die Pearson-Kurve grau. Die Werte werden nicht gelöscht. 0 deaktiviert die Markierung.');
 help(document.querySelector('label[for="lagLimit"]'),'Begrenzt nur die Suche nach der besten zeitlichen Verschiebung. Die Flugbahn und die Fensterdauer ändern sich nicht. Für τ > 0 wird B später als A ausgewertet.');
 help($('antenna').parentElement,'Gewichtet die Fensterstatistik beider Signale mit einer modellierten Empfangskeule (3° Halbwertsbreite), alle 100 ms neu ausgerichtet, und dem relativen Faktor 1/R². Ändert weder die RCS noch die Flugbahn. Kein gemessenes Antennenpattern.');
 help($('passPair').parentElement,'A und B sind zwei Berechnungen derselben monostatischen Bahn. N ist der maximale SWE-Grad, nicht die Anzahl der einzelnen Moden. N = 40 ist die höchste verfügbare Modellreferenz, keine Messung.');
 help('traceHead',()=> $('stationCount').value==='moving'?
  (!$('movingLegend').hidden?'Je Grad: E1, E2 am Boden, E3, E4 in der Luft, Radar. Differenz in dB zur Ordnung 40. Die Farbe sättigt bei ±8 dB.':
   'Das Radar sendet und empfängt. E1/E2 fahren, E3/E4 fliegen. Nur die PC-21 streut. Der A/B-Vergleich bleibt monostatisch.'):
  $('stationCount').value==='5'?'E1 bis E5 sind getrennte Empfangsorte für denselben Sender. Der A/B-Vergleich darunter bleibt monostatisch.':'Gesamt ist die Summe der H- und V-Leistungen in linearen Einheiten. Die Farben unterscheiden die Empfangskanäle, nicht A und B. Der A/B-Vergleich steht im Abschnitt Zeitfenster.',false);
 help($('passN').parentElement,'SWE-Grad der aktuellen 200-MHz-Karte und der oberen Flugkurven. Der Vergleich im Zeitfenster hat eine eigene Wahl für A und B.',false);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.explain'))close()},true);
 document.addEventListener('scroll',close,true);window.addEventListener('resize',close);
 document.addEventListener('change',close);
 lucide.createIcons()
}
