# Predict Anywhere · Mystery Market

**60 real markets. Six per game. Can your friends beat your first score?**

[Play in your browser](https://dreddxyz.github.io/predict-anywhere-blitz/) · [Watch the 45-second demo](https://dreddxyz.github.io/predict-anywhere-blitz/pitch.html) · [Inspect the VRF request](https://explorer.solana.com/tx/8nySxv4AyUhoF4ksaApTYJhirYxe78CqNsPxdyFmYizk6qS4Q8uB9VEtjUmVrReXf9qjCfGyxyi2ewYQh2JeGzB?cluster=devnet)

A standalone game built for **Solana Blitz v11 · Play the Market**. The original [Predict Anywhere](PREDICT_ANYWHERE.md) helps readers find live prediction markets. This edition deals six questions from a pool of 60 resolved markets for a challenge you can play without a wallet, money or extension.

[![Watch the captioned Mystery Market pitch and gameplay](blitz/site/pitch-cover.jpg)](https://dreddxyz.github.io/predict-anywhere-blitz/pitch.html)

## Take a turn

1. Read the question as of the date on the card. Choose **YES** or **NO** with a click or the Y and N keys.
2. Check the original market and the reason it resolved that way. Each correct answer earns 100 practice points.
3. Choose **Copy score** to challenge a friend to the same six questions in the same order. Your picks stay on your device. Refreshing the page restores your progress and reopening a finished link shows your original result.
4. Choose **New game** for six different questions. Ten consecutive games cover all 60 markets once. After that, the game reshuffles and labels subsequent scores as practice. A shared challenge that overlaps previously dealt questions also counts as practice.

## What MagicBlock does

The organizer commits to all 60 questions and outcomes before the oracle returns a seed. MagicBlock sets a reproducible order. The browser selects six positions from it for each game. Anyone who opens the same challenge can reconstruct the order without a wallet or a new transaction.

| Step | Evidence on Solana Devnet |
| --- | --- |
| 1. Commit | Our [Rust program](blitz/program/src/lib.rs) records the SHA-256 digest of the [full pool](blitz/site/pool.json) before requesting randomness from MagicBlock VRF in [slot 535516876](https://explorer.solana.com/tx/8nySxv4AyUhoF4ksaApTYJhirYxe78CqNsPxdyFmYizk6qS4Q8uB9VEtjUmVrReXf9qjCfGyxyi2ewYQh2JeGzB?cluster=devnet). |
| 2. Fulfill | MagicBlock returns 32 bytes in [slot 535516879](https://explorer.solana.com/tx/2UWHr5Af4j1sNbQkfus22jZ5QB7xKM6KCu1j3zAtxYck73HBV4RKfHsqMnwVN9CJU7P14GEHQUFd8iGidKpUtjxe?cluster=devnet). The callback checks its program-specific signer and the pending state. |
| 3. Replay | The [browser verifier](blitz/site/proof.mjs) compares the deck digest and [finalized state](https://explorer.solana.com/address/Hhiifn1ibUJuu1zr6bYwHo3s8G2Zkp62Cj325hi2NwX6?cluster=devnet), then ranks every market ID by a digest of its ID, the VRF seed and a version label. Select **Inspect draw** in the game to follow the evidence. |

[Deployed program](https://explorer.solana.com/address/5kCThZFemp3W15crG19uYxDbAy8X4ubxF2DfbTjh4Xnc?cluster=devnet) · [Deployment](https://explorer.solana.com/tx/5XLUMsWtMtLkeZPq54bxrUZMKjse7ncwawfKTgTdzqfzkTP3DMJE1qRFJKWgHHK9xQtyyzsahozrm9X8PWJjXhrS?cluster=devnet) · [Wire format and signer checks](blitz/program/README.md) · [Market sources](blitz/SOURCES.md)

[Challenge generation](blitz/site/challenge.mjs) uses browser randomness with rejection sampling to draw without replacement. Six sorted rank symbols travel in the URL. No player identifier or answers are included. The [original Blitz demo](https://dreddxyz.github.io/predict-anywhere-blitz/?challenge=classic) still checks its original [six-card receipt](blitz/site/draw.json) and uses the original Fisher–Yates shuffle.

## Reproduce the draw

Use Node.js 22.18+ and pnpm. Verification is read-only. Running the game needs only a static server.

```sh
pnpm install --frozen-lockfile --ignore-scripts
node --test blitz/proof.test.mjs blitz/challenge.test.mjs
node blitz/check-markets.mjs
node blitz/browser-check.mjs  # uses an isolated Chrome profile
node blitz/draw.mjs verify
python -m http.server 8261 --bind 127.0.0.1 --directory blitz/site
```

Open [localhost](http://127.0.0.1:8261/). The verifier requests the finalized account and both transactions, checks the program calls and compares the output with the [published receipt](blitz/site/pool-draw.json). The program builds separately with SBPF v3. Its deployment binary is 25,384 bytes, with SHA-256 `0f817e82dbc2cfbd73a4a460c6136fd72259380b8ea86353c3b77cb063ab098a`.

## Boundaries

- The draw determines order. Polymarket resolutions determine the answers. Scores are self-reported. First attempts are saved in local browser storage, which can be cleared or bypassed using another device. If storage is disabled, progress lasts only until reload. The answers are public.
- Each state account accepts one fulfillment. The organizer can publish a different draw under a new address. This is a practice game with no deposits, wagers or payouts.
- The browser labels a pinned saved receipt when Devnet cannot be reached. A conflicting on-chain response locks the deck. A saved receipt verifies consistency with the distributed game files and depends on trusting that release.
- This edition lives under [blitz/](blitz/). Only [blitz/site/](blitz/site/) is published to GitHub Pages. The pre-existing extension and live trading service are separate.
