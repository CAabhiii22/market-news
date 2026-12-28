const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../supabase/functions/market-brief/index.ts'),'utf8');
const context={Deno:{env:{get:()=>''},serve:()=>{}},URL,Date,Intl,console};
vm.createContext(context);
vm.runInContext(src+'\nthis.makeDraft=makeDraft;this.email=email;',context);
const day='2026-12-28', stamp=day+'T11:00:00Z', now=new Date(day+'T11:30:00Z');
const q=(label,symbol,change_pct,summary,evidence=[])=>({label,symbol,price:100,change_pct,quote_date:day,movement_analysis:{summary,evidence}});
const fixture={date:day,updated_at:stamp,indices:[q('NIFTY 50','^NSEI',1,'Broad participation improved.'),q('SENSEX','^BSESN',1,'Broad participation improved.')],indices_global:[q('BRENT CRUDE','BZ=F',-2,'Crude eased as the dollar rose.')],sectors:[q('IT','^CNXIT',2,'Exporters may benefit from currency translation.'),q('Metal','^CNXMETAL',-1,'Weak participation in metal shares.')],stock_quotes:{ABC:q('ABC','ABC.NS',4,'A new contract may improve revenue visibility.',[{same_session:true,context:'Publisher-attributed catalyst',title:'ABC wins contract',impact:'New order supports revenue.'}]),XYZ:q('XYZ','XYZ.NS',-2,'No company report; market context only.'),OLD:q('OLD','OLD.NS',1,'Earlier earnings report.',[{same_session:false,context:'Earlier company report',title:'OLD earnings',impact:'Earnings affect valuation.'}])}};
test('same snapshot movement evidence, coverage, labels and email rendering',()=>{
 const d=context.makeDraft(fixture,now);
 assert.equal(d.fresh,true);
 assert.match(d.body,/3 stocks, 2 sectors and 3 benchmarks\/assets analysed/);
 assert.match(d.body,/1 stocks have session reports, 1 have earlier developments, 1 have trading context only/);
 for(const part of ['A new contract may improve revenue visibility.','Exporters may benefit from currency translation.','Crude eased as the dollar rose.','publisher-attributed','market context; no matched report'])assert(d.body.includes(part));
 assert(!d.body.includes('OLD +'));
 assert(d.body.length<=12000);
 assert(context.email(d.subject,d.body,'Reader','https://example.com').htmlContent.includes('Why prices moved'));
});
test('legacy snapshot remains compatible; stale session cannot create draft',()=>{
 const old={...fixture,stock_quotes:{},sectors:[],indices_global:[],indices:fixture.indices.map(({movement_analysis,...x})=>x)};
 assert(!context.makeDraft(old,now).body.includes('Why prices moved'));
 assert.throws(()=>context.makeDraft({...fixture,updated_at:day+'T04:00:00Z'},now),/closing snapshot/);
});
