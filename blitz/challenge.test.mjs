import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deal, decode, openHistory } from './site/challenge.mjs';

function memory() {
  const values = new Map();
  return {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
}

function play(store, hand) {
  for (let i=0;i<6;i++) {
    hand.run=store.step(hand.code,hand.run,i%2 ? 'NO':'YES');
    hand.run=store.step(hand.code,hand.run,'next');
  }
  return hand.run;
}

test('ten successive games exhaust the 60 markets once, even across reloads',()=>{
  const storage=memory();
  let hand;
  for (let pass=0;pass<3;pass++) {
    const seen=new Set();
    for(let i=0;i<10;i++) {
      const session=openHistory(storage);
      const next=session.begin(60);
      assert.equal(next.run.practice,pass>0);
      assert(next.ranks.every(n=>!seen.has(n) && !hand?.ranks.includes(n)));
      assert.equal(new Set(next.ranks).size,6);
      next.ranks.forEach(n=>seen.add(n));
      play(session,next);
      hand=next;
    }
    assert.equal(seen.size,60);
  }
});

test('a shared link selects the same cards on a fresh device without copying answers',()=>{
  const store=openHistory(memory());
  const first=store.begin(60);
  play(store,first);
  const friend=openHistory(memory()).begin(60,first.code);
  assert.deepEqual(friend.ranks,first.ranks);
  assert.equal(friend.run.picks.length,0);
  assert.equal(friend.run.practice,false);
});

test('a revealed mistake cannot be changed by reload, link, or a stale tab',()=>{
  const storage=memory();
  const a=openHistory(storage);
  const first=a.begin(60);
  const stale=openHistory(storage).begin(60,first.code);
  a.step(first.code,first.run,'NO');
  const loaded=openHistory(storage);
  const resumed=loaded.begin(60,loaded.current());
  assert.deepEqual(resumed.run.picks,['NO']);
  assert.equal(resumed.run.revealed,true);
  assert.deepEqual(loaded.step(first.code,stale.run,'YES').picks,['NO']);
  const next=loaded.step(first.code,resumed.run,'next');
  assert.equal(next.revealed,false);
  assert.deepEqual(loaded.begin(60,first.code).run.picks,['NO']);
});

test('opening a completed challenge restores its first score, even after another game',()=>{
  const storage=memory();
  const store=openHistory(storage);
  const hand=store.begin(60);
  const done=play(store,hand);
  play(store,store.begin(60));
  const result=openHistory(storage).begin(60,hand.code);
  assert.deepEqual(result.run,done);
  assert.deepEqual(store.step(hand.code,done,'NO'),done);
  assert.equal(result.run.picks.length,6);
});

test('overlapping shared games count as practice and consume remaining unseen cards',()=>{
  const store=openHistory(memory());
  const first=store.begin(60,'v2-ABCDEF');
  const shared=store.begin(60,'v2-BCDEFG');
  assert.equal(shared.run.practice,true);
  const next=store.begin(60);
  assert(next.ranks.every(i=>![...first.ranks,...shared.ranks].includes(i)));
  const last=decode(deal(60,Array.from({length:58},(_,i)=>i),[10,11,12,13,14,15]),60);
  assert(last.includes(58)&&last.includes(59));
  assert(last.every(i=>i<10||i>=16));
});

test('invalid, duplicate, reordered and out-of-bounds challenge codes are rejected',()=>{
  for(const s of ['v2-AAAAAA','v2-ABCDEF1','v2-BACDEF','v2-ABCDE_','v2-ABCDE$','classic','',null])
    assert.equal(decode(s,60),null);
  assert.deepEqual(decode('v2-ABCDEF',60),[0,1,2,3,4,5]);
});

test('blocked storage keeps scores session-local, including the first answer',()=>{
  const store=openHistory({getItem(){throw Error('blocked')}});
  const hand=store.begin(60);
  play(store,hand);
  assert.equal(store.persistent,false);
  assert.equal(store.read(hand.code).picks.length,6);
  assert(store.begin(60).ranks.every(i=>!hand.ranks.includes(i)));
});
