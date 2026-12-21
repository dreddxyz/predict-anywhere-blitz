// Devnet only. Keep the payer outside the checkout. Never use a personal wallet.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Connection, Keypair, PublicKey, SystemProgram, SYSVAR_SLOT_HASHES_PUBKEY, Transaction, TransactionInstruction } from '@solana/web3.js';
import assert from 'node:assert/strict';
import { PROGRAM, VRF, QUEUE, shuffle, rankPool, checkState } from './site/proof.mjs';

const rpc = new Connection('https://api.devnet.solana.com', 'finalized');
const jsonFile = name => new URL('./site/' + name + '.json', import.meta.url);
const read = async name => JSON.parse(await readFile(jsonFile(name), 'utf8'));
const classic = process.argv.includes('--classic');
const receiptName = classic ? 'draw' : 'pool-draw';
const deck = await read(classic ? 'deck' : 'pool');
if (!classic) await rankPool(deck, new Uint8Array(32));
const digest = createHash('sha256').update(JSON.stringify(deck)).digest();
const program = new PublicKey(PROGRAM);
const vrf = new PublicKey(VRF);
const queue = new PublicKey(QUEUE);
const [identity] = PublicKey.findProgramAddressSync([Buffer.from('identity')], program);
assert.equal(await rpc.getGenesisHash(), 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG', 'Solana Devnet required');
const [code, oracle, network] = await rpc.getMultipleAccountsInfo([program, queue, vrf]);
assert(code?.executable && network?.executable && oracle?.owner.equals(vrf), 'Program or VRF not ready');
const [action = 'verify', argument] = process.argv.slice(2);
const existing = await read(receiptName).catch(err => { if (err.code !== 'ENOENT') throw err; });
let state;
if (action === 'request') {
  assert(!classic && !existing, 'There is already a draw. Reuse it with verify.');
  assert(argument, 'Pass the path to a fresh devnet-only keypair.');
  const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await readFile(argument, 'utf8'))));
  const game = Keypair.generate();
  state = game.publicKey;
  const meta = (pubkey, isSigner = false, isWritable = false) => ({ pubkey, isSigner, isWritable });
  const rent = await rpc.getMinimumBalanceForRentExemption(65);
  assert(rent < 3000000);
  const tx = new Transaction().add(
    SystemProgram.createAccount({ fromPubkey: payer.publicKey, newAccountPubkey: state, space: 65, lamports: rent, programId: program }),
    new TransactionInstruction({ programId: program, data: Buffer.concat([Buffer.of(0), digest]), keys: [
      meta(payer.publicKey,true,true), meta(state,true,true), meta(identity), meta(queue,false,true),
      meta(SystemProgram.programId), meta(SYSVAR_SLOT_HASHES_PUBKEY), meta(vrf)
    ] })
  );
  tx.feePayer = payer.publicKey;
  tx.recentBlockhash = (await rpc.getLatestBlockhash('confirmed')).blockhash;
  tx.sign(payer, game);
  const simulation = await rpc.simulateTransaction(tx);
  if (simulation.value.err) throw new Error(JSON.stringify(simulation.value));
  console.log('State', state.toBase58());
  console.log('Request', await rpc.sendRawTransaction(tx.serialize(), { preflightCommitment: 'confirmed', maxRetries: 3 }));
} else if (action === 'resume') {
  assert(!existing);
  state = new PublicKey(argument);
} else {
  assert.equal(action, 'verify');
  state = new PublicKey(existing.state);
}

let account, signatures;
for (let i=0; i < (existing ? 1 : 38); i++) {
  if (i) await sleep(2500);
  account = await rpc.getAccountInfoAndContext(state, 'finalized');
  if (account.value?.data[0] !== 2) continue;
  signatures = (await rpc.getSignaturesForAddress(state, {limit: 12}, 'finalized')).filter(x=>!x.err);
  if (signatures.length >= 2) break;
}
assert(account.value?.owner.equals(program) && account.value.data[0] === 2, 'No finalized callback yet. Use resume <state>.');
assert(signatures?.length >= 2, 'Expected two finalized transactions');
const address = state.toBase58();
const hex = account.value.data.toString('hex');
assert.equal(hex.slice(2,66),digest.toString('hex'));
const [callback, request] = signatures.slice(-2);
const get = async signature => {
  const tx = await rpc.getParsedTransaction(signature, {maxSupportedTransactionVersion: 0, commitment:'finalized'});
  assert(tx && tx.meta && !tx.meta.err, 'Transaction failed or missing');
  assert(tx.transaction.message.accountKeys.some(k=>k.pubkey.equals(state) && k.writable));
  return {outer:tx.transaction.message.instructions,inner:tx.meta.innerInstructions.flatMap(g=>g.instructions),logs:tx.meta.logMessages.join('\n')};
};
const req=await get(request.signature), cb=await get(callback.signature);
assert(req.outer.some(i=>i.programId.equals(program) && i.accounts[1].equals(state)));
assert(req.inner.some(i=>i.programId.equals(vrf) && i.accounts.some(k=>k.equals(queue))));
assert(cb.outer.some(i=>i.programId.equals(vrf)));
assert(cb.inner.some(i=>i.programId.equals(program) && i.accounts.some(k=>k.equals(state))));
assert(req.logs.includes('Mystery Market: VRF draw requested') && cb.logs.includes('Mystery Market: VRF draw complete'));
const draw = {network:'devnet',program:PROGRAM, state:address, accountHex:hex,
  request:request.signature, requestSlot:request.slot, callback:callback.signature, callbackSlot:callback.slot};
if (existing) assert.deepEqual(draw,existing);
const entropy=await checkState(deck,draw,{owner:PROGRAM, data:[account.value.data.toString('base64'),'base64']});
const ordered = classic ? shuffle(deck,entropy) : await rankPool(deck,entropy);
console.log(JSON.stringify(draw,null,2),ordered.map(r=>r.id));
if (!existing) await writeFile(jsonFile(receiptName), JSON.stringify(draw,null,2)+'\n',{flag:'wx'});
