// A code contains six distinct positions in the VRF-ordered pool, never picks or a score.
export const SIZE = 6;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const prefix = 'v2-';
const namespace = 'predict-anywhere:blitz:v2:';

export function decode(code, count) {
  if (typeof code !== 'string' || !code.startsWith(prefix) || code.length !== prefix.length + SIZE) return null;
  const ranks = [...code.slice(prefix.length)].map(c=>alphabet.indexOf(c));
  if (ranks.some((r,i)=>r<0 || r>=count || (i && r<=ranks[i-1]))) return null;
  return ranks;
}

function randomIndex(bound) {
  const byte = new Uint8Array(1);
  const ceiling = 256 - 256 % bound;
  do crypto.getRandomValues(byte); while (byte[0] >= ceiling);
  return byte[0] % bound;
}

export function deal(count, seen, last, random = randomIndex) {
  if (count < SIZE*2 || count > alphabet.length || count%SIZE) throw Error('Invalid pool');
  const all = Array.from({length:count}, (_,i)=>i);
  const unused = all.filter(i=>!seen.includes(i) && !last.includes(i));
  // A shared challenge can leave fewer than six unseen cards. Use every
  // remaining one before recycling, and always exclude the previous hand.
  const extras = all.filter(i=>!unused.includes(i) && !last.includes(i));
  const take = list=>list.splice(random(list.length),1)[0];
  const ranks = [];
  while (ranks.length<SIZE) ranks.push(take(unused.length ? unused : extras));
  ranks.sort((a,b)=>a-b);
  return prefix + ranks.map(i=>alphabet[i]).join('');
}

function validRun(r) {
  return r && Array.isArray(r.picks) && r.picks.length <= SIZE &&
    r.picks.every(p=>p==='YES'||p==='NO') && typeof r.revealed==='boolean' &&
    (!r.revealed || r.picks.length>0) && typeof r.practice==='boolean';
}

export function openHistory(storage) {
  const fallback = new Map();
  let persistent = Boolean(storage);
  function get(key) {
    try {
      const raw = persistent ? storage.getItem(namespace+key) : fallback.get(key);
      if (raw) fallback.set(key,raw);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      if (e instanceof SyntaxError) return null;
      persistent=false;
      return get(key);
    }
  }
  function put(key,value) {
    const raw=JSON.stringify(value);
    fallback.set(key,raw);
    if (persistent) {
      try { storage.setItem(namespace+key,raw); }
      catch { persistent=false; }
    }
  }
  function read(code) {
    const run=get('run:'+code);
    return validRun(run) ? run : null;
  }
  function progress(count) {
    const s=get('pool');
    const ranks=list=>Array.isArray(list) ? [...new Set(list.filter(v=>Number.isInteger(v)&&v>=0&&v<count))] : [];
    return {seen:ranks(s?.seen),last:ranks(s?.last).slice(0,SIZE),practice:s?.practice===true};
  }
  return {
    get persistent(){ return persistent; },
    read,
    current(){ return get('current'); },
    begin(count, requested, lastHand=[]) {
      const s=progress(count);
      const valid=decode(requested,count);
      const last=lastHand.length ? lastHand : s.last;
      let code=valid ? requested : deal(count,s.seen,last);
      // A late practice hand can coincide with a finished challenge. New game
      // must never reopen that result, even if only those six positions remain.
      if (!valid && read(code)) {
        for (let attempt=0;attempt<16 && read(code);attempt++) {
          code=deal(count,attempt<4 ? s.seen : [],last);
        }
        if (read(code)) throw Error('Could not deal an unused challenge');
      }
      const ranks=valid || decode(code,count);
      const prior=read(code);
      const repeats = ranks.some(i=>s.seen.includes(i));
      const run=prior || {picks:[],revealed:false,practice:s.practice||repeats};
      if (!prior) put('run:'+code,run);
      // Reopening a challenge must not consume another hand from the rotation.
      if (!prior) {
        const used=[...new Set([...s.seen,...ranks])];
        const exhausted=used.length===count;
        put('pool',{seen:exhausted?[]:used,last:ranks,practice:s.practice||exhausted});
      }
      put('current',code);
      return {code,ranks,run};
    },
    // Re-read before each transition so a second open tab can't undo a pick.
    step(code,expected,action) {
      const run=read(code) || expected;
      if (run.picks.length !== expected.picks.length || run.revealed !== expected.revealed) return run;
      if (run.revealed && action==='next') run.revealed=false;
      else if (!run.revealed && run.picks.length<SIZE && ['YES','NO'].includes(action)) {
        run.picks.push(action);
        run.revealed=true;
      } else return run;
      put('run:'+code,run);
      return run;
    }
  };
}
