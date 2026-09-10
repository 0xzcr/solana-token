import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {
  Connection,
  Keypair,
} from "@solana/web3.js";

import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  getAccount,
} from "@solana/spl-token";

async function main() {
  // connect to devnet
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");

  //add keypair
  const keypairPath = path.join(os.homedir(), ".config", "solana", "id.json");
  const secretKey = Uint8Array.from(JSON.parse(fs.readFileSync(keypairPath, "utf-8")));

  const payer = Keypair.fromSecretKey(secretKey);

  // check payer public key
  // console.log(payer.publicKey.toBase58());

  //create the mint
  const mint = await createMint(
    connection,
    payer,
    payer.publicKey,
    payer.publicKey,
    9,
  );

  // check mint public key
  // console.log(mint.toBase58());

  const tokenAccount = await getOrCreateAssociatedTokenAccount(//create the ATA account
    connection,
    payer,
    mint,
    payer.publicKey
  );
  //check token account public key
  // console.log(tokenAccount.address.toBase58());

  // let us define a amount to mint
  const amount = 1000n * 10n ** 9n;

  await mintTo(
    connection,
    payer,
    mint,
    tokenAccount.address,
    payer, //mint authority
    amount
  );
  const accountInfo = await getAccount(connection, tokenAccount.address);

  //check raw balance
  // console.log(accountInfo.amount.toString()); //prints 1000000000000

  //now we ask solana what is actually inside the ATA
  const ataInfo = await getAccount(connection, tokenAccount.address);
  console.log(ataInfo.amount.toString()); //prints 1000000000
}

main().catch(console.error);
