"use client";
import { useMemo, useState } from "react";
import Icon from "@/components/Icon";
import WalletButton, { WalletModal } from "@/components/Wallet";
import Toasts from "@/components/Toasts";
import { useDemo } from "@/lib/store";
import { Offer, PROGRAM_ID, State, formatAmount, rate, short, sym, timeAgo } from "@/lib/demo";

const busy = (stage?: string) => stage === "sign" || stage === "confirm";
const initials = (s: string) => s.replace(/^TT/, "").slice(0, 3).toUpperCase();
const parseAmt = (v: string) => { const n = Number(v.replace(/,/g, "")); return isFinite(n) && n > 0 ? n : 0; };
const cleanAmt = (v: string) => v.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");

export default function Page() {
  const { s, me } = useDemo();
  const [modal, setModal] = useState(false);
  const [tab, setTab] = useState<"create" | "faucet" | "send">("create");
  const openOffers = s?.offers.length;
  const mine = s && me ? s.offers.filter((o) => o.maker === me).length : null;

  return (
    <>
      <div className="demo-bar"><span className="tag">Demo</span> <span><b>Simulated data.</b> Wallet, balances, offers and transactions are all mocked; nothing touches the chain.</span></div>
      <header className="top">
        <div className="wrap">
          <a className="brand" href="#"><span className="logo"><Icon name="swap" size={16} /></span>Escrow</a>
          <nav className="nav" aria-label="Main">
            <a className="on" href="#trade">Trade</a>
            <a href="#how">How it works</a>
            <a href="#activity">Activity</a>
          </nav>
          <div className="right">
            <div className="net"><span className="dot" />Solana devnet</div>
            <WalletButton onConnect={() => setModal(true)} />
          </div>
        </div>
      </header>

      <main className="wrap">
        <section className="hero">
          <div>
            <p className="eyebrow">Peer-to-peer · Non-custodial · Atomic</p>
            <h1>Swap any token.<span>Trust no one.</span></h1>
            <p className="lede">Lock tokens in a vault only the program can open. Anyone who pays your price gets them in one atomic transaction. Cancel any time for a full refund.</p>
          </div>
          <div className="stats" aria-label="Market stats">
            <div><div className="k">Open offers</div><div className="v">{openOffers ?? "—"}</div></div>
            <div><div className="k">Your offers</div><div className="v">{mine ?? "—"}</div></div>
            <div><div className="k">Program</div><div className="v small">{short(PROGRAM_ID)}</div></div>
          </div>
        </section>

        <div className="grid" id="trade">
          <section className="card" aria-label="Actions">
            <div className="tabs" role="tablist">
              {([["create", "Create offer"], ["faucet", "Faucet"], ["send", "Send"]] as const).map(([k, l]) => (
                <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
              ))}
            </div>
            {tab === "create" && <CreateOffer onConnect={() => setModal(true)} />}
            {tab === "faucet" && <Faucet onConnect={() => setModal(true)} />}
            {tab === "send" && <Send onConnect={() => setModal(true)} />}
          </section>
          <div className="side">
            <OrderBook onConnect={() => setModal(true)} />
            <ActivityFeed />
          </div>
        </div>

        <section className="how" id="how" aria-label="How it works">
          <div><span className="k">01</span><h3>Lock</h3><p>The maker deposits Token A into a vault owned by a program address. It has no private key, so nobody can move the tokens outside the program’s rules.</p></div>
          <div><span className="k">02</span><h3>Swap</h3><p>A taker pays the asking price in Token B. Both transfers happen in one transaction: either both sides are paid, or nothing happens.</p></div>
          <div><span className="k">03</span><h3>Or cancel</h3><p>Until someone takes it, the maker can cancel and get every token back. Temporary accounts close and their rent is refunded.</p></div>
        </section>
        <footer className="foot">
          <span>Built on Solana with Anchor · devnet · demo build with simulated data</span>
          <span className="mono">{PROGRAM_ID}</span>
        </footer>
      </main>
      <WalletModal open={modal} onClose={() => setModal(false)} />
      <Toasts />
    </>
  );
}

function held(s: State, me: string) {
  const a = s.accounts[me];
  return s.tokens.filter((t) => a.bal[t.mint] !== undefined);
}

function TokenSelect({ s, value, onChange, label, list }: { s: State; value: string; onChange: (v: string) => void; label: string; list: State["tokens"] }) {
  return (
    <select className="tok" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select</option>
      {list.map((t) => <option key={t.mint} value={t.mint}>{t.symbol}</option>)}
      {value && !list.find((t) => t.mint === value) && <option value={value}>{sym(s.tokens, value)}</option>}
    </select>
  );
}

function CreateOffer({ onConnect }: { onConnect: () => void }) {
  const { s, me, tx, createOffer } = useDemo();
  const [a, setA] = useState(""); const [mintA, setMintA] = useState("");
  const [b, setB] = useState(""); const [mintB, setMintB] = useState("");
  if (!s) return <div className="pane"><div className="skel"><div /><div /><div /></div></div>;
  const giveList = me ? held(s, me).filter((t) => (s.accounts[me].bal[t.mint] ?? 0) > 0) : s.tokens;
  const balA = me && mintA ? s.accounts[me].bal[mintA] ?? 0 : null;
  const amtA = parseAmt(a), amtB = parseAmt(b);
  let err = "";
  if (me) {
    if (mintA && mintB && mintA === mintB) err = "Pick two different tokens.";
    else if (balA !== null && amtA > balA) err = `You only have ${formatAmount(balA)} ${sym(s.tokens, mintA)}.`;
  }
  const ready = me && mintA && mintB && amtA > 0 && amtB > 0 && !err;

  return (
    <div className="pane">
      <div className="box">
        <div className="lbl"><label htmlFor="give">You give</label>
          {balA !== null && <button onClick={() => setA(String(balA))}>Balance {formatAmount(balA)} · Max</button>}</div>
        <div className="line">
          <input id="give" inputMode="decimal" placeholder="0" value={a} onChange={(e) => setA(cleanAmt(e.target.value))} />
          <TokenSelect s={s} label="Token you give" value={mintA} onChange={setMintA} list={giveList} />
        </div>
        <div className="hint">Locked in the vault until taken or cancelled</div>
      </div>
      <div className="flipwrap">
        <button className="flip" aria-label="Swap sides" onClick={() => { setA(b); setB(a); setMintA(mintB); setMintB(mintA); }}><Icon name="flip" size={16} /></button>
      </div>
      <div className="box">
        <div className="lbl"><label htmlFor="recv">You receive</label></div>
        <div className="line">
          <input id="recv" inputMode="decimal" placeholder="0" value={b} onChange={(e) => setB(cleanAmt(e.target.value))} />
          <TokenSelect s={s} label="Token you receive" value={mintB} onChange={setMintB} list={s.tokens} />
        </div>
        <div className="hint">Paid to you when someone takes the offer</div>
      </div>
      <div className="summary">
        <div><span>Price</span><b className="mono">{amtA && amtB && mintA && mintB ? `1 ${sym(s.tokens, mintA)} = ${rate(amtA, amtB)} ${sym(s.tokens, mintB)}` : "—"}</b></div>
        <div><span>Escrow fee</span><b>None</b></div>
        <div><span>Rent deposit</span><b>Refunded on close</b></div>
      </div>
      {err && <div className="err"><Icon name="alert" size={14} />{err}</div>}
      {!me ? (
        <button className="btn solid wide" onClick={onConnect}>Connect wallet</button>
      ) : (
        <button className="btn solid wide" disabled={!ready || busy(tx?.stage)} onClick={async () => {
          if (await createOffer(mintA, amtA, mintB, amtB)) { setA(""); setB(""); }
        }}>
          {busy(tx?.stage) ? "Waiting for wallet…" : !mintA || !mintB ? "Select tokens" : !amtA || !amtB ? "Enter amounts" : "Create offer"}
        </button>
      )}
    </div>
  );
}

function Faucet({ onConnect }: { onConnect: () => void }) {
  const { s, me, tx, mintTestTokens, airdrop, importToken } = useDemo();
  const [mint, setMint] = useState(""); const [msg, setMsg] = useState("");
  if (!s) return null;
  const list = me ? held(s, me) : [];
  return (
    <div className="pane">
      <p className="info">Mint two fresh devnet tokens to your wallet, 1,000 of each, so you can try the escrow. Need SOL for fees? Use the airdrop button.</p>
      {!me ? <button className="btn solid wide" onClick={onConnect}>Connect wallet</button> : (
        <div className="btnrow">
          <button className="btn solid wide" disabled={busy(tx?.stage)} onClick={mintTestTokens}><Icon name="drop" size={16} />Mint test tokens</button>
          <button className="btn wide" disabled={busy(tx?.stage)} onClick={airdrop}>Airdrop 1 SOL</button>
        </div>
      )}
      {list.length === 0 ? <p className="empty-note">No tokens yet.</p> : (
        <ul className="toklist">
          <li><span className="avatar">SOL</span><span className="name">Solana<small>native</small></span><span className="amt">{formatAmount(s.accounts[me!].sol, 4)}</span></li>
          {list.map((t) => (
            <li key={t.mint}>
              <span className="avatar">{initials(t.symbol)}</span>
              <span className="name">{t.symbol}<small>{short(t.mint)}</small></span>
              <span className="amt">{formatAmount(s.accounts[me!].bal[t.mint] ?? 0)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flabel"><label htmlFor="imp">Import a token by mint address</label></div>
      <div className="row-in">
        <input id="imp" className="input mono" placeholder="Mint address" value={mint} onChange={(e) => { setMint(e.target.value); setMsg(""); }} />
        <button className="btn" disabled={!mint.trim()} onClick={() => { const e = importToken(mint); if (e) setMsg(e); else { setMint(""); setMsg("Token added."); } }}>Add</button>
      </div>
      {msg && <p className="empty-note" style={{ margin: "10px 0 0", fontSize: 13 }}>{msg}</p>}
    </div>
  );
}

function Send({ onConnect }: { onConnect: () => void }) {
  const { s, me, tx, send } = useDemo();
  const [mint, setMint] = useState(""); const [to, setTo] = useState(""); const [amt, setAmt] = useState("");
  if (!s) return null;
  const list = me ? held(s, me).filter((t) => (s.accounts[me].bal[t.mint] ?? 0) > 0) : [];
  const other = me ? s.users.find((u) => u !== me) : undefined;
  const bal = me && mint ? s.accounts[me].bal[mint] ?? 0 : 0;
  const n = parseAmt(amt);
  const validTo = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(to.trim());
  const err = mint && n > bal ? `You only have ${formatAmount(bal)} ${sym(s.tokens, mint)}.` : to && !validTo ? "That isn't a valid wallet address." : "";
  return (
    <div className="pane">
      <p className="info">Send tokens to another wallet, for example Token B to a second wallet so it can take your offer.</p>
      <div className="flabel"><label htmlFor="stok">Token</label></div>
      <select id="stok" className="fselect" value={mint} onChange={(e) => setMint(e.target.value)}>
        <option value="">Select a token</option>
        {list.map((t) => <option key={t.mint} value={t.mint}>{t.symbol} · {formatAmount(s.accounts[me!].bal[t.mint])}</option>)}
      </select>
      <div className="flabel"><label htmlFor="sto">Recipient</label>
        {other && <button onClick={() => setTo(other)}>Use {s.accounts[other].label}</button>}</div>
      <input id="sto" className="input mono" placeholder="Wallet address" value={to} onChange={(e) => setTo(e.target.value.trim())} />
      <div className="flabel"><label htmlFor="samt">Amount</label>
        {mint && <button onClick={() => setAmt(String(bal))}>Max {formatAmount(bal)}</button>}</div>
      <input id="samt" className="input mono" inputMode="decimal" placeholder="0" value={amt} onChange={(e) => setAmt(cleanAmt(e.target.value))} />
      {err && <div className="err"><Icon name="alert" size={14} />{err}</div>}
      {!me ? <button className="btn solid wide" onClick={onConnect}>Connect wallet</button> : (
        <button className="btn solid wide" disabled={!mint || !validTo || !n || !!err || busy(tx?.stage)}
          onClick={async () => { if (await send(mint, to.trim(), n)) setAmt(""); }}>
          {busy(tx?.stage) ? "Waiting for wallet…" : <><Icon name="send" size={16} />Send</>}
        </button>
      )}
    </div>
  );
}

function OrderBook({ onConnect }: { onConnect: () => void }) {
  const { s, me, tx, now, takeOffer, cancelOffer } = useDemo();
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const [spin, setSpin] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const rows: Offer[] = useMemo(() => {
    if (!s) return [];
    const list = filter === "mine" && me ? s.offers.filter((o) => o.maker === me) : s.offers;
    return list.slice().sort((x, y) => y.createdAt - x.createdAt);
  }, [s, filter, me]);
  const mineCount = s && me ? s.offers.filter((o) => o.maker === me).length : 0;

  const act = async (o: Offer, fn: (id: string) => Promise<boolean>) => { setPending(o.id); await fn(o.id); setPending(null); };

  return (
    <section className="card" aria-label="Order book">
      <div className="bookhead">
        <h2>Order book</h2>
        <div className="ctl">
          <div className="seg" role="group" aria-label="Filter offers">
            <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All{s && <span className="c">({s.offers.length})</span>}</button>
            <button aria-pressed={filter === "mine"} disabled={!me} onClick={() => setFilter("mine")}>Mine{me && <span className="c">({mineCount})</span>}</button>
          </div>
          <button className="btn icon" aria-label="Refresh offers" disabled={!s} onClick={() => setSpin((n) => n + 1)}>
            <span key={spin} className={spin ? "spin" : ""} style={{ display: "grid" }}><Icon name="refresh" size={16} /></span>
          </button>
        </div>
      </div>
      <div className="cols"><span>Offering</span><span>Asking</span><span>Price</span><span>Maker</span><span>Action</span></div>
      {!s ? <div className="skel" aria-label="Loading offers"><div /><div /><div /></div>
        : rows.length === 0 ? (
          <div className="book-empty"><Icon name="inbox" size={22} />{filter === "mine" ? "You have no open offers. Create one on the left." : "No open offers yet."}</div>
        ) : (
          <ul className="offers">
            {rows.map((o) => {
              const own = o.maker === me;
              const ownOther = !own && s.users.includes(o.maker);
              const canPay = me ? (s.accounts[me].bal[o.mintB] ?? 0) >= o.amountB : false;
              return (
                <li key={o.id} className={`offer${own ? " mine" : ""}`}>
                  <div className="amt"><span className="n">{formatAmount(o.amountA)}</span><span className="s"><span className="avatar sm">{initials(sym(s.tokens, o.mintA))}</span>{sym(s.tokens, o.mintA)}</span></div>
                  <div className="amt"><span className="n">{formatAmount(o.amountB)}</span><span className="s"><span className="avatar sm">{initials(sym(s.tokens, o.mintB))}</span>{sym(s.tokens, o.mintB)}</span></div>
                  <div className="price">{rate(o.amountA, o.amountB)}<small>{sym(s.tokens, o.mintB)} per {sym(s.tokens, o.mintA)}</small></div>
                  <div className="maker">{short(o.maker)}{own && <span className="you">You</span>}{ownOther && <span className="you">{s.accounts[o.maker].label}</span>}<small>{timeAgo(o.createdAt, now)}</small></div>
                  <div>
                    {!me ? <button className="btn sm" onClick={onConnect}>Connect</button>
                      : own ? <button className="btn sm" disabled={busy(tx?.stage)} onClick={() => act(o, cancelOffer)}>{pending === o.id ? "Cancelling…" : "Cancel"}</button>
                      : <button className={`btn sm${canPay ? " solid" : ""}`} disabled={busy(tx?.stage) || !canPay}
                          title={canPay ? undefined : `You need ${formatAmount(o.amountB)} ${sym(s.tokens, o.mintB)}`}
                          onClick={() => act(o, takeOffer)}>{pending === o.id ? "Taking…" : "Take"}</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}

const KIND_ICON: Record<string, string> = { make: "lock", take: "swap", cancel: "x", mint: "drop", send: "send", airdrop: "drop" };

function ActivityFeed() {
  const { s, now } = useDemo();
  return (
    <section className="card" id="activity" aria-label="Activity">
      <div className="feedhead"><h2>Activity</h2><span className="live"><i />Live</span></div>
      {!s ? <div className="skel"><div /><div /></div> : (
        <ul className="feed">
          {s.activity.slice(0, 25).map((a) => (
            <li key={a.id} className={a.mine ? "mine" : ""}>
              <span className="ic"><Icon name={KIND_ICON[a.kind]} size={14} /></span>
              <span>{a.text}<span className="sig">{short(a.sig, 6)}</span></span>
              <time>{timeAgo(a.at, now)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
