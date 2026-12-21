// Run against an isolated, ephemeral build of the static site.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { PROGRAM } from './site/proof.mjs';

const data = async file=>readFile(new URL('./site/'+file,import.meta.url));
const receipt=JSON.parse(await data('pool-draw.json'));
const cards=JSON.parse(await data('pool.json'));
const types={'.html':'text/html','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const file=path==='/'?'index.html':path.slice(1);
  if(!/^(assets\/)?[a-z0-9.-]+$/.test(file)||!types[extname(file)]) return res.writeHead(404).end();
  try {const bytes=await data(file);res.writeHead(200,{'Content-Type':types[extname(file)]}).end(bytes);}
  catch {res.writeHead(404).end();}
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const root='http://127.0.0.1:'+server.address().port+'/';
const chrome=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
const context=async width=>{
  const ctx=await chrome.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  return ctx;
};
const text=(page,selector)=>page.locator(selector).innerText();
const wait=(page,selector)=>page.locator(selector).waitFor({state:'visible',timeout:8500});
const pick=async (page,side)=>page.locator('[data-side="'+side+'"]').click({timeout:3000});
const click=async (page,id)=>page.locator('#'+id).click({timeout:3000});
const noOverflow=async page=>assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
const mock=async(ctx,mode)=>{
  await ctx.route('https://api.devnet.solana.com/**',r=>r.fulfill(mode==='outage'?{status:429}:{json:{jsonrpc:'2.0',id:1,result:{value:mode==='missing'?null:{
    executable:false,owner:PROGRAM,data:[Buffer.from(receipt.accountHex,'hex').toString('base64'),'base64']
  }}}}));
};

try {
  const ctx=await context(1280);
  await mock(ctx,'snapshot');
  const p=await ctx.newPage();
  await p.goto(root);
  await wait(p,'#choices');
  assert.match(await text(p,'#status'),/checked live/);
  const firstUrl=p.url();
  const firstQuestion=await text(p,'#question');
  const seen=new Set();
  for(let game=0;game<11;game++) {
    await wait(p,'#choices');
    if(game===10) assert.match(await text(p,'#pick-note'),/Practice/);
    const hand=new Set();
    for(let i=0;i<6;i++) {
      const question=await text(p,'#question');
      assert(!hand.has(question));
      hand.add(question);
      if (game<10) {
        assert(!seen.has(question));
        seen.add(question);
      }
      const card=cards.find(c=>c.question===question);
      assert(card);
      await pick(p,i===0?(card.outcome==='YES'?'NO':'YES'):card.outcome);
      if(game===0 && i===0) {
        await p.reload();
        await wait(p,'#result');
        assert.equal(await text(p,'#question'),firstQuestion);
        assert.equal(await text(p,'#points'),'0');
        assert(await p.locator('#choices').isHidden());
      }
      assert.equal(await p.locator('#source').getAttribute('href'),card.source);
      await click(p,'advance');
    }
    await wait(p,'#finish');
    assert.equal(await text(p,'#total'),'500 / 600');
    assert.equal(await p.locator('#score-label').textContent(),game===10?'Practice score':'First attempt');
    if(game===0) {
      await ctx.grantPermissions(['clipboard-write','clipboard-read'],{origin:root});
      await click(p,'copy');
      await p.waitForFunction(()=>document.getElementById('notice').textContent.includes('copied'));
      assert((await p.evaluate(()=>navigator.clipboard.readText())).endsWith(firstUrl));
    }
    if(game<10) await click(p,'restart');
  }
  assert.equal(seen.size,60);
  await p.goto(firstUrl);
  await wait(p,'#finish');
  assert.equal(await text(p,'#total'),'500 / 600');
  assert(await p.locator('#choices').isHidden());
  console.log('60 unique questions in ten games. First mistake, final score, challenge URL and practice boundary passed.');

  const friend=await context(390);
  await mock(friend,'outage');
  const mobile=await friend.newPage();
  await mobile.goto(firstUrl);
  await wait(mobile,'#choices');
  assert.match(await text(mobile,'#status'),/saved receipt/);
  assert.equal(await text(mobile,'#question'),firstQuestion);
  assert.equal(await text(mobile,'#points'),'0');
  await noOverflow(mobile);
  await click(mobile,'inspect');
  assert.match(await mobile.locator('#proof-links a').first().getAttribute('href'),new RegExp(receipt.request));
  await mobile.keyboard.press('Escape');
  await pick(mobile,'YES');
  await noOverflow(mobile);
  await click(mobile,'advance');
  const second=await text(mobile,'#question');
  await mobile.goto(root);
  await wait(mobile,'#choices');
  assert.equal(await text(mobile,'#question'),second);
  await mobile.goto(root+'?challenge=classic');
  await wait(mobile,'#choices');
  assert.match(await text(mobile,'#question'),/Kansas City/);
  await noOverflow(mobile);
  console.log('Shared link, mobile, resume from home, proof panel, RPC outage and original demo passed.');

  const bad=await context(390);
  await mock(bad,'missing');
  const locked=await bad.newPage();
  await locked.goto(root);
  await wait(locked,'#failed');
  assert(await locked.locator('#market').isHidden());
  assert.deepEqual(errors,[]);
  console.log('Missing finalized account locks the game. No page errors.');
} finally {
  await chrome.close();
  server.close();
}
