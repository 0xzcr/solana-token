// A Token-2022 mint with the transfer-fee extension: every transfer withholds 1%
// (capped at 5 tokens) in the receiver's account, and the mint's withdraw authority
// can later collect those fees. The classic SPL Token program has no way to do this.

import { Keypair, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import {
  ExtensionType,
  TOKEN_2022_PROGRAM_ID,
  createInitializeMintInstruction,
  createInitializeTransferFeeConfigInstruction,
  getAccount,
  getMintLen,
  getOrCreateAssociatedTokenAccount,
  getTransferFeeAmount,
  mintTo,
  transferCheckedWithFee,
  withdrawWithheldTokensFromAccounts,
} from "@solana/spl-token";
import { connection, loadPayer } from "./payer.js";

const DECIMALS = 9;
const ONE_TOKEN = 10n ** BigInt(DECIMALS);
const FEE_BASIS_POINTS = 100; // 1%
const MAX_FEE = 5n * ONE_TOKEN;

// the fee the program will withhold; transferCheckedWithFee fails unless we state it exactly
function feeFor(amount: bigint): bigint {
  // round up, like the Token-2022 program does
  const fee = (amount * BigInt(FEE_BASIS_POINTS) + 9_999n) / 10_000n;
  return fee > MAX_FEE ? MAX_FEE : fee;
}

async function main() {
  const payer = await loadPayer();
  const receiver = Keypair.generate();
  const mintKeypair = Keypair.generate();
  const mint = mintKeypair.publicKey;

  // 1. create the mint account with room for the extension, then initialize the extension
  //    before the mint itself (Token-2022 requires that order)
  const mintLen = getMintLen([ExtensionType.TransferFeeConfig]);
  const rent = await connection.getMinimumBalanceForRentExemption(mintLen);
  const createMint = new Transaction().add(
    SystemProgram.createAccount({
      fromPubkey: payer.publicKey,
      newAccountPubkey: mint,
      space: mintLen,
      lamports: rent,
      programId: TOKEN_2022_PROGRAM_ID,
    }),
    createInitializeTransferFeeConfigInstruction(
      mint,
      payer.publicKey, // may change the fee later
      payer.publicKey, // may withdraw withheld fees
      FEE_BASIS_POINTS,
      MAX_FEE,
      TOKEN_2022_PROGRAM_ID,
    ),
    createInitializeMintInstruction(mint, DECIMALS, payer.publicKey, null, TOKEN_2022_PROGRAM_ID),
  );
  await sendAndConfirmTransaction(connection, createMint, [payer, mintKeypair]);
  console.log("mint:", mint.toBase58());

  // 2. token accounts for both sides; Token-2022 accounts are owned by the Token-2022 program
  const source = await getOrCreateAssociatedTokenAccount(
    connection, payer, mint, payer.publicKey, false, "confirmed", undefined, TOKEN_2022_PROGRAM_ID,
  );
  const destination = await getOrCreateAssociatedTokenAccount(
    connection, payer, mint, receiver.publicKey, false, "confirmed", undefined, TOKEN_2022_PROGRAM_ID,
  );

  // 3. mint 1000 tokens to ourselves
  await mintTo(connection, payer, mint, source.address, payer, 1000n * ONE_TOKEN, [], undefined, TOKEN_2022_PROGRAM_ID);

  // 4. send 200: the fee is 1% of 200 = 2 tokens, under the 5-token cap
  const amount = 200n * ONE_TOKEN;
  const fee = feeFor(amount);
  await transferCheckedWithFee(
    connection, payer, source.address, mint, destination.address, payer,
    amount, DECIMALS, fee, [], undefined, TOKEN_2022_PROGRAM_ID,
  );

  const received = await getAccount(connection, destination.address, "confirmed", TOKEN_2022_PROGRAM_ID);
  const withheld = getTransferFeeAmount(received)?.withheldAmount ?? 0n;
  console.log("sent:", Number(amount / ONE_TOKEN), "received:", Number(received.amount) / Number(ONE_TOKEN), "withheld:", Number(withheld) / Number(ONE_TOKEN));

  // 5. the withdraw authority collects the withheld fee into its own account
  await withdrawWithheldTokensFromAccounts(
    connection, payer, mint, source.address, payer, [], [destination.address], undefined, TOKEN_2022_PROGRAM_ID,
  );
  const collected = await getAccount(connection, source.address, "confirmed", TOKEN_2022_PROGRAM_ID);
  console.log("sender balance after collecting the fee:", Number(collected.amount) / Number(ONE_TOKEN));

  // the numbers the README promises
  if (received.amount !== amount - fee || withheld !== fee || collected.amount !== 800n * ONE_TOKEN + fee) {
    throw new Error("balances do not match the transfer-fee arithmetic");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
