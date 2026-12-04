import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import { LoadingBlock } from './components/LoadingSpinner';
import { healthApi } from './services/api';
import HomePage from './pages/HomePage';
import RiderPage from './pages/RiderPage';
import CaptainPage from './pages/CaptainPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  const [health, setHealth] = useState({ loading: true, data: null, error: null });

  const refreshHealth = useCallback(async () => {
    setHealth((current) => ({ ...current, loading: true, error: null }));
    try {
      const data = await healthApi.check();
      setHealth({ loading: false, data, error: null });
    } catch (error) {
      setHealth({ loading: false, data: null, error: error.message });
    }
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  return (
    <div className="app-shell">
      <Navbar health={health} onRefreshHealth={refreshHealth} />
      <main className="main-container">
        <Routes>
          <Route path="/" element={<HomePage health={health} onRefreshHealth={refreshHealth} />} />
          <Route path="/rider" element={<RiderPage />} />
          <Route path="/captain" element={<CaptainPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">SwiftRide · Classroom dispatch simulation · Powered by the Spring Boot API</footer>
    </div>
  );
}
