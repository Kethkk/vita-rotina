import { useEffect, useState } from 'react';
import {
  Dumbbell,
  Sparkles,
  Flame,
  TrendingUp,
  Plus,
  CheckCircle2,
  Trash2,
  UserCheck,
  X,
  Clock,
  CalendarDays,
  Pencil,
} from 'lucide-react';
import { apiFetch, formatDateBR, todayISO } from '../api.js';
import AiChatPanel from '../components/AiChatPanel.jsx';

const WEEKDAY_OPTIONS = [
  { key: 1, short: 'Seg', full: 'Segunda' },
  { key: 2, short: 'Ter', full: 'Terça' },
  { key: 3, short: 'Qua', full: 'Quarta' },
  { key: 4, short: 'Qui', full: 'Quinta' },
  { key: 5, short: 'Sex', full: 'Sexta' },
  { key: 6, short: 'Sáb', full: 'Sábado' },
  { key: 0, short: 'Dom', full: 'Domingo' },
];

function parsePlanDays(dayStr) {
  const s = String(dayStr || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!s) return [];
  if (s.includes('todos') || s.includes('diario')) return [1, 2, 3, 4, 5, 6, 0];
  if (s.includes('segunda a sexta') || s.includes('seg a sex')) return [1, 2, 3, 4, 5];
  const out = [];
  if (/\bseg/.test(s)) out.push(1);
  if (/\bter/.test(s)) out.push(2);
  if (/\bqua/.test(s)) out.push(3);
  if (/\bqui/.test(s)) out.push(4);
  if (/\bsex/.test(s)) out.push(5);
  if (/\bsab/.test(s)) out.push(6);
  if (/\bdom/.test(s)) out.push(0);
  return out;
}

function formatDaysList(dayKeys) {
  const ordered = WEEKDAY_OPTIONS.filter((d) => dayKeys.includes(d.key)).map((d) => d.full);
  return ordered.length ? ordered.join(' / ') : 'Flexível';
}

const EMPTY_EXERCISE = () => ({ name: '', sets: '3', reps: '12', rest: '60s', notes: '' });

export default function WorkoutsPage({ hasApiKey, geminiModel, onOpenSettings, onDashboardRefresh, showToast }) {
  const [subTab, setSubTab] = useState('plans');
  const [overview, setOverview] = useState(null);
  const [messages, setMessages] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [focusPrompt, setFocusPrompt] = useState('');

  const [logModalPlan, setLogModalPlan] = useState(null);
  const [logForm, setLogForm] = useState({
    title: '',
    sport: 'Musculação',
    duration_min: 45,
    feeling: 4,
    notes: '',
    date: todayISO(),
  });

  // Create / Edit plan modal
  const [editingPlan, setEditingPlan] = useState(null); // null | 'new' | plan object
  const [planForm, setPlanForm] = useState({
    title: '',
    sport: 'Musculação',
    days: [1],
    duration_min: 45,
    intensity: 'Moderada',
    exercises: [EMPTY_EXERCISE()],
  });

  const [metricForm, setMetricForm] = useState({
    label: 'Peso corporal',
    value: '',
    unit: 'kg',
    date: todayISO(),
    notes: '',
  });
  const [profileForm, setProfileForm] = useState(null);

  const loadAll = async () => {
    const [ov, chat] = await Promise.all([
      apiFetch('/api/fitness/overview'),
      apiFetch('/api/ai/trainer/messages'),
    ]);
    setOverview(ov);
    setProfileForm(ov.profile);
    setMessages(chat.messages || []);
  };

  useEffect(() => {
    loadAll().catch((err) => showToast(err.message));
  }, []);

  const handleSendChat = async (text) => {
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/trainer/chat', { method: 'POST', body: { message: text } });
      await loadAll();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleCheckin = async () => {
    setSubTab('ai');
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/trainer/checkin', { method: 'POST' });
      await loadAll();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleGenerateWeek = async () => {
    setSubTab('ai');
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/trainer/generate-week', {
        method: 'POST',
        body: { focus: focusPrompt },
      });
      setFocusPrompt('');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleGenerateWorkout = async () => {
    setSubTab('ai');
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/trainer/generate-workout', {
        method: 'POST',
        body: { focus: focusPrompt },
      });
      setFocusPrompt('');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveAiPlan = async (plan) => {
    try {
      await apiFetch('/api/fitness/plans', {
        method: 'POST',
        body: { ...plan, ai_generated: true },
      });
      await loadAll();
      onDashboardRefresh();
      showToast('Treino salvo em "Semana de Treinos" e na Agenda!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleApplyWeeklyWorkouts = async (plans, replace) => {
    try {
      await apiFetch('/api/fitness/plans/apply-week', {
        method: 'POST',
        body: { plans, replace },
      });
      await loadAll();
      onDashboardRefresh();
      setSubTab('plans');
      showToast('Semana completa de treinos colocada na sua Agenda! Você pode ajustar dias e exercícios a qualquer hora.');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleClearChat = async () => {
    await apiFetch('/api/ai/trainer/messages', { method: 'DELETE' });
    setMessages([]);
  };

  const openNewPlanModal = (defaultDayKey = 1) => {
    setPlanForm({
      title: '',
      sport: 'Musculação',
      days: defaultDayKey !== null ? [defaultDayKey] : [1],
      duration_min: 45,
      intensity: 'Moderada',
      exercises: [
        { name: 'Agachamento Livre', sets: '4', reps: '10', rest: '90s', notes: '' },
        { name: 'Prancha Isométrica', sets: '3', reps: '45s', rest: '45s', notes: '' },
      ],
    });
    setEditingPlan('new');
  };

  const openEditPlanModal = (plan) => {
    setPlanForm({
      title: plan.title,
      sport: plan.sport || 'Musculação',
      days: parsePlanDays(plan.day_of_week),
      duration_min: plan.duration_min || 45,
      intensity: plan.intensity || 'Moderada',
      exercises:
        Array.isArray(plan.exercises) && plan.exercises.length
          ? plan.exercises.map((ex) => ({
              name: ex.name || '',
              sets: ex.sets || '3',
              reps: ex.reps || '12',
              rest: ex.rest || '60s',
              notes: ex.notes || '',
            }))
          : [EMPTY_EXERCISE()],
    });
    setEditingPlan(plan);
  };

  const handleQuickTogglePlanDay = async (plan, dayKey) => {
    const current = parsePlanDays(plan.day_of_week);
    const next = current.includes(dayKey) ? current.filter((d) => d !== dayKey) : [...current, dayKey];
    const nextLabel = formatDaysList(next);
    try {
      await apiFetch(`/api/fitness/plans/${plan.id}`, {
        method: 'PUT',
        body: { day_of_week: nextLabel },
      });
      await loadAll();
      onDashboardRefresh();
      showToast(`Dias atualizados na Agenda: ${nextLabel}`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    const cleanedExercises = (planForm.exercises || [])
      .filter((ex) => String(ex.name || '').trim())
      .map((ex) => ({
        name: String(ex.name).trim(),
        sets: String(ex.sets || '3').trim(),
        reps: String(ex.reps || '12').trim(),
        rest: String(ex.rest || '60s').trim(),
        notes: String(ex.notes || '').trim(),
      }));

    const payload = {
      title: planForm.title,
      sport: planForm.sport,
      day_of_week: formatDaysList(planForm.days),
      duration_min: Number(planForm.duration_min) || 45,
      intensity: planForm.intensity,
      exercises: cleanedExercises,
    };

    try {
      if (editingPlan === 'new') {
        await apiFetch('/api/fitness/plans', { method: 'POST', body: payload });
        showToast('Treino adicionado à sua semana e à Agenda!');
      } else {
        await apiFetch(`/api/fitness/plans/${editingPlan.id}`, { method: 'PUT', body: payload });
        showToast('Treino atualizado na sua semana e na Agenda!');
      }
      setEditingPlan(null);
      await loadAll();
      onDashboardRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const openLogModal = (plan = null) => {
    setLogModalPlan(plan || { id: null });
    setLogForm({
      title: plan?.title || '',
      sport: plan?.sport || 'Musculação',
      duration_min: plan?.duration_min || 45,
      feeling: 4,
      notes: '',
      date: todayISO(),
    });
  };

  const handleSubmitLog = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/fitness/logs', {
        method: 'POST',
        body: { ...logForm, plan_id: logModalPlan?.id || null },
      });
      setLogModalPlan(null);
      await loadAll();
      onDashboardRefresh();
      showToast('Treino registrado! Evolução atualizada.');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleAddMetric = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/fitness/metrics', { method: 'POST', body: metricForm });
      setMetricForm({ ...metricForm, value: '', notes: '' });
      await loadAll();
      showToast('Medição de evolução registrada!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/settings', { method: 'PUT', body: { fitness_profile: profileForm } });
      await loadAll();
      onDashboardRefresh();
      showToast('Perfil fitness salvo! Seu Personal IA já usa essas informações.');
    } catch (err) {
      showToast(err.message);
    }
  };

  const stats = overview?.stats || { workouts_this_week: 0, target_per_week: 4, streak_days: 0, total_workouts: 0 };
  const plans = overview?.plans || [];

  return (
    <div
      style={{
        '--module-accent': 'var(--accent-fitness)',
        '--module-accent-soft': 'var(--accent-fitness-soft)',
        '--module-hero-bg': 'var(--hero-fitness)',
      }}
    >
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Esportes & Desenvolvimento Físico</div>
          <h1 className="page-title">Treinos & Personal IA</h1>
          <p className="page-subtitle">
            Gere a semana completa de treinos com IA, sincronize na Agenda e ajuste dias e exercícios quando quiser.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={handleGenerateWeek} disabled={aiLoading}>
            <CalendarDays size={15} /> Gerar Semana Completa IA
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openNewPlanModal(1)}>
            <Plus size={15} /> Novo Treino
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Últimos 7 dias</div>
          <div className="stat-value tabular">
            {stats.workouts_this_week}/{stats.target_per_week}
          </div>
          <div className="stat-hint">Meta semanal</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Sequência atual</div>
          <div className="stat-value tabular">{stats.streak_days}d</div>
          <div className="stat-hint">Dias consecutivos</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total registrados</div>
          <div className="stat-value tabular">{stats.total_workouts}</div>
          <div className="stat-hint">Treinos concluídos</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Treinos na semana</div>
          <div className="stat-value tabular">{plans.length}</div>
          <div className="stat-hint">Sincronizados na Agenda</div>
        </div>
      </section>

      <div className="tabs" role="tablist">
        <button type="button" className={`tab-btn ${subTab === 'plans' ? 'active' : ''}`} onClick={() => setSubTab('plans')}>
          <CalendarDays size={15} /> Semana de Treinos ({plans.length})
        </button>
        <button type="button" className={`tab-btn ${subTab === 'ai' ? 'active' : ''}`} onClick={() => setSubTab('ai')}>
          <Sparkles size={15} /> Personal IA
        </button>
        <button type="button" className={`tab-btn ${subTab === 'progress' ? 'active' : ''}`} onClick={() => setSubTab('progress')}>
          <TrendingUp size={15} /> Evolução & Histórico
        </button>
        <button type="button" className={`tab-btn ${subTab === 'profile' ? 'active' : ''}`} onClick={() => setSubTab('profile')}>
          <UserCheck size={15} /> Perfil Fitness
        </button>
      </div>

      {/* ==========================================
          TAB 1: SEMANA DE TREINOS (AJUSTAR DIAS & EXERCÍCIOS)
          ========================================== */}
      {subTab === 'plans' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Visual 7-day Workout Week Strip */}
          <section className="card">
            <div className="section-header">
              <h2 className="section-title">
                <CalendarDays size={18} style={{ color: 'var(--accent-fitness)' }} /> Sua Semana de Exercícios na Agenda
              </h2>
              <button type="button" className="btn btn-soft btn-sm" onClick={handleGenerateWeek} disabled={aiLoading}>
                <Sparkles size={14} /> Recriar semana com IA
              </button>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
                gap: 10,
              }}
            >
              {WEEKDAY_OPTIONS.map((day) => {
                const dayPlans = plans.filter((p) => parsePlanDays(p.day_of_week).includes(day.key));
                return (
                  <div
                    key={day.key}
                    className="card-subtle"
                    style={{
                      padding: '10px 11px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                      minHeight: 106,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.8rem', color: dayPlans.length ? 'var(--accent-fitness)' : 'var(--text-muted)' }}>
                        {day.full}
                      </strong>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24, borderRadius: 7 }}
                        title={`Adicionar treino na ${day.full}`}
                        onClick={() => openNewPlanModal(day.key)}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                    {dayPlans.length === 0 ? (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Descanso</span>
                    ) : (
                      dayPlans.map((dp) => (
                        <button
                          key={`${day.key}-${dp.id}`}
                          type="button"
                          onClick={() => openEditPlanModal(dp)}
                          style={{
                            border: 'none',
                            borderRadius: 8,
                            padding: '6px 7px',
                            background: 'var(--accent-fitness-soft)',
                            color: 'var(--accent-fitness)',
                            textAlign: 'left',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            lineHeight: 1.25,
                          }}
                          title="Clique para editar treino e exercícios"
                        >
                          {dp.title}
                        </button>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Detailed Editable Plan Cards */}
          <div className="grid-2">
            {!plans.length ? (
              <div className="card" style={{ gridColumn: '1 / -1' }}>
                <div className="empty-state">
                  <Dumbbell size={28} style={{ color: 'var(--accent-fitness)' }} />
                  <div className="empty-state-title">Nenhum treino programado na semana</div>
                  <p style={{ margin: '0 0 14px', fontSize: '0.88rem' }}>
                    Peça ao Personal IA para criar sua semana completa de exercícios e colocar tudo na Agenda automaticamente!
                  </p>
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-primary" onClick={handleGenerateWeek} disabled={aiLoading}>
                      <Sparkles size={15} /> Gerar Semana Completa IA
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => openNewPlanModal(1)}>
                      <Plus size={15} /> Criar Manualmente
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              plans.map((plan) => {
                const activeDays = parsePlanDays(plan.day_of_week);
                return (
                  <div key={plan.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{plan.title}</h3>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                          {plan.sport} · {plan.duration_min} min · {plan.intensity}
                        </div>
                      </div>
                      {Boolean(plan.ai_generated) && <span className="badge badge-ok">IA</span>}
                    </div>

                    {/* 1-click Weekday adjuster synced with Agenda */}
                    <div>
                      <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                        Dias na Agenda (toque para ajustar):
                      </div>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        {WEEKDAY_OPTIONS.map((d) => {
                          const on = activeDays.includes(d.key);
                          return (
                            <button
                              key={d.key}
                              type="button"
                              onClick={() => handleQuickTogglePlanDay(plan, d.key)}
                              style={{
                                border: on ? '1px solid var(--accent-fitness)' : '1px solid var(--border-subtle)',
                                background: on ? 'var(--accent-fitness)' : 'var(--bg-subtle)',
                                color: on ? '#fff' : 'var(--text-secondary)',
                                borderRadius: 8,
                                padding: '4px 8px',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                              }}
                            >
                              {d.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                      {(plan.exercises || []).map((ex, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '8px 10px',
                            borderRadius: 9,
                            background: 'var(--bg-subtle)',
                            fontSize: '0.84rem',
                          }}
                        >
                          <div>
                            <strong>{ex.name}</strong>
                            {ex.notes && <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{ex.notes}</div>}
                          </div>
                          <div className="tabular" style={{ textAlign: 'right', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                            <strong>{ex.sets}×{ex.reps}</strong>
                            {ex.rest && ex.rest !== '-' && <div style={{ fontSize: '0.72rem' }}>Desc. {ex.rest}</div>}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, paddingTop: 4, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => openLogModal(plan)}>
                        <CheckCircle2 size={14} /> Concluir hoje
                      </button>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditPlanModal(plan)}>
                          <Pencil size={13} /> Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          onClick={async () => {
                            if (!window.confirm(`Remover "${plan.title}" da sua semana?`)) return;
                            await apiFetch(`/api/fitness/plans/${plan.id}`, { method: 'DELETE' });
                            await loadAll();
                            onDashboardRefresh();
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==========================================
          TAB 2: PERSONAL IA
          ========================================== */}
      {subTab === 'ai' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: '14px 18px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Foco opcional (ex: 4 dias foco glúteos + 2 corridas, treinos de 40min)..."
            />
            <button type="button" className="btn btn-primary" disabled={aiLoading} onClick={handleGenerateWeek}>
              <CalendarDays size={15} /> Gerar Semana Completa IA
            </button>
            <button type="button" className="btn btn-secondary" disabled={aiLoading} onClick={handleGenerateWorkout}>
              <Sparkles size={15} /> Treino Único
            </button>
            <button type="button" className="btn btn-soft" disabled={aiLoading} onClick={handleCheckin}>
              <Flame size={15} /> Cobrar Evolução
            </button>
          </div>

          <AiChatPanel
            title="Assistente Personal Trainer (Gemini)"
            subtitle="Monta sua semana inteira de treinos direto na Agenda, cobra disciplina e acompanha sua evolução."
            messages={messages}
            loading={aiLoading}
            hasApiKey={hasApiKey}
            geminiModel={geminiModel}
            placeholder="Peça para ajustar um dia da semana, trocar um exercício, aumentar carga ou cobrar seu treino..."
            quickActions={[
              { label: 'Montar semana inteira na Agenda', icon: <CalendarDays size={14} />, onClick: handleGenerateWeek },
              { label: 'Me cobre hoje!', icon: <Flame size={14} />, onClick: handleCheckin },
              {
                label: 'Avaliar minha evolução',
                icon: <TrendingUp size={14} />,
                onClick: () =>
                  handleSendChat('Avalie minha evolução recente nos treinos e me diga onde posso melhorar nesta semana.'),
              },
            ]}
            onSend={handleSendChat}
            onClear={handleClearChat}
            onSaveWorkoutPlan={handleSaveAiPlan}
            onApplyWeeklyWorkoutPlan={handleApplyWeeklyWorkouts}
            onOpenSettings={onOpenSettings}
          />
        </div>
      )}

      {/* ==========================================
          TAB 3: EVOLUÇÃO & HISTÓRICO
          ========================================== */}
      {subTab === 'progress' && (
        <div className="grid-main-side">
          <section className="card">
            <div className="section-header">
              <h2 className="section-title">Histórico de Treinos Realizados</h2>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => openLogModal(null)}>
                <Plus size={14} /> Registrar
              </button>
            </div>
            {!overview?.logs?.length ? (
              <div className="empty-state" style={{ padding: 24 }}>
                Nenhum treino registrado ainda. Clique em "Concluir hoje" após se exercitar!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {overview.logs.map((log) => (
                  <div key={log.id} className="card-subtle" style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <strong>{log.title}</strong>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {formatDateBR(log.date)} · {log.sport} · <Clock size={12} style={{ verticalAlign: -1 }} /> {log.duration_min} min
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="badge badge-ok">Energia {log.feeling}/5</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={async () => {
                            await apiFetch(`/api/fitness/logs/${log.id}`, { method: 'DELETE' });
                            await loadAll();
                            onDashboardRefresh();
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    {log.notes && <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{log.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="section-header">
              <h2 className="section-title">Medidas & Marcas Esportivas</h2>
            </div>
            <form onSubmit={handleAddMetric} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Indicador</label>
                  <input
                    className="input"
                    value={metricForm.label}
                    onChange={(e) => setMetricForm({ ...metricForm, label: e.target.value })}
                    placeholder="Ex: Peso, 5km, Agachamento"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Data</label>
                  <input
                    type="date"
                    className="input"
                    value={metricForm.date}
                    onChange={(e) => setMetricForm({ ...metricForm, date: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Valor</label>
                  <input
                    type="number"
                    step="0.1"
                    className="input"
                    value={metricForm.value}
                    onChange={(e) => setMetricForm({ ...metricForm, value: e.target.value })}
                    placeholder="64.5"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Unidade</label>
                  <input
                    className="input"
                    value={metricForm.unit}
                    onChange={(e) => setMetricForm({ ...metricForm, unit: e.target.value })}
                    placeholder="kg, min, reps"
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={14} /> Salvar Evolução
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(overview?.metrics || []).map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-subtle)',
                    fontSize: '0.86rem',
                  }}
                >
                  <div>
                    <strong>{m.label}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{formatDateBR(m.date)}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong className="tabular">
                      {m.value} {m.unit}
                    </strong>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await apiFetch(`/api/fitness/metrics/${m.id}`, { method: 'DELETE' });
                        await loadAll();
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==========================================
          TAB 4: PERFIL FITNESS
          ========================================== */}
      {subTab === 'profile' && profileForm && (
        <form className="card" onSubmit={handleSaveProfile} style={{ maxWidth: 720 }}>
          <div className="section-header">
            <h2 className="section-title">Seu Perfil de Treinos (usado pelo Personal IA)</h2>
          </div>
          <div className="form-grid">
            <div className="form-group full">
              <label className="form-label">Objetivo principal</label>
              <input
                className="input"
                value={profileForm.goal || ''}
                onChange={(e) => setProfileForm({ ...profileForm, goal: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Esportes que pratica / gosta</label>
              <input
                className="input"
                value={profileForm.sports || ''}
                onChange={(e) => setProfileForm({ ...profileForm, sports: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Nível atual</label>
              <select
                className="select"
                value={profileForm.level || 'Intermediário'}
                onChange={(e) => setProfileForm({ ...profileForm, level: e.target.value })}
              >
                <option>Iniciante</option>
                <option>Intermediário</option>
                <option>Avançado</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Quantos dias quer treinar por semana</label>
              <input
                type="number"
                min="1"
                max="7"
                className="input"
                value={profileForm.daysPerWeek || 4}
                onChange={(e) => setProfileForm({ ...profileForm, daysPerWeek: Number(e.target.value) })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Tom de cobrança do Personal IA</label>
              <select
                className="select"
                value={profileForm.coachTone || 'Firme e motivador'}
                onChange={(e) => setProfileForm({ ...profileForm, coachTone: e.target.value })}
              >
                <option>Firme e motivador</option>
                <option>Direto e exigente (sem desculpas)</option>
                <option>Gentil e encorajador</option>
              </select>
            </div>
            <div className="form-group full">
              <label className="form-label">Onde treina / equipamentos disponíveis</label>
              <input
                className="input"
                value={profileForm.equipment || ''}
                onChange={(e) => setProfileForm({ ...profileForm, equipment: e.target.value })}
              />
            </div>
            <div className="form-group full">
              <label className="form-label">Restrições, dores ou lesões</label>
              <textarea
                className="textarea"
                value={profileForm.injuries || ''}
                onChange={(e) => setProfileForm({ ...profileForm, injuries: e.target.value })}
              />
            </div>
          </div>
          <div style={{ marginTop: 18 }}>
            <button type="submit" className="btn btn-primary">
              Salvar Perfil Fitness
            </button>
          </div>
        </form>
      )}

      {/* Modal: Log Completed Workout */}
      {logModalPlan && (
        <div className="modal-backdrop" onClick={() => setLogModalPlan(null)}>
          <form className="modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmitLog}>
            <div className="modal-header">
              <h2 className="modal-title">Registrar Treino Realizado</h2>
              <button type="button" className="icon-btn" onClick={() => setLogModalPlan(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group full">
                <label className="form-label">Nome do treino</label>
                <input
                  className="input"
                  value={logForm.title}
                  onChange={(e) => setLogForm({ ...logForm, title: e.target.value })}
                  placeholder="Ex: Treino A — Inferiores"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Esporte</label>
                <input
                  className="input"
                  value={logForm.sport}
                  onChange={(e) => setLogForm({ ...logForm, sport: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Data</label>
                <input
                  type="date"
                  className="input"
                  value={logForm.date}
                  onChange={(e) => setLogForm({ ...logForm, date: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Duração (minutos)</label>
                <input
                  type="number"
                  className="input"
                  value={logForm.duration_min}
                  onChange={(e) => setLogForm({ ...logForm, duration_min: Number(e.target.value) })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Como você se sentiu? (1 a 5)</label>
                <select
                  className="select"
                  value={logForm.feeling}
                  onChange={(e) => setLogForm({ ...logForm, feeling: Number(e.target.value) })}
                >
                  <option value={5}>5 — Excelente / Cheio(a) de energia</option>
                  <option value={4}>4 — Muito bem</option>
                  <option value={3}>3 — Normal</option>
                  <option value={2}>2 — Cansado(a)</option>
                  <option value={1}>1 — Pesado / Desgastado(a)</option>
                </select>
              </div>
              <div className="form-group full">
                <label className="form-label">Notas de evolução (cargas, ritmo, sensações)</label>
                <textarea
                  className="textarea"
                  value={logForm.notes}
                  onChange={(e) => setLogForm({ ...logForm, notes: e.target.value })}
                  placeholder="Ex: Subi 2kg no supino, sem dor no joelho..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setLogModalPlan(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Confirmar Treino
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create / Edit Plan (Interactive Weekday Chips + Exercise Rows) */}
      {editingPlan && (
        <div className="modal-backdrop" onClick={() => setEditingPlan(null)}>
          <form className="modal-panel" style={{ maxWidth: 660 }} onClick={(e) => e.stopPropagation()} onSubmit={handleSavePlan}>
            <div className="modal-header">
              <h2 className="modal-title">{editingPlan === 'new' ? 'Novo Treino' : 'Editar Treino & Dias'}</h2>
              <button type="button" className="icon-btn" onClick={() => setEditingPlan(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group full">
                <label className="form-label">Título do treino *</label>
                <input
                  className="input"
                  value={planForm.title}
                  onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                  placeholder="Ex: Treino B — Superiores"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Esporte</label>
                <input
                  className="input"
                  value={planForm.sport}
                  onChange={(e) => setPlanForm({ ...planForm, sport: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label className="form-label">Duração (min)</label>
                  <input
                    type="number"
                    className="input"
                    value={planForm.duration_min}
                    onChange={(e) => setPlanForm({ ...planForm, duration_min: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="form-label">Intensidade</label>
                  <input
                    className="input"
                    value={planForm.intensity}
                    onChange={(e) => setPlanForm({ ...planForm, intensity: e.target.value })}
                  />
                </div>
              </div>

              {/* Weekday multi-select chips */}
              <div className="form-group full">
                <label className="form-label">Dias da semana na Agenda</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {WEEKDAY_OPTIONS.map((d) => {
                    const selected = planForm.days.includes(d.key);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => {
                          const next = selected
                            ? planForm.days.filter((k) => k !== d.key)
                            : [...planForm.days, d.key];
                          setPlanForm({ ...planForm, days: next });
                        }}
                        style={{
                          border: selected ? '1px solid var(--accent-fitness)' : '1px solid var(--border-subtle)',
                          background: selected ? 'var(--accent-fitness)' : 'var(--bg-subtle)',
                          color: selected ? '#fff' : 'var(--text-primary)',
                          borderRadius: 9,
                          padding: '6px 11px',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                        }}
                      >
                        {d.full}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Exercise Rows */}
              <div className="form-group full">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label className="form-label">Exercícios ({planForm.exercises.length})</label>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => setPlanForm({ ...planForm, exercises: [...planForm.exercises, EMPTY_EXERCISE()] })}
                  >
                    <Plus size={13} /> Adicionar Exercício
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {planForm.exercises.map((ex, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '10px',
                        borderRadius: 10,
                        background: 'var(--bg-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          className="input"
                          style={{ flex: 2 }}
                          placeholder="Nome do exercício"
                          value={ex.name}
                          onChange={(e) =>
                            setPlanForm({
                              ...planForm,
                              exercises: planForm.exercises.map((item, i) =>
                                i === idx ? { ...item, name: e.target.value } : item
                              ),
                            })
                          }
                        />
                        <input
                          className="input"
                          style={{ width: 64 }}
                          placeholder="Sér."
                          title="Séries"
                          value={ex.sets}
                          onChange={(e) =>
                            setPlanForm({
                              ...planForm,
                              exercises: planForm.exercises.map((item, i) =>
                                i === idx ? { ...item, sets: e.target.value } : item
                              ),
                            })
                          }
                        />
                        <input
                          className="input"
                          style={{ width: 78 }}
                          placeholder="Reps"
                          title="Repetições ou tempo"
                          value={ex.reps}
                          onChange={(e) =>
                            setPlanForm({
                              ...planForm,
                              exercises: planForm.exercises.map((item, i) =>
                                i === idx ? { ...item, reps: e.target.value } : item
                              ),
                            })
                          }
                        />
                        <input
                          className="input"
                          style={{ width: 72 }}
                          placeholder="Desc."
                          title="Descanso"
                          value={ex.rest}
                          onChange={(e) =>
                            setPlanForm({
                              ...planForm,
                              exercises: planForm.exercises.map((item, i) =>
                                i === idx ? { ...item, rest: e.target.value } : item
                              ),
                            })
                          }
                        />
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 32, height: 32, flexShrink: 0 }}
                          title="Remover exercício"
                          onClick={() =>
                            setPlanForm({
                              ...planForm,
                              exercises: planForm.exercises.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <input
                        className="input"
                        style={{ fontSize: '0.8rem', padding: '6px 10px' }}
                        placeholder="Observação / carga / dica técnica (opcional)"
                        value={ex.notes || ''}
                        onChange={(e) =>
                          setPlanForm({
                            ...planForm,
                            exercises: planForm.exercises.map((item, i) =>
                              i === idx ? { ...item, notes: e.target.value } : item
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditingPlan(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar na Semana & Agenda
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
