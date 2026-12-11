"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { useDemo } from "@/lib/store";
import { formatAmount, short } from "@/lib/demo";

const WALLETS = [
  { name: "Phantom", letter: "P" },
  { name: "Solflare", letter: "S" },
  { name: "Backpack", letter: "B" },
];

export function WalletModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { connect } = useDemo();
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="wm-title">
        <header>
          <h2 id="wm-title">Connect a wallet</h2>
          <button className="btn icon sm" onClick={onClose} aria-label="Close" disabled={!!busy}><Icon name="x" size={16} /></button>
        </header>
        <p className="sub">Demo mode: no extension needed. Pick any wallet and a simulated devnet account connects.</p>
        <div className="wlist">
          {WALLETS.map((w) => (
            <button key={w.name} disabled={!!busy} onClick={async () => {
              setBusy(w.name); await connect(w.name); setBusy(null); onClose();
            }}>
              <span className="wi">{w.letter}</span>{w.name}
              <span className="tag">{busy === w.name ? <span className="loader" style={{ display: "inline-block" }} /> : "Detected"}</span>
            </button>
          ))}
        </div>
        <p className="fine">No real funds. Nothing is signed or sent on-chain.</p>
      </div>
    </div>
  );
}

export default function WalletButton({ onConnect }: { onConnect: () => void }) {
  const { s, me, disconnect, switchAccount, reset } = useDemo();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, [open]);

  if (!s || !me) {
    return (
      <button className="btn solid" onClick={onConnect} disabled={!s}>
        <Icon name="wallet" size={16} /> <span className="cw-long">Connect wallet</span><span className="cw-short">Connect</span>
      </button>
    );
  }
  const acct = s.accounts[me];
  return (
    <div className="wallet" ref={ref}>
      <button className="wbtn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
        <span className="avatar sm" style={{ width: 26, height: 26, fontSize: 10 }}>{acct.label.slice(-1)}</span>
        <span className="bal">{formatAmount(acct.sol, 3)} SOL</span>
        <span className="addr">{short(me)}</span>
        <Icon name="chev" size={14} />
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="who">
            <div className="k">{acct.label} · {s.walletName}</div>
            <div className="a">{me}</div>
            <div className="s">{formatAmount(acct.sol, 4)} <span className="muted" style={{ fontSize: 14 }}>SOL</span></div>
          </div>
          <button role="menuitem" onClick={() => { navigator.clipboard?.writeText(me).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
            <Icon name={copied ? "check" : "copy"} size={16} /> {copied ? "Copied" : "Copy address"}
          </button>
          <div className="sect">Switch account</div>
          {s.users.map((u) => (
            <button role="menuitem" key={u} onClick={() => { switchAccount(u); setOpen(false); }}>
              <span className="avatar sm">{s.accounts[u].label.slice(-1)}</span>
              {s.accounts[u].label}
              <span className="r">{u === me ? "active" : short(u)}</span>
            </button>
          ))}
          <hr />
          <button role="menuitem" onClick={() => { if (confirm("Reset the demo? Balances, offers and activity go back to the start.")) { reset(); setOpen(false); } }}>
            <Icon name="reset" size={16} /> Reset demo data
          </button>
          <button role="menuitem" onClick={() => { disconnect(); setOpen(false); }}>
            <Icon name="out" size={16} /> Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
