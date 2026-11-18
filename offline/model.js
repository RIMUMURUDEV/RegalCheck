"use strict";
const stores=['Würzburg','Nürnberg','Ingolstadt','München','Regensburg','Augsburg','Bamberg','Bayreuth','Fürth','Passau','Landshut','Erlangen','Coburg','Hof','Ansbach','Würzburg Süd','Nürnberg Ost','München West','Ingolstadt Nord','Regensburg Süd'];
// Artikel, Einheit, Verkaufspreis, Einkaufspreis, täglicher Grundbedarf, Haltbarkeit bei Anlieferung
const products=[
 ['Vollmilch','1 l',1.29,.85,82,6],['Naturjoghurt','500 g',1.59,.94,54,10],['Erdbeeren','500 g',3.49,2.1,34,2],['Dinkelbrot','750 g',3.79,1.88,44,2],['Eier','10 Stück',3.29,1.98,39,16],
 ['Bananen','1 kg',1.99,1.1,70,4],['Mozzarella','125 g',1.19,.7,35,9],['Kopfsalat','1 Stück',1.49,.76,31,2],['Butter','250 g',2.49,1.75,28,21],['Gurken','1 Stück',1.19,.65,48,5],
 ['Haferdrink','1 l',1.79,1,29,60],['Äpfel','1 kg',2.49,1.3,48,14],['Tomaten','500 g',2.29,1.25,38,5],['Speisequark','250 g',1.19,.78,25,9],['Orangensaft','1 l',2.99,1.85,27,30],
 ['Hähnchenbrust','400 g',5.49,3.8,28,3],['Lachsfilet','250 g',6.99,4.7,17,3],['Käse','200 g',2.79,1.6,36,14],['Brötchen','1 Stück',.49,.19,150,1],['Trauben','500 g',2.89,1.9,22,4]
];
const N=730, DAY=86400000, date=i=>new Date(Date.UTC(2026,11,18)+(i-N)*DAY);
const holidays=['01-01','01-06','05-01','10-03','11-01','12-25','12-26','2025-04-18','2025-04-21','2025-05-29','2025-06-09','2025-06-19','2026-04-03','2026-04-06','2026-05-14','2026-05-25','2026-06-04'];
function closed(i){
 const d=date(i),key=d.toISOString().slice(0,10);
 return d.getUTCDay()===0||holidays.includes(key)||holidays.includes(key.slice(5));
}
const sum=(a,f=x=>x)=>a.reduce((s,x,j)=>s+f(x,j),0);
function series(store,p){
 let seed=127+store*91+p*173;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const [, ,price,cost,base,life]=products[p];
 const rows=[];
 for(let i=0;i<N;i++){
  const season=Math.sin((i-60)*2*Math.PI/365.25);
  const mean=base*(1+0.22*Math.sin(store*4+p))*(1+season*(p===2?.55:.12))*
   [0,1.02,.92,.89,.98,1.18,1.37][date(i).getUTCDay()]*(1+.08*i/N);
  const promo=rand()<.085, demand=closed(i)?0:Math.round(mean*(promo?1.32:1)*(.78+.44*rand()));
  const available=demand?Math.ceil(mean*(rand()<.14?.68:1.26)):0;
  const sold=Math.min(available,demand), waste=Math.round((available-sold)*rand()/life);
  rows.push({i,sold,available,waste,promo,revenue:sold*(promo?Math.round(price*85)/100:price),out:sold>0&&sold===available});
 }
 return rows;
}
// Ridge-Regression mit sieben Kalendermerkmalen und Trend. Keine zukünftigen Beobachtungen.
function features(i){
 const dow=date(i).getUTCDay(),angle=2*Math.PI*i/365.25;
 return [1,...[2,3,4,5,6].map(d=>+(dow===d)),Math.sin(angle),Math.cos(angle),i/N];
}
function train(rows,end){
 const size=9, a=Array.from({length:size},(_,i)=>Array.from({length:size+1},(_,j)=>+(i===j&&i!==0)*.25));
 for(const r of rows){
  if(r.i>=end||r.out||r.promo||!r.available)continue;
  const x=features(r.i);
  for(let i=0;i<size;i++){
   for(let j=0;j<size;j++)a[i][j]+=x[i]*x[j];
   a[i][size]+=x[i]*r.sold;
  }
 }
 for(let i=0;i<size;i++){
  const pivot=a[i][i];
  if(!pivot)throw Error('Zu wenige Beobachtungen');
  for(let j=i;j<=size;j++)a[i][j]/=pivot;
  for(let k=0;k<size;k++)if(k!==i){
   const f=a[k][i];
   for(let j=i;j<=size;j++)a[k][j]-=f*a[i][j];
  }
 }
 return i=>closed(i)?0:Math.max(0,Math.round(sum(features(i),(x,j)=>x*a[j][size])));
}
function review(rows){
 const forecast=train(rows,N-56);
 const test=rows.slice(-56).filter(r=>r.available&&!r.out&&!r.promo);
 return {n:test.length,mae:sum(test,r=>Math.abs(forecast(r.i)-r.sold))/test.length};
}
// Eine Lieferung. Alte Ware verlässt das Regal zuerst.
function simulate(p,predict,stock,order,delay,change){
 const [, ,price,cost,,life]=products[p], unit=Math.round(price*(100+change))/100;
 let fresh=0,old=stock,days=[];
 for(let d=0;d<7;d++){
  if(d===delay)fresh+=order;
  const demand=Math.round(predict(N+d)*(unit/price)**-1.4);
  const sold=Math.min(demand,old+fresh), used=Math.min(sold,old);
  old-=used;fresh-=sold-used;
  let waste=0;
  if(d+1>=Math.ceil(life/2)){waste+=old;old=0}
  if(d-delay+1>=life){waste+=fresh;fresh=0}
  days.push({d,demand,sold,waste,rest:old+fresh,missing:demand-sold});
 }
 const sold=sum(days,x=>x.sold),waste=sum(days,x=>x.waste);
 return {days,sold,waste,revenue:sold*unit,missing:sum(days,x=>x.missing),margin:sold*(unit-cost)-waste*cost,rest:old+fresh};
}
function suggest(p,predict,stock,delay,change){
 const run=simulate(p,predict,stock,0,delay,change);
 return sum(run.days.slice(delay,delay+products[p][5]),x=>x.missing);
}
