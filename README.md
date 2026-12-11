# Escrow demo

Frontend-only demo of a peer-to-peer token escrow on Solana. Everything is mocked: wallet connect, balances, the order book, transactions and a simulated live market. Nothing touches the chain.

## Run

```
npm install
npm run dev
```

Open http://localhost:3000, click **Connect wallet**, pick any wallet.

## Demo flow

- **Create offer**: lock a token and set the price you want in another token.
- **Order book**: take someone's offer or cancel your own.
- **Faucet**: mint two test tokens or airdrop 1 SOL.
- **Send**: move tokens, e.g. to your second wallet.
- Switch between **Wallet 1** and **Wallet 2** from the wallet menu to show both sides of a trade.
- Simulated makers post and fill offers every few seconds; the Activity feed shows it live.
- **Reset demo data** in the wallet menu restores the starting state.

Built with Next.js 15 and React 19. State lives in the browser (localStorage).
