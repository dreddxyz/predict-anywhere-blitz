# Predict Anywhere · Mystery Market

**Six real markets. One shared shuffle. Can you beat your friends?**

[Play in your browser](https://dreddxyz.github.io/predict-anywhere-blitz/) · [Watch the 45-second demo](https://dreddxyz.github.io/predict-anywhere-blitz/pitch.html) · [Inspect the VRF request](https://explorer.solana.com/tx/qnim5qnUCgJsezfnW5AtDCuA6SQNVnYHARhtBc6XMdsMvY94abDhhkFCKYj5nH7VvCo1ckZNAShRkJ91xbEYpWp?cluster=devnet)

A standalone game built for **Solana Blitz v11 · Play the Market**. The original [Predict Anywhere](PREDICT_ANYWHERE.md) helps readers find live prediction markets. This edition turns six resolved markets into a challenge you can play without a wallet, money or extension.

[![Watch the captioned Mystery Market pitch and gameplay](blitz/site/pitch-cover.jpg)](https://dreddxyz.github.io/predict-anywhere-blitz/pitch.html)

## Take a turn

1. Read the question as of the date on the card. Choose **YES** or **NO** with a click or the Y and N keys.
2. Check the original market and the reason it resolved that way. Each correct answer earns 100 practice points.
3. Finish the deck and copy a challenge link with your score. A friend gets exactly the same order. Replay uses that order too.

## What MagicBlock does

Imagine challenging someone who gets every easy question first. We wanted one shared sequence that anyone can reconstruct. The organizer commits to the questions and outcomes before the oracle returns a shuffle seed.

| Step | Evidence on Solana Devnet |
| --- | --- |
| 1. Commit | Our [Rust program](blitz/program/src/lib.rs) records the SHA-256 digest of the [six cards](blitz/site/deck.json) before requesting randomness from MagicBlock VRF in [slot 535508547](https://explorer.solana.com/tx/qnim5qnUCgJsezfnW5AtDCuA6SQNVnYHARhtBc6XMdsMvY94abDhhkFCKYj5nH7VvCo1ckZNAShRkJ91xbEYpWp?cluster=devnet). |
| 2. Fulfill | MagicBlock returns 32 bytes in [slot 535508550](https://explorer.solana.com/tx/4oN4DiSZSTHgirh8rv1j3Q78XWqrqFMCYdS2Fo3vWmRhC56a8BkPgZ29JRUa7ZYgn97TaNEx7pyWVKjvDuD8Dbia?cluster=devnet). The callback checks its program-specific signer and the pending state. |
| 3. Replay | The [browser verifier](blitz/site/proof.mjs) compares the deck digest and [finalized state](https://explorer.solana.com/address/9EUnHZiqsfGZPMeoHfyNNWSCvXkfyJTmbZeiL4YJBTVr?cluster=devnet), then runs Fisher–Yates with rejection sampling. Select **Inspect draw** in the game to follow the evidence. |

[Deployed program](https://explorer.solana.com/address/5kCThZFemp3W15crG19uYxDbAy8X4ubxF2DfbTjh4Xnc?cluster=devnet) · [Deployment](https://explorer.solana.com/tx/5XLUMsWtMtLkeZPq54bxrUZMKjse7ncwawfKTgTdzqfzkTP3DMJE1qRFJKWgHHK9xQtyyzsahozrm9X8PWJjXhrS?cluster=devnet) · [Wire format and signer checks](blitz/program/README.md) · [Market sources](blitz/SOURCES.md)

## Reproduce the draw

Use Node.js 22.18+ and pnpm. Verification is read-only. Running the game needs only a static server.

```sh
pnpm install --frozen-lockfile --ignore-scripts
node --test blitz/proof.test.mjs
node blitz/draw.mjs verify
python -m http.server 8261 --bind 127.0.0.1 --directory blitz/site
```

Open [localhost](http://127.0.0.1:8261/). The verifier requests the finalized account and both transactions, checks the program calls and compares the output with the [published receipt](blitz/site/draw.json). The program builds separately with SBPF v3. Its deployment binary is 25,384 bytes, with SHA-256 `0f817e82dbc2cfbd73a4a460c6136fd72259380b8ea86353c3b77cb063ab098a`.

## Boundaries

- The draw determines order. Historical Polymarket resolutions determine the answers. Anyone can inspect the public answers. Scores stay in the browser and are self-reported.
- Each state account accepts one fulfillment. The organizer can publish a different draw under a new address. This is a practice game with no deposits, wagers or payouts.
- The browser labels a pinned saved receipt when Devnet cannot be reached. A conflicting on-chain response locks the deck. A saved receipt verifies consistency with the distributed game files and depends on trusting that release.
- This edition lives under [blitz/](blitz/). Only [blitz/site/](blitz/site/) is published to GitHub Pages. The pre-existing extension and live trading service are separate.
