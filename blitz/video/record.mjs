// Run from this directory. Uses an isolated browser, never the owner's browser profile.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat, rename } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { resolve, extname, basename } from 'node:path';
import { chromium } from 'playwright-core';

const video = fileURLToPath(new URL('.', import.meta.url));
const site = resolve(video, '../site');
const work = resolve(video, '.work');
const layoutOnly = process.argv.includes('--layout');
const preview = process.argv.includes('--preview');
const fps = 30;
const duration = 45;
await mkdir(work, {recursive:true});

const types = {'.mp4':'video/mp4','.mjs':'text/javascript','.js':'text/javascript','.html':'text/html',
  '.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml',
  '.css':'text/css','.woff2':'font/woff2'};
const server = createServer(async(req,res)=>{
  try {
    let path = new URL(req.url,'http://127.0.0.1').pathname;
    if(path === '/stage'){
      res.writeHead(200,{'Content-Type':'text/html'});
      res.end('<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Inter;src:url(/assets/inter-variable.woff2);font-weight:100 900}body{margin:0;background:#09090b}</style><canvas width="1920" height="1080"></canvas>');
      return;
    }
    const asset = path.startsWith('/frames/');
    const root = asset ? work : site;
    const file = resolve(root,asset ? basename(path) : path === '/' ? 'index.html' : path.slice(1));
    if(!file.startsWith(root+'/') && !file.startsWith(root+'\\')) throw new Error('Bad path');
    const data = await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream',
                      'Cache-Control':'no-store','Content-Length':data.length});
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const root = 'http://127.0.0.1:'+server.address().port;
const browser = await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1360,height:855},deviceScaleFactor:1.75,
    locale:'en-US',timezoneId:'UTC',reducedMotion:'reduce'});
const pages = {};
try{
  const page = await context.newPage();
  const ready = async()=>page.evaluate(async()=>{
    await Promise.all([document.fonts.ready, ...[...document.images].map(img=>img.decode())]);
  });
  const scene=async(key,focus,targets={})=>{
    const areas={};
    for (const [k,v] of Object.entries({focus,...targets})){
      areas[k]=await page.locator(v).boundingBox();
      if(!areas[k]) throw new Error('Missing capture area '+k);
    }
    await page.mouse.move(2,2);
    await ready();
    await page.screenshot({path:resolve(work,key+'.png'),animations:'disabled'});
    pages[key]={areas,src:'/frames/'+key+'.png'};
  };
  if(!layoutOnly){
    await stat(resolve(site,'draw.json'));
    await page.goto(root+'/');
    await page.locator('#choices').waitFor({state:'visible',timeout:12000});
    const deck=JSON.parse(await readFile(resolve(site,'deck.json'),'utf8'));
    if(deck.length!==6) throw new Error('Expected six historical markets');
    const pick=async(miss)=>{
      const q=await page.locator('#question').innerText();
      const card=deck.find(c=>c.question===q);
      if(!card) throw new Error('Unknown market');
      const side=miss?(card.outcome==='YES'?'NO':'YES'):card.outcome;
      return '[data-side="'+side+'"]';
    };
    const first=await pick(false);
    await scene('market','.game',{pick:first,inspect:'#inspect'});
    await page.locator(first).click();
    await scene('result','.game',{source:'#source',next:'#advance'});
    await page.locator('#advance').click();
    await scene('next','.game',{inspect:'#inspect'});
    await page.locator('#inspect').click();
    await page.locator('dialog[open]').waitFor();
    await scene('proof','dialog[open]',{request:'#proof-links a:nth-child(1)',callback:'#proof-links a:nth-child(2)'});
    const proof=await page.locator('#proof-links a').evaluateAll(as=>as.map(a=>a.href));
    for(const url of proof) {
      const u=new URL(url);
      if(u.protocol!=='https:' || u.searchParams.get('cluster')!=='devnet') throw new Error('Unexpected explorer URL '+url);
    }
    pages.links=proof;
    await page.keyboard.press('Escape');
    for(let i=1;i<6;i++) {
      await page.locator(await pick(i===1||i===4)).click();
      await page.locator('#advance').click();
    }
    await scene('finish','.game',{copy:'button#copy',recap:'#recap'});
    pages.score=await page.locator('#points').innerText();
    if(pages.score!=='400') throw new Error('Unexpected point count');
    await page.locator('button#copy').click();
    await page.getByText('Score and game link copied.',{exact:true}).waitFor({timeout:4000});
    await scene('copied','.game',{copy:'button#copy',recap:'#recap'});
    await writeFile(resolve(work,'metadata.json'),JSON.stringify(pages,null,2));
    console.log('Captured game states, score and Devnet proof links.');
  }
  await page.goto(root+'/pitch.html');
  await ready();
  if (layoutOnly) {
    await page.screenshot({path:resolve(work,'pitch-layout.png')});
    await page.setViewportSize({width:390,height:844});
    if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)) throw new Error('Mobile page overflow');
    await page.screenshot({path:resolve(work,'pitch-mobile.png'),fullPage:true});
  }
  const stage=await browser.newPage({viewport:{width:1920,height:1080}});
  await stage.goto(root+'/stage');
  await stage.addScriptTag({path:resolve(video,'timeline.js')});
  await stage.evaluate(async meta=>window.preload(meta),pages);
  const draw=async t=>{
    const encoded=await stage.evaluate(time=>window.paint(time),t);
    return Buffer.from(encoded,'base64');
  };
  if(preview||layoutOnly){
    for(const t of layoutOnly?[0,2.7]:[1.2,6,9,11.8,14,17,19,21.5,24,28,30.5,33.5,37,39,43]){
      await writeFile(resolve(work,'shot-'+t+'.jpg'),await draw(t));
    }
  } else {
    await writeFile(resolve(work,'pitch-cover.jpg'),await draw(2.7));
    const target=resolve(work,'pitch.mp4');
    const encoder=spawn(process.env.FFMPEG || 'ffmpeg',[
      '-nostdin','-loglevel','warning','-hide_banner','-y','-f','image2pipe','-c:v','mjpeg','-framerate',String(fps),
      '-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-c:v','libx264','-preset','veryfast','-crf','16','-maxrate','1950k','-bufsize','3600k',
      '-threads','4','-g','60','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
      '-movflags','+faststart',target],{stdio:['pipe','ignore','pipe']});
    encoder.stderr.on('data',data=>{if(!data.toString().includes('deprecated pixel format')) process.stderr.write(data);});
    const exit=once(encoder,'close');
    for(let frame=0;frame<duration*fps;frame++){
      const bytes=await draw(frame/fps);
      if(!encoder.stdin.write(bytes)) await once(encoder.stdin,'drain');
      if(frame%(fps*5)===0)console.log('Rendered '+frame/fps+' seconds');
    }
    encoder.stdin.end();
    if((await exit)[0]!==0) throw new Error('Encoding failed');
    const size=(await stat(target)).size;
    if(size>=12000000) throw new Error('Video too large');
    await rename(target,resolve(site,'pitch.mp4'));
    await rename(resolve(work,'pitch-cover.jpg'),resolve(site,'pitch-cover.jpg'));
    console.log('Rendered '+duration+' seconds, '+size+' bytes.');
  }
}finally{
  await browser.close();
  server.close();
}
