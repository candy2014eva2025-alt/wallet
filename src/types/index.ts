export interface AccountInfo {
  address: string;
  index: number;
}

export interface TokenInfo {
  address: string;
  symbol: string;
  decimals: number;
  balance: string;
}

export interface TxHistoryItem {
  hash: string;
  from: string;
  to: string;
  value: string;
  timestamp: number;
  status: 'success' | 'failed' | 'pending';
}

export type Screen =
  | 'welcome'
  | 'create-show-mnemonic'
  | 'create-set-password'
  | 'import'
  | 'dashboard'
  | 'send'
  | 'receive'
  | 'settings'
  | 'kyt';

export interface StoredWallet {
  encryptedMnemonic: string;
  accounts: AccountInfo[];
  rpcUrl: string;
}
