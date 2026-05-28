import { useState } from 'react';
import { useWallet } from '../context/WalletContext';

export default function Receive() {
  const { accounts, currentIndex, setScreen } = useWallet();
  const account = accounts[currentIndex];
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(account.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="screen-center">
      <div className="card">
        <div className="card-top-row">
          <h2 className="card-title">接收</h2>
          <button className="btn-ghost small" onClick={() => setScreen('dashboard')}>✕</button>
        </div>
        <p className="hint">将以下地址发送给对方，即可收款</p>
        <div className="receive-address-box">
          {account.address}
        </div>
        <button className="btn-primary" onClick={copy}>
          {copied ? '已复制 ✓' : '复制地址'}
        </button>
        <p className="hint small">仅接受 EVM 兼容链资产（ETH、ERC-20、ERC-721 等）</p>
      </div>
    </div>
  );
}
