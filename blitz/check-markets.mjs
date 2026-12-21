import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const load = async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const cards = await load('./site/pool.json');
const sources = await load('./markets.json');
assert.equal(new Set(cards.map(c=>c.id)).size,60);
assert.equal(new Set(Object.values(sources).map(v=>v.marketId)).size,60);

async function get(url) {
  for (let attempt=0;;attempt++) {
    try {
      const r=await fetch(url,{signal:AbortSignal.timeout(14000)});
      if (!r.ok) throw Error(r.status+' '+url);
      return await r.json();
    } catch (e) {
      if(attempt>=2) throw e;
      await sleep(600*(attempt+1));
    }
  }
}

async function check(card) {
  const {slug,marketId}=sources[card.id];
  assert(/^\d+$/.test(marketId));
  const m=await get('https://gamma-api.polymarket.com/markets/'+marketId);
  assert.equal(m.slug,slug);
  assert.equal(card.source.split('/').at(-1),slug);
  assert.equal(m.closed,true);
  assert.equal(m.umaResolutionStatus,'resolved');
  assert.deepEqual(JSON.parse(m.outcomes),['Yes','No']);
  assert.deepEqual(JSON.parse(m.outcomePrices),card.outcome==='YES'?['1','0']:['0','1']);
  assert.equal(m.closedTime.slice(0,10),card.resolvedAt);
  assert(m.startDate.slice(0,10)<card.asOf && card.asOf<card.resolvedAt);
  const start=Date.parse(card.asOf)/1000;
  const query=new URLSearchParams({tokenId:JSON.parse(m.clobTokenIds)[0],start,end:start+86400,bucketSeconds:86400});
  const history=await get('https://data-api.polymarket.com/v2/prices-history?'+query);
  assert(history.data.some(b=>b.timestamp===start));
}

const queue=[...cards];
let errors=0;
await Promise.all(Array.from({length:4},async()=>{
  while(queue.length) {
    const card=queue.shift();
    try { await check(card); }
    catch (e) { errors++; console.error(card.id,e.message); }
  }
}));
console.log((cards.length-errors)+'/'+cards.length+' markets checked against Polymarket resolution and price history');
if(errors) process.exitCode=1;
