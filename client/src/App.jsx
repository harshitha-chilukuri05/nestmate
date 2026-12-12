import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { HouseholdProvider } from './context/HouseholdContext.jsx';
import { RealtimeProvider } from './context/RealtimeContext.jsx';
import Sidebar from './components/Sidebar.jsx';
import PageLoader from './components/PageLoader.jsx';
import AuthPage from './pages/AuthPage.jsx';
import HouseholdSetup from './pages/HouseholdSetup.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Chores from './pages/Chores.jsx';
import Groceries from './pages/Groceries.jsx';
import Expenses from './pages/Expenses.jsx';
import Notes from './pages/Notes.jsx';
import Insights from './pages/Insights.jsx';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <PageLoader />;
  if (!user) return <AuthPage />;
  if (!user.household) return <HouseholdSetup />;

  return (
    <RealtimeProvider>
      <HouseholdProvider>
        <div className="app-shell">
          <Sidebar />
          <main className="main">
            <div className="main-inner">
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/chores" element={<Chores />} />
                <Route path="/groceries" element={<Groceries />} />
                <Route path="/expenses" element={<Expenses />} />
                <Route path="/insights" element={<Insights />} />
                <Route path="/notes" element={<Notes />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          </main>
        </div>
      </HouseholdProvider>
    </RealtimeProvider>
  );
}
