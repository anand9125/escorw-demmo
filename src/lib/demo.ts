// Everything in this app is simulated. No RPC, no wallet, no program: just in-memory state.

export type Token = { mint: string; symbol: string; name: string; decimals: number; usd: number; test?: boolean };
export type Account = { address: string; label: string; sol: number; bal: Record<string, number> };
export type Offer = {
  id: string; maker: string; mintA: string; amountA: number; mintB: string; amountB: number; createdAt: number;
};
export type Activity = {
  id: string; kind: "make" | "take" | "cancel" | "mint" | "send" | "airdrop";
  text: string; at: number; sig: string; mine: boolean;
};
export type State = {
  tokens: Token[];
  accounts: Record<string, Account>;
  users: string[];           // the user's own demo wallets (Wallet 1, Wallet 2)
  bots: string[];            // simulated market makers
  offers: Offer[];
  activity: Activity[];
  connected: string | null;
  walletName: string | null;
  testCount: number;
};

export const PROGRAM_ID = "EscrowDemo7MockPrgm9xQeWvG816bUx9EPjHmaT23y";
export const CLUSTER = "devnet";
export const FEE_SOL = 0.000005;
export const RENT_SOL = 0.00289;

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function randomKey(len = 44) {
  let s = "";
  for (let i = 0; i < len; i++) s += B58[Math.floor(Math.random() * B58.length)];
  return s;
}
export const randomSig = () => randomKey(88);
export const short = (s: string, n = 4) => (s.length <= n * 2 + 1 ? s : `${s.slice(0, n)}…${s.slice(-n)}`);

export function formatAmount(n: number, max = 6) {
  if (!isFinite(n)) return "—";
  return n.toLocaleString("en-US", { maximumFractionDigits: max });
}
export function rate(a: number, b: number) {
  if (!a || !b) return "—";
  const r = b / a;
  return Number(r.toPrecision(6)).toLocaleString("en-US", { maximumFractionDigits: 9 });
}
export function roundNice(n: number) {
  if (n >= 100000) return Math.round(n / 1000) * 1000;
  if (n >= 1000) return Math.round(n / 10) * 10;
  if (n >= 10) return Math.round(n);
  if (n >= 1) return Math.round(n * 100) / 100;
  return Number(n.toPrecision(3));
}
export function timeAgo(t: number, now: number) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}

const BASE_TOKENS: Token[] = [
  { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", name: "USD Coin", decimals: 6, usd: 1 },
  { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", symbol: "BONK", name: "Bonk", decimals: 5, usd: 0.000021 },
  { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", symbol: "JUP", name: "Jupiter", decimals: 6, usd: 0.82 },
  { mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", symbol: "WIF", name: "dogwifhat", decimals: 6, usd: 1.84 },
];

export function makeOfferFor(maker: string, tokens: Token[]): Offer {
  const pool = tokens.filter((t) => !t.test);
  const a = pool[Math.floor(Math.random() * pool.length)];
  let b = pool[Math.floor(Math.random() * pool.length)];
  while (b.mint === a.mint) b = pool[Math.floor(Math.random() * pool.length)];
  const usdSize = 20 + Math.random() * 480;
  const amountA = roundNice(usdSize / a.usd);
  const amountB = roundNice((amountA * a.usd * (0.96 + Math.random() * 0.08)) / b.usd);
  return { id: randomKey(32), maker, mintA: a.mint, amountA, mintB: b.mint, amountB, createdAt: Date.now() };
}

export function seedState(): State {
  const tokens = BASE_TOKENS.map((t) => ({ ...t }));
  const [usdc, bonk, jup, wif] = tokens.map((t) => t.mint);
  const accounts: Record<string, Account> = {};
  const users = [randomKey(), randomKey()];
  accounts[users[0]] = { address: users[0], label: "Wallet 1", sol: 2.4813, bal: { [usdc]: 1000, [bonk]: 4_500_000, [jup]: 120 } };
  accounts[users[1]] = { address: users[1], label: "Wallet 2", sol: 1.0527, bal: { [usdc]: 400, [wif]: 150, [jup]: 300 } };
  const bots = Array.from({ length: 6 }, () => randomKey());
  bots.forEach((b, i) => {
    accounts[b] = { address: b, label: `Maker ${i + 1}`, sol: 5, bal: { [usdc]: 1e7, [bonk]: 1e12, [jup]: 1e7, [wif]: 1e7 } };
  });
  const now = Date.now();
  const offers: Offer[] = [
    { id: randomKey(32), maker: bots[0], mintA: bonk, amountA: 2_500_000, mintB: usdc, amountB: 52, createdAt: now - 1000 * 60 * 42 },
    { id: randomKey(32), maker: bots[1], mintA: jup, amountA: 150, mintB: usdc, amountB: 121.5, createdAt: now - 1000 * 60 * 31 },
    { id: randomKey(32), maker: bots[2], mintA: usdc, amountA: 200, mintB: wif, amountB: 110, createdAt: now - 1000 * 60 * 18 },
    { id: randomKey(32), maker: bots[3], mintA: wif, amountA: 40, mintB: jup, amountB: 88, createdAt: now - 1000 * 60 * 9 },
    { id: randomKey(32), maker: bots[4], mintA: usdc, amountA: 75, mintB: bonk, amountB: 3_600_000, createdAt: now - 1000 * 60 * 4 },
  ];
  return {
    tokens, accounts, users, bots, offers, connected: null, walletName: null, testCount: 0,
    activity: offers.slice().reverse().map((o) => ({
      id: randomKey(16), kind: "make" as const, at: o.createdAt, sig: randomSig(), mine: false,
      text: `${short(o.maker)} listed ${formatAmount(o.amountA)} ${sym(tokens, o.mintA)} for ${formatAmount(o.amountB)} ${sym(tokens, o.mintB)}`,
    })),
  };
}

export function sym(tokens: Token[], mint: string) {
  return tokens.find((t) => t.mint === mint)?.symbol ?? short(mint);
}
