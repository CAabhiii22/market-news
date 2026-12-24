const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const code=fs.readFileSync('markets-v6.js','utf8');
const prefix=code.slice(0,code.indexOf('  const cache='));
const pulse=code.slice(code.indexOf('  function pulseHistory'),code.indexOf('  function intelligenceBrief'));
const ctx={Intl,URL,Map,Date};vm.createContext(ctx);vm.runInContext(prefix+pulse+'globalThis.marketReality=marketReality;})();',ctx);
const dates=Array.from({length:23},(_,i)=>'2026-12-'+String(i+1).padStart(2,'0'));
const history=(prices)=>dates.map((date,i)=>({date,close:prices[i]}));
const quote=(symbol, label, prices,change_pct)=>({symbol,label,price:prices.at(-1),quote_date:dates.at(-1),change_pct,history:history(prices)});
const gain=Array.from({length:23},(_,i)=>100+i),loss=Array.from({length:23},(_,i)=>200-i);
const fixture={indices:[quote('^NSEI','Nifty',loss,-1)],sectors:[quote('IT','IT',loss,-1.5)],indices_global:[],stock_quotes:{a:quote('A','A',gain,1),b:quote('B','B',loss,-1),c:quote('C','C',loss,-1),d:{quote_date:'2026-12-22',change_pct:2}},articles:[{title:'New order award',link:'https://example.com/award',source:'Example',published_iso:'2026-12-23T09:00:00Z',event_type:'Corporate Action',analysis:{reader_summary:'An order award may support sales.'}}]};
let html=ctx.marketReality(fixture);assert.match(html,/Market reality check/);assert.match(html,/A\/D 0.50/);assert.match(html,/33.3%/);assert.match(html,/3 comparable stocks/);assert.match(html,/New reported developments/);assert.match(html,/An order award may support sales/);assert.match(html,/FII\/DII, delivery volumes, open interest and banking liquidity are not inferred/);
let noHist=JSON.parse(JSON.stringify(fixture));for(const q of Object.values(noHist.stock_quotes))delete q.history;assert.match(ctx.marketReality(noHist),/Prior comparison unavailable/);
if(fs.existsSync('pulse-base.json')){let d=JSON.parse(fs.readFileSync('pulse-base.json','utf8'));d.stock_quotes=Object.fromEntries(fs.readFileSync('pulse-stocks.jsonl','utf8').trim().split('\n').flatMap(JSON.parse));let rendered=ctx.marketReality(d);assert.match(rendered,/127 advances vs 371 declines/);assert.match(rendered,/A\/D 0.34/);assert.match(rendered,/What actually changed/);console.log(rendered.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,4500));}
console.log('Market reality regression checks passed');
