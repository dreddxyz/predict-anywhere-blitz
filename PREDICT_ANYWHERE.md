# Predict Anywhere

**The internet is your prediction market.**  
Find matching open contracts while reading a public post.

**[Open Predict Anywhere](https://predict-anywhere.don-rail-a217ad.workers.dev/#intro)**

## Verify a live Solana fill in 30 seconds

1. From the opening radar, click **Get started**, then **Explore live markets**. This example works without a wallet or extension.
2. Below the market search, expand **Public Jupiter example · Verify Solana settlement**.
3. Click **Verify fill on Solana**. When **Partial fill verified** appears, click **View fill transaction in Solana Explorer** to inspect the transaction.

The screenshot shows a live check of a historical Jupiter order. Jupiter reported **46.47 contracts filled**. Solana confirmed the transaction in **slot 477505083** with a **network fee of 11,869 lamports** for the whole transaction.

![Live verification of the public Jupiter order showing a partial fill, finalized slot and network fee](docs/images/live-fill-verification.png)

![Predict Anywhere landing page with the radar and sample market cards](docs/images/landing.png)

We're not building another prediction market. We're building the distribution layer for prediction markets across the internet.

For a one-minute tour, choose **Explore live markets**. Inspect the first contract's expiry and rules, then click **YES** or **NO** for the order window. Choose **Try interactive demo** to open the practice page.

Find the prediction market behind a news story without interrupting your reading. Predict Anywhere extracts a search topic from public X posts on-device, lets you look up a selected headline from another site and carries the contract and your selected side into a first-party order ticket. The web lab makes the review flow accessible to a judge with an empty wallet.

## Try it

1. Open **Try interactive demo**. Select a sample post and run the match. Choose YES or NO, enter a practice USDC amount, review the simulated order and approve or reject it.
2. Switch to **Live markets**. Search `Fed Decision in December` or `Solana`. Read the independent buy offers and resolution rules. Click a side on the market card, enter at least 5 USDC or JupUSD and click **Preview Jupiter quote** for live contract quantity, estimated trading fees and conditional payout. Connect your Solana wallet for a separate signable order. Each order requires explicit wallet approval.
3. [Download the Chrome extension ZIP](https://github.com/dreddxyz/predict-anywhere/releases/latest/download/predict-anywhere-chrome.zip) and unzip it. In desktop Chrome 116 or later, open `chrome://extensions`, enable **Developer mode**, then **Load unpacked** and select the extracted directory. Reload X and click **Find prediction markets** under a post. The extension ranks open Jupiter contracts locally and shows **YES** and **NO** inline. A **Related topic only** label means that the post and contract can describe different outcomes. **More markets** cycles through the other results under the post. **Open sidebar** shows the topic search in a panel. On other news sites, right-click a selected headline. The contextual menu lets you edit the suggested search before sending it. [Extension guide](docs/EXTENSION.md)

## Inside the product

**Under a post on X** · The installed extension shows live Jupiter results under an illustrative post. Click **YES** or **NO** to open the order ticket in a popup. Once the ticket has a receipt, click **Verify fill on Solana** there to check that order. **More markets** shows the next result under the post.

![Predict Anywhere extension showing YES and NO offers under a sample post](docs/images/extension.png)

**Live markets** · Search Jupiter contracts and compare their buy offers and closing dates. Prices shown here are from the capture.

![Live markets page with Solana search results and YES and NO prices](docs/images/live-markets.png)

## Architecture

```mermaid
flowchart LR
  Feed["Click under an X post"] --> Topic["Extract short topic"]
  Topic --> Worker
  Worker --> Local["Open markets matching the post topic"]
  Headline["Selected headline"] --> Edit["Review search terms"]
  Local --> Card["Inline market card"]
  Edit --> Worker["Cloudflare Worker"]
  Web["Web market search"] --> Worker
  Worker <-->|"Read public events and buy offers"| Jupiter["Jupiter Prediction API"]
  Worker --> Results["Live results"]
  Card --> Ticket["Order ticket on Predict Anywhere"]
  Results --> Ticket
  Ticket <--> Jupiter
  Ticket <--> Wallet["User wallet approval"]
  Sample["Illustrative post"] --> Lab["Isolated browser simulation with practice USDC"]
```

Jupiter provides event discovery and Solana order infrastructure. The site and extension show an observed offer for each outcome and its retrieval time. The browser requests a quote directly from Jupiter, checks its market, owner, side and transaction, then asks the selected wallet to sign. Jupiter receives the signed order and reports its fill status. Predict Anywhere has no signing endpoint. The practice wallet uses integer millionths of USDC in the browser and resets on reload. It has no connection to a Solana account. The resolution rules in practice mode are illustrative. [Provider verification](docs/INTEGRATION_RESEARCH.md)

[Verification rules and evidence](docs/FILL_VERIFIER.md)

## Run locally

Requires Node.js 22.18+, pnpm and rustup. The build compiles the pinned Rust verifier for WebAssembly. On Windows, install rustup natively or in the default WSL distribution. Run these commands from this directory.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

Open `http://127.0.0.1:4173`. The build copies the public site to `dist/` and packages the source extension into `dist/downloads/predict-anywhere-chrome.zip`. Rebuild after edits. An unpacked extension uses the published companion by default. Choose **Local development server** in its side-panel settings for local testing. Live discovery works with anonymous Jupiter reads. A higher-quota key can be supplied as the server environment variable `JUPITER_API_KEY` or as a Wrangler secret.

## Verify and deploy

```sh
pnpm check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm exec wrangler deploy --dry-run
```

For all browser checks, set `CHROME_BIN` to an installed Chrome executable and `PREDICT_CHROME_FOR_TESTING` to a Chrome for Testing executable. The regular site check also recognizes standard local Chrome installations. Run `pnpm deploy` in an authorized Cloudflare account to publish the dedicated asset directory and Worker. The config requires only static assets and the Worker script. If deploying to another hostname, update the exact origin in the extension manifest, its companion settings and the public links before packaging. The hosting configuration uses `workers.dev` and creates no database. [Cloudflare deployment guide](https://developers.cloudflare.com/workers/static-assets/get-started/)

## Hackathon build

[Judge Q&A](docs/JUDGE_QA.md) · [Limitations and roadmap](docs/LIMITATIONS_AND_ROADMAP.md) · [Release verification](docs/TESTING.md)


Built for the Solana Perps and Prediction Markets main track. This build includes the Manifest V3 extension, deterministic context matching, Jupiter adapter, simulated order review, responsive landing page and deployment package. It uses the official Jupiter API, Chrome extension APIs, Cloudflare Workers, Inter, Playwright and fflate. The diagram and submission materials describe the Jupiter order flow and its verification limits. [Submission copy](docs/HACKATHON.md) · [90-second script and recording checklist](docs/DEMO_SCRIPT.md) · [Test evidence and limitations](docs/TESTING.md)

The site's radar mark is original. The hero and opening use the original 1536 × 1024 glass radar artwork. The introduction cycles illustrative predictions around the wordmark until the visitor chooses Get started. Inter is distributed under the SIL Open Font License. [Radar artwork](public/assets/radar-original.png) · [Font license](public/assets/inter-license.txt)

<details><summary>Hero artwork prompt</summary>

Use case: stylized-concept. Website hero artwork for Predict Anywhere. Create a cinematic premium 3D product photograph of a single luminous radar scope sculpted from smoked optical glass, on a nearly black ink backdrop. A large circular wafer seen in three-quarter overhead angle, tilted diagonally like an ellipse rising on the right, with four crisp concentric grooves, an elegant bright lilac glass circular hub, several tiny precise blips and an unmistakable narrow translucent triangular sweep toward the upper right between radial lines. Etched silver outer tick marks, internal reflections, chrome refractive edges, violet-to-magenta illumination and a little rose at one rim. Luxury optical instrument, float slightly above surface casting a deep soft shadow, crisp macro details. Landscape 3:2, object occupies center 78%, generously padded dark edges on all sides for seamless blending into #09090b. Light dapple of indigo in air but retain ample pure darkness. Beautiful restrained mintless purple specular caustics, no rainbow. Lens and ring surfaces should be physically tangible, not a HUD illustration. No words, no numbers, no UI, no rectangular frame, no symbols outside instrument, no typography, no watermark.

</details>

