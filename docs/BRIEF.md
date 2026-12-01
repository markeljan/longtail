# Hackathon brief: Long Tail, Analytics, Data & Media track

Source: https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data
(read 2026-12-01; the listing is the authority if anything here differs).

A two-week Solana hackathon by Coingecko API and Superteam. Four tracks; this repo enters
**Analytics, Data & Media**. One project per track.

## Dates

| What | When |
| --- | --- |
| Build window opens | 1 Dec 2026 (work must be built from this date) |
| Claim the free Analyst API key | by 12 Dec 2026, 23:59 UTC (access form: https://tally.so/r/4arjxO) |
| Submission deadline | about 15 Dec 2026, 23:59 UTC (page countdown showed 14d 1h on 1 Dec 22:40 UTC; confirm on the listing) |
| Winners announced | 22 Dec 2026 |
| Free Analyst access ends | 31 Dec 2026 |

## Prizes (this track)

| Place | Prize |
| --- | --- |
| 1st | $3,000 USDC + 1-year Coingecko API Lite plan |
| 2nd | $2,000 USDC + 1-year Lite plan |
| 3rd | $1,250 USDC + 1-year Lite plan |
| 4th, 5th | 1-year Analyst plan, no cash |

## What the track wants

Turn market data into something people read, watch and share: dashboards, research tools,
embeddable charts, newsletters, automated reports and data stories about Solana.
"The bar is insight. Show what the numbers mean, not just the numbers."

Ideas the sponsor listed (prompts, not requirements):

1. **Launchpad survival study**: follow every token from launch; how many still have real
   liquidity after 7 and 30 days, by launchpad, as a live dashboard. Data: megafilter sorted by
   pool creation time, pool OHLCV, pools by category.
2. **Narrative rotation tracker**: which Solana sectors gain market share week on week, with an
   auto-written weekly note. Data: categories with market data, historical market caps.
3. **Live chart embeds for writers**: drop-in price, liquidity and holder charts that stay current.
4. **Treasury company risk tracker**: public companies holding SOL/BTC, cost basis against market
   value, risk score.
5. **Daily market recap generator**: a 60-second video or X thread from the day's data.

## Judging

- **Usefulness**: a real problem for a specific user. Would someone use it next week?
- **Coingecko data at work**: the data drives the product, and it's used well.
- **Execution**: works end to end, and a judge can run it from the README.
- **Solana integration**: onchain data, wallets, payments, programs, Actions or Blinks.
- **Design and demo**: clear UX and a clear 3-minute story.
- **Track lens**: is the insight original and accurate, and would people share it?

## Hard rules

- Coingecko API data must be a core part of the product.
- Must use Solana: Solana onchain data, or a wallet connect / signed transaction / payment / program.
- Built during the hackathon (from 1 Dec).
- **Never commit API keys.** Leaked keys or fabricated results disqualify the entry.
- Attribute Coingecko data wherever it is shown: https://brand.coingecko.com/resources/attribution-guide
- Not considered: slides or mock-ups without a working build; a Builder Kit recipe with a new skin;
  one-off articles (submit the tool that makes the report, with sample output).

## Submission checklist

- [ ] Live app or demo link
- [ ] Public GitHub repo
- [ ] Demo video, up to 3 minutes (YouTube, Loom or X), viewable by anyone with the link
- [ ] README: setup steps, `.env.example` (no real keys), "How Coingecko API is used",
      "How Solana is used", two to four screenshots or GIFs
- [ ] Coingecko attribution in the UI
- [ ] Submitted on the Superteam Earn listing before the deadline

## API access

- Free Analyst plan for registered builders until 31 Dec: 500k calls, 500 requests/min, REST and
  WebSocket, exclusive endpoints such as onchain megafilter. Webhooks are not included.
- Solana's onchain network ID is `solana`.

## Resources

- Builder Kit (reference builds per track): https://faint-thicket-5vqq.here.now/
- Tokenized stocks on Solana recipe (this track's example): https://faint-thicket-5vqq.here.now/recipes/rwa-analytics/
- API docs: https://docs.coingecko.com/
- Endpoint list: https://docs.coingecko.com/reference/endpoint-overview
- Onchain data: https://docs.coingecko.com/docs/querying-onchain-data
- REST and WebSocket: https://docs.coingecko.com/docs/data-delivery-methods
- SDKs (TypeScript, Python): https://docs.coingecko.com/docs/sdk
- Build with AI (MCP server, Docs MCP, Agent Skill): https://docs.coingecko.com/ai-integration
- Hackathon page, all tracks: https://superteam.fun/earn/hackathon/long-tail
- Builders Telegram group: https://t.me/+uEoXo_kXpe84NjM9

Claude Code setup from the listing:

```sh
npx skills add coingecko/skills -g -y
claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp
claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp
```
