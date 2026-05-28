import { useEffect, useState, useCallback } from 'react';
import { useWallet } from '../context/WalletContext';
import { getEthBalance, getTokenBalance, getProvider, type TokenBalance } from '../lib/wallet';

export default function Dashboard() {
  const { accounts, currentIndex, setCurrentIndex, rpcUrl, setScreen, lock, addAccount, sessionMnemonic } = useWallet();
  const account = accounts[currentIndex];

  const [ethBalance, setEthBalance] = useState<string | null>(null);
  const [tokens, setTokens] = useState<(TokenBalance & { address: string })[]>([]);
  const [tokenInput, setTokenInput] = useState('');
  const [balanceError, setBalanceError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);

  const fetchBalance = useCallback(async () => {
    if (!account) return;
    setRefreshing(true);
    setBalanceError('');
    try {
      const provider = getProvider(rpcUrl);
      const bal = await getEthBalance(account.address, provider);
      setEthBalance(parseFloat(bal).toFixed(6));
    } catch {
      setBalanceError('RPC 连接失败，请检查网络或切换节点');
    } finally {
      setRefreshing(false);
    }
  }, [account, rpcUrl]);

  useEffect(() => { fetchBalance(); }, [fetchBalance]);

  const handleAddToken = async () => {
    if (!tokenInput || !account) return;
    try {
      const provider = getProvider(rpcUrl);
      const info = await getTokenBalance(tokenInput.trim(), account.address, provider);
      setTokens((prev) => {
        const exists = prev.find((t) => t.address.toLowerCase() === tokenInput.toLowerCase());
        if (exists) return prev;
        return [...prev, { ...info, address: tokenInput.trim() }];
      });
      setTokenInput('');
    } catch {
      alert('无法加载 Token，请检查合约地址');
    }
  };

  const copyAddress = () => {
    navigator.clipboard.writeText(account.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!account) return null;

  const short = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`;
  const isHD = sessionMnemonic && !sessionMnemonic.startsWith('pk:');

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-logo">◆ EVM Wallet</div>
        <div className="sidebar-section">
          <p className="sidebar-label">账户</p>
          {accounts.map((acc, i) => (
            <button
              key={acc.address}
              className={`account-item ${i === currentIndex ? 'active' : ''}`}
              onClick={() => setCurrentIndex(i)}
            >
              <span className="account-avatar">{i + 1}</span>
              <span className="account-addr">{short(acc.address)}</span>
            </button>
          ))}
          {isHD && (
            <button className="btn-ghost small" onClick={addAccount}>
              + 添加账户
            </button>
          )}
        </div>
        <div className="sidebar-bottom">
          <button className="btn-ghost small" onClick={() => setScreen('settings')}>设置</button>
          <button className="btn-ghost small danger" onClick={lock}>锁定</button>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content">
        <div className="dashboard-header">
          <div>
            <p className="account-label">账户 {currentIndex + 1}</p>
            <button className="address-btn" onClick={copyAddress} title="复制地址">
              {account.address} {copied ? '✓' : '⧉'}
            </button>
          </div>
          <button className="btn-ghost small" onClick={fetchBalance} disabled={refreshing}>
            {refreshing ? '刷新中…' : '刷新'}
          </button>
        </div>

        {balanceError && <p className="error">{balanceError}</p>}

        {/* ETH balance card */}
        <div className="balance-card">
          <p className="balance-label">ETH 余额</p>
          <p className="balance-value">
            {ethBalance === null ? '—' : `${ethBalance} ETH`}
          </p>
        </div>

        {/* Actions */}
        <div className="action-row">
          <button className="btn-action" onClick={() => setScreen('send')}>
            <span className="action-icon">↑</span>发送
          </button>
          <button className="btn-action" onClick={() => setScreen('receive')}>
            <span className="action-icon">↓</span>接收
          </button>
        </div>

        {/* Tokens */}
        <div className="section">
          <h3 className="section-title">ERC-20 代币</h3>
          {tokens.length > 0 && (
            <div className="token-list">
              {tokens.map((t) => (
                <div key={t.address} className="token-row">
                  <span className="token-symbol">{t.symbol}</span>
                  <span className="token-balance">{parseFloat(t.balance).toFixed(4)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="add-token-row">
            <input
              placeholder="粘贴 ERC-20 合约地址"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
            />
            <button className="btn-secondary small" onClick={handleAddToken} disabled={!tokenInput}>
              添加
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
