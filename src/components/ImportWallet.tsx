import { useState } from 'react';
import { useWallet } from '../context/WalletContext';

type ImportMode = 'mnemonic' | 'privatekey';

export default function ImportWallet() {
  const { setScreen, importMnemonic, importPrivateKey } = useWallet();
  const [mode, setMode] = useState<ImportMode>('mnemonic');
  const [input, setInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError('密码至少 8 位'); return; }
    if (password !== confirmPassword) { setError('两次密码不一致'); return; }
    setLoading(true);
    try {
      if (mode === 'mnemonic') {
        await importMnemonic(input.trim(), password);
      } else {
        await importPrivateKey(input.trim(), password);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="screen-center">
      <form className="card wide" onSubmit={handleImport}>
        <h2 className="card-title">导入钱包</h2>

        <div className="tab-row">
          <button
            type="button"
            className={mode === 'mnemonic' ? 'tab active' : 'tab'}
            onClick={() => { setMode('mnemonic'); setInput(''); }}
          >
            助记词
          </button>
          <button
            type="button"
            className={mode === 'privatekey' ? 'tab active' : 'tab'}
            onClick={() => { setMode('privatekey'); setInput(''); }}
          >
            私钥
          </button>
        </div>

        <div className="field">
          <label>{mode === 'mnemonic' ? '12/24 个助记词（空格分隔）' : '私钥（0x 开头）'}</label>
          <textarea
            rows={mode === 'mnemonic' ? 3 : 2}
            placeholder={mode === 'mnemonic' ? 'word1 word2 word3 ...' : '0x...'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoFocus
          />
        </div>

        <div className="field">
          <label>设置密码（至少 8 位）</label>
          <input
            type="password"
            placeholder="密码"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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
        <button className="btn-primary" type="submit" disabled={loading || !input || !password}>
          {loading ? '导入中…' : '导入钱包'}
        </button>
        <button className="btn-ghost" type="button" onClick={() => setScreen('welcome')}>
          返回
        </button>
      </form>
    </div>
  );
}
