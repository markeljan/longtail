import type { WalletTradeRecord } from "../../src/lib/contracts";
import { WSOL_MINT } from "../../src/lib/wrapped";

/** Build a hand-specified swap for edge-case FIFO tests (amounts stated explicitly). */
export function swap(
  over: Partial<WalletTradeRecord> & {
    id: string;
    blockTimestamp: string;
    side: "buy" | "sell";
    token: string;
    tokenAmount: number;
    volumeUsd: number;
  },
): WalletTradeRecord {
  const { side, token, tokenAmount, ...rest } = over;
  const buy = side === "buy";
  return {
    poolAddress: `pool-${token}`,
    poolDex: "pumpswap",
    blockNumber: null,
    txHash: `tx-${over.id}`,
    txFromAddress: "wallet",
    kind: side,
    fromTokenAddress: buy ? WSOL_MINT : token,
    toTokenAddress: buy ? token : WSOL_MINT,
    fromTokenAmount: buy ? 1 : tokenAmount,
    toTokenAmount: buy ? tokenAmount : 1,
    priceFromUsd: null,
    priceToUsd: null,
    isAnomalous: false,
    ...rest,
  };
}
