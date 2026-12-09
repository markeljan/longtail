import { redirect } from "next/navigation";

export default async function LegacyWalletPeriodRedirect({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = await params;
  redirect(`/wallet/${encodeURIComponent(address)}`);
}
