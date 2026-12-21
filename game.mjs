const $ = id => document.getElementById(id);
const show = (id, visible) => { $(id).hidden = !visible; };
const text = (id, value) => { $(id).textContent = value; };
const dialogue = document.querySelector('dialog');
const formatDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
});
const date = value => formatDate.format(new Date(value));
const pointsPerHit = 100;
let rounds = [];
let index = 0;
const picks = [];
let stage = 'loading';
const hits = () => picks.filter((side, i) => side === rounds[i].outcome).length;
const points = () => hits() * pointsPerHit;

function updateScore() {
  text('points', points());
  text('round', stage === 'done' ? 'Deck complete' : `Market ${index + 1} of ${rounds.length}`);
  const marks = rounds.map(({ outcome }, i) => {
    const item = document.createElement('li');
    let label = 'unplayed';
    if (picks[i]) {
      const hit = picks[i] === outcome;
      item.className = hit ? 'hit' : 'miss';
      label = `your pick ${picks[i]}, ${hit ? 'correct' : 'incorrect'}`;
    } else if (index === i) {
      item.className = 'current';
      item.setAttribute('aria-current', 'step');
      label = 'current';
    }
    item.setAttribute('aria-label', `Market ${i + 1}, ${label}`);
    return item;
  });
  $('progress').replaceChildren(...marks);
}

function focusOn(id) {
  const target = $(id);
  target.focus({ preventScroll: true });
  const bounds = $('play').getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
    $('play').scrollIntoView({ block: 'nearest' });
  }
}

function openRound(initial = false) {
  stage = 'choosing';
  const round = rounds[index];
  show('finish', false);
  show('market', true);
  show('choices', true);
  show('result', false);
  text('category', round.category);
  text('asof', `As of ${date(round.asOf)}`);
  text('question', round.question);
  $('question').classList.toggle('long', round.question.length > 78);
  updateScore();
  if (!initial) focusOn('question');
}

function choose(side) {
  if (stage !== 'choosing' || !['YES', 'NO'].includes(side)) return;
  stage = 'revealed';
  picks.push(side);
  updateScore();
  const round = rounds[index];
  const hit = side === round.outcome;
  text('feedback', hit
    ? `Correct · ${round.outcome} · +${pointsPerHit} pts`
    : `You picked ${side} · It resolved ${round.outcome}`);
  $('feedback').classList.toggle('hit', hit);
  text('explanation', round.explanation);
  $('source').href = round.source;
  $('source').querySelector('span').textContent = `${round.sourceLabel} · Resolved ${date(round.resolvedAt)}`;
  $('advance').querySelector('span').textContent =
    index === rounds.length - 1 ? 'See results' : 'Next market';
  show('choices', false);
  show('result', true);
  focusOn('feedback');
}

function finish() {
  stage = 'done';
  show('market', false);
  show('finish', true);
  show('manual', false);
  text('notice', 'Replay uses the same draw.');
  text('total', `${points()} / ${rounds.length * pointsPerHit}`);
  text('summary', `${hits()} of ${rounds.length} correct. ${hits() === rounds.length ? 'A perfect run.' : 'Challenge a friend to the same six markets.'}`);
  const recap = picks.map((side, i) => {
    const el = document.createElement('span');
    const correct = side === rounds[i].outcome;
    el.textContent = side;
    el.classList.toggle('hit', correct);
    el.title = `${rounds[i].category} · You picked ${side} · ${correct ? 'Correct' : 'Incorrect'}`;
    return el;
  });
  $('recap').replaceChildren(...recap);
  updateScore();
  focusOn('total');
}

function presentProof(proof) {
  const links = [
    ['VRF request', proof.requestUrl],
    ['Randomness callback', proof.callbackUrl],
    ['Devnet program', proof.programUrl]
  ];
  for (const [label, url] of links) {
    if (new URL(url).protocol !== 'https:') throw new Error('Invalid proof URL');
    const a = document.createElement('a');
    a.href = url;
    a.textContent = label;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.append($('source').querySelector('svg').cloneNode(true));
    $('proof-links').append(a);
  }
  text('status', proof.sourceLabel);
  text('verification', proof.sourceLabel);
  $('inspect').disabled = false;
}

async function start() {
  try {
    const { loadGame } = await import('./proof.mjs');
    const { rounds: loaded, proof } = await loadGame();
    if (proof?.verified !== true || !proof.sourceLabel ||
        !Array.isArray(loaded) || loaded.length !== 6 ||
        new Set(loaded.map(round => round.id)).size !== loaded.length) {
      throw new Error('Could not validate the deck');
    }
    for (const round of loaded) {
      if (!round.id || !round.question || !round.explanation || !round.category ||
          !round.sourceLabel || !['YES', 'NO'].includes(round.outcome) ||
          new URL(round.source).protocol !== 'https:' ||
          !(Date.parse(round.asOf) <= Date.parse(round.resolvedAt))) {
        throw new Error('Invalid market');
      }
    }
    rounds = loaded;
    presentProof(proof);
    openRound(true);
  } catch {
    stage = 'error';
    text('round', 'Deck locked');
    text('status', 'Verification unavailable');
    show('failed', true);
  } finally {
    show('pending', false);
    $('play').setAttribute('aria-busy', 'false');
  }
}

$('choices').addEventListener('click', event => choose(event.target.closest('button')?.dataset.side));
$('advance').addEventListener('click', () => {
  if (stage !== 'revealed') return;
  if (index === rounds.length - 1) return finish();
  index += 1;
  openRound();
});
$('restart').addEventListener('click', () => {
  picks.length = 0;
  index = 0;
  openRound();
});
$('copy').addEventListener('click', async () => {
  const url = new URL('./', location.href);
  const score = `I called ${hits()}/${rounds.length} on Mystery Market by Predict Anywhere. Can you beat ${points()} points on the same deck? ${url.href}`;
  try {
    await navigator.clipboard.writeText(score);
    text('notice', 'Score and game link copied.');
    show('manual', false);
  } catch {
    text('notice', 'Select and copy your result below.');
    $('manual').value = score;
    show('manual', true);
    $('manual').select();
  }
});
$('retry').addEventListener('click', () => location.reload());
$('inspect').addEventListener('click', () => dialogue.showModal());
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat || dialogue.open || event.isComposing ||
      event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
      event.target.closest('textarea,input,select,[contenteditable]')) return;
  const key = event.key.toLowerCase();
  if (key === 'y' || key === 'n') choose(key === 'y' ? 'YES' : 'NO');
});
start();
