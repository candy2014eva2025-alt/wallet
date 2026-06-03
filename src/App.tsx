import { WalletProvider, useWallet } from './context/WalletContext';
import Welcome from './components/Welcome';
import CreateWallet from './components/CreateWallet';
import ImportWallet from './components/ImportWallet';
import Dashboard from './components/Dashboard';
import Send from './components/Send';
import Receive from './components/Receive';
import Settings from './components/Settings';
import KYTConsole from './kyt/KYTConsole';

function Router() {
  const { screen } = useWallet();
  switch (screen) {
    case 'welcome':
      return <Welcome />;
    case 'create-show-mnemonic':
    case 'create-set-password':
      return <CreateWallet />;
    case 'import':
      return <ImportWallet />;
    case 'dashboard':
      return <Dashboard />;
    case 'send':
      return <Send />;
    case 'receive':
      return <Receive />;
    case 'settings':
      return <Settings />;
    case 'kyt':
      return <KYTConsole />;
    default:
      return <Welcome />;
  }
}

export default function App() {
  return (
    <WalletProvider>
      <Router />
    </WalletProvider>
  );
}
