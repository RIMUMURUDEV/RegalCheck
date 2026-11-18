const el=id=>document.getElementById(id);
const money=x=>x.toLocaleString('de-DE',{style:'currency',currency:'EUR'});
const fmt=i=>date(i).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',timeZone:'UTC'});
let page=0,store=0,p=0,rows,predict,quality,stock,change,order,delay,output;
const card=(label,x,sub,style='')=>'<section class="card '+style+'"><small>'+label+'</small><div class="value">'+x+'</div><small>'+sub+'</small></section>';
function table(head,body){
 return '<div class="scroll"><table><thead><tr>'+head.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
const choose=(v,key)=>'<button class="link" onclick="selectRow('+key+')">'+v+' ↗</button>';
function selectRow(index){
 if(page===2)el('shop').value=index;else el('item').value=index;
 load();go(0)
}
function load(){
 store=+el('shop').value;p=+el('item').value;
 rows=series(store,p);predict=train(rows,N);quality=review(rows);
 reset();
}
function reset(){
 stock=Math.round(products[p][4]*.6);change=0;delay=0;
 order=suggest(p,predict,stock,delay,change);
}
function go(n){page=n;render();window.scrollTo(0,0)}
function plot(){
 const data=rows.slice(-28).map(r=>r.sold).concat(Array.from({length:7},(_,i)=>predict(N+i)));
 const top=Math.ceil(Math.max(...data)/40)*40;
 const x=i=>36+i*18.6,y=v=>190-v*156/top;
 const points=(s,e)=>data.slice(s,e).map((v,i)=>x(i+s)+','+y(v)).join(' ');
 let g='<svg viewBox="0 0 690 225" class="chart" role="img" aria-label="Absatz und Prognose in Stück"><rect x="548" width="133" y="12" height="178" rx="6" fill="#fff6e8"/>';
 for(let i=0;i<5;i++){
  const v=i*top/4;
  g+='<path d="M36 '+y(v)+' H680" stroke="#dee8e3"/><text x="29" text-anchor="end" y="'+(y(v)+4)+'">'+v+'</text>'
 }
 g+='<polygon points="36,190 '+points(0,28)+' '+x(27)+',190" fill="#d9f3e7" opacity=".8"/><polyline points="'+points(0,28)+'" fill="none" stroke="#007861" stroke-width="2.6"/><polyline points="'+points(27,35)+'" fill="none" stroke="#ce711e" stroke-width="2.6" stroke-dasharray="6 4"/>';
 data.forEach((v,i)=>{
  if(i%7===0||i===34)g+='<text x="'+x(i)+'" y="213" text-anchor="middle">'+fmt(N-28+i)+'</text>';
  g+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.7" fill="'+(i<28?'#007861':'#ce711e')+'" stroke="white"><title>'+fmt(N-28+i)+' · '+v+' Stück</title></circle>';
 });
 return '<div class="scroll">'+g+'</svg></div>'
}
function overview(){
 const last=rows.slice(-28),prev=rows.slice(-56,-28),sales=a=>sum(a,r=>r.sold),rev=sum(last,r=>r.revenue);
 const count=last.filter(r=>r.out).length, sold=sales(last),waste=sum(last,r=>r.waste);
 const need=sum(Array.from({length:7},(_,i)=>predict(N+i)));
 const head=['Datum','Status','Bestand morgens','Verkauft','Abschriften','Umsatz EUR'];
 output=[head,...rows.map(r=>[date(r.i).toISOString().slice(0,10),closed(r.i)?'Geschlossen':r.promo?'Aktion':'Regulär',r.available,r.sold,r.waste,r.revenue.toFixed(2)])];
 const ranking=products.map((a,j)=>{
  const t=series(store,j).slice(-28);
  return [choose(a[0],j),sales(t),money(sum(t,r=>r.revenue)),sum(t,r=>r.waste),t.filter(r=>r.out).length]
 }).sort((a,b)=>b[4]-a[4]);
 el('view').innerHTML='<div class="grid">'+card('Absatz · Stück',sold,(100*(sold/sales(prev)-1)).toFixed(1).replace('.',',')+' % zur Vorperiode','accent')+card('Umsatz',money(rev),'inkl. Aktionspreise')+card('Ausverkauf',count+' Tage','Öffnungstage ohne Restbestand')+card('Abschriften',money(waste*products[p][3]),waste+' Stück zum Einkaufspreis')+'</div>'+
 '<div class="pair"><section class="card"><div class="row"><h2>Absatzverlauf</h2><span class="pill">Stück pro Tag</span></div><div class="legend"><span><span class="dot"></span>Letzte 28 Tage</span><span><span class="dot orange"></span>Prognose</span></div>'+plot()+'<small>Nullwerte an Schließtagen · Maus über einen Punkt für Details.</small></section>'+
 '<section class="card dark"><small>PROGNOSE &nbsp; / &nbsp; 18.–24. DEZEMBER</small><div class="value">'+need+' Stück</div><h2>'+products[p][0]+' · '+products[p][1]+'</h2><p>Im Rücktest lag die Prognose an '+quality.n+' vergleichbaren Tagen im Mittel um '+quality.mae.toFixed(1).replace('.',',')+' Stück daneben.</p><button onclick="go(1)">Bestellung simulieren →</button></section></div>'+
 '<section class="card"><h2>Sortiment · '+stores[store]+'</h2><p class="hint">Alle Artikel nach Ausverkaufstagen · 20.11.–17.12.2026</p>'+table(['Artikel','Absatz','Umsatz','Abschriften (Stk.)','Ausverkaufstage'],ranking)+'</section>'
}
function slider(id,label,max,value,min=0){
 return '<label class="control"><div class="row">'+label+'<b id="'+id+'Val">'+value+'</b></div><input type="range" min="'+min+'" max="'+max+'" id="'+id+'" value="'+value+'" oninput="update()"></label>'
}
function planner(){
 const a=products[p];
 el('view').innerHTML='<div class="split"><div class="card"><div class="row"><h2>Szenario</h2><button onclick="reset();planner()">Zurücksetzen</button></div><p class="hint pad">Listenpreis '+money(a[2])+' · Einkauf '+money(a[3])+'<br>Haltbarkeit ab Lieferung: '+a[5]+' Tage</p>'+
 slider('inventory','Anfangsbestand',a[4]*6,stock)+slider('price','Preisänderung',25,change,-25)+slider('wait','Lieferverzug',6,delay)+slider('amount','Liefermenge',a[4]*20,order)+'<button class="primary" id="apply" onclick="applyOrder()"></button><p class="hint pad">Eine Lieferung in sieben Tagen. Bei kurzer Haltbarkeit kann eine weitere Lieferung nötig sein.</p></div><div class="card" id="result"></div></div><div class="card list" id="days"></div>'
 update()
}
function applyOrder(){el('amount').value=suggest(p,predict,stock,delay,change);update()}
function update(){
 [stock,change,delay,order]=['inventory','price','wait','amount'].map(k=>+el(k).value);
 const prices=products[p];
 el('inventoryVal').textContent=stock+' Stk.';
 el('priceVal').textContent=change+' % · '+money(Math.round(prices[2]*(100+change))/100);
 el('waitVal').textContent=fmt(N+delay);
 el('amountVal').textContent=order+' Stk.';
 const base=suggest(p,predict,stock,0,0),b=simulate(p,predict,stock,base,0,0),s=simulate(p,predict,stock,order,delay,change);
 el('apply').textContent='Vorschlag übernehmen · '+suggest(p,predict,stock,delay,change)+' Stk.';
 const diff=s.margin-b.margin;
 el('result').innerHTML='<h2>Ergebnis nach sieben Tagen</h2><div class="value">'+money(s.margin)+'</div><span class="pill '+(diff<-.001?'warn':'')+'">'+money(diff)+' zur Basis</span><p class="hint pad">Rohertrag nach Abschriften · angenommene Preiselastizität −1,4</p>'+table(['Kennzahl','Basis','Szenario'],[['Liefermenge',base,order],['Umsatz',money(b.revenue),money(s.revenue)],['Verkauft',b.sold,s.sold],['Fehlmenge',b.missing,s.missing],['Abschriften',b.waste,s.waste],['Restbestand',b.rest,s.rest],['Rohertrag nach Abschriften',money(b.margin),money(s.margin)]])+'<p class="hint pad">Basis: Lieferung am 18.12. zum Listenpreis. Die Berechnung ist eine Simulation, keine garantierte Ersparnis.</p>';
 const head=['Datum','Nachfrage','Verkauft','Fehlmenge','Abschriften','Restbestand'];
 const list=s.days.map(r=>[fmt(N+r.d)+(closed(N+r.d)?' geschlossen':''),r.demand,r.sold,r.missing,r.waste,r.rest]);
 el('days').innerHTML='<h2>Tagesbilanz · Stück</h2>'+table(head,list);
 output=[['Artikel','Filiale','Startbestand','Preisänderung %','Verzug Tage','Liefermenge','Rohertrag EUR',...head],...list.map(r=>[products[p][0],stores[store],stock,change,delay,order,s.margin.toFixed(2),...r])]
}
function compare(){
 const list=stores.map((name,i)=>{
  const r=series(i,p).slice(-28);
  return [name,sum(r,x=>x.sold),sum(r,x=>x.revenue),sum(r,x=>x.waste),r.filter(x=>x.out).length,i]
 }).sort((a,b)=>b[4]-a[4]||b[1]-a[1]);
 const head=['Filiale','Absatz','Umsatz','Abschriften (Stk.)','Ausverkaufstage'];
 output=[head,...list.map(r=>[r[0],r[1],r[2].toFixed(2),r[3],r[4]])];
 el('view').innerHTML=mapView(list)+'<section class="card"><h2>Wo lohnt sich ein Blick auf die Bestände?</h2><p class="hint pad">20 Filialen · '+products[p][0]+' · Häufiger Ausverkauf ist ein Prüfhinweis. Der genaue Zeitpunkt ist aus den Tagesdaten unbekannt.</p>'+table(head,list.map(r=>[choose(r[0],r[5]),r[1],money(r[2]),r[3],'<span class="pill '+(r[4]>=5?'warn':'')+'">'+r[4]+'</span>']))+'</section>'
}
function render(){
 document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('on',i===page));
 el('shop').hidden=page===2;
 el('title').textContent=['Filialübersicht','Bestellplanung','Filialvergleich'][page];
 el('subtitle').textContent=(page!==2?stores[store]+' · ':'')+products[p][0]+' · '+(page===1?'18.–24.12.2026':'20.11.–17.12.2026');
 [overview,planner,compare][page]();
}
function download(){
 const data=output.map(r=>r.join(';')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+data],{type:'text/csv;charset=utf-8'}));
 a.download='RegalCheck_'+['Historie','Szenario','Vergleich'][page]+'_'+products[p][0]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
for(const [id,names] of [['shop',stores],['item',products.map(a=>a[0]+' · '+a[1])]]){
 el(id).innerHTML=names.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('');
 el(id).onchange=()=>{load();render()}
}
load();render();
function mapView(list){
 // Schematische Lage, benachbarte Standorte zur Lesbarkeit versetzt.
 const coords=[[85,142],[295,201],[298,338],[310,456],[450,303],[140,410],[247,102],[395,100],[185,212],[642,368],[480,400],[270,155],[258,42],[455,46],[89,260],[86,189],[409,200],[195,467],[295,288],[455,350]];
 return '<section class="pair list"><div class="card"><h2>Filialnetz · Bayern</h2><small>Schematisch · Filiale auswählen für Details</small><svg viewBox="0 0 720 510" style="background:#f5f8f5;margin-top:12px;border-radius:12px"><path d="M56 126L230 25L473 26L694 365L489 462L188 498L52 280Z" fill="#e7efe6"/>'+list.map(r=>{
 const [x,y]=coords[r[5]];
 return '<g tabindex="0" role="button" aria-label="'+r[0]+'" style="cursor:pointer" onclick="selectRow('+r[5]+')" onkeydown="if(event.key===\'Enter\')this.onclick()"><circle cx="'+x+'" cy="'+y+'" r="14" fill="'+(r[4]>=5?'#aa561a':'#007861')+'"/><text x="'+x+'" y="'+(y+5)+'" text-anchor="middle" style="fill:white;font-size:15px">'+r[4]+'</text><text x="'+x+'" y="'+(y+29)+'" text-anchor="middle" style="font-size:14px;fill:#173a35">'+r[0]+'</text></g>'
 }).join('')+'</svg></div><div class="card"><h2>Ausverkaufstage</h2><p class="hint pad">Orange ab fünf Tagen ohne Restbestand. Die Schwelle dient der Orientierung.</p>'+list.slice(0,5).map(r=>'<div class="row pad">'+r[0]+'<b>'+r[4]+'</b></div><div class="bar"><div style="width:'+100*r[4]/Math.max(1,list[0][4])+'%"></div></div>').join('')+'<small>Fünf häufigste Fälle · bei Gleichstand nach Absatz sortiert</small></div></section>'
}
