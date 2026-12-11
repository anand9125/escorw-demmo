"use client";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import { useDemo } from "@/lib/store";
import { short } from "@/lib/demo";

export default function Toasts() {
  const { tx, clearTx, notice, clearNotice } = useDemo();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (tx?.stage !== "done" && tx?.stage !== "error") return;
    const t = setTimeout(clearTx, tx.stage === "done" ? 7000 : 6000);
    return () => clearTimeout(t);
  }, [tx, clearTx]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(clearNotice, 7000);
    return () => clearTimeout(t);
  }, [notice, clearNotice]);

  const step = tx ? { sign: 1, confirm: 2, done: 3, error: 0 }[tx.stage] : 0;

  return (
    <div className="toasts" role="status" aria-live="polite">
      {notice && (
        <div className="toast done" key={notice.id}>
          <div className="ti"><Icon name="inbox" size={16} /></div>
          <div><h4>Offer filled</h4><p>{notice.text}</p></div>
          <button className="close" onClick={clearNotice} aria-label="Dismiss"><Icon name="x" size={14} /></button>
        </div>
      )}
      {tx && (
        <div className={`toast ${tx.stage}`}>
          <div className="ti">
            {tx.stage === "sign" || tx.stage === "confirm" ? <span className="loader" />
              : <Icon name={tx.stage === "done" ? "check" : "alert"} size={16} />}
          </div>
          <div>
            <h4>{tx.stage === "error" ? `${tx.title} failed` : tx.stage === "done" ? `${tx.title}: confirmed` : tx.title}</h4>
            <p>{tx.text}</p>
            {tx.stage !== "error" && (
              <div className="steps" aria-hidden><i className={step >= 1 ? "on" : ""} /><i className={step >= 2 ? "on" : ""} /><i className={step >= 3 ? "on" : ""} /></div>
            )}
            {tx.sig && (
              <div className="sigline">
                Tx {short(tx.sig, 6)}
                <button aria-label="Copy signature" onClick={() => { navigator.clipboard?.writeText(tx.sig!).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
                  <Icon name={copied ? "check" : "copy"} size={13} />
                </button>
              </div>
            )}
          </div>
          {(tx.stage === "done" || tx.stage === "error") && (
            <button className="close" onClick={clearTx} aria-label="Dismiss"><Icon name="x" size={14} /></button>
          )}
        </div>
      )}
    </div>
  );
}
