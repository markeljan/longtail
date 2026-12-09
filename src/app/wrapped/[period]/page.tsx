import { redirect } from "next/navigation";

export default async function LegacyWrappedPeriodRedirect() {
  redirect("/");
}
