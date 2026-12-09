import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import AdminLayout from './components/AdminLayout';
import { LogoMark } from './components/Logo';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Businesses from './pages/Businesses';
import BusinessDetail from './pages/BusinessDetail';
import Activity from './pages/Activity';
import Account from './pages/Account';
import AiReports from './pages/AiReports';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-ink-950">
        <LogoMark className="h-12 w-12 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route path="/" element={<Overview />} />
        <Route path="/businesses" element={<Businesses />} />
        <Route path="/businesses/:id" element={<BusinessDetail />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="/ai-reports" element={<AiReports />} />
        <Route path="/account" element={<Account />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
