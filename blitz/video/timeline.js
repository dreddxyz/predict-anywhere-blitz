/* Motion graphics for the silent pitch. Each in-game frame comes from record.mjs. */
const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d',{alpha:false});
const W=1920,H=1080,ink='#f6f4fd',lav='#d8bfff',muted='#c4bbd3',green='#74efbc';
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const mix=(a,b,x)=>a+(b-a)*x;
const media={};
let meta;
const image=async src=>{
  const i=new Image();
  i.src=src;
  await i.decode();
  return i;
};
window.preload=async function(data) {
  meta=data;
  await Promise.all(Object.entries(meta).filter(([,v])=>v?.src).map(async([name,v])=>{
    media[name]=await image(v.src);
  }));
  media.mark=await image('/assets/mark.svg');
  await Promise.all([450,520,585,630,680].map(w=>document.fonts.load(w+' 48px Inter')));
};
function box(x,y,w,h,r,fill,edge) {
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(edge){ctx.strokeStyle=edge;ctx.lineWidth=1.5;ctx.stroke()}
}
function glow(x,y,r,color) {
  const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#130d2300');
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function text(str,x,y,size,weight=550,color=ink,spacing=-.035,align='left'){
  ctx.font=weight+' '+size+'px Inter, Arial, sans-serif';
  ctx.textAlign=align;ctx.fillStyle=color;ctx.textBaseline='alphabetic';ctx.letterSpacing=size*spacing+'px';
  ctx.fillText(str,x,y);
}
function gradient(x,w){
  const g=ctx.createLinearGradient(x,0,x+w,0);
  g.addColorStop(0,'#eaddff');g.addColorStop(.52,'#bd99ff');g.addColorStop(1,'#ffadd5');
  return g;
}
function eyebrow(str,x,y,align='left'){
  text(str,x,y,22,630,lav,.115,align);
}
function radar(x,y,r,t) {
  ctx.save();ctx.translate(x,y);
  glow(0,0,r*1.35,'#9b4bed47');
  for(let n=1;n<=5;n++){
    ctx.beginPath();ctx.arc(0,0,r*n/5,0,Math.PI*2);
    ctx.strokeStyle=n===5?'#b59ed086':'#ad95e155';ctx.lineWidth=n===5?2.4:1.55;ctx.stroke();
  }
  for(let n=0;n<120;n++){
    ctx.save();ctx.rotate(Math.PI*2*n/120);
    const long=n%10===0;
    ctx.fillStyle=long?'#e7d4ffba':'#ccb2ff64';ctx.fillRect(0,-r-18,1.8,long?16:6);
    ctx.restore();
  }
  ctx.rotate(-2.2+t*.66);
  for(let n=0;n<72;n++){
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,-(n+1)*.014,-n*.014+.001);ctx.closePath();
    ctx.fillStyle='rgba(195,142,255,'+.29*(1-n/72)**2+')';ctx.fill();
  }
  ctx.shadowColor='#bc78ff';ctx.shadowBlur=24;ctx.fillStyle='#f9e3ff';ctx.fillRect(0,-1.8,r,3.6);
  ctx.restore();
  for(const [a,d] of [[-.83,.80],[.28,.6],[2.5,.4],[3.75,.6],[1.82,.8]]){
    const pulse=.5+.5*Math.cos(a+2.2-t*.66);
    const px=x+d*r*Math.cos(a),py=y+d*r*Math.sin(a);
    glow(px,py,22+26*pulse,'#c883ffbb');
    ctx.fillStyle=ink;ctx.beginPath();ctx.arc(px,py,4+pulse*3.4,0,Math.PI*2);ctx.fill();
  }
  glow(x,y,70,'#dcafffeb');ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.fillStyle='#fff7ff';ctx.fill();
}
function brand(t){
  ctx.drawImage(media.mark,106,65,57,57);
  text('Predict Anywhere',175,105,34,650,ink,-.05);
  eyebrow('SOLANA BLITZ   /   V11',1810,99,'right');
  ctx.fillStyle='#ffffff1c';ctx.fillRect(110,1007,1700,2);
  ctx.fillStyle='#ccacff';ctx.fillRect(110,1007,1700*clamp(t/45),2.5);
}
function wordSlide(time,delay,paint){
  ctx.save();const k=ease((time-delay)/.58);
  ctx.globalAlpha*=k;ctx.translate(0,25*(1-k));paint();ctx.restore();
}
function intro(t,outro=false) {
  radar(1460,540,329+Math.sin(t*.6)*5,t);
  const x=112;
  wordSlide(t,-.6,()=>eyebrow(outro?'MYSTERY MARKET  /  CHALLENGE':'PREDICT ANYWHERE  /  PLAY THE MARKET',x,317));
  wordSlide(t,-.35,()=>text(outro?'Can you beat':'Mystery',x,484,148,585,ink,-.075));
  wordSlide(t,-.22,()=>text(outro?meta.score+' points?':'Market.',x,631,148,585,gradient(x,785),-.075));
  wordSlide(t,.23,()=>text(outro?'Play the video challenge or start fresh.':'Six questions. Sixty real markets.',x+5,742,44,460,muted,-.037));
  wordSlide(t,.63,()=>{
    if(outro)text('dreddxyz.github.io/predict-anywhere-blitz/',x+5,839,32,570,lav,-.025);
    else text('MagicBlock VRF   /   Solana Devnet',x+5,835,30,550,lav,-.01);
  });
}
function heading(t,step,title,copy){
  const x=111;
  wordSlide(t,-.16,()=>eyebrow(step,x,335));
  title.forEach((s,i)=>wordSlide(t,-.10+i*.055,()=>text(s,x,469+i*96,91,585,i?gradient(x,620):ink,-.068)));
  for(const [i,s] of copy.entries()) wordSlide(t,.12+i*.045,()=>text(s,x+2,670+i*51,37,450,muted,-.027));
}
function pointer(x,y,p=0) {
  ctx.save();ctx.translate(x,y);ctx.scale(1-.14*p,1-.14*p);
  if(p>0){
    ctx.beginPath();ctx.arc(0,0,16+18*p,0,2*Math.PI);
    ctx.fillStyle='#e7d5ff3b';ctx.fill();ctx.strokeStyle='#e4caffd9';ctx.lineWidth=2;ctx.stroke();
  }
  ctx.shadowBlur=8;ctx.shadowOffsetY=3;ctx.shadowColor='#000b';
  const arrow=new Path2D('M0 0 L2 39 L12 30 L20 47 L27 43 L19 26 L33 25 Z');
  ctx.strokeStyle='#fff';ctx.lineWidth=3.5;ctx.lineJoin='round';ctx.stroke(arrow);
  ctx.fillStyle='#14121b';ctx.fill(arrow);ctx.restore();
}
function screen(key,x,y,w,h,z=1,full=false){
  const img=media[key], src=meta[key].areas.focus;
  const pad=full?0:34;
  const rect=full?{x:0,y:0,width:1360,height:855}:src;
  const scale=Math.min(w/(rect.width+pad*2),h/(rect.height+pad*2))*z;
  const dw=(rect.width+pad*2)*scale,dh=(rect.height+pad*2)*scale;
  const left=x+(w-dw)/2, top=y+(h-dh)/2;
  const x0=left+(pad-rect.x)*scale, y0=top+(pad-rect.y)*scale;
  ctx.save();
  ctx.shadowColor='#0008';ctx.shadowBlur=50;ctx.shadowOffsetY=24;
  box(left,top,dw,dh,30,'#18111f');ctx.shadowColor='transparent';
  ctx.clip();
  ctx.drawImage(img,x0,y0,1360*scale,855*scale);
  ctx.restore();
  box(left,top,dw,dh,30,null,'#ffffff25');
  return (name,rx=.56,ry=.54)=>{
    const a=meta[key].areas[name];
    return [x0+(a.x+a.width*rx)*scale,y0+(a.y+a.height*ry)*scale];
  };
}
function split(key,t,step,title,copy) {
  heading(t,step,title,copy);
  const z=.986+.014*ease(t/4);
  return screen(key,850,147,984,814,z);
}
function move(t,xy,from,until,start,click=false) {
  const k=ease((t-start)/(until-start)),p=click?Math.max(0,1-Math.abs(t-until-.12)/.14):0;
  ctx.save();ctx.globalAlpha*=ease((t-start+.12)/.25);
  pointer(mix(from[0],xy[0],k),mix(from[1],xy[1],k)-Math.sin(k*Math.PI)*18,p);ctx.restore();
}
function receipts(t){
  heading(t,'04   /   SOLANA DEVNET',['Follow the','proof.'],['Open both transactions in','Solana Explorer to trace','the draw back to its source.']);
  const rows=[['VRF request','The program commits to all 60 markets.'],['VRF callback','MagicBlock returns the random seed.']];
  for(let i=0;i<2;i++){
    const [label,desc]=rows[i],u=new URL(meta.links[i]);
    const id=u.pathname.split('/').pop();
    const y=260+i*298;
    wordSlide(t,i*.32,()=>{
      box(885,y,879,236,30,'#1a1424','#8468a667');
      text(label,935,y+66,38,580,ink,-.042);
      text(desc,935,y+118,31,460,muted,-.022);
      text(id.slice(0,15)+'…'+id.slice(-14),935,y+184,32,550,lav,.01);
    });
  }
  wordSlide(t,.33,()=>{ctx.fillStyle='#bc98ff';ctx.fillRect(966,497,2,60);});
}
const scenes=[
  [0,t=>intro(t)],
  [4.6,t=>{
    text('Test your instincts without risking money.',960,199,49,550,ink,-.045,'center');
    screen('market',155,241,1610,727,.986+.014*ease(t/4),true);
  }],
  [8.6,t=>{
    const f=split('market',t,'01   /   MAKE A CALL',['Pick YES','or NO.'],['Read the question as it stood','on the date shown. Then lock','in your answer.']);
    move(t,f('pick',.6,.59),[1660,544],4.15,2.38,true);
  }],
  [13.1,t=>{
    const f=split('result',t,'02   /   CHECK THE OUTCOME',['See what','happened.'],['A correct call earns 100 points.','Open the original market to','check how it resolved.']);
    if(t<=2.65) move(t,f('source',.6,.62),[1555,611],1.85,.56);
    if(t>2.65){
      const xy=f('source',.6,.62);
      const n=f('next',.65,.53);
      ctx.save();
      const k=ease((t-2.65)/1.50);pointer(mix(xy[0],n[0],k),mix(xy[1],n[1],k),Math.max(0,1-Math.abs(t-4.25)/.15));ctx.restore();
    }
  }],
  [17.7,t=>{
    const f=split('next',t,'03   /   FIRST ATTEMPT',['Your picks','stay saved.'],['Refresh this challenge and','your browser restores your','answers and score.']);
    move(t,f('inspect',.69,.55),[1215,617],4.05,2.32,true);
  }],
  [22.1,t=>{
    const f=split('proof',t,'04   /   MAGICBLOCK VRF',['Who sets','the order?'],['MagicBlock VRF orders all 60','markets. Your browser picks','six at random from that pool.']);
    const a=f('request',.53,.5),b=f('callback',.60,.55);
    if(t<=3.1) move(t,a,[1510,507],2.65,1.36);
    if(t>3.1){const k=ease((t-3.1)/1.24);pointer(mix(a[0],b[0],k),mix(a[1],b[1],k))}
  }],
  [27.4,t=>receipts(t)],
  [32.1,t=>{
    const key=t>2.75?'copied':'finish';
    const f=split(key,t,'05   /   AFTER SIX ROUNDS',['Challenge','a friend.'],['Copy your score and a link.','Your friend gets the same','six questions in order.']);
    const [x,y]=f('recap',0,0),[right,bottom]=f('recap',1,1);
    box(x-3,y-3,right-x+6,bottom-y+6,10,'#1c1725','#433353');
    text('Picks hidden to avoid spoilers',(x+right)/2,(y+bottom)/2+7,22,510,muted,-.02,'center');
    const [sx,sy]=f('progress',0,0),[ex,ey]=f('progress',1,1);
    box(sx-5,sy-7,ex-sx+10,ey-sy+14,4,'#1c1725');
    const copy=f('copy',.65,.52);
    if(t<3.05) move(t,copy,[1580,479],2.59,1.42,true);
    else{
      const end=f('restart',.67,.54),k=ease((t-3.05)/1.34);
      pointer(mix(copy[0],end[0],k),mix(copy[1],end[1],k)-18*Math.sin(k*Math.PI),Math.max(0,1-Math.abs(t-4.49)/.14));
    }
  }],
  [36.9,t=>{
    split('fresh',t,'06   /   NEW GAME',['Six fresh','questions.'],['Play ten games here without','a repeat. After all 60 markets,','new games count as practice.']);
  }],
  [41,t=>intro(t,true)]
];
window.paint=function(time){
  ctx.fillStyle='#09090b';ctx.fillRect(0,0,W,H);
  glow(1465,530+35*Math.sin(time*.48),860,'#70338c3b');
  glow(455,548,620,'#7c45bb1d');
  ctx.imageSmoothingQuality='high';
  for(let i=0;i<scenes.length;i++){
    const [from,paint]=scenes[i],until=scenes[i+1]?.[0]??46;
    if(time<from-.18||time>until+.18) continue;
    const enter=i===0?1:ease((time-from+.18)/.36),exit=ease((time-until+.18)/.36);
    ctx.save();ctx.globalAlpha=enter*(1-exit);ctx.translate(18*(1-enter)-18*exit,0);paint(time-from);ctx.restore();
  }
  brand(time);
  return canvas.toDataURL('image/jpeg',.965).split(',')[1];
};
