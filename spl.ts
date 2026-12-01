// The classic SPL Token flow: create a mint, give yourself a token account, mint 1000 tokens.

import { createMint, getAccount, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { connection, loadPayer } from "./payer.js";

const DECIMALS = 9;

async function main() {
  const payer = await loadPayer();

  // the payer is both the mint authority and the freeze authority
  const mint = await createMint(connection, payer, payer.publicKey, payer.publicKey, DECIMALS);
  console.log("mint:", mint.toBase58());

  // the associated token account (ATA) is the payer's one canonical account for this mint
  const tokenAccount = await getOrCreateAssociatedTokenAccount(connection, payer, mint, payer.publicKey);
  console.log("token account:", tokenAccount.address.toBase58());

  // amounts are integers in the smallest unit: 1000 tokens with 9 decimals is 1000 * 10^9
  const amount = 1000n * 10n ** BigInt(DECIMALS);
  await mintTo(connection, payer, mint, tokenAccount.address, payer, amount);

  // ask the chain what is actually inside the ATA
  const account = await getAccount(connection, tokenAccount.address);
  console.log("raw balance:", account.amount.toString()); // 1000000000000
  console.log("balance:", Number(account.amount) / 10 ** DECIMALS, "tokens"); // 1000

  if (account.amount !== amount) {
    throw new Error(`expected ${amount}, found ${account.amount}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
