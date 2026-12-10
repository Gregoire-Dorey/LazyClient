import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import StatsPage from './pages/StatsPage';
import UpdatesPage from './pages/UpdatesPage';
import InstancePage from './pages/InstancePage';
import CreateInstancePage from './pages/CreateInstancePage';
import UsersPage from './pages/UsersPage';
import NewsPage from './pages/NewsPage';
import PlayersPage from './pages/PlayersPage';
import BrandingPage from './pages/BrandingPage';
import BackupsPage from './pages/BackupsPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen">Chargement...</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={
        <ProtectedRoute>
          <Layout />
        </ProtectedRoute>
      }>
        <Route index element={<DashboardPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="updates" element={<UpdatesPage />} />
        <Route path="news" element={<NewsPage />} />
        <Route path="players" element={<PlayersPage />} />
        <Route path="branding" element={<BrandingPage />} />
        <Route path="backups" element={<BackupsPage />} />
        <Route path="instance/new" element={<CreateInstancePage />} />
        <Route path="instance/:id" element={<InstancePage />} />
        <Route path="users" element={<UsersPage />} />
      </Route>
    </Routes>
  );
}
