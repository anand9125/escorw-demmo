"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  Activity, FEE_SOL, Offer, RENT_SOL, State, Token, formatAmount, makeOfferFor, randomKey, randomSig, seedState, short, sym,
} from "./demo";

export type Tx = { stage: "sign" | "confirm" | "done" | "error"; title: string; text?: string; sig?: string } | null;
export type Notice = { id: string; text: string } | null;

type Ctx = {
  s: State | null;
  now: number;
  tx: Tx;
  notice: Notice;
  me: string | null;
  connect: (walletName: string) => Promise<void>;
  disconnect: () => void;
  switchAccount: (addr: string) => void;
  reset: () => void;
  createOffer: (mintA: string, amountA: number, mintB: string, amountB: number) => Promise<boolean>;
  takeOffer: (id: string) => Promise<boolean>;
  cancelOffer: (id: string) => Promise<boolean>;
  mintTestTokens: () => Promise<boolean>;
  airdrop: () => Promise<boolean>;
  send: (mint: string, to: string, amount: number) => Promise<boolean>;
  importToken: (mint: string) => string | null;
  clearTx: () => void;
  clearNotice: () => void;
};

const C = createContext<Ctx | null>(null);
const KEY = "escrow-demo.v1";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<State | null>(null);
  const [tx, setTx] = useState<Tx>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [now, setNow] = useState(() => Date.now());
  const ref = useRef<State | null>(null);
  ref.current = s;

  // Load or seed on the client only.
  useEffect(() => {
    let st: State | null = null;
    try { const raw = localStorage.getItem(KEY); if (raw) st = JSON.parse(raw); } catch { /* ignore */ }
    setS(st && st.accounts && st.offers ? st : seedState());
  }, []);
  useEffect(() => {
    if (!s) return;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  }, [s]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);

  const update = useCallback((fn: (d: State) => void) => {
    setS((prev) => { if (!prev) return prev; const d = clone(prev); fn(d); return d; });
  }, []);

  const log = (d: State, a: Omit<Activity, "id" | "at">) => {
    d.activity.unshift({ ...a, id: randomKey(16), at: Date.now() });
    d.activity = d.activity.slice(0, 40);
  };

  // Simulated market: bots list offers, take each other's, and sometimes fill yours.
  useEffect(() => {
    if (!s) return;
    let stop = false;
    const tick = () => {
      if (stop) return;
      const d0 = ref.current;
      if (d0) {
        const roll = Math.random();
        const botOffers = d0.offers.filter((o) => d0.bots.includes(o.maker));
        const userOffers = d0.offers.filter((o) => d0.users.includes(o.maker) && Date.now() - o.createdAt > 15000);
        if (userOffers.length && roll < 0.3) {
          const o = userOffers[Math.floor(Math.random() * userOffers.length)];
          const taker = d0.bots[Math.floor(Math.random() * d0.bots.length)];
          update((d) => {
            const i = d.offers.findIndex((x) => x.id === o.id); if (i < 0) return;
            const m = d.accounts[o.maker];
            m.bal[o.mintB] = (m.bal[o.mintB] ?? 0) + o.amountB;
            m.sol += RENT_SOL;
            d.offers.splice(i, 1);
            log(d, { kind: "take", mine: true, sig: randomSig(),
              text: `${short(taker)} took your offer: you received ${formatAmount(o.amountB)} ${sym(d.tokens, o.mintB)}` });
          });
          setNotice({ id: randomKey(8), text: `Your offer was taken. You received ${formatAmount(o.amountB)} ${sym(d0.tokens, o.mintB)}.` });
        } else if (botOffers.length > 3 && (roll < 0.55 || botOffers.length > 9)) {
          const o = botOffers[Math.floor(Math.random() * botOffers.length)];
          const taker = d0.bots.filter((b) => b !== o.maker)[Math.floor(Math.random() * (d0.bots.length - 1))];
          update((d) => {
            d.offers = d.offers.filter((x) => x.id !== o.id);
            log(d, { kind: "take", mine: false, sig: randomSig(),
              text: `${short(taker)} took ${formatAmount(o.amountA)} ${sym(d.tokens, o.mintA)} for ${formatAmount(o.amountB)} ${sym(d.tokens, o.mintB)}` });
          });
        } else {
          const maker = d0.bots[Math.floor(Math.random() * d0.bots.length)];
          const o = makeOfferFor(maker, d0.tokens);
          update((d) => {
            d.offers.push(o);
            log(d, { kind: "make", mine: false, sig: randomSig(),
              text: `${short(maker)} listed ${formatAmount(o.amountA)} ${sym(d.tokens, o.mintA)} for ${formatAmount(o.amountB)} ${sym(d.tokens, o.mintB)}` });
          });
        }
      }
      timer = setTimeout(tick, 7000 + Math.random() * 9000);
    };
    let timer = setTimeout(tick, 6000);
    return () => { stop = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s === null]);

  /** Fake wallet approval + confirmation, then apply the change. */
  const run = useCallback(async (title: string, check: (d: State) => string | null, apply: (d: State) => string) => {
    const cur = ref.current;
    if (!cur || !cur.connected) return false;
    const err = check(cur);
    if (err) { setTx({ stage: "error", title, text: err }); return false; }
    setTx({ stage: "sign", title, text: `Approve in ${cur.walletName ?? "your wallet"}` });
    await wait(900 + Math.random() * 500);
    setTx({ stage: "confirm", title, text: "Confirming on devnet…" });
    await wait(1100 + Math.random() * 900);
    const latest = ref.current!;
    const err2 = check(latest);
    if (err2) { setTx({ stage: "error", title, text: err2 }); return false; }
    const sig = randomSig();
    let text = "";
    update((d) => { d.accounts[d.connected!].sol -= FEE_SOL; text = apply(d); });
    // apply runs inside setState; compute message from a dry run for display
    const dry = clone(latest); text = apply(dry);
    setTx({ stage: "done", title, text, sig });
    return true;
  }, [update]);

  const me = s?.connected ?? null;

  const value: Ctx = {
    s, now, tx, notice, me,
    clearTx: () => setTx(null),
    clearNotice: () => setNotice(null),
    connect: async (walletName) => {
      await wait(700);
      update((d) => { d.connected = d.users[0]; d.walletName = walletName; });
    },
    disconnect: () => update((d) => { d.connected = null; d.walletName = null; }),
    switchAccount: (addr) => update((d) => { d.connected = addr; }),
    reset: () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } setTx(null); setS(seedState()); },
    createOffer: (mintA, amountA, mintB, amountB) => run(
      "Create offer",
      (d) => {
        const a = d.accounts[d.connected!];
        if ((a.bal[mintA] ?? 0) < amountA) return `Not enough ${sym(d.tokens, mintA)}.`;
        if (a.sol < RENT_SOL + FEE_SOL) return "Not enough SOL for rent and fees.";
        return null;
      },
      (d) => {
        const a = d.accounts[d.connected!];
        a.bal[mintA] -= amountA; a.sol -= RENT_SOL;
        const o: Offer = { id: randomKey(32), maker: a.address, mintA, amountA, mintB, amountB, createdAt: Date.now() };
        d.offers.push(o);
        log(d, { kind: "make", mine: true, sig: randomSig(),
          text: `You listed ${formatAmount(amountA)} ${sym(d.tokens, mintA)} for ${formatAmount(amountB)} ${sym(d.tokens, mintB)}` });
        return `${formatAmount(amountA)} ${sym(d.tokens, mintA)} locked in the vault.`;
      },
    ),
    takeOffer: (id) => run(
      "Take offer",
      (d) => {
        const o = d.offers.find((x) => x.id === id);
        if (!o) return "This offer was just taken or cancelled.";
        if (o.maker === d.connected) return "You can't take your own offer.";
        if ((d.accounts[d.connected!].bal[o.mintB] ?? 0) < o.amountB) return `You need ${formatAmount(o.amountB)} ${sym(d.tokens, o.mintB)} to take this offer.`;
        return null;
      },
      (d) => {
        const i = d.offers.findIndex((x) => x.id === id); const o = d.offers[i];
        const me = d.accounts[d.connected!]; const mk = d.accounts[o.maker];
        me.bal[o.mintB] -= o.amountB; me.bal[o.mintA] = (me.bal[o.mintA] ?? 0) + o.amountA;
        mk.bal[o.mintB] = (mk.bal[o.mintB] ?? 0) + o.amountB; mk.sol += RENT_SOL;
        d.offers.splice(i, 1);
        if (d.users.includes(o.maker)) {
          log(d, { kind: "take", mine: true, sig: randomSig(), text: `${mk.label} received ${formatAmount(o.amountB)} ${sym(d.tokens, o.mintB)} from ${me.label}` });
        }
        log(d, { kind: "take", mine: true, sig: randomSig(),
          text: `You swapped ${formatAmount(o.amountB)} ${sym(d.tokens, o.mintB)} for ${formatAmount(o.amountA)} ${sym(d.tokens, o.mintA)}` });
        return `You received ${formatAmount(o.amountA)} ${sym(d.tokens, o.mintA)}.`;
      },
    ),
    cancelOffer: (id) => run(
      "Cancel offer",
      (d) => (d.offers.find((x) => x.id === id && x.maker === d.connected) ? null : "This offer is no longer open."),
      (d) => {
        const i = d.offers.findIndex((x) => x.id === id); const o = d.offers[i];
        const a = d.accounts[d.connected!];
        a.bal[o.mintA] = (a.bal[o.mintA] ?? 0) + o.amountA; a.sol += RENT_SOL;
        d.offers.splice(i, 1);
        log(d, { kind: "cancel", mine: true, sig: randomSig(), text: `You cancelled an offer and got back ${formatAmount(o.amountA)} ${sym(d.tokens, o.mintA)}` });
        return `${formatAmount(o.amountA)} ${sym(d.tokens, o.mintA)} refunded, rent returned.`;
      },
    ),
    mintTestTokens: () => run(
      "Mint test tokens",
      (d) => (d.accounts[d.connected!].sol < 0.01 ? "Not enough SOL for fees." : null),
      (d) => {
        const names: string[] = [];
        for (let k = 0; k < 2; k++) {
          const code = String.fromCharCode(65 + ((d.testCount * 2 + k) % 26)) + String.fromCharCode(65 + Math.floor((d.testCount * 2 + k) / 26) % 26);
          const t: Token = { mint: randomKey(), symbol: `TT${code}`, name: `Test Token ${code}`, decimals: 6, usd: 1, test: true };
          d.tokens.push(t);
          d.accounts[d.connected!].bal[t.mint] = 1000;
          names.push(t.symbol);
        }
        d.testCount += 1;
        d.accounts[d.connected!].sol -= 0.0058;
        log(d, { kind: "mint", mine: true, sig: randomSig(), text: `You minted 1,000 ${names[0]} and 1,000 ${names[1]}` });
        return `Minted 1,000 ${names[0]} and 1,000 ${names[1]}.`;
      },
    ),
    airdrop: () => run(
      "Airdrop 1 SOL",
      () => null,
      (d) => {
        d.accounts[d.connected!].sol += 1;
        log(d, { kind: "airdrop", mine: true, sig: randomSig(), text: "You received a 1 SOL devnet airdrop" });
        return "1 SOL added to your wallet.";
      },
    ),
    send: (mint, to, amount) => run(
      "Send tokens",
      (d) => {
        if (to === d.connected) return "That's your own address.";
        if ((d.accounts[d.connected!].bal[mint] ?? 0) < amount) return `Not enough ${sym(d.tokens, mint)}.`;
        return null;
      },
      (d) => {
        const a = d.accounts[d.connected!];
        a.bal[mint] -= amount;
        const r = d.accounts[to];
        if (r) r.bal[mint] = (r.bal[mint] ?? 0) + amount;
        log(d, { kind: "send", mine: true, sig: randomSig(), text: `You sent ${formatAmount(amount)} ${sym(d.tokens, mint)} to ${r?.label ?? short(to)}` });
        return `Sent ${formatAmount(amount)} ${sym(d.tokens, mint)} to ${r?.label ?? short(to)}.`;
      },
    ),
    importToken: (mint) => {
      const cur = ref.current;
      if (!cur || !cur.connected) return "Connect a wallet first.";
      if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint.trim())) return "That isn't a valid mint address.";
      const m = mint.trim();
      update((d) => {
        if (!d.tokens.find((t) => t.mint === m)) d.tokens.push({ mint: m, symbol: short(m), name: "Imported token", decimals: 6, usd: 1, test: true });
        const a = d.accounts[d.connected!];
        if (a.bal[m] === undefined) a.bal[m] = 0;
      });
      return null;
    },
  };

  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useDemo() {
  const v = useContext(C);
  if (!v) throw new Error("useDemo outside provider");
  return v;
}
