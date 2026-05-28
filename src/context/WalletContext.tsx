import React, { createContext, useContext, useEffect, useState } from 'react';
import type { AccountInfo, Screen, StoredWallet } from '../types';
import { encrypt, decrypt } from '../lib/crypto';
import { DEFAULT_RPC, deriveWallet, validateMnemonic, walletFromPrivateKey } from '../lib/wallet';
import { loadStoredWallet, saveStoredWallet } from '../lib/storage';

interface WalletContextValue {
  screen: Screen;
  setScreen: (s: Screen) => void;
  accounts: AccountInfo[];
  currentIndex: number;
  setCurrentIndex: (i: number) => void;
  rpcUrl: string;
  setRpcUrl: (url: string) => void;
  pendingMnemonic: string;
  setPendingMnemonic: (m: string) => void;
  // Unlocked session — mnemonic kept in memory only
  sessionMnemonic: string | null;
  createWallet: (mnemonic: string, password: string) => Promise<void>;
  importMnemonic: (mnemonic: string, password: string) => Promise<void>;
  importPrivateKey: (pk: string, password: string) => Promise<void>;
  unlock: (password: string) => Promise<void>;
  lock: () => void;
  addAccount: () => void;
  isLocked: boolean;
  hasWallet: boolean;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [screen, setScreen] = useState<Screen>('welcome');
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [rpcUrl, setRpcUrlState] = useState(DEFAULT_RPC);
  const [pendingMnemonic, setPendingMnemonic] = useState('');
  const [sessionMnemonic, setSessionMnemonic] = useState<string | null>(null);
  const [hasWallet, setHasWallet] = useState(false);

  useEffect(() => {
    const stored = loadStoredWallet();
    if (stored) {
      setHasWallet(true);
      setAccounts(stored.accounts);
      setRpcUrlState(stored.rpcUrl);
      setScreen('welcome');
    }
  }, []);

  const setRpcUrl = (url: string) => {
    setRpcUrlState(url);
    const stored = loadStoredWallet();
    if (stored) saveStoredWallet({ ...stored, rpcUrl: url });
  };

  const createWallet = async (mnemonic: string, password: string) => {
    const wallet = deriveWallet(mnemonic, 0);
    const encryptedMnemonic = await encrypt(mnemonic, password);
    const account: AccountInfo = { address: wallet.address, index: 0 };
    const stored: StoredWallet = {
      encryptedMnemonic,
      accounts: [account],
      rpcUrl,
    };
    saveStoredWallet(stored);
    setAccounts([account]);
    setHasWallet(true);
    setSessionMnemonic(mnemonic);
    setCurrentIndex(0);
    setScreen('dashboard');
  };

  const importMnemonic = async (mnemonic: string, password: string) => {
    if (!validateMnemonic(mnemonic)) throw new Error('无效的助记词');
    await createWallet(mnemonic, password);
  };

  const importPrivateKey = async (pk: string, password: string) => {
    const wallet = walletFromPrivateKey(pk);
    // For private key import we store an encrypted sentinel (no mnemonic)
    const encryptedMnemonic = await encrypt(`pk:${pk}`, password);
    const account: AccountInfo = { address: wallet.address, index: 0 };
    const stored: StoredWallet = { encryptedMnemonic, accounts: [account], rpcUrl };
    saveStoredWallet(stored);
    setAccounts([account]);
    setHasWallet(true);
    setSessionMnemonic(`pk:${pk}`);
    setCurrentIndex(0);
    setScreen('dashboard');
  };

  const unlock = async (password: string) => {
    const stored = loadStoredWallet();
    if (!stored) throw new Error('未找到钱包');
    const decrypted = await decrypt(stored.encryptedMnemonic, password);
    setSessionMnemonic(decrypted);
    setAccounts(stored.accounts);
    setRpcUrlState(stored.rpcUrl);
    setScreen('dashboard');
  };

  const lock = () => {
    setSessionMnemonic(null);
    setScreen('welcome');
  };

  const addAccount = () => {
    if (!sessionMnemonic || sessionMnemonic.startsWith('pk:')) return;
    const newIndex = accounts.length;
    const wallet = deriveWallet(sessionMnemonic, newIndex);
    const newAccount: AccountInfo = { address: wallet.address, index: newIndex };
    const updated = [...accounts, newAccount];
    setAccounts(updated);
    const stored = loadStoredWallet();
    if (stored) saveStoredWallet({ ...stored, accounts: updated });
    setCurrentIndex(newIndex);
  };

  const isLocked = sessionMnemonic === null;

  return (
    <WalletContext.Provider
      value={{
        screen, setScreen,
        accounts, currentIndex, setCurrentIndex,
        rpcUrl, setRpcUrl,
        pendingMnemonic, setPendingMnemonic,
        sessionMnemonic,
        createWallet, importMnemonic, importPrivateKey,
        unlock, lock, addAccount,
        isLocked, hasWallet,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}
