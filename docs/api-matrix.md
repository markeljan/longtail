# CoinGecko & GeckoTerminal API Matrix (Solana Launchpad Survival)

Verified against live API responses on **2026-12-01 UTC** (without an API key in `.env`) and official CoinGecko documentation (`https://docs.coingecko.com/`). All saved response payloads live in [`fixtures/coingecko/`](../fixtures/coingecko/MANIFEST.json).

---

## 1. Base URLs, Authentication & Tier Behavior

| Tier / Host | Base URL | Auth Header (Recommended) | Query Fallback | Rate Limit & Quota | Verified Live Behavior (No Key) |
| --- | --- | --- | --- | --- | --- |
| **CoinGecko Public / Demo** | `https://api.coingecko.com/api/v3` | `x-cg-demo-api-key` | `x_cg_demo_api_key` | Demo key: **100 req/min**. Keyless: strict shared IP limit (~5 req/min before `429`, `Retry-After: 28-60`). | Core market endpoints (`/simple/price`, `/coins/markets`, `/coins/categories`) and `/onchain/networks/solana/{new_pools,trending_pools}` return `200 OK`. Other `/onchain/*` endpoints return `401` (`error_code: 401`). |
| **CoinGecko Analyst / Pro** | `https://pro-api.coingecko.com/api/v3` | `x-cg-pro-api-key` | `x_cg_pro_api_key` | Hackathon Analyst plan: **500 req/min**, **500,000 calls/month**, REST + WebSocket (`wss`). | Returns `401` with `{"status":{"error_code":10002,"error_message":"API Key Missing"}}` when unauthenticated. |
| **GeckoTerminal Public v2** | `https://api.geckoterminal.com/api/v2` | None (keyless) | None | Shared IP rate limit; bursts trigger `429` with `Retry-After: 0`. Spacing calls `>= 4.5s` (with `25-30s` backoff on `429`) succeeded cleanly. | `200 OK` for all non-Analyst onchain DEX, pool, OHLCV, trade, search, and token endpoints using the **exact same JSON:API schema** as `/api/v3/onchain/...`. Returns `401 Unauthorized` on Analyst+ endpoints (`megafilter`, `categories`, `top_holders`). |

### CoinGecko Error Codes (Official Docs + Verified)

- `10002`: Missing API Key (observed on `pro-api.coingecko.com` without key).
- `10005`: Plan Restricted (Analyst+ endpoint called on Basic/Demo plan).
- `10010`: Invalid API Key (Pro key sent to wrong host; must use `pro-api.coingecko.com`).
- `10011`: Invalid API Key (Demo key sent to wrong host; must use `api.coingecko.com`).
- `10014`: Invalid Query Parameter (`error_message` identifies invalid parameter).
- `429`: Rate Limit Exceeded (counts against per-minute rate limit, as do `4xx`/`5xx` calls; does not deduct monthly credits).

### Recommended Client Routing Strategy for This App

1. **When `COINGECKO_API_KEY` is present (Analyst/Pro mode)**: Use `https://pro-api.coingecko.com/api/v3` with header `x-cg-pro-api-key` (unlocks `/onchain/pools/megafilter`, `/onchain/categories`, `/top_holders`, `/holders_chart`, 500 req/min, and full historical OHLCV back to Sept 2021). Note: if a Demo key is supplied instead (`CG-...` tested against `api.coingecko.com` vs Pro), route `x-cg-demo-api-key` to `https://api.coingecko.com/api/v3`.
2. **When `COINGECKO_API_KEY` is absent (Keyless / Fixture-safe dev mode)**: Route `/onchain/*` data calls (except `/new_pools` & `/trending_pools` which also work on `api.coingecko.com`) to `https://api.geckoterminal.com/api/v2` (stripping the `/onchain` prefix), and core market calls (`/simple/price`, `/coins/markets`, `/coins/categories`) to `https://api.coingecko.com/api/v3`.

---

## 2. Complete Endpoint Matrix

> Note: On CoinGecko, onchain paths live under `/api/v3/onchain/...`. On GeckoTerminal v2, the identical path (without `/onchain`) lives under `/api/v2/...`.

| Path (relative to `/onchain` on CG or `/api/v2` on GT) | Purpose in Launchpad Survival | CG Public (No Key) | GT Public v2 (No Key) | Analyst+ Required? | Key Query Params & Limits | Primary Returned Fields |
| --- | --- | --- | --- | --- | --- | --- |
| `GET /networks/solana/dexes` | Discover all Solana DEX & launchpad IDs | `401` | **`200`** (40 DEXes) | No (Demo/GT) | `page` | `data[].id`, `attributes.name`, `links.next` |
| `GET /networks/solana/new_pools` | Stream newly launched Solana pools | **`200`** | **`200`** (20/page) | No | `include=base_token,quote_token,dex`, `page` | Pool prices, `pool_created_at`, `fdv_usd`, `market_cap_usd`, `reserve_in_usd`, `volume_usd`, `transactions`, `price_change_percentage`, `relationships` |
| `GET /networks/solana/pools` | Top active Solana pools by liquidity/volume | `401` | **`200`** (20/page) | No | `include=base_token,quote_token,dex`, `page`, `sort` | Same pool list schema as `new_pools` |
| `GET /networks/solana/trending_pools` | Currently trending Solana pools | **`200`** | **`200`** (20/page) | No | `include=base_token,quote_token,dex`, `duration`, `page` | Same pool list schema as `new_pools` |
| `GET /networks/solana/dexes/{dex}/pools` | Per-launchpad cohort pools (20/page) | `401` | **`200`** (20/page) | No | `include=base_token,quote_token,dex`, `page`, `sort` | Cohort pools scoped to exact launchpad DEX ID (`pump-fun`, `pumpswap`, `raydium-launchlab`, `letsbonk-fun`, `meteora-dbc`, etc.) |
| `GET /networks/solana/pools/{address}` | Full single-pool details + bonding graduation status | `—` | **`200`** | No | `include=base_token,quote_token,dex`, `include_volume_breakdown`, `include_composition` | Adds `pool_name`, `pool_fee_percentage`, `locked_liquidity_percentage`, and `launchpad_details` (on bonding-curve pools) |
| `GET /networks/solana/pools/{address}/info` | Base + quote token metadata for a pool | `—` | **`200`** | No | — | Array of `token` info objects (GT score, holders distribution, mint/freeze authority, socials, `launchpad_details`) |
| `GET /networks/solana/pools/{address}/ohlcv/{timeframe}` | Survival curve / price & volume decay over 7d / 30d | `401` | **`200`** | Partial (Basic/GT: 6mo; Analyst+: since Sept 2021) | `timeframe`: `day\|hour\|minute\|second`; `aggregate`; `limit` (max 1000); `before_timestamp`; `currency=usd\|token`; `token=base\|quote`; `include_empty_intervals` | `data.attributes.ohlcv_list`: `[[ts, o, h, l, c, vol], ...]` + `meta.base`, `meta.quote` |
| `GET /networks/solana/pools/{address}/trades` | Verify active trade liveness vs wash/zombie pools | `—` | **`200`** (up to 300) | No | `trade_volume_in_usd_greater_than` | `block_number`, `block_timestamp`, `tx_hash`, `tx_from_address`, `kind` (`buy\|sell`), token amounts, `volume_in_usd`, `is_anomalous` |
| `GET /networks/solana/tokens/{address}` | Token-level aggregated liquidity, supply & graduation | `401` | **`200`** | No | `include=top_pools` | `total_supply`, `normalized_total_supply`, `price_usd`, `fdv_usd`, `market_cap_usd`, `total_reserve_in_usd`, `volume_usd.h24`, `launchpad_details`, `relationships.top_pools` |
| `GET /networks/solana/tokens/{address}/info` | Token security, holders summary, dev holding & graduation | `401` | **`200`** | No | — | `gt_score`, `gt_score_details`, `gt_verified`, `categories`, `gt_category_ids`, `holders` (`count`, `distribution_percentage`), `mint_authority`, `freeze_authority`, `is_honeypot`, `is_nsfw`, `developer_address`, `developer_holding_percentage`, `launchpad_details`, socials |
| `GET /networks/solana/tokens/{address}/pools` | Cross-DEX pool lookup (bonding curve -> graduated AMM) | `—` | **`200`** (20/page) | No | `include=base_token,quote_token,dex`, `page` | All pools where token trades (maps `pump-fun` -> `pumpswap` / `meteora` / `raydium-clmm`, etc.) |
| `GET /simple/networks/solana/token_price/{addresses}` | Batch price, mcap, 24h vol & total reserve lookup | `—` | **`200`** | No | `include_market_cap=true`, `include_24hr_vol=true`, `include_24hr_price_change=true`, `include_total_reserve_in_usd=true` | Maps of `address -> value` for `token_prices`, `market_cap_usd`, `h24_volume_usd`, `h24_price_change_percentage`, `total_reserve_in_usd` |
| `GET /search/pools` | Search Solana pools by symbol, name, or mint | `—` | **`200`** | No | `query`, `network=solana`, `include`, `page` | Matching pool list with standard pool attributes |
| `GET /pools/megafilter` | **Cohort screening across launchpads, age, liquidity & checks** | `401` | `401` | **YES (Analyst+)** | `networks=solana`, `dexes`, `sort=pool_created_at_desc` (24 sort modes), `pool_created_hour_min/max`, `reserve_in_usd_min/max`, `fdv_usd_min/max`, `h24_volume_usd_min/max`, `tx_count_min/max`, `buys_min/max`, `sells_min/max`, `checks` (`good_gt_score\|on_coingecko\|has_social`), `include` | 20 pools/page matching cohort age & liquidity filters (`no_honeypot` check is not supported on Solana per docs) |
| `GET /categories` | Onchain category taxonomy (e.g. `pump-fun`, `boopfun-launchpad`) | `401` | `401` | **YES (Analyst+)** | `page` (50/page), `sort` | Category IDs, names, volume change metrics |
| `GET /categories/{category_id}/pools` | Pools tagged under an onchain category | `—` | `—` | **YES (Analyst+)** | `include`, `page`, `sort` | 20 pools/page for category ID |
| `GET /networks/solana/tokens/{address}/top_holders` | Detailed top-N wallet concentration & optional PnL | `401` | `401` | **YES (Analyst+)** | `holders` (max **40** on Solana; 50 elsewhere), `include_pnl_details` | `rank`, `address`, `label`, `amount`, `percentage`, `value`, `explorer_url`, optional PnL fields |
| `GET /networks/solana/tokens/{address}/holders_chart` | Historical holder count curve (7d / 30d / max) | `—` | `—` | **YES (Analyst+)** | `days=7\|30\|max` | Time-series holder counts (Beta) |

### Core CoinGecko v3 Endpoints (Non-Onchain, Keyless `200 OK`)

| Endpoint (`https://api.coingecko.com/api/v3/...`) | Purpose | Live Status (No Key) | Notes |
| --- | --- | --- | --- |
| `GET /simple/price?ids=solana&vs_currencies=usd` | SOL spot USD price | **`200 OK`** | Returned `{"solana":{"usd":72.23}}` |
| `GET /coins/markets?vs_currency=usd&ids=solana` | SOL market cap, FDV, 24h volume | **`200 OK`** | Standard coin market array |
| `GET /coins/categories?order=market_cap_desc` | Macro sector context (782 categories) | **`200 OK`** | Includes `solana-meme-coins`, `pump-fun`, `launchpad`, `ai-agent-launchpad` |

---

## 3. Verified Solana Launchpads & DEX Taxonomy

Live call to `GET /networks/solana/dexes?page=1` (`gt-solana-dexes-page1.json`) returned **40 Solana DEX IDs** (`links.next: null`, single page). Probing per-DEX pools and `token/info` across candidates yielded these verified launchpads and graduation venues:

### Active Launchpads & Bonding Curves (Observed with Live Pools)

| DEX ID (`relationships.dex.data.id`) | Display Name | Probed Pools | Observed `pool_created_at` Range (UTC) | `launchpad_details` on Token Info? | Address / Quote / Graduation Pattern |
| --- | --- | --- | --- | --- | --- |
| `pump-fun` | Pump.fun | 20 | `2026-11-24T15:41:16Z` .. `2026-12-01T19:41:37Z` | Yes (`75.13%` incomplete sample) | Bonding curve; mints typically end in `pump`; graduates to `pumpswap` (historically `raydium`). `mint_authority`, `freeze_authority`, `developer_address` populated. |
| `pumpswap` | PumpSwap | 20 | `2026-10-07T01:44:30Z` .. `2026-12-01T18:28:17Z` | Yes (`100%`, `completed: true` on `CLAUDIA`) | Official Pump.fun graduated AMM; `migrated_destination_pool_address` points directly to the `pumpswap` pool (`Fe7bpD...`). |
| `raydium-launchlab` | Raydium Launchlab | 20 | `2026-12-01T01:08:17Z` .. `2026-12-01T22:43:51Z` | Yes (`12.77%` incomplete sample) | Raydium native launchpad; pairs include `SOL`, `JUP`, etc. (`mint_authority`/`developer_address` were `null` on sample). |
| `letsbonk-fun` | letsbonk.fun | 20 | `2026-12-01T12:40:47Z` .. `2026-12-01T19:53:54Z` | Yes (`0.16%` incomplete sample) | Mints typically end in `bonk`; pairs include `Bonk`, `SOL`, `USD1`; `developer_address` & `mint/freeze_authority` populated. |
| `meteora-dbc` | Meteora DBC | 20 | `2026-11-30T22:42:14Z` .. `2026-12-01T22:37:22Z` | Yes (`100%`, `completed: true` sample) | Meteora Dynamic Bonding Curve (shared infra used by multiple launchpad frontends); graduated sample points to `migrated_destination_pool_address`. |
| `meteora-damm-v2` | Meteora DAMM V2 | 20 | `2026-05-01T00:00:07Z` .. `2026-12-01T22:31:10Z` | N/A (AMM destination) | Graduated AMM venue (hosts `meteora-dbc` migrations alongside standard DAMM V2 pairs like `SOL / USDC`). |
| `bags-fm` | Bags.fm | 20 | `2026-05-06T01:34:00Z` .. `2026-12-01T19:48:34Z` | Yes (`2.42%` incomplete sample) | Mints typically end in `BAGS`; `developer_address` & `mint/freeze_authority` populated. (Note: sample `gt_category_ids` was `["pump-fun"]`, proving category tags are noisy and `relationships.dex.data.id` is authoritative.) |
| `moonshot` | Moonshot | 20 | `2026-04-21T12:21:03Z` .. `2026-12-01T17:01:53Z` | Yes (`26.17%` incomplete sample) | Mints end in `moon`; pairs include `USDC` and `SOL`. |
| `moonit` | Moonit | 20 | `2025-12-26T02:50:59Z` .. `2026-12-01T18:03:22Z` | Likely (same `moon` suffix cohort) | Mints end in `moon`. |
| `stonkfun` | StonkFun | 20 | `2026-09-29T19:42:00Z` .. `2026-12-01T21:51:19Z` | Not probed individually | Active in both `new_pools` and per-DEX pools; pairs include `STONK` and `SOL`. |
| `boop-fun` | Boop.fun | 4 | `2025-05-01T14:52:05Z` .. `2025-05-02T10:01:40Z` | Yes (`2.83%` incomplete sample) | Mints end in `boop`; `gt_category_ids` includes `boopfun-launchpad`; mostly inactive since May 2025. |
| `daos-fun` | Daos.fun | 1 | `2025-03-13T13:57:35Z` | Not probed individually | Mints end in `daos`; 1 active pool observed. |
| `virtuals-solana` | Virtuals (Solana) | 1 | `gt-dex-virtuals-solana-pools.json` | Not probed individually | Mints end in `virt`, quoted against Virtuals token. |
| `printr-v2` | Printr V2 | 1 | `2026-04-23T23:41:40Z` | Not probed individually | Mints end in `brrr`. |

### Launchpad DEX IDs Returning `0` Pools in Top-Pools Probe

The following exist in `networks/solana/dexes` (`gt-solana-dexes-page1.json`) and returned `200 OK` with `{"data":[]}`:
- `heaven` (Heaven)
- `clanker-solana` (Clanker (Solana))
- `wavebreak` (Wavebreak)
- `token-mill` (Token Mill)
- `memefun` (Meme.fun)

*(Other DEX IDs in the 40-item list: classic/graduated AMMs & routers such as `raydium`, `raydium-clmm`, `orca`, `meteora`, `meteora-dlmm-pro`, `fluxbeam`, `dexlab`, `saros-amm`, `saros-dlmm`, `byreal`, `pancakeswap-v3-solana`, `defituna`, `humidifi`, `manifest`, `zerofi`, `hadron`, `jup-lend-amm`, `deepswap`, `easya-kickstart`, `zora`, `metadao`.)*

---

## 4. Exact Observed Schema & Field Paths

### A. Pool List Item (`new_pools`, `pools`, `trending_pools`, `dexes/{dex}/pools`, `megafilter`)

- **Identifiers & Launchpad attribution**:
  - `data[i].id` (e.g. `"solana_Fe7bpDYCs74GqiCUF14HwgUMToPKV1d9mDYVX5BTohFr"`)
  - `data[i].attributes.address` (Solana pool address)
  - `data[i].attributes.name` (e.g. `"CLAUDIA / SOL"`)
  - `data[i].relationships.dex.data.id` (**Launchpad / DEX ID**, e.g. `"pump-fun"`, `"pumpswap"`, `"letsbonk-fun"`)
  - `data[i].relationships.base_token.data.id` (prefix `"solana_"` + mint address)
  - `data[i].relationships.quote_token.data.id`
- **Cohort Age**:
  - `data[i].attributes.pool_created_at` (ISO-8601 UTC string, e.g. `"2026-10-07T01:44:30Z"`)
- **Valuation & Liquidity** (strings in JSON, parse as decimal/number; `market_cap_usd` is `null` for unverified/most bonding-curve tokens):
  - `data[i].attributes.reserve_in_usd` (string, e.g. `"555023.5163"` or `"0.0"`)
  - `data[i].attributes.fdv_usd` (string, e.g. `"12376057.47865"`)
  - `data[i].attributes.market_cap_usd` (string or `null`)
- **Prices**:
  - `data[i].attributes.base_token_price_usd`
  - `data[i].attributes.base_token_price_native_currency`
  - `data[i].attributes.base_token_price_quote_token`
  - `data[i].attributes.quote_token_price_usd`, `quote_token_price_native_currency`, `quote_token_price_base_token`
- **Price Change, Volume & Transactions** (windows: `m5`, `m15`, `m30`, `h1`, `h6`, `h24`):
  - `data[i].attributes.price_change_percentage.{m5|m15|m30|h1|h6|h24}` (string)
  - `data[i].attributes.volume_usd.{m5|m15|m30|h1|h6|h24}` (string)
  - `data[i].attributes.transactions.{m5|m15|m30|h1|h6|h24}` -> `{ buys, sells, buyers, sellers, unique_traders }` (integers)

### B. Single Pool Detail Extras (`GET /networks/solana/pools/{address}`)

Adds on `data.attributes`:
- `pool_name`, `pool_fee_percentage` (nullable), `locked_liquidity_percentage` (string, e.g. `"100.0"`)
- `launchpad_details` (present on bonding-curve pools; omitted on graduated AMM pools — read `launchpad_details` from `/tokens/{address}` or `/tokens/{address}/info` when tracking graduated tokens!)

### C. OHLCV Candles (`GET /networks/solana/pools/{address}/ohlcv/{day|hour|minute}`)

- `data.attributes.ohlcv_list`: array of `[timestamp_sec, open, high, low, close, volume_usd]` (numbers, newest first).
- `meta.base` & `meta.quote`: `{ name, symbol, coingecko_coin_id, address }`.
- Observed range: 56 daily candles for 56-day-old `CLAUDIA / SOL` (`gt-ohlcv-day-graduated.json`), 8 daily candles for 7-day-old `$Fusion / SOL` (`gt-ohlcv-day-bonding.json`).

### D. Token Market Data (`GET /networks/solana/tokens/{address}`)

- `data.attributes`: `address`, `name`, `symbol`, `decimals`, `image_url`, `coingecko_coin_id`, `total_supply`, `normalized_total_supply`, `price_usd`, `fdv_usd`, `market_cap_usd`, `total_reserve_in_usd`, `volume_usd.h24`, `launchpad_details`.
- `data.relationships.top_pools.data[]`: top pools for the token.

### E. Token Info, Security, Holders & Graduation (`GET /networks/solana/tokens/{address}/info`)

Available **keyless via GeckoTerminal** (and via Demo/Pro on CoinGecko):
- **Graduation status**:
  - `data.attributes.launchpad_details`:
    - `graduation_percentage`: `number` (`0`..`100`)
    - `completed`: `boolean`
    - `completed_at`: `string | null` (ISO-8601 UTC)
    - `migrated_destination_pool_address`: `string | null`
- **Holder summary (Beta)**:
  - `data.attributes.holders.count`: `integer`
  - `data.attributes.holders.distribution_percentage`: `{ top_10, 11_20, 21_40, rest }` (strings, Solana-specific buckets; `11_20` / `21_40` may be `null` when holder count is very small)
  - `data.attributes.holders.last_updated`: ISO-8601 UTC string
- **Security & Creator Risk**:
  - `mint_authority`: `"no" | "yes" | null` (null on Launchlab/Moonshot/Boop.fun samples)
  - `freeze_authority`: `"no" | "yes" | null`
  - `is_honeypot`: `"unknown" | ...` (GoPlus/De.Fi honeypot scan does not cover Solana)
  - `is_nsfw`: `boolean`
  - `developer_address`: `string | null`
  - `developer_holding_percentage`: `string | null`
- **Quality & Metadata**:
  - `gt_score` (number `0..100`), `gt_score_details` (`{ pool, transaction, creation, info, holders }`), `gt_verified` (boolean)
  - `categories`, `gt_category_ids`, `websites`, `twitter_handle`, `telegram_handle`, `discord_url`, `description`, `image.{thumb,small,large}`, `banner_image_url`.

### F. Present Without Key (via GT v2) vs. Gated on Analyst+ Key

- **Available now without a key**:
  - Full Solana DEX taxonomy (40 DEXes), `new_pools`, `trending_pools`, `top_pools`, per-DEX `pools` (20/page), single `pools/{addr}` + `/info` + `/trades`, `ohlcv/{day,hour,minute}` (up to 6 months), `tokens/{addr}`, `tokens/{addr}/info` (including `launchpad_details`, `holders.count` + `distribution_percentage`, `gt_score`, `mint_authority`, `freeze_authority`, `developer_holding_percentage`), `tokens/{addr}/pools`, `simple/networks/solana/token_price`, `search/pools`, plus CoinGecko `/simple/price`, `/coins/markets`, `/coins/categories`.
- **Strictly gated on Analyst+ (`COINGECKO_API_KEY` on `pro-api.coingecko.com`)**:
  - `/onchain/pools/megafilter` (server-side filtering by `dexes`, `pool_created_hour_min/max`, `reserve_in_usd_min`, `tx_count_min`, `sort=pool_created_at_desc` — crucial for building unbiased 7d/30d cohorts without relying only on top-20 pools per DEX).
  - `/onchain/networks/solana/tokens/{address}/top_holders` (top 40 individual wallet addresses, labels, USD values, and optional PnL).
  - `/onchain/networks/solana/tokens/{address}/holders_chart` (7d/30d/max holder-count time series).
  - `/onchain/categories` & `/onchain/categories/{category_id}/pools`.
  - Deep OHLCV history beyond 6 months (back to Sept 2021) + CoinGecko WebSocket real-time streams (`OnchainOHLCV`, `OnchainTrade`, `OnchainPoolStats`, `OnchainSimpleTokenPrice`) + 500 req/min throughput.

---

## 5. CoinGecko Attribution Requirements

Per `https://brand.coingecko.com/resources/attribution-guide` (required by hackathon rules wherever CoinGecko or GeckoTerminal data is displayed):

- **Text Attribution** (must be visible near the data — above or below charts/tables):
  - For market data: `"Data provided by CoinGecko"` / `"Powered by CoinGecko API"` / `"Source: CoinGecko"`
  - For onchain DEX data: `"On-chain data provided by GeckoTerminal"` / `"Powered by CoinGecko API"`
- **Logo + Hyperlink Attribution**:
  - Download official SVG/PNG logos from the CoinGecko Brand Kit (do **not** alter logos or hotlink sample guideline images).
  - Link visibly to `https://www.coingecko.com` or `https://www.coingecko.com/en/api` (or `https://www.geckoterminal.com` for GeckoTerminal-attributed onchain panels); optional UTM params: `?utm_source=<projectname>&utm_medium=referral`.
- **Don'ts**:
  - Do not remove, obscure, or alter logos/attribution.
  - Do not imply partnership or endorsement (e.g., avoid `"We partner with CoinGecko"`).
