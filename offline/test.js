const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
vm.runInThisContext(fs.readFileSync(__dirname+'/model.js','utf8'));
let cases=0;
for(let m=0;m<stores.length;m++){
 for(let j=0;j<products.length;j++){
  const rows=series(m,j), predict=train(rows,N), test=review(rows);
  assert.ok(Number.isFinite(test.mae)&&test.n>0);
  assert.ok(rows.every(r=>r.sold+r.waste<=r.available&&r.waste>=0));
  for(const delay of [0,2,6])for(const price of [-25,0,25]){
   const stock=32, order=suggest(j,predict,stock,delay,price);
   assert.ok(order>=0&&order<=products[j][4]*20);
   const result=simulate(j,predict,stock,order,delay,price);
   assert.equal(stock+order,result.waste+result.sold+result.rest);
   for(const r of result.days){
    assert.equal(r.demand,r.sold+r.missing);
    assert.ok(r.rest>=0&&r.missing>=0);
    if(closed(N+r.d))assert.equal(r.demand,0);
   }
   cases++;
  }
 }
}
console.log(cases+' Szenarien geprüft.');
