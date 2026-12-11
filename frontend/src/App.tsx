import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import Layout from './components/Layout';
import { LogoMark } from './components/Logo';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Inbox from './pages/Inbox';
import Leads from './pages/Leads';
import Knowledge from './pages/Knowledge';
import Settings from './pages/Settings';
import WhatsApp from './pages/WhatsApp';
import Billing from './pages/Billing';
import Referrals from './pages/Referrals';
import Account from './pages/Account';
import Privacy from './pages/Privacy';
import DeleteAccount from './pages/DeleteAccount';
import MobileConnect, { MobileConnectSignedOut } from './pages/MobileConnect';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <LogoMark className="h-12 w-12 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/delete-account" element={<DeleteAccount />} />
        <Route path="/m/connect" element={<MobileConnectSignedOut />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/leads" element={<Leads />} />
        <Route path="/knowledge" element={<Knowledge />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/whatsapp" element={<WhatsApp />} />
        <Route path="/billing" element={<Billing />} />
        <Route path="/account" element={<Account />} />
        <Route path="/referrals" element={<Referrals />} />
      </Route>
      <Route path="/m/connect" element={<MobileConnect />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/delete-account" element={<DeleteAccount />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
