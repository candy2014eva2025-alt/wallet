import { useState } from 'react';
import { useWallet } from '../context/WalletContext';
import { DEFAULT_RPC } from '../lib/wallet';

const PRESET_RPCS = [
  { name: 'Ethereum Mainnet (LlamaRPC)', url: 'https://eth.llamarpc.com' },
  { name: 'Ethereum Mainnet (Ankr)', url: 'https://rpc.ankr.com/eth' },
  { name: 'Ethereum Mainnet (Cloudflare)', url: 'https://cloudflare-eth.com' },
  { name: 'Goerli Testnet', url: 'https://rpc.ankr.com/eth_goerli' },
  { name: 'Sepolia Testnet', url: 'https://rpc.ankr.com/eth_sepolia' },
  { name: 'Polygon Mainnet', url: 'https://polygon-rpc.com' },
  { name: 'BSC Mainnet', url: 'https://bsc-dataseed.binance.org' },
  { name: 'Arbitrum One', url: 'https://arb1.arbitrum.io/rpc' },
  { name: 'Optimism', url: 'https://mainnet.optimism.io' },
];

export default function Settings() {
  const { rpcUrl, setRpcUrl, setScreen, sessionMnemonic } = useWallet();
  const [customRpc, setCustomRpc] = useState(rpcUrl);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setRpcUrl(customRpc.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const mnemonic = sessionMnemonic && !sessionMnemonic.startsWith('pk:') ? sessionMnemonic : null;
  const [showMnemonic, setShowMnemonic] = useState(false);

  return (
    <div className="screen-center">
      <div className="card wide">
        <div className="card-top-row">
          <h2 className="card-title">设置</h2>
          <button className="btn-ghost small" onClick={() => setScreen('dashboard')}>✕</button>
        </div>

        <div className="section">
          <h3 className="section-title">RPC 节点</h3>
          <div className="field">
            <label>自定义 RPC URL</label>
            <input
              type="url"
              placeholder={DEFAULT_RPC}
              value={customRpc}
              onChange={(e) => setCustomRpc(e.target.value)}
            />
          </div>
          <div className="preset-grid">
            {PRESET_RPCS.map((p) => (
              <button
                key={p.url}
                type="button"
                className={`preset-btn ${customRpc === p.url ? 'active' : ''}`}
                onClick={() => setCustomRpc(p.url)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <button className="btn-primary" onClick={handleSave}>
            {saved ? '已保存 ✓' : '保存'}
          </button>
        </div>

        {mnemonic && (
          <div className="section danger-section">
            <h3 className="section-title">备份助记词</h3>
            {showMnemonic ? (
              <>
                <div className="mnemonic-grid small">
                  {mnemonic.split(' ').map((w, i) => (
                    <div key={i} className="mnemonic-word">
                      <span className="word-num">{i + 1}</span>
                      <span className="word-text">{w}</span>
                    </div>
                  ))}
                </div>
                <button className="btn-secondary" onClick={() => setShowMnemonic(false)}>
                  隐藏
                </button>
              </>
            ) : (
              <button
                className="btn-secondary danger"
                onClick={() => {
                  if (confirm('确认显示助记词？请确保周围无人偷看。')) setShowMnemonic(true);
                }}
              >
                显示助记词
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
