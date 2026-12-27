import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  Dumbbell,
  Utensils,
  Sparkles,
  Pill,
  Settings,
} from 'lucide-react';
import { apiFetch } from './api.js';
import TodayPage from './pages/TodayPage.jsx';
import TasksPage from './pages/TasksPage.jsx';
import WorkoutsPage from './pages/WorkoutsPage.jsx';
import NutritionPage from './pages/NutritionPage.jsx';
import SkincarePage from './pages/SkincarePage.jsx';
import MedicationsPage from './pages/MedicationsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

const NAV_ITEMS = [
  { id: 'today', label: 'Agenda', icon: CalendarDays, color: 'var(--accent-brand)', soft: 'var(--accent-brand-soft)' },
  { id: 'tasks', label: 'Tarefas', icon: CheckSquare, color: 'var(--accent-tasks)', soft: 'var(--accent-tasks-soft)' },
  { id: 'workouts', label: 'Treinos', icon: Dumbbell, color: 'var(--accent-fitness)', soft: 'var(--accent-fitness-soft)' },
  { id: 'nutrition', label: 'Nutrição', icon: Utensils, color: 'var(--accent-nutrition)', soft: 'var(--accent-nutrition-soft)' },
  { id: 'skincare', label: 'Skincare', icon: Sparkles, color: 'var(--accent-skincare)', soft: 'var(--accent-skincare-soft)' },
  { id: 'medications', label: 'Remédios', icon: Pill, color: 'var(--accent-meds)', soft: 'var(--accent-meds-soft)' },
];

export default function App() {
  const [page, setPage] = useState('today');
  const [dashboard, setDashboard] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('vita_theme') || 'light');
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('vita_theme', theme);
  }, [theme]);

  const refreshDashboard = useCallback(async () => {
    try {
      const [dash, settings] = await Promise.all([
        apiFetch('/api/dashboard'),
        apiFetch('/api/settings'),
      ]);
      setDashboard(dash);
      if (settings.theme && (settings.theme === 'light' || settings.theme === 'dark')) {
        setTheme(settings.theme);
      }
    } catch (err) {
      showToast(err.message);
    }
  }, [showToast]);

  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  const skinAlertCount = (dashboard?.restock_alerts || []).filter(
    (a) => a.item_type === 'skincare' && a.days_left <= 14
  ).length;
  const medAlertCount = (dashboard?.restock_alerts || []).filter(
    (a) => a.item_type === 'medication' && a.days_left <= 14
  ).length;
  const taskAlertCount = (dashboard?.tasks?.due_today_count || 0) + (dashboard?.tasks?.overdue_count || 0);

  const badgeFor = (id) => {
    if (id === 'tasks' && taskAlertCount > 0) return taskAlertCount;
    if (id === 'skincare' && skinAlertCount > 0) return skinAlertCount;
    if (id === 'medications' && medAlertCount > 0) return medAlertCount;
    return 0;
  };

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Navegação principal">
        <div className="brand-header">
          <div className="brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 128 128" fill="none">
              <path d="M32 38L64 96L96 38" stroke="currentColor" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="64" cy="28" r="9" fill="#FFF4C2" />
            </svg>
          </div>
          <div>
            <div className="brand-title">Vita</div>
            <div className="brand-subtitle">Rotina Pessoal · ZimaOS</div>
          </div>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const count = badgeFor(item.id);
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                type="button"
                className={`nav-btn ${page === item.id ? 'active' : ''}`}
                style={{ '--nav-active-color': item.color, '--nav-active-bg': item.soft }}
                onClick={() => setPage(item.id)}
              >
                <span className="nav-icon-chip">
                  <Icon size={17} />
                </span>
                <span>{item.label}</span>
                {count > 0 && <span className="nav-badge tabular">{count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            id="nav-settings"
            type="button"
            className={`nav-btn ${page === 'settings' ? 'active' : ''}`}
            style={{ '--nav-active-color': 'var(--accent-settings)', '--nav-active-bg': 'var(--accent-settings-soft)' }}
            onClick={() => setPage('settings')}
          >
            <span className="nav-icon-chip">
              <Settings size={17} />
            </span>
            <span>Configurações</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark" style={{ width: 32, height: 32, borderRadius: 10 }}>
              <svg width="16" height="16" viewBox="0 0 128 128" fill="none">
                <path d="M32 38L64 96L96 38" stroke="currentColor" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="64" cy="28" r="10" fill="#FFF4C2" />
              </svg>
            </div>
            <span className="brand-title" style={{ fontSize: '1.15rem' }}>Vita</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Configurações"
            onClick={() => setPage('settings')}
          >
            <Settings size={17} />
          </button>
        </header>

        <main className="content-container">
          {page === 'today' && (
            <TodayPage
              data={dashboard}
              onRefresh={refreshDashboard}
              onNavigate={setPage}
              showToast={showToast}
            />
          )}
          {page === 'tasks' && (
            <TasksPage onDashboardRefresh={refreshDashboard} showToast={showToast} />
          )}
          {page === 'workouts' && (
            <WorkoutsPage
              hasApiKey={Boolean(dashboard?.has_api_key)}
              geminiModel={dashboard?.gemini_model}
              onOpenSettings={() => setPage('settings')}
              onDashboardRefresh={refreshDashboard}
              showToast={showToast}
            />
          )}
          {page === 'nutrition' && (
            <NutritionPage
              hasApiKey={Boolean(dashboard?.has_api_key)}
              geminiModel={dashboard?.gemini_model}
              onOpenSettings={() => setPage('settings')}
              onDashboardRefresh={refreshDashboard}
              showToast={showToast}
            />
          )}
          {page === 'skincare' && (
            <SkincarePage
              hasApiKey={Boolean(dashboard?.has_api_key)}
              geminiModel={dashboard?.gemini_model}
              onOpenSettings={() => setPage('settings')}
              onDashboardRefresh={refreshDashboard}
              showToast={showToast}
            />
          )}
          {page === 'medications' && (
            <MedicationsPage onDashboardRefresh={refreshDashboard} showToast={showToast} />
          )}
          {page === 'settings' && (
            <SettingsPage
              theme={theme}
              onThemeChange={setTheme}
              onRefreshAll={refreshDashboard}
              showToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Navegação mobile">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const count = badgeFor(item.id);
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${page === item.id ? 'active' : ''}`}
              style={{ '--nav-active-color': item.color, '--nav-active-bg': item.soft }}
              onClick={() => setPage(item.id)}
            >
              <Icon size={19} />
              <span>{item.label}</span>
              {count > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: 4,
                    right: '22%',
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: 'var(--status-danger)',
                  }}
                />
              )}
            </button>
          );
        })}
      </nav>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
