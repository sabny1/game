// Shared by the browser and the Node scripts, so keep DOM and Vite out of here.

/** Ngalamverse runs on testnet only. There is no mainnet switch on purpose. */
export const NETWORK = {
  passphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
} as const;

export interface Deployment {
  contractId: string;
  tokenId: string;
  /** The one shop that is open in the city. */
  shopId: number;
  wasmHash: string;
  deployTx: string;
}

const EXPLORER = "https://stellar.expert/explorer/testnet";
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const contractUrl = (id: string) => `${EXPLORER}/contract/${id}`;
