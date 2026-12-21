# Mystery Market source ledger

[The 60 cards](site/pool.json) replay closed Polymarket contracts. Each card has a public resolution link. [The source index](markets.json) maps every card ID to its Gamma market ID and contract slug. The original [six-card demo](site/deck.json) is a subset of this pool.

The browser draws six previously unused positions from the order set by the MagicBlock VRF result. Anyone with a challenge link gets the same set. Historical resolutions determine the answers.

## What the dates mean

- `asOf` is a UTC day when the contract was open. Each date falls between the market's start and close, with a price history record for the YES token that day. Questions use the original market's calendar deadline and time zone, including US Eastern time where specified.
- `resolvedAt` is the UTC date of Polymarket's `closedTime` for the resolved contract. A local ceremony, game or release deadline may fall a day earlier. The scheduled `endDate` can also differ from the actual close.
- Each record returned `closed: true`, `umaResolutionStatus: "resolved"` and outcomes ordered Yes, No. Final outcome prices were 1, 0 for YES or 0, 1 for NO. These are settlement values. The game displays no historical trading quotes.

## Original six markets

The market IDs link to the original Gamma API data, including each contract's rules. The two multi-candidate events and the GPT-5 date ladder use the specific binary contract for the card.

| Card | Market ID | Closed at (UTC) | Result | Evidence |
|---|---|---|---|---|
| Bitcoin ETF | [253254](https://gamma-api.polymarket.com/markets/253254) | 2024-01-10 23:47:24 | YES | The [SEC announcement](https://www.sec.gov/newsroom/speeches-statements/gensler-statement-spot-bitcoin-011023) preceded the January 15 cutoff. |
| Kansas City | [503313](https://gamma-api.polymarket.com/markets/503313) | 2025-02-10 07:19:57 | NO | The [NFL game record](https://www.nfl.com/games/chiefs-at-eagles-2024-post-4) gives Philadelphia 40, Kansas City 22. |
| Anora | [519436](https://gamma-api.polymarket.com/markets/519436) | 2025-03-03 08:33:13 | YES | The [Academy](https://www.oscars.org/oscars/ceremonies/2025) lists Anora as Best Picture. |
| GPT-5 | [532853](https://gamma-api.polymarket.com/markets/532853) | 2025-05-01 10:16:49 | NO | [OpenAI's launch](https://openai.com/index/introducing-gpt-5/) came on August 7, after April 30. |
| Starship | [253431](https://gamma-api.polymarket.com/markets/253431) | 2024-03-14 15:37:55 | YES | The market required an altitude above 150 km. [SpaceX's flight report](https://new.spacex.com/updates) describes the March 14 ascent and a later loss of telemetry. |
| GTA VI | [519052](https://gamma-api.polymarket.com/markets/519052) | 2026-01-01 08:44:49 | NO | The contract required a US launch by the end of 2025. [Take-Two's release announcement](https://ir.take2games.com/node/32696) came later. |

## Reproduce the checks

From the repository root, run `node blitz/check-markets.mjs` to verify all 60 cards. The [checker](check-markets.mjs) retrieves each contract by its [Gamma market ID](https://docs.polymarket.com/api-reference/markets/get-market-by-id), compares its slug, status, date and binary outcome with the card, and checks for a daily YES token price record on its `asOf` date. The game itself uses a frozen copy of these markets. It makes no requests to Polymarket until you open a source link.
