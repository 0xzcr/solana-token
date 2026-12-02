import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { Connection, Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";

// RPC_URL=http://127.0.0.1:8899 runs against a local `solana-test-validator`
export const connection = new Connection(
  process.env.RPC_URL ?? "https://api.devnet.solana.com",
  "confirmed",
);

/**
 * The wallet that pays for everything: KEYPAIR, else the Solana CLI default
 * (~/.config/solana/id.json). With neither, a throwaway keypair funded by an airdrop,
 * which works on a local validator (devnet airdrops are rate-limited).
 */
export async function loadPayer(): Promise<Keypair> {
  const keypairPath =
    process.env.KEYPAIR ?? path.join(os.homedir(), ".config", "solana", "id.json");
  if (fs.existsSync(keypairPath)) {
    const secretKey = Uint8Array.from(JSON.parse(fs.readFileSync(keypairPath, "utf-8")));
    return Keypair.fromSecretKey(secretKey);
  }
  const payer = Keypair.generate();
  const signature = await connection.requestAirdrop(payer.publicKey, 2 * LAMPORTS_PER_SOL);
  await connection.confirmTransaction(signature, "confirmed");
  return payer;
}
