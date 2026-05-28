import { ethers } from 'ethers';

export const DEFAULT_RPC = 'https://eth.llamarpc.com';
export const DERIVATION_PATH = "m/44'/60'/0'/0";

export const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)',
];

export function generateMnemonic(): string {
  const entropy = ethers.randomBytes(16);
  return ethers.Mnemonic.entropyToPhrase(entropy);
}

export function validateMnemonic(phrase: string): boolean {
  return ethers.Mnemonic.isValidMnemonic(phrase.trim());
}

export function deriveWallet(mnemonic: string, index = 0): ethers.HDNodeWallet {
  return ethers.HDNodeWallet.fromPhrase(mnemonic.trim(), undefined, `${DERIVATION_PATH}/${index}`);
}

export function walletFromPrivateKey(privateKey: string): ethers.Wallet {
  return new ethers.Wallet(privateKey.trim());
}

export function getProvider(rpcUrl: string): ethers.JsonRpcProvider {
  return new ethers.JsonRpcProvider(rpcUrl);
}

export async function getEthBalance(address: string, provider: ethers.JsonRpcProvider): Promise<string> {
  const balance = await provider.getBalance(address);
  return ethers.formatEther(balance);
}

export interface TokenBalance {
  symbol: string;
  balance: string;
  decimals: number;
}

export async function getTokenBalance(
  tokenAddress: string,
  walletAddress: string,
  provider: ethers.JsonRpcProvider,
): Promise<TokenBalance> {
  const contract = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
  const [balance, symbol, decimals] = await Promise.all([
    contract.balanceOf(walletAddress) as Promise<bigint>,
    contract.symbol() as Promise<string>,
    contract.decimals() as Promise<bigint>,
  ]);
  return {
    symbol,
    decimals: Number(decimals),
    balance: ethers.formatUnits(balance, Number(decimals)),
  };
}

export interface SendEthParams {
  mnemonic: string;
  accountIndex: number;
  to: string;
  amount: string;
  provider: ethers.JsonRpcProvider;
}

export async function sendEth(params: SendEthParams): Promise<ethers.TransactionResponse> {
  const wallet = deriveWallet(params.mnemonic, params.accountIndex).connect(params.provider);
  return wallet.sendTransaction({
    to: params.to,
    value: ethers.parseEther(params.amount),
  });
}

export interface SendTokenParams {
  mnemonic: string;
  accountIndex: number;
  tokenAddress: string;
  to: string;
  amount: string;
  decimals: number;
  provider: ethers.JsonRpcProvider;
}

export async function sendToken(params: SendTokenParams): Promise<ethers.TransactionResponse> {
  const wallet = deriveWallet(params.mnemonic, params.accountIndex).connect(params.provider);
  const contract = new ethers.Contract(params.tokenAddress, ERC20_ABI, wallet);
  return contract.transfer(params.to, ethers.parseUnits(params.amount, params.decimals)) as Promise<ethers.TransactionResponse>;
}

export async function estimateGas(
  from: string,
  to: string,
  value: string,
  provider: ethers.JsonRpcProvider,
): Promise<string> {
  const gasLimit = await provider.estimateGas({
    from,
    to,
    value: ethers.parseEther(value || '0'),
  });
  const feeData = await provider.getFeeData();
  const gasPrice = feeData.gasPrice ?? ethers.parseUnits('20', 'gwei');
  const gasCostWei = gasLimit * gasPrice;
  return ethers.formatEther(gasCostWei);
}
