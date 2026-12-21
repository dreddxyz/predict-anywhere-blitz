# Mystery Market source ledger

[The six cards](site/deck.json) replay closed Polymarket contracts. The deck is public. Answers and points are for practice. A random draw changes the order of the questions. It does not determine the historical results.

## What the dates mean

- `asOf` is a UTC day when the contract was open. Each date falls between the market's start and close, with a price history record for the YES token that day. Questions use the original market's calendar deadline and time zone, including US Eastern time where specified.
- `resolvedAt` is the UTC date of Polymarket's `closedTime` for the resolved contract. A local ceremony, game or release deadline may fall a day earlier. The scheduled `endDate` can also differ from the actual close.
- Each record returned `closed: true`, `umaResolutionStatus: "resolved"` and outcomes ordered Yes, No. Final outcome prices were 1, 0 for YES or 0, 1 for NO. These are settlement values. The game displays no historical trading quotes.

## Contract checks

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

Run this read-only check from the `blitz` directory with Python 3 and internet access. It retrieves each individual contract by its slug and checks a daily history record from Polymarket's Data API. The game itself can use the frozen deck without these APIs.

```python
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

def get(url):
    with urlopen(Request(url, headers={"User-Agent": "MysteryMarket/1.0"}), timeout=15) as response:
        return json.load(response)

deck = json.loads(Path("site/deck.json").read_text(encoding="utf-8"))
assert len(deck) == len({card["id"] for card in deck}) == 6
for card in deck:
    slug = card["source"].rsplit("/", 1)[-1]
    market = get("https://gamma-api.polymarket.com/markets/slug/" + slug)
    assert market["closed"] and market["umaResolutionStatus"] == "resolved"
    assert json.loads(market["outcomes"]) == ["Yes", "No"]
    prices = json.loads(market["outcomePrices"])
    assert prices == {"YES": ["1", "0"], "NO": ["0", "1"]}[card["outcome"]]
    assert market["closedTime"][:10] == card["resolvedAt"]
    assert market["startDate"][:10] < card["asOf"] < card["resolvedAt"]
    start = int(datetime.fromisoformat(card["asOf"]).replace(tzinfo=timezone.utc).timestamp())
    query = urlencode(dict(tokenId=json.loads(market["clobTokenIds"])[0],
                           start=start, end=start + 86400, bucketSeconds=86400))
    history = get("https://data-api.polymarket.com/v2/prices-history?" + query)
    assert any(point["timestamp"] == start for point in history["data"])
    print(card["id"], market["id"], card["outcome"])
```
