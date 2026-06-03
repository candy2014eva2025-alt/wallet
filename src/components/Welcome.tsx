import { useState } from 'react';
import { useWallet } from '../context/WalletContext';

export default function Welcome() {
  const { hasWallet, unlock, setScreen } = useWallet();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await unlock(password);
    } catch {
      setError('密码错误，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="screen-center">
      <div className="logo">
        <span className="logo-icon">◆</span>
        <h1 className="logo-title">EVM Wallet</h1>
        <p className="logo-sub">安全的非托管以太坊钱包</p>
      </div>

      <div style={{ position: 'absolute', top: 16, right: 16 }}>
        <button
          className="btn-ghost"
          style={{ fontSize: 12, padding: '6px 12px', width: 'auto' }}
          onClick={() => setScreen('kyt')}
        >
          KYT 监管控制台 →
        </button>
      </div>

      {hasWallet ? (
        <form className="card" onSubmit={handleUnlock}>
          <h2 className="card-title">解锁钱包</h2>
          <div className="field">
            <label>密码</label>
            <input
              type="password"
              placeholder="输入密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </div>
          {error && <p className="error">{error}</p>}
          <button className="btn-primary" type="submit" disabled={loading || !password}>
            {loading ? '解锁中…' : '解锁'}
          </button>
          <button
            className="btn-ghost"
            type="button"
            onClick={() => {
              if (confirm('将清除本地钱包数据，确认继续？')) {
                localStorage.clear();
                location.reload();
              }
            }}
          >
            导入其他钱包
          </button>
        </form>
      ) : (
        <div className="card">
          <h2 className="card-title">开始使用</h2>
          <p className="hint">您的私钥始终留在本设备，完全由您掌控。</p>
          <button className="btn-primary" onClick={() => setScreen('create-show-mnemonic')}>
            创建新钱包
          </button>
          <button className="btn-secondary" onClick={() => setScreen('import')}>
            导入已有钱包
          </button>
        </div>
      )}
    </div>
  );
}
