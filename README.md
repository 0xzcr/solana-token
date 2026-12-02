# solana-token

Two small scripts that create and use tokens on Solana. They show the difference between the classic SPL Token program and Token-2022.

| Script | Program | What it does |
|---|---|---|
| `spl.ts` | SPL Token | Creates a mint (9 decimals), creates your associated token account, mints 1000 tokens and reads the balance back from the chain |
| `token2022.ts` | Token-2022 | Creates a mint with the **transfer-fee extension** (1%, capped at 5 tokens). Sends 200 tokens: the receiver gets 198 and 2 are withheld in their account. The withdraw authority then collects the withheld 2 |

Both scripts check the balances they print and exit non-zero if the numbers don't match.

## Run

```bash
npm install
npm run spl          # devnet, paid by ~/.config/solana/id.json
npm run token2022
```

Settings:
- `RPC_URL` chooses the cluster.
- `KEYPAIR` chooses the paying wallet.
- With no keypair file at all, the scripts make a throwaway wallet and airdrop it 2 SOL. That suits a local validator; devnet airdrops are rate-limited.

```bash
solana-test-validator                         # in another terminal
RPC_URL=http://127.0.0.1:8899 KEYPAIR=none npm run token2022
```

No Solana CLI installed? Run the validator in Docker instead:

```bash
docker run --rm -p 8899:8899 -p 8900:8900 solanafoundation/anchor:v0.32.1 solana-test-validator
```

Example output from `token2022.ts` on a local validator:

```text
mint: <new address>
sent: 200 received: 198 withheld: 2
sender balance after collecting the fee: 802
```

## How the transfer fee works

- The fee is set on the mint: `createInitializeTransferFeeConfigInstruction` runs before `createInitializeMintInstruction`, in the same transaction. The mint account is created with `getMintLen([TransferFeeConfig])` bytes so the extension fits.
- `transferCheckedWithFee` must state the fee exactly. The program rejects the transfer if the stated fee differs from what it computes, which is `ceil(amount × bps / 10000)`, capped at the maximum.
- The fee isn't sent anywhere during the transfer. It stays in the receiver's account as `withheldAmount`, and only the withdraw authority can move it out.
- Every Token-2022 call passes `TOKEN_2022_PROGRAM_ID`. Without it, `@solana/spl-token` defaults to the classic program and the call fails.

`npm run typecheck` checks both scripts with `tsc`.
