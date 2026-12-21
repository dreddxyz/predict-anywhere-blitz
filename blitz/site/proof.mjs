export const PROGRAM = '5kCThZFemp3W15crG19uYxDbAy8X4ubxF2DfbTjh4Xnc';
export const VRF = 'Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz';
export const QUEUE = 'Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh';
const endpoint = 'https://api.devnet.solana.com';
const hex = bytes => Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join('');
const bytes = s => Uint8Array.from(s.match(/../g), p=>Number.parseInt(p,16));
const sha = async value => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))));
const classicReceipt = 'bef21570ba627159068a0ecc7133d141440f1762b28a835028694073666a756a';
const poolReceipt = 'f35f3c25a4be9cff2764cc4268e212abbd61970da463e68e0c92b578aca6c70e';

// Unbiased Fisher-Yates with rejection sampling. Identical on all clients.
export function shuffle(deck, entropy) {
  if (entropy?.length !== 32 || deck?.length !== 6) throw Error('Invalid draw');
  const result = [...deck];
  let p = 0;
  for (let i=result.length; i>1; i--) {
    const limit = 65536 - 65536 % i;
    let sample;
    do {
      if (p+1 >= entropy.length) throw Error('Randomness exhausted');
      sample = 256 * entropy[p++] + entropy[p++];
    } while (sample >= limit);
    const j = sample % i;
    [result[i-1], result[j]] = [result[j], result[i-1]];
  }
  return result;
}

// Rank each market once using the actual VRF output. A challenge references
// six of these ranks, so the public link reproduces their exact order.
export async function rankPool(deck, entropy) {
  if (entropy?.length !== 32 || deck.length !== 60 || new Set(deck.map(c=>c.id)).size !== deck.length)
    throw Error('Invalid pool');
  const seed = hex(entropy);
  const keyed = await Promise.all(deck.map(async card=>({
    card, key:await sha(['mystery-market-v2',seed,card.id])
  })));
  return keyed.sort((a,b)=>a.key<b.key ? -1 : a.key>b.key ? 1 : 0).map(entry=>entry.card);
}

export async function checkState(deck, receipt, account) {
  if (receipt.network !== 'devnet' || receipt.program !== PROGRAM ||
      !/^02[0-9a-f]{128}$/.test(receipt.accountHex) ||
      receipt.accountHex.slice(2,66) !== await sha(deck)) throw Error('Deck commitment mismatch');
  if (account !== undefined) {
    if (!account || account.owner !== PROGRAM || account.executable ||
        account.data?.[1] !== 'base64' ||
        hex(Uint8Array.from(atob(account.data[0]), c=>c.charCodeAt(0))) !== receipt.accountHex)
      throw Error('Finalized account does not match the recorded draw');
  }
  return bytes(receipt.accountHex.slice(66));
}

async function liveAccount(state) {
  const response = await fetch(endpoint, {method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0', id:1, method:'getAccountInfo',params:[state,{encoding:'base64',commitment:'finalized'}]}),
    signal: AbortSignal.timeout(2400)});
  if (!response.ok) throw Error('Devnet unavailable');
  const data = await response.json();
  if (data.error || !data.result || !('value' in data.result)) throw Error('RPC unavailable');
  return data.result.value;
}

async function readJson(name) {
  const response = await fetch(new URL(name,import.meta.url), {cache:'no-cache'});
  if (!response.ok) throw Error('Missing draw files');
  return response.json();
}

export async function loadGame(classic=false) {
  const [deck, draw] = await Promise.all(classic
    ? [readJson('deck.json'),readJson('draw.json')]
    : [readJson('pool.json'),readJson('pool-draw.json')]);
  if (await sha(draw) !== (classic ? classicReceipt : poolReceipt)) throw Error('Changed receipt');
  // A transport failure can use the published snapshot. A contradictory RPC response cannot.
  const account = await liveAccount(draw.state).catch(()=>undefined);
  const entropy = await checkState(deck, draw, account);
  const explorer = (type,id)=>'https://explorer.solana.com/'+type+'/'+id+'?cluster=devnet';
  return {rounds:classic ? shuffle(deck, entropy) : await rankPool(deck,entropy), proof:{
    verified:true, sourceLabel:account === undefined ? 'Devnet · saved receipt' : 'Devnet · checked live',
    requestUrl:explorer('tx',draw.request),callbackUrl:explorer('tx',draw.callback),programUrl:explorer('address',PROGRAM)
  }};
}
