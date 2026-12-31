const assert=require("node:assert/strict"),fs=require("fs"),{makePDF,reportData,radar,domino,take}=require("../markets-v8.js");
const d={date:"2026-12-26",updated_at:"2026-12-26T11:00:00Z",indices:[{symbol:"^NSEI",label:"NIFTY 50",price:25000,change_pct:-1,quote_date:"2026-12-24"}],indices_global:[{symbol:"BZ=F",label:"Brent",price:80,change_pct:-2,quote_date:"2026-12-25"}],breadth:{advances:1,declines:2},stock_quotes:{a:{symbol:"A",label:"A",quote_date:"2026-12-24",change_pct:-4,vol_ratio:2}},articles:Array.from({length:5},(_,i)=>({title:"Company "+i+" earnings",source:"Example",published_iso:"2026-12-26T09:00:00Z",link:"https://example.com/"+i,analysis:{reported:"Company "+i+" reported Rs 200 crore revenue.",interpretation:"Cash generation and margins matter for valuation."}})),intelligence:{scenarios:{upside:"Check breadth",downside:"Check volatility"}}};
const pdf=makePDF(d);assert.match(pdf,/^%PDF-1.4/);assert.match(pdf,/\/Count 1/);assert.match(pdf,/Daily Market Brief/);assert.match(pdf,/Company 4 reported/);assert.match(pdf,/\/Subtype \/Link/);assert.equal(reportData(d).stories.length,5);assert.ok(radar(d).some(x=>x.title==="Unusual price and volume"));assert.equal(domino(d).length,1);assert.equal(take(d).length,5);assert.match(makePDF({}),/\/Count 1/);
const pos=Number(pdf.match(/startxref\n(\d+)/)[1]);assert.equal(pdf.slice(pos,pos+4),"xref");
if(process.env.PDF_TEST_OUTPUT)fs.writeFileSync(process.env.PDF_TEST_OUTPUT,pdf);
console.log("Markets v8 report, radar and missing-data tests passed");
const vm=require("node:vm"),events={},nodes={};
const document={getElementById:id=>nodes[id]??=({id,innerHTML:""}),addEventListener:(k,v)=>events[k]=v};
const ctx={window:{document},document,Intl,URL,Date,console,localStorage:{getItem:()=>null}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve("../markets-v8.js"),"utf8"),ctx);events["markets:snapshot"]({detail:{data:d}});
for(const id of ["v8-today","v8-research","v8-ipo","v8-economy","v8-library"])assert.ok(nodes[id]?.innerHTML,id);
assert.match(nodes["v8-today"].innerHTML,/Download one-page PDF/);
assert.match(pdf,/AA ADVISORY/);
console.log("All five client panels render.");

assert.match(nodes["v8-movements"].innerHTML,/Why prices moved/);
assert.match(nodes["v8-move-results"].innerHTML,/NIFTY 50/);
d.stock_quotes.a.movement_analysis={summary:"Relative strength despite broader selling.",status:"Market and trading context",evidence:[]};
events.click({target:{closest:s=>s.includes("data-v8-movegroup")?{dataset:{v8Movegroup:"stocks"}}:null}});
assert.match(nodes["v8-move-results"].innerHTML,/Relative strength despite broader selling/);
events.input({target:{id:"v8-move-query",value:"unmatched"}});
assert.match(nodes["v8-move-results"].innerHTML,/No matching instruments/);
events.input({target:{id:"v8-move-query",value:"A"}});
assert.match(nodes["v8-move-results"].innerHTML,/View evidence/);
console.log("Movement explanations: category, search and summary render.");

d.company_news_health={with_session_evidence:5,with_earlier_evidence:10,with_no_evidence:3,searched_symbols:18,universe:18};
events["markets:snapshot"]({detail:{data:d}});
assert.match(nodes["v8-movements"].innerHTML,/5 same-session · 10 earlier developments · 3 without a matched report/);
assert.match(nodes["v8-movements"].innerHTML,/18 of 18 tracked stocks/);

assert.match(nodes["v8-investing"].innerHTML,/Before you invest/);
assert.match(nodes["v8-investing"].innerHTML,/What to check next/);
assert.match(nodes["v8-investing"].innerHTML,/SEBI-registered/);
events.change({target:{id:"v8-invest-pick",value:d.stock_quotes.a.symbol}});
assert.match(nodes["v8-investing"].innerHTML,/Relative strength despite broader selling/);
