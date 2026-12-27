import { useEffect, useMemo, useState } from 'react';
import {
  Dumbbell,
  Droplets,
  Sparkles,
  Pill,
  Check,
  ShoppingBag,
  ArrowRight,
  Sun,
  Moon,
  KeyRound,
  Wand2,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  AlertTriangle,
  CheckSquare,
  Plus,
  Pin,
} from 'lucide-react';
import {
  apiFetch,
  formatBRL,
  formatDateBR,
  formatDateLongBR,
  formatDaysLeft,
  formatExpiryDays,
  expiryBadgeClass,
  formatTodayLong,
  getGreeting,
  statusBadgeClass,
  todayISO,
} from '../api.js';

const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const CATEGORY_FILTERS = [
  { id: 'tasks', label: 'Tarefas & Notas', color: 'var(--accent-tasks)', bg: 'var(--accent-tasks-soft)' },
  { id: 'workout', label: 'Exercícios', color: 'var(--accent-fitness)', bg: 'var(--accent-fitness-soft)' },
  { id: 'shopping', label: 'Comprar mais', color: 'var(--accent-nutrition)', bg: 'var(--accent-nutrition-soft)' },
  { id: 'expiry', label: 'Validade / Vence', color: 'var(--status-danger)', bg: 'var(--status-danger-soft)' },
  { id: 'skincare', label: 'Skincare', color: 'var(--accent-skincare)', bg: 'var(--accent-skincare-soft)' },
  { id: 'medications', label: 'Remédios', color: 'var(--accent-meds)', bg: 'var(--accent-meds-soft)' },
];

function toISODate(dateObj) {
  const y = dateObj.getUTCFullYear();
  const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildMonthGrid(year, monthIndex) {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1, 12));
  const startDow = firstOfMonth.getUTCDay(); // 0=Dom
  const gridStart = new Date(Date.UTC(year, monthIndex, 1 - startDow, 12));
  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getTime() + i * 86400000);
    days.push({
      iso: toISODate(d),
      dayNum: d.getUTCDate(),
      inMonth: d.getUTCMonth() === monthIndex,
      dow: d.getUTCDay(),
    });
  }
  // Trim trailing week if entirely outside current month
  const lastRowAllOutside = days.slice(35).every((d) => !d.inMonth);
  return lastRowAllOutside ? days.slice(0, 35) : days;
}

function buildWeekDays(anchorIso) {
  const anchor = new Date(`${anchorIso}T12:00:00Z`);
  const dow = anchor.getUTCDay();
  const sunday = new Date(anchor.getTime() - dow * 86400000);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(sunday.getTime() + i * 86400000);
    days.push({
      iso: toISODate(d),
      dayNum: d.getUTCDate(),
      dow: d.getUTCDay(),
      inMonth: true,
    });
  }
  return days;
}

export default function TodayPage({ data, onRefresh, onNavigate, showToast }) {
  const today = data?.today || todayISO();
  const [pinnedView, setPinnedView] = useState(() => localStorage.getItem('vita_cal_default_view') || 'week');
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('vita_cal_default_view') || 'week');
  const [syncedServerView, setSyncedServerView] = useState(false);
  const [cursorDate, setCursorDate] = useState(() => todayISO());
  const [selectedDate, setSelectedDate] = useState(() => todayISO());
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [calEvents, setCalEvents] = useState([]);
  const [activeFilters, setActiveFilters] = useState({
    tasks: true,
    workout: true,
    shopping: true,
    expiry: true,
    skincare: true,
    medications: true,
  });

  useEffect(() => {
    const serverPref = data?.calendar_default_view;
    if (!syncedServerView && (serverPref === 'week' || serverPref === 'month')) {
      setPinnedView(serverPref);
      setViewMode(serverPref);
      localStorage.setItem('vita_cal_default_view', serverPref);
      setSyncedServerView(true);
    }
  }, [data?.calendar_default_view, syncedServerView]);

  const handlePinView = async () => {
    try {
      setPinnedView(viewMode);
      localStorage.setItem('vita_cal_default_view', viewMode);
      await apiFetch('/api/settings', { method: 'PUT', body: { calendar_default_view: viewMode } });
      showToast(
        viewMode === 'week'
          ? 'Visualização "Semana" fixada como padrão ao abrir o app!'
          : 'Visualização "Mês" fixada como padrão ao abrir o app!'
      );
    } catch (err) {
      showToast(err.message);
    }
  };

  const cursorParts = useMemo(() => {
    const [y, m] = cursorDate.split('-').map(Number);
    return { year: y, monthIndex: (m || 1) - 1 };
  }, [cursorDate]);

  const visibleDays = useMemo(() => {
    if (viewMode === 'week') return buildWeekDays(cursorDate);
    return buildMonthGrid(cursorParts.year, cursorParts.monthIndex);
  }, [viewMode, cursorDate, cursorParts]);

  const rangeStart = visibleDays[0]?.iso;
  const rangeEnd = visibleDays[visibleDays.length - 1]?.iso;

  const loadCalendar = async (s, e) => {
    if (!s || !e) return;
    try {
      const res = await apiFetch(`/api/calendar?start=${s}&end=${e}`);
      setCalEvents(res.events || []);
    } catch (err) {
      showToast(err.message);
    }
  };

  useEffect(() => {
    loadCalendar(rangeStart, rangeEnd);
  }, [rangeStart, rangeEnd, data]);

  const eventsByDate = useMemo(() => {
    const map = new Map();
    const priority = { expiry: 0, shopping: 1, tasks: 2, workout: 3, skincare: 4, medications: 5 };
    const filtered = calEvents
      .filter((ev) => activeFilters[ev.category])
      .sort((a, b) => (priority[a.category] ?? 9) - (priority[b.category] ?? 9));

    for (const ev of filtered) {
      if (!map.has(ev.date)) map.set(ev.date, []);
      map.get(ev.date).push(ev);
    }
    return map;
  }, [calEvents, activeFilters]);

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];

  const headerTitle = useMemo(() => {
    const d = new Date(`${cursorDate}T12:00:00Z`);
    if (viewMode === 'week') {
      const startLabel = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
        new Date(`${rangeStart}T12:00:00Z`)
      );
      const endLabel = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(`${rangeEnd}T12:00:00Z`)
      );
      return `${startLabel} – ${endLabel}`;
    }
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  }, [cursorDate, viewMode, rangeStart, rangeEnd]);

  const stepCalendar = (dir) => {
    const d = new Date(`${cursorDate}T12:00:00Z`);
    if (viewMode === 'week') {
      d.setUTCDate(d.getUTCDate() + dir * 7);
    } else {
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + dir);
    }
    setCursorDate(toISODate(d));
  };

  const jumpToToday = () => {
    setCursorDate(today);
    setSelectedDate(today);
  };

  const toggleFilter = (id) => {
    setActiveFilters((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!data) {
    return (
      <div className="empty-state">
        <p>Carregando sua agenda...</p>
      </div>
    );
  }

  const {
    fitness,
    nutrition,
    skincare,
    medications,
    restock_alerts = [],
    expiring_alerts = [],
    total_restock_cost_30d,
  } = data;

  const waterPct = Math.min(100, Math.round((nutrition.water_ml / Math.max(1, nutrition.water_target_ml)) * 100));
  const morningDone = skincare.checked_morning_ids.length;
  const nightDone = skincare.checked_night_ids.length;
  const dosesTaken = medications.today_doses.filter((d) => d.taken).length;

  const handleWater = async (delta) => {
    try {
      await apiFetch('/api/nutrition/water', { method: 'POST', body: { delta_ml: delta } });
      await onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleToggleSkin = async (productId, period) => {
    try {
      await apiFetch('/api/skincare/checkin', {
        method: 'POST',
        body: { product_id: productId, period },
      });
      await onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleToggleMed = async (medId, time) => {
    try {
      await apiFetch('/api/medications/checkin', {
        method: 'POST',
        body: { medication_id: medId, schedule_time: time },
      });
      await onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSeedDemo = async () => {
    try {
      await apiFetch('/api/seed-demo', { method: 'POST' });
      await onRefresh();
      showToast('Rotina de exemplo carregada na sua agenda!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const tasksInfo = data.tasks || { pending_count: 0, due_today_count: 0, overdue_count: 0, focus_list: [] };

  const handleToggleTaskId = async (taskId) => {
    try {
      await apiFetch(`/api/tasks/${taskId}/toggle`, { method: 'POST' });
      await onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleQuickAddDayTask = async (e) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    try {
      await apiFetch('/api/tasks', {
        method: 'POST',
        body: { title: quickTaskTitle.trim(), due_date: selectedDate, category: 'Pessoal', priority: 'media' },
      });
      setQuickTaskTitle('');
      await onRefresh();
      showToast(`Tarefa adicionada em ${formatDateBR(selectedDate)}!`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const navigateForEvent = (ev) => {
    if (ev.category === 'workout') return onNavigate('workouts');
    if (ev.category === 'tasks') return onNavigate('tasks');
    if (ev.category === 'skincare' || ev.category === 'expiry' || ev.kind === 'skincare_restock') {
      return onNavigate('skincare');
    }
    if (ev.category === 'medications' || ev.kind === 'med_restock') return onNavigate('medications');
    return onNavigate('today');
  };

  return (
    <div
      style={{
        '--module-accent': 'var(--accent-brand)',
        '--module-accent-soft': 'var(--accent-brand-soft)',
        '--module-hero-bg': 'var(--hero-brand)',
      }}
    >
      <header className="page-header">
        <div>
          <div className="page-eyebrow">{formatTodayLong()}</div>
          <h1 className="page-title">{getGreeting(data.user_name)}</h1>
          <p className="page-subtitle">
            Sua agenda completa: tarefas, treinos, skincare, validades e quando comprar cada produto.
          </p>
        </div>
        <div className="header-actions">
          {!data.has_api_key && (
            <button type="button" className="btn btn-secondary" onClick={() => onNavigate('settings')}>
              <KeyRound size={15} /> Conectar Gemini IA
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate('tasks')}>
            <CheckSquare size={15} /> Tarefas & Notas
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('workouts')}>
            <Dumbbell size={15} /> Personal IA
          </button>
        </div>
      </header>

      {!data.has_any_data && (
        <div className="banner">
          <div>
            <strong>Seu Vita está pronto no ZimaOS!</strong>
            <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 2 }}>
              Cadastre seus treinos, produtos de skincare e remédios — ou carregue uma rotina de exemplo para ver sua agenda preenchida agora.
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSeedDemo}>
            <Wand2 size={14} /> Carregar exemplo
          </button>
        </div>
      )}

      {/* Top 4 KPI strip */}
      <section className="stats-grid" aria-label="Resumo do dia">
        <div
          className="stat-card"
          style={{ cursor: 'pointer', '--card-accent': 'var(--accent-fitness)' }}
          onClick={() => onNavigate('workouts')}
        >
          <div className="stat-label">Treinos (7 dias)</div>
          <div className="stat-value tabular">
            {fitness.workouts_this_week}/{fitness.target_per_week}
          </div>
          <div className="stat-hint">
            {fitness.streak_days > 0 ? `Sequência de ${fitness.streak_days} dia(s)` : 'Meta semanal ativa'}
          </div>
        </div>

        <div
          className="stat-card"
          style={{ cursor: 'pointer', '--card-accent': 'var(--accent-skincare)' }}
          onClick={() => onNavigate('skincare')}
        >
          <div className="stat-label">Skincare hoje</div>
          <div className="stat-value tabular">
            {morningDone + nightDone}/{skincare.morning.length + skincare.night.length}
          </div>
          <div className="stat-hint">
            {expiring_alerts.length > 0
              ? `${expiring_alerts.length} produto(s) vencendo`
              : `Manhã ${morningDone}/${skincare.morning.length} · Noite ${nightDone}/${skincare.night.length}`}
          </div>
        </div>

        <div
          className="stat-card"
          style={{ cursor: 'pointer', '--card-accent': 'var(--accent-nutrition)' }}
          onClick={() => onNavigate('nutrition')}
        >
          <div className="stat-label">Hidratação hoje</div>
          <div className="stat-value tabular">{(nutrition.water_ml / 1000).toFixed(2)}L</div>
          <div className="stat-hint tabular">
            Meta {(nutrition.water_target_ml / 1000).toFixed(1)}L · {nutrition.meals_today_count} refeições
          </div>
        </div>

        <div
          className="stat-card"
          style={{ cursor: 'pointer', '--card-accent': 'var(--accent-meds)' }}
          onClick={() => onNavigate('medications')}
        >
          <div className="stat-label">Comprar (30 dias)</div>
          <div className="stat-value tabular">{formatBRL(total_restock_cost_30d)}</div>
          <div className="stat-hint">
            {restock_alerts.length} {restock_alerts.length === 1 ? 'item acabando' : 'itens acabando'}
          </div>
        </div>
      </section>

      {/* ==========================================
          BIG GOOGLE-CALENDAR STYLE AGENDA
          ========================================== */}
      <section className="cal-card" aria-label="Agenda Mensal e Semanal">
        <div className="cal-toolbar">
          <div className="cal-nav-group">
            <button type="button" className="btn btn-secondary btn-sm" onClick={jumpToToday}>
              Hoje
            </button>
            <button type="button" className="icon-btn" aria-label="Anterior" onClick={() => stepCalendar(-1)}>
              <ChevronLeft size={16} />
            </button>
            <button type="button" className="icon-btn" aria-label="Próximo" onClick={() => stepCalendar(1)}>
              <ChevronRight size={16} />
            </button>
            <h2 className="cal-month-title">{headerTitle}</h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="tabs" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`tab-btn ${viewMode === 'week' ? 'active' : ''}`}
                onClick={() => setViewMode('week')}
              >
                Semana
              </button>
              <button
                type="button"
                className={`tab-btn ${viewMode === 'month' ? 'active' : ''}`}
                onClick={() => setViewMode('month')}
              >
                Mês
              </button>
            </div>
            <button
              type="button"
              className={viewMode === pinnedView ? 'btn btn-soft btn-sm' : 'btn btn-secondary btn-sm'}
              onClick={handlePinView}
              title="Fixar esta visualização como padrão ao abrir o app"
            >
              <Pin size={13} />
              {viewMode === pinnedView
                ? `${viewMode === 'week' ? 'Semana' : 'Mês'} fixada`
                : `Fixar ${viewMode === 'week' ? 'Semana' : 'Mês'}`}
            </button>
          </div>
        </div>

        {/* Category filter toggles (Google Calendar style) */}
        <div className="cal-filters">
          {CATEGORY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`cal-filter-chip ${activeFilters[f.id] ? 'active' : ''}`}
              style={{ '--chip-color': f.color, '--chip-bg': f.bg }}
              onClick={() => toggleFilter(f.id)}
            >
              <span className="dot" />
              {f.label}
            </button>
          ))}
        </div>

        {viewMode === 'month' ? (
          <>
            <div className="cal-weekdays">
              {WEEKDAYS_SHORT.map((w) => (
                <div key={w} className="cal-weekday-cell">
                  {w}
                </div>
              ))}
            </div>
            <div className="cal-month-grid">
              {visibleDays.map((day) => {
                const dayEvents = eventsByDate.get(day.iso) || [];
                const isToday = day.iso === today;
                const isSelected = day.iso === selectedDate;
                return (
                  <button
                    key={day.iso}
                    type="button"
                    className={`cal-day-cell ${!day.inMonth ? 'outside' : ''} ${isToday ? 'today' : ''} ${
                      isSelected ? 'selected' : ''
                    }`}
                    onClick={() => setSelectedDate(day.iso)}
                  >
                    <div className="cal-day-top">
                      <span className="cal-day-num tabular">{day.dayNum}</span>
                    </div>
                    {dayEvents.slice(0, 3).map((ev) => (
                      <span
                        key={ev.id}
                        className={`cal-event-pill ${ev.category} ${ev.done ? 'done' : ''}`}
                        title={`${ev.title}${ev.price ? ` (${formatBRL(ev.price)})` : ''}`}
                      >
                        {ev.done ? '✓ ' : ''}
                        {ev.title}
                      </span>
                    ))}
                    {dayEvents.length > 3 && (
                      <span className="cal-more-label">+{dayEvents.length - 3} mais</span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="cal-week-grid">
            {visibleDays.map((day) => {
              const dayEvents = eventsByDate.get(day.iso) || [];
              const isToday = day.iso === today;
              const isSelected = day.iso === selectedDate;
              return (
                <div
                  key={day.iso}
                  className={`cal-week-col ${isSelected ? 'selected' : ''}`}
                  onClick={() => setSelectedDate(day.iso)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      {WEEKDAYS_SHORT[day.dow]}
                    </span>
                    <span
                      className="cal-day-num tabular"
                      style={isToday ? { background: 'var(--accent-brand)', color: '#fff' } : undefined}
                    >
                      {day.dayNum}
                    </span>
                  </div>
                  {dayEvents.length === 0 ? (
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Livre</span>
                  ) : (
                    dayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className={`cal-week-event ${ev.category} ${ev.done ? 'done' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          navigateForEvent(ev);
                        }}
                      >
                        <strong>
                          {ev.done ? '✓ ' : ''}
                          {ev.title}
                        </strong>
                        <span style={{ opacity: 0.85 }}>{ev.subtitle}</span>
                        {ev.price > 0 && <strong className="tabular">{formatBRL(ev.price)}</strong>}
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ==========================================
          SELECTED DAY DETAIL + QUICK CHECK-INS + ALERTS
          ========================================== */}
      <div className="grid-main-side">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Selected Day Events */}
          <section className="card">
            <div className="section-header">
              <h2 className="section-title" style={{ textTransform: 'capitalize' }}>
                <CalendarDays size={18} style={{ color: 'var(--accent-brand)' }} />
                {selectedDate === today ? `Hoje — ${formatDateLongBR(selectedDate)}` : formatDateLongBR(selectedDate)}
              </h2>
              {selectedDate !== today && (
                <button type="button" className="btn btn-soft btn-sm" onClick={jumpToToday}>
                  Voltar para hoje
                </button>
              )}
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="empty-state" style={{ padding: '18px 12px' }}>
                Nenhum compromisso, tarefa ou alerta nesta data.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="card-subtle"
                    style={{
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      cursor: 'pointer',
                    }}
                    onClick={() => navigateForEvent(ev)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      {ev.kind === 'task' && ev.meta?.task_id && (
                        <button
                          type="button"
                          className="check-circle"
                          style={
                            ev.done
                              ? { background: 'var(--accent-tasks)', borderColor: 'var(--accent-tasks)' }
                              : undefined
                          }
                          aria-label={ev.done ? 'Desmarcar tarefa' : 'Concluir tarefa'}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleTaskId(ev.meta.task_id);
                          }}
                        >
                          {ev.done && <Check size={13} />}
                        </button>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span className={`cal-event-pill ${ev.category} ${ev.done ? 'done' : ''}`}>
                            {ev.category === 'workout'
                              ? ev.done
                                ? 'Treino feito'
                                : 'Treino planejado'
                              : ev.category === 'tasks'
                                ? ev.kind === 'note'
                                  ? 'Anotação'
                                  : ev.done
                                    ? 'Tarefa feita'
                                    : 'Tarefa'
                                : ev.category === 'shopping'
                                  ? 'Comprar mais'
                                  : ev.category === 'expiry'
                                    ? 'Validade'
                                    : ev.category === 'skincare'
                                      ? 'Skincare'
                                      : 'Remédios'}
                          </span>
                          <strong
                            style={{
                              fontSize: '0.92rem',
                              textDecoration: ev.kind === 'task' && ev.done ? 'line-through' : 'none',
                              opacity: ev.kind === 'task' && ev.done ? 0.68 : 1,
                            }}
                          >
                            {ev.title}
                          </strong>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                          {ev.subtitle}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {ev.price > 0 && <strong className="tabular">{formatBRL(ev.price)}</strong>}
                      <ArrowRight size={15} style={{ color: 'var(--text-muted)' }} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick add task right onto selected calendar date */}
            <form
              onSubmit={handleQuickAddDayTask}
              style={{ display: 'flex', gap: 8, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}
            >
              <input
                className="input"
                style={{ flex: 1 }}
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder={`Adicionar tarefa para ${formatDateBR(selectedDate)}...`}
              />
              <button
                type="submit"
                className="btn btn-soft btn-sm"
                style={{ '--module-accent': 'var(--accent-tasks)', '--module-accent-soft': 'var(--accent-tasks-soft)' }}
                disabled={!quickTaskTitle.trim()}
              >
                <Plus size={14} /> Adicionar
              </button>
            </form>
          </section>

          {/* Pending Tasks Quick Card */}
          <section className="card" style={{ '--module-accent': 'var(--accent-tasks)' }}>
            <div className="section-header">
              <h2 className="section-title" style={{ color: 'var(--accent-tasks)' }}>
                <CheckSquare size={18} /> Tarefas & Lembretes ({tasksInfo.pending_count} pendentes)
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('tasks')}>
                Ver tudo <ArrowRight size={14} />
              </button>
            </div>
            {!tasksInfo.focus_list?.length ? (
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Nenhuma tarefa pendente. Adicione acima ou na aba Tarefas & Anotações!
              </p>
            ) : (
              <div>
                {tasksInfo.focus_list.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`check-row ${t.completed ? 'done' : ''}`}
                    style={{ width: '100%', textAlign: 'left', padding: '9px 11px' }}
                    onClick={() => handleToggleTaskId(t.id)}
                  >
                    <span className="check-circle">{Boolean(t.completed) && <Check size={12} />}</span>
                    <span
                      style={{
                        flex: 1,
                        fontSize: '0.86rem',
                        fontWeight: 600,
                        textDecoration: t.completed ? 'line-through' : 'none',
                      }}
                    >
                      {t.title}
                    </span>
                    {t.due_date && (
                      <span
                        className={
                          !t.completed && t.due_date < today
                            ? 'badge badge-danger tabular'
                            : t.due_date === today
                              ? 'badge badge-warn tabular'
                              : 'badge badge-neutral tabular'
                        }
                      >
                        {t.due_date === today ? 'Hoje' : formatDateBR(t.due_date)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Interactive Today Quick Check-ins */}
          <section className="card">
            <div className="section-header">
              <h2 className="section-title" style={{ color: 'var(--accent-nutrition)' }}>
                <Droplets size={18} /> Água & Alimentação de Hoje
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('nutrition')}>
                Nutricionista <ArrowRight size={14} />
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: 8 }}>
              <span className="tabular">
                <strong>{nutrition.water_ml} ml</strong> de {nutrition.water_target_ml} ml ({waterPct}%)
              </span>
              <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                {nutrition.calories_today} kcal · {nutrition.protein_today}g prot
              </span>
            </div>
            <div className="progress-track" style={{ marginBottom: 14 }}>
              <div className="progress-fill" style={{ width: `${waterPct}%`, background: 'var(--accent-nutrition)' }} />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleWater(250)}>
                + 250 ml
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleWater(500)}>
                + 500 ml
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('nutrition')}>
                + Registrar refeição
              </button>
            </div>
          </section>

          {/* Today Skincare & Meds Checklists */}
          <div className="grid-2">
            <section className="card" style={{ '--module-accent': 'var(--accent-skincare)' }}>
              <div className="section-header">
                <h2 className="section-title" style={{ color: 'var(--accent-skincare)' }}>
                  <Sparkles size={17} /> Skincare Hoje
                </h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('skincare')}>
                  Abrir <ArrowRight size={14} />
                </button>
              </div>
              {skincare.morning.length === 0 && skincare.night.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Nenhum produto cadastrado ainda.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Sun size={13} /> Manhã ({morningDone}/{skincare.morning.length})
                    </div>
                    {skincare.morning.map((p) => {
                      const checked = skincare.checked_morning_ids.includes(p.id);
                      return (
                        <button
                          key={`m-${p.id}`}
                          type="button"
                          className={`check-row ${checked ? 'done' : ''}`}
                          style={{ width: '100%', textAlign: 'left', padding: '8px 10px' }}
                          onClick={() => handleToggleSkin(p.id, 'manha')}
                        >
                          <span className="check-circle">{checked && <Check size={12} />}</span>
                          <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Moon size={13} /> Noite ({nightDone}/{skincare.night.length})
                    </div>
                    {skincare.night.map((p) => {
                      const checked = skincare.checked_night_ids.includes(p.id);
                      return (
                        <button
                          key={`n-${p.id}`}
                          type="button"
                          className={`check-row ${checked ? 'done' : ''}`}
                          style={{ width: '100%', textAlign: 'left', padding: '8px 10px' }}
                          onClick={() => handleToggleSkin(p.id, 'noite')}
                        >
                          <span className="check-circle">{checked && <Check size={12} />}</span>
                          <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            <section className="card" style={{ '--module-accent': 'var(--accent-meds)' }}>
              <div className="section-header">
                <h2 className="section-title" style={{ color: 'var(--accent-meds)' }}>
                  <Pill size={17} /> Remédios ({dosesTaken}/{medications.today_doses.length})
                </h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('medications')}>
                  Abrir <ArrowRight size={14} />
                </button>
              </div>
              {medications.today_doses.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Nenhum remédio agendado.
                </p>
              ) : (
                <div>
                  {medications.today_doses.map((dose) => (
                    <button
                      key={`${dose.medication_id}-${dose.time}`}
                      type="button"
                      className={`check-row ${dose.taken ? 'done' : ''}`}
                      style={{ width: '100%', textAlign: 'left', padding: '8px 10px' }}
                      onClick={() => handleToggleMed(dose.medication_id, dose.time)}
                    >
                      <span className="check-circle">{dose.taken && <Check size={12} />}</span>
                      <span style={{ flex: 1, fontSize: '0.82rem', fontWeight: 600 }}>{dose.name}</span>
                      <span className="badge badge-neutral tabular">{dose.time}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Right Sidebar: Shopping Forecast & Expiring Skincare */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="card">
            <div className="section-header">
              <h2 className="section-title">
                <ShoppingBag size={18} style={{ color: 'var(--accent-nutrition)' }} /> Próximas Compras (30d)
              </h2>
            </div>

            <div className="inv-price-row" style={{ marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Total previsto
                </div>
                <div className="inv-price tabular">{formatBRL(total_restock_cost_30d)}</div>
              </div>
              <div className="inv-date-block tabular">
                <div>Skincare: {formatBRL(skincare.restock_cost_30d)}</div>
                <div>Remédios: {formatBRL(medications.restock_cost_30d)}</div>
              </div>
            </div>

            {restock_alerts.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 10px' }}>
                <div className="empty-state-title">Estoque em dia</div>
                <p style={{ margin: 0, fontSize: '0.82rem' }}>
                  Nenhum item previsto para acabar nos próximos 30 dias.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {restock_alerts.map((item) => (
                  <div
                    key={`${item.item_type}-${item.id}`}
                    className="card-subtle"
                    style={{ padding: '11px 13px', cursor: 'pointer' }}
                    onClick={() => onNavigate(item.item_type === 'skincare' ? 'skincare' : 'medications')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{item.name}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          {item.item_type === 'skincare' ? 'Skincare' : 'Remédio'}
                          {item.subtitle ? ` · ${item.subtitle}` : ''}
                        </div>
                      </div>
                      <span className={statusBadgeClass(item.status)}>{formatDaysLeft(item.days_left)}</span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginTop: 8,
                        fontSize: '0.8rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span>Acaba: {formatDateBR(item.run_out_date)}</span>
                      <strong className="tabular" style={{ color: 'var(--text-primary)' }}>
                        {formatBRL(item.price)}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="section-header">
              <h2 className="section-title">
                <AlertTriangle size={18} style={{ color: 'var(--status-danger)' }} /> Validades Skincare (60d)
              </h2>
            </div>
            {expiring_alerts.length === 0 ? (
              <div className="empty-state" style={{ padding: '18px 10px' }}>
                <p style={{ margin: 0, fontSize: '0.82rem' }}>
                  Nenhum produto vencendo nos próximos 60 dias. Cadastre a data de validade na aba Skincare.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {expiring_alerts.map((item) => (
                  <div
                    key={`exp-${item.id}`}
                    className="card-subtle"
                    style={{ padding: '11px 13px', cursor: 'pointer' }}
                    onClick={() => onNavigate('skincare')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{item.name}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          Validade: {formatDateBR(item.expiration_date)}
                        </div>
                      </div>
                      <span className={expiryBadgeClass(item.expiry_status)}>
                        {formatExpiryDays(item.days_until_expiry)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
