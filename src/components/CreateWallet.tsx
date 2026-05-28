import { useEffect, useState } from 'react';
import { useWallet } from '../context/WalletContext';
import { generateMnemonic } from '../lib/wallet';

export default function CreateWallet() {
  const { screen, setScreen, pendingMnemonic, setPendingMnemonic, createWallet } = useWallet();
  const [copied, setCopied] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (screen === 'create-show-mnemonic' && !pendingMnemonic) {
      setPendingMnemonic(generateMnemonic());
    }
  }, [screen, pendingMnemonic, setPendingMnemonic]);

  const handleCopy = () => {
    navigator.clipboard.writeText(pendingMnemonic);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('密码至少 8 位');
      return;
    }
    if (password !== confirmPassword) {
      setError('两次密码不一致');
      return;
    }
    setLoading(true);
    try {
      await createWallet(pendingMnemonic, password);
      setPendingMnemonic('');
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  if (screen === 'create-show-mnemonic') {
    const words = pendingMnemonic.split(' ');
    return (
      <div className="screen-center">
        <div className="card wide">
          <h2 className="card-title">备份助记词</h2>
          <p className="warning-box">
            请将以下 12 个单词按顺序抄写在纸上并安全保存。任何人获取这些单词即可控制您的资产。
          </p>
          <div className="mnemonic-grid">
            {words.map((word, i) => (
              <div key={i} className="mnemonic-word">
                <span className="word-num">{i + 1}</span>
                <span className="word-text">{word}</span>
              </div>
            ))}
          </div>
          <div className="row-btns">
            <button className="btn-secondary" onClick={handleCopy}>
              {copied ? '已复制 ✓' : '复制助记词'}
            </button>
            <button className="btn-primary" onClick={() => setScreen('create-set-password')}>
              已安全保存，继续
            </button>
          </div>
          <button className="btn-ghost" onClick={() => setScreen('welcome')}>
            返回
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen-center">
      <form className="card" onSubmit={handleCreate}>
        <h2 className="card-title">设置密码</h2>
        <p className="hint">密码用于加密本地存储的助记词，忘记密码后只能用助记词恢复。</p>
        <div className="field">
          <label>密码（至少 8 位）</label>
          <input
            type="password"
            placeholder="设置密码"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
        </div>
        <div className="field">
          <label>确认密码</label>
          <input
            type="password"
            placeholder="再次输入密码"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn-primary" type="submit" disabled={loading || !password}>
          {loading ? '创建中…' : '创建钱包'}
        </button>
        <button
          className="btn-ghost"
          type="button"
          onClick={() => setScreen('create-show-mnemonic')}
        >
          返回
        </button>
      </form>
    </div>
  );
}
