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
} from 'lucide-react';
import { apiFetch, formatDateBR, todayISO } from '../api.js';
import AiChatPanel from '../components/AiChatPanel.jsx';

export default function WorkoutsPage({ hasApiKey, geminiModel, onOpenSettings, onDashboardRefresh, showToast }) {
  const [subTab, setSubTab] = useState('ai');
  const [overview, setOverview] = useState(null);
  const [messages, setMessages] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [focusPrompt, setFocusPrompt] = useState('');

  const [logModalPlan, setLogModalPlan] = useState(null);
  const [logForm, setLogForm] = useState({ title: '', sport: 'Musculação', duration_min: 45, feeling: 4, notes: '', date: todayISO() });

  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({
    title: '',
    sport: 'Musculação',
    day_of_week: 'Segunda / Quinta',
    duration_min: 45,
    intensity: 'Moderada',
    exercisesText: 'Agachamento Livre | 4 | 10 | 90s\nFlexão de Braço | 3 | 12 | 60s',
  });

  const [metricForm, setMetricForm] = useState({ label: 'Peso corporal', value: '', unit: 'kg', date: todayISO(), notes: '' });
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

  const handleGenerateWorkout = async () => {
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
      showToast('Treino salvo em "Meus Treinos"!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleClearChat = async () => {
    await apiFetch('/api/ai/trainer/messages', { method: 'DELETE' });
    setMessages([]);
  };

  const handleCreateManualPlan = async (e) => {
    e.preventDefault();
    const exercises = planForm.exercisesText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, sets = '3', reps = '12', rest = '60s', notes = ''] = line.split('|').map((s) => s.trim());
        return { name, sets, reps, rest, notes };
      });
    try {
      await apiFetch('/api/fitness/plans', {
        method: 'POST',
        body: {
          title: planForm.title,
          sport: planForm.sport,
          day_of_week: planForm.day_of_week,
          duration_min: Number(planForm.duration_min) || 45,
          intensity: planForm.intensity,
          exercises,
        },
      });
      setShowPlanModal(false);
      setPlanForm({ ...planForm, title: '' });
      await loadAll();
      onDashboardRefresh();
      showToast('Novo treino criado!');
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
          <h1 className="page-title">Personal Trainer IA</h1>
          <p className="page-subtitle">Sugestão de treinos, cobrança de consistência e acompanhamento da sua evolução.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => openLogModal(null)}>
            <CheckCircle2 size={15} /> Registrar Treino Feito
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setShowPlanModal(true)}>
            <Plus size={15} /> Novo Plano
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
          <div className="stat-label">Planos ativos</div>
          <div className="stat-value tabular">{overview?.plans?.length || 0}</div>
          <div className="stat-hint">Prontos para executar</div>
        </div>
      </section>

      <div className="tabs" role="tablist">
        <button type="button" className={`tab-btn ${subTab === 'ai' ? 'active' : ''}`} onClick={() => setSubTab('ai')}>
          <Sparkles size={15} /> Personal IA
        </button>
        <button type="button" className={`tab-btn ${subTab === 'plans' ? 'active' : ''}`} onClick={() => setSubTab('plans')}>
          <Dumbbell size={15} /> Meus Treinos ({overview?.plans?.length || 0})
        </button>
        <button type="button" className={`tab-btn ${subTab === 'progress' ? 'active' : ''}`} onClick={() => setSubTab('progress')}>
          <TrendingUp size={15} /> Evolução & Histórico
        </button>
        <button type="button" className={`tab-btn ${subTab === 'profile' ? 'active' : ''}`} onClick={() => setSubTab('profile')}>
          <UserCheck size={15} /> Perfil Fitness
        </button>
      </div>

      {subTab === 'ai' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: '14px 18px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Foco opcional (ex: pernas 40min, corrida 5km)..."
            />
            <button type="button" className="btn btn-primary" disabled={aiLoading} onClick={handleGenerateWorkout}>
              <Sparkles size={15} /> Gerar Treino IA
            </button>
            <button type="button" className="btn btn-soft" disabled={aiLoading} onClick={handleCheckin}>
              <Flame size={15} /> Cobrar Evolução
            </button>
          </div>

          <AiChatPanel
            title="Assistente Personal Trainer (Gemini)"
            subtitle="Sugere treinos, pergunta como está sua evolução e cobra disciplina."
            messages={messages}
            loading={aiLoading}
            hasApiKey={hasApiKey}
            geminiModel={geminiModel}
            placeholder="Conte como foi seu treino, peça ajustes de carga ou pergunte o que treinar hoje..."
            quickActions={[
              { label: 'Me cobre hoje!', icon: <Flame size={14} />, onClick: handleCheckin },
              { label: 'Sugerir treino para hoje', icon: <Dumbbell size={14} />, onClick: handleGenerateWorkout },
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
            onOpenSettings={onOpenSettings}
          />
        </div>
      )}

      {subTab === 'plans' && (
        <div className="grid-2">
          {!overview?.plans?.length ? (
            <div className="card" style={{ gridColumn: '1 / -1' }}>
              <div className="empty-state">
                <Dumbbell size={28} style={{ color: 'var(--accent-fitness)' }} />
                <div className="empty-state-title">Nenhum plano de treino salvo</div>
                <p style={{ margin: '0 0 14px', fontSize: '0.88rem' }}>
                  Peça ao Personal IA para gerar seu treino ou cadastre manualmente.
                </p>
                <button type="button" className="btn btn-primary" onClick={() => setSubTab('ai')}>
                  <Sparkles size={15} /> Gerar com Personal IA
                </button>
              </div>
            </div>
          ) : (
            overview.plans.map((plan) => (
              <div key={plan.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{plan.title}</h3>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                      {plan.sport} · {plan.day_of_week} · {plan.duration_min} min · {plan.intensity}
                    </div>
                  </div>
                  {Boolean(plan.ai_generated) && <span className="badge badge-ok">IA</span>}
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

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, paddingTop: 4 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openLogModal(plan)}>
                    <CheckCircle2 size={14} /> Concluir hoje
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={async () => {
                      await apiFetch(`/api/fitness/plans/${plan.id}`, { method: 'DELETE' });
                      await loadAll();
                      onDashboardRefresh();
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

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
                Nenhum treino registrado ainda. Clique em "Registrar Treino Feito" após se exercitar!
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
              <label className="form-label">Meta de treinos por semana</label>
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

      {/* Modal: Create Manual Plan */}
      {showPlanModal && (
        <div className="modal-backdrop" onClick={() => setShowPlanModal(false)}>
          <form className="modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateManualPlan}>
            <div className="modal-header">
              <h2 className="modal-title">Criar Plano de Treino</h2>
              <button type="button" className="icon-btn" onClick={() => setShowPlanModal(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group full">
                <label className="form-label">Título</label>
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
              <div className="form-group">
                <label className="form-label">Dias da semana</label>
                <input
                  className="input"
                  value={planForm.day_of_week}
                  onChange={(e) => setPlanForm({ ...planForm, day_of_week: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Duração estimada (min)</label>
                <input
                  type="number"
                  className="input"
                  value={planForm.duration_min}
                  onChange={(e) => setPlanForm({ ...planForm, duration_min: Number(e.target.value) })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Intensidade</label>
                <input
                  className="input"
                  value={planForm.intensity}
                  onChange={(e) => setPlanForm({ ...planForm, intensity: e.target.value })}
                />
              </div>
              <div className="form-group full">
                <label className="form-label">Exercícios (1 por linha: Nome | Séries | Reps | Descanso)</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 110 }}
                  value={planForm.exercisesText}
                  onChange={(e) => setPlanForm({ ...planForm, exercisesText: e.target.value })}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowPlanModal(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar Plano
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
