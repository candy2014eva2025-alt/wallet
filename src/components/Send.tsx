import { useState } from 'react';
import { useWallet } from '../context/WalletContext';
import { getProvider, sendEth, sendToken, getTokenBalance, estimateGas } from '../lib/wallet';
import { ethers } from 'ethers';

type AssetMode = 'eth' | 'token';

export default function Send() {
  const { accounts, currentIndex, rpcUrl, sessionMnemonic, setScreen } = useWallet();
  const account = accounts[currentIndex];

  const [mode, setMode] = useState<AssetMode>('eth');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [tokenAddress, setTokenAddress] = useState('');
  const [tokenInfo, setTokenInfo] = useState<{ symbol: string; decimals: number } | null>(null);
  const [gasEstimate, setGasEstimate] = useState('');
  const [txHash, setTxHash] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [estimating, setEstimating] = useState(false);

  const mnemonic = sessionMnemonic && !sessionMnemonic.startsWith('pk:') ? sessionMnemonic : null;
  const privateKey = sessionMnemonic?.startsWith('pk:') ? sessionMnemonic.slice(3) : null;

  const handleLookupToken = async () => {
    if (!tokenAddress || !account) return;
    try {
      const provider = getProvider(rpcUrl);
      const info = await getTokenBalance(tokenAddress.trim(), account.address, provider);
      setTokenInfo({ symbol: info.symbol, decimals: info.decimals });
    } catch {
      setError('无法加载 Token 信息，请检查合约地址');
    }
  };

  const handleEstimate = async () => {
    if (!to || !amount || !account) return;
    if (!ethers.isAddress(to)) { setError('无效的收款地址'); return; }
    setEstimating(true);
    setError('');
    try {
      const provider = getProvider(rpcUrl);
      const gas = await estimateGas(account.address, to, mode === 'eth' ? amount : '0', provider);
      setGasEstimate(gas);
    } catch {
      setError('Gas 估算失败');
    } finally {
      setEstimating(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!ethers.isAddress(to)) { setError('无效的收款地址'); return; }
    if (!amount || parseFloat(amount) <= 0) { setError('请输入有效金额'); return; }
    setLoading(true);
    try {
      const provider = getProvider(rpcUrl);
      let tx: ethers.TransactionResponse;
      if (mode === 'eth') {
        if (mnemonic) {
          tx = await sendEth({ mnemonic, accountIndex: currentIndex, to, amount, provider });
        } else if (privateKey) {
          const wallet = new ethers.Wallet(privateKey, provider);
          tx = await wallet.sendTransaction({ to, value: ethers.parseEther(amount) });
        } else {
          throw new Error('未解锁钱包');
        }
      } else {
        if (!tokenInfo) throw new Error('请先加载 Token 信息');
        if (mnemonic) {
          tx = await sendToken({
            mnemonic,
            accountIndex: currentIndex,
            tokenAddress: tokenAddress.trim(),
            to,
            amount,
            decimals: tokenInfo.decimals,
            provider,
          });
        } else if (privateKey) {
          const wallet = new ethers.Wallet(privateKey, provider);
          const contract = new ethers.Contract(
            tokenAddress.trim(),
            ['function transfer(address to, uint256 amount) returns (bool)'],
            wallet,
          );
          tx = await contract.transfer(to, ethers.parseUnits(amount, tokenInfo.decimals)) as ethers.TransactionResponse;
        } else {
          throw new Error('未解锁钱包');
        }
      }
      setTxHash(tx.hash);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  if (txHash) {
    return (
      <div className="screen-center">
        <div className="card">
          <div className="success-icon">✓</div>
          <h2 className="card-title">交易已广播</h2>
          <p className="hint">交易哈希：</p>
          <p className="tx-hash">{txHash}</p>
          <button className="btn-primary" onClick={() => setScreen('dashboard')}>
            返回主页
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen-center">
      <form className="card wide" onSubmit={handleSend}>
        <div className="card-top-row">
          <h2 className="card-title">发送</h2>
          <button type="button" className="btn-ghost small" onClick={() => setScreen('dashboard')}>
            ✕
          </button>
        </div>

        <div className="tab-row">
          <button type="button" className={mode === 'eth' ? 'tab active' : 'tab'} onClick={() => setMode('eth')}>ETH</button>
          <button type="button" className={mode === 'token' ? 'tab active' : 'tab'} onClick={() => setMode('token')}>ERC-20</button>
        </div>

        {mode === 'token' && (
          <div className="field">
            <label>代币合约地址</label>
            <div className="input-with-btn">
              <input
                placeholder="0x..."
                value={tokenAddress}
                onChange={(e) => { setTokenAddress(e.target.value); setTokenInfo(null); }}
              />
              <button type="button" className="btn-secondary small" onClick={handleLookupToken}>
                查询
              </button>
            </div>
            {tokenInfo && <p className="hint">已加载：{tokenInfo.symbol}</p>}
          </div>
        )}

        <div className="field">
          <label>收款地址</label>
          <input
            placeholder="0x..."
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>

        <div className="field">
          <label>金额 {mode === 'token' && tokenInfo ? `(${tokenInfo.symbol})` : '(ETH)'}</label>
          <div className="input-with-btn">
            <input
              type="number"
              step="any"
              min="0"
              placeholder="0.0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <button type="button" className="btn-secondary small" onClick={handleEstimate} disabled={estimating}>
              {estimating ? '…' : '估算 Gas'}
            </button>
          </div>
          {gasEstimate && <p className="hint">预计 Gas 费：≈ {gasEstimate} ETH</p>}
        </div>

        {error && <p className="error">{error}</p>}

        <button className="btn-primary" type="submit" disabled={loading || !to || !amount}>
          {loading ? '广播中…' : '确认发送'}
        </button>
      </form>
    </div>
  );
}
