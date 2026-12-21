import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PROGRAM, checkState, loadGame, shuffle } from './site/proof.mjs';

const read = async file => JSON.parse(await readFile(new URL('./site/'+file+'.json',import.meta.url),'utf8'));
const deck = await read('deck'), draw = await read('draw');
const account = { owner:PROGRAM, executable:false, data:[Buffer.from(draw.accountHex,'hex').toString('base64'),'base64'] };

test('published Devnet state produces the same six unique markets without changing the source', async ()=>{
  const original = structuredClone(deck);
  const bytes = await checkState(deck,draw,account);
  assert.deepEqual(shuffle(deck,bytes).map(c=>c.id),['chiefs-lix','gpt-5','starship-3','btc-etf','anora','gta-vi']);
  assert.deepEqual(deck,original);
});

test('modified outcomes and reordering both violate the deck commitment', async ()=>{
  const edited = structuredClone(deck);
  edited[0].outcome='NO';
  await assert.rejects(checkState(edited,draw,account));
  await assert.rejects(checkState([...deck].reverse(),draw,account));
});

test('rejects unfinished draws, other networks, missing accounts and mismatched state',async ()=>{
  await assert.rejects(checkState(deck,{...draw,network:'mainnet'},account));
  await assert.rejects(checkState(deck,{...draw,accountHex:'01'+draw.accountHex.slice(2)},account));
  for (const bad of [null,{...account,owner:draw.state},{...account,executable:true},{...account,data:['AQ==','base64']}])
    await assert.rejects(checkState(deck,draw,bad));
});

test('rejection sampling skips out-of-range values and fails closed on exhaustion',()=>{
  const zeros=new Uint8Array(32);
  const skip=zeros.slice();
  skip[0]=skip[1]=255;
  assert.deepEqual(shuffle(deck,zeros),shuffle(deck,skip));
  assert.throws(()=>shuffle(deck,new Uint8Array(32).fill(255)));
});

function intercept(t,rpc,receipt=draw){
  t.mock.method(globalThis,'fetch',async target=>{
    if (target instanceof URL) return Response.json(target.pathname.endsWith('/deck.json') ? deck : receipt);
    return rpc();
  });
}

test('live mode reads the finalized draw and builds Devnet Explorer links',async t=>{
  intercept(t,()=>Response.json({result:{value:account}}));
  const game=await loadGame();
  assert.match(game.proof.sourceLabel,/checked live/);
  assert.equal(game.proof.requestUrl,'https://explorer.solana.com/tx/'+draw.request+'?cluster=devnet');
  assert.equal(game.proof.callbackUrl,'https://explorer.solana.com/tx/'+draw.callback+'?cluster=devnet');
});

test('rate limiting is visibly distinguished from a live verification',async t=>{
  intercept(t,()=>new Response('',{status:429}));
  assert.match((await loadGame()).proof.sourceLabel,/saved receipt/);
});

test('an explicit mismatch is never hidden by a cached draw',async t=>{
  intercept(t,()=>Response.json({result:{value:null}}));
  await assert.rejects(loadGame(),/Finalized account/);
});

test('a replaced public receipt cannot silently select another draw',async t=>{
  intercept(t,()=>Response.json({result:{value:account}}),{...draw,callback:draw.request});
  await assert.rejects(loadGame(),/Changed receipt/);
});
