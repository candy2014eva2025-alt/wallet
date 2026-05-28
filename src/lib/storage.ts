import type { StoredWallet } from '../types';

const STORAGE_KEY = 'evm_wallet_v1';

export function loadStoredWallet(): StoredWallet | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredWallet;
  } catch {
    return null;
  }
}

export function saveStoredWallet(wallet: StoredWallet): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(wallet));
}

export function clearStoredWallet(): void {
  localStorage.removeItem(STORAGE_KEY);
}
