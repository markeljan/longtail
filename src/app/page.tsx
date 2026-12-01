export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-6 py-12">
      <header className="space-y-4 border-b border-border-hairline pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-status-surviving">
          Solana Onchain Research
        </p>
        <h1 className="font-display text-4xl font-semibold tracking-tight text-text-primary sm:text-5xl">
          Launchpad Survival
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-text-secondary">
          Following Solana token launches from pool creation to day 7 and day 30
          liquidity survival across launchpads.
        </p>
      </header>

      <section className="my-12 grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-border-hairline bg-bg-surface p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Thriving
          </div>
          <div className="font-numeric mt-2 text-2xl font-semibold text-status-thriving">
            —
          </div>
        </div>
        <div className="rounded-lg border border-border-hairline bg-bg-surface p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Surviving
          </div>
          <div className="font-numeric mt-2 text-2xl font-semibold text-status-surviving">
            —
          </div>
        </div>
        <div className="rounded-lg border border-border-hairline bg-bg-surface p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Zombie
          </div>
          <div className="font-numeric mt-2 text-2xl font-semibold text-status-zombie">
            —
          </div>
        </div>
        <div className="rounded-lg border border-border-hairline bg-bg-surface p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Dead
          </div>
          <div className="font-numeric mt-2 text-2xl font-semibold text-status-dead">
            —
          </div>
        </div>
      </section>

      <footer className="border-t border-border-hairline pt-6 text-xs text-text-muted">
        Market data powered by{" "}
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noopener noreferrer"
          className="text-text-secondary underline decoration-border-strong underline-offset-4 hover:text-text-primary"
        >
          CoinGecko
        </a>
        .
      </footer>
    </main>
  );
}
