import { useEffect, useState } from 'react';
import {
  Utensils,
  Sparkles,
  Droplets,
  Plus,
  Trash2,
  ClipboardList,
  SlidersHorizontal,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch, MEAL_TYPE_LABELS, todayISO } from '../api.js';
import AiChatPanel from '../components/AiChatPanel.jsx';

export default function NutritionPage({ hasApiKey, geminiModel, onOpenSettings, onDashboardRefresh, showToast }) {
  const [subTab, setSubTab] = useState('diary');
  const [summary, setSummary] = useState(null);
  const [messages, setMessages] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [planPrompt, setPlanPrompt] = useState('');

  const [mealForm, setMealForm] = useState({
    meal_type: 'almoco',
    description: '',
    calories: '',
    protein_g: '',
  });

  const [profileForm, setProfileForm] = useState(null);

  const loadAll = async () => {
    const [sum, chat] = await Promise.all([
      apiFetch(`/api/nutrition/summary?date=${todayISO()}`),
      apiFetch('/api/ai/nutritionist/messages'),
    ]);
    setSummary(sum);
    setProfileForm(sum.profile);
    setMessages(chat.messages || []);
  };

  useEffect(() => {
    loadAll().catch((err) => showToast(err.message));
  }, []);

  const handleWater = async (delta) => {
    try {
      await apiFetch('/api/nutrition/water', { method: 'POST', body: { delta_ml: delta } });
      await loadAll();
      onDashboardRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleAddMeal = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/nutrition/meals', {
        method: 'POST',
        body: {
          ...mealForm,
          calories: Number(mealForm.calories) || 0,
          protein_g: Number(mealForm.protein_g) || 0,
        },
      });
      setMealForm({ meal_type: 'lanche', description: '', calories: '', protein_g: '' });
      await loadAll();
      onDashboardRefresh();
      showToast('Refeição registrada!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleQuickLogPlanMeal = async (planMeal) => {
    try {
      await apiFetch('/api/nutrition/meals', {
        method: 'POST',
        body: {
          meal_type: planMeal.meal_type,
          description: `${planMeal.title}: ${planMeal.items}`,
          calories: planMeal.calories,
          protein_g: planMeal.protein_g,
        },
      });
      await loadAll();
      onDashboardRefresh();
      showToast(`${MEAL_TYPE_LABELS[planMeal.meal_type] || planMeal.title} registrado hoje!`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSendChat = async (text) => {
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/nutritionist/chat', { method: 'POST', body: { message: text } });
      await loadAll();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleReviewDay = async () => {
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/nutritionist/review-day', { method: 'POST' });
      await loadAll();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleGeneratePlan = async () => {
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/nutritionist/generate-plan', {
        method: 'POST',
        body: { preference: planPrompt },
      });
      setPlanPrompt('');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyMealPlan = async (meals) => {
    try {
      await apiFetch('/api/nutrition/plan/replace', { method: 'POST', body: { meals } });
      await loadAll();
      showToast('Cardápio aplicado em "Meu Cardápio"!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/settings', { method: 'PUT', body: { nutrition_profile: profileForm } });
      await loadAll();
      onDashboardRefresh();
      showToast('Metas nutricionais salvas!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const profile = summary?.profile || { caloriesTarget: 2000, proteinTarget: 120, waterTargetMl: 2500 };
  const totals = summary?.totals || { calories: 0, protein_g: 0 };
  const waterMl = summary?.water_ml || 0;
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, profile.waterTargetMl)) * 100));
  const kcalPct = Math.min(100, Math.round((totals.calories / Math.max(1, profile.caloriesTarget)) * 100));
  const protPct = Math.min(100, Math.round((totals.protein_g / Math.max(1, profile.proteinTarget)) * 100));

  return (
    <div
      style={{
        '--module-accent': 'var(--accent-nutrition)',
        '--module-accent-soft': 'var(--accent-nutrition-soft)',
        '--module-hero-bg': 'var(--hero-nutrition)',
      }}
    >
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Alimentação & Hidratação</div>
          <h1 className="page-title">Nutricionista IA</h1>
          <p className="page-subtitle">Organize suas refeições, acompanhe sua hidratação e monte cardápios práticos.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-primary" onClick={() => setSubTab('ai')}>
            <Sparkles size={15} /> Falar com Nutricionista IA
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Calorias hoje</div>
          <div className="stat-value tabular">{totals.calories}</div>
          <div className="progress-track" style={{ marginTop: 8 }}>
            <div className="progress-fill" style={{ width: `${kcalPct}%` }} />
          </div>
          <div className="stat-hint tabular">Meta: {profile.caloriesTarget} kcal</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Proteína hoje</div>
          <div className="stat-value tabular">{totals.protein_g}g</div>
          <div className="progress-track" style={{ marginTop: 8 }}>
            <div className="progress-fill" style={{ width: `${protPct}%` }} />
          </div>
          <div className="stat-hint tabular">Meta: {profile.proteinTarget}g</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Água hoje</div>
          <div className="stat-value tabular">{(waterMl / 1000).toFixed(2)}L</div>
          <div className="progress-track" style={{ marginTop: 8 }}>
            <div className="progress-fill" style={{ width: `${waterPct}%` }} />
          </div>
          <div className="stat-hint tabular">Meta: {(profile.waterTargetMl / 1000).toFixed(1)}L</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Refeições registradas</div>
          <div className="stat-value tabular">{summary?.meals?.length || 0}</div>
          <div className="stat-hint">No diário de hoje</div>
        </div>
      </section>

      <div className="tabs" role="tablist">
        <button type="button" className={`tab-btn ${subTab === 'diary' ? 'active' : ''}`} onClick={() => setSubTab('diary')}>
          <Utensils size={15} /> Diário de Hoje
        </button>
        <button type="button" className={`tab-btn ${subTab === 'ai' ? 'active' : ''}`} onClick={() => setSubTab('ai')}>
          <Sparkles size={15} /> Nutricionista IA
        </button>
        <button type="button" className={`tab-btn ${subTab === 'plan' ? 'active' : ''}`} onClick={() => setSubTab('plan')}>
          <ClipboardList size={15} /> Meu Cardápio
        </button>
        <button type="button" className={`tab-btn ${subTab === 'goals' ? 'active' : ''}`} onClick={() => setSubTab('goals')}>
          <SlidersHorizontal size={15} /> Metas & Preferências
        </button>
      </div>

      {subTab === 'diary' && (
        <div className="grid-main-side">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <section className="card">
              <div className="section-header">
                <h2 className="section-title">Registrar Refeição de Hoje</h2>
              </div>
              <form onSubmit={handleAddMeal} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Refeição</label>
                    <select
                      className="select"
                      value={mealForm.meal_type}
                      onChange={(e) => setMealForm({ ...mealForm, meal_type: e.target.value })}
                    >
                      {Object.entries(MEAL_TYPE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div>
                      <label className="form-label">Kcal (opcional)</label>
                      <input
                        type="number"
                        className="input"
                        value={mealForm.calories}
                        onChange={(e) => setMealForm({ ...mealForm, calories: e.target.value })}
                        placeholder="450"
                      />
                    </div>
                    <div>
                      <label className="form-label">Prot. g (opc.)</label>
                      <input
                        type="number"
                        className="input"
                        value={mealForm.protein_g}
                        onChange={(e) => setMealForm({ ...mealForm, protein_g: e.target.value })}
                        placeholder="30"
                      />
                    </div>
                  </div>
                  <div className="form-group full">
                    <label className="form-label">O que você comeu?</label>
                    <input
                      className="input"
                      value={mealForm.description}
                      onChange={(e) => setMealForm({ ...mealForm, description: e.target.value })}
                      placeholder="Ex: Frango grelhado, arroz integral, feijão e salada de folhas"
                      required
                    />
                  </div>
                </div>
                <div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Plus size={14} /> Adicionar ao Diário
                  </button>
                </div>
              </form>
            </section>

            <section className="card">
              <div className="section-header">
                <h2 className="section-title">Refeições de Hoje</h2>
              </div>
              {!summary?.meals?.length ? (
                <div className="empty-state" style={{ padding: 24 }}>
                  Nenhuma refeição registrada hoje ainda. Use o formulário acima ou registre direto do seu cardápio!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {summary.meals.map((meal) => (
                    <div key={meal.id} className="card-subtle" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                      <div>
                        <span className="badge badge-neutral" style={{ marginBottom: 6 }}>
                          {MEAL_TYPE_LABELS[meal.meal_type] || meal.meal_type}
                        </span>
                        <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>{meal.description}</div>
                        {(meal.calories > 0 || meal.protein_g > 0) && (
                          <div className="tabular" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                            {meal.calories} kcal · {meal.protein_g}g proteína
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          await apiFetch(`/api/nutrition/meals/${meal.id}`, { method: 'DELETE' });
                          await loadAll();
                          onDashboardRefresh();
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <section className="card">
              <div className="section-header">
                <h2 className="section-title">
                  <Droplets size={18} /> Controle de Água
                </h2>
              </div>
              <div className="stat-value tabular" style={{ marginBottom: 6 }}>
                {waterMl} ml
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
                {waterPct}% da sua meta diária ({profile.waterTargetMl} ml)
              </div>
              <div className="progress-track" style={{ height: 10, marginBottom: 16 }}>
                <div className="progress-fill" style={{ width: `${waterPct}%` }} />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => handleWater(250)}>
                  + 250 ml (copo)
                </button>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => handleWater(500)}>
                  + 500 ml (garrafa)
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleWater(-250)}>
                  - 250 ml
                </button>
              </div>
            </section>

            {summary?.meal_plan?.length > 0 && (
              <section className="card">
                <div className="section-header">
                  <h2 className="section-title">Atalho do Cardápio</h2>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {summary.meal_plan.map((mp) => (
                    <div key={mp.id} className="card-subtle" style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: '0.86rem' }}>{MEAL_TYPE_LABELS[mp.meal_type] || mp.title}</strong>
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => handleQuickLogPlanMeal(mp)}>
                          <CheckCircle2 size={13} /> Comi
                        </button>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>{mp.items}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      )}

      {subTab === 'ai' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: '14px 18px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              value={planPrompt}
              onChange={(e) => setPlanPrompt(e.target.value)}
              placeholder="Preferência opcional (ex: rico em proteína, econômico, rápido)..."
            />
            <button type="button" className="btn btn-primary" disabled={aiLoading} onClick={handleGeneratePlan}>
              <Sparkles size={15} /> Montar Cardápio IA
            </button>
            <button type="button" className="btn btn-soft" disabled={aiLoading} onClick={handleReviewDay}>
              Avaliar Meu Dia
            </button>
          </div>

          <AiChatPanel
            title="Assistente Nutricionista (Gemini)"
            subtitle="Organiza sua alimentação, sugere substituições e monta cardápios equilibrados."
            messages={messages}
            loading={aiLoading}
            hasApiKey={hasApiKey}
            geminiModel={geminiModel}
            placeholder="Pergunte ideias de jantar leve, trocas saudáveis, lista de compras da semana..."
            quickActions={[
              { label: 'Montar cardápio do dia', icon: <Sparkles size={14} />, onClick: handleGeneratePlan },
              { label: 'Avaliar o que comi hoje', icon: <Utensils size={14} />, onClick: handleReviewDay },
              {
                label: 'Gerar lista de compras',
                icon: <ClipboardList size={14} />,
                onClick: () =>
                  handleSendChat('Gere uma lista de compras semanal prática e organizada por setor de mercado baseada no meu cardápio.'),
              },
            ]}
            onSend={handleSendChat}
            onClear={async () => {
              await apiFetch('/api/ai/nutritionist/messages', { method: 'DELETE' });
              setMessages([]);
            }}
            onApplyMealPlan={handleApplyMealPlan}
            onOpenSettings={onOpenSettings}
          />
        </div>
      )}

      {subTab === 'plan' && (
        <div className="grid-2">
          {!summary?.meal_plan?.length ? (
            <div className="card" style={{ gridColumn: '1 / -1' }}>
              <div className="empty-state">
                <ClipboardList size={28} style={{ color: 'var(--accent-nutrition)' }} />
                <div className="empty-state-title">Nenhum cardápio base definido</div>
                <p style={{ margin: '0 0 14px', fontSize: '0.88rem' }}>
                  Peça para a Nutricionista IA montar seu cardápio personalizado com 1 clique.
                </p>
                <button type="button" className="btn btn-primary" onClick={() => setSubTab('ai')}>
                  <Sparkles size={15} /> Montar com IA
                </button>
              </div>
            </div>
          ) : (
            summary.meal_plan.map((mp) => (
              <div key={mp.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-neutral">{MEAL_TYPE_LABELS[mp.meal_type] || mp.meal_type}</span>
                  <span className="tabular" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {mp.calories} kcal · {mp.protein_g}g prot
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{mp.title}</h3>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)', flex: 1 }}>{mp.items}</p>
                {mp.notes && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{mp.notes}</div>}
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6 }}>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => handleQuickLogPlanMeal(mp)}>
                    <CheckCircle2 size={14} /> Registrar no diário
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={async () => {
                      await apiFetch(`/api/nutrition/plan/${mp.id}`, { method: 'DELETE' });
                      await loadAll();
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

      {subTab === 'goals' && profileForm && (
        <form className="card" onSubmit={handleSaveProfile} style={{ maxWidth: 720 }}>
          <div className="section-header">
            <h2 className="section-title">Metas & Preferências Alimentares</h2>
          </div>
          <div className="form-grid">
            <div className="form-group full">
              <label className="form-label">Objetivo nutricional</label>
              <input
                className="input"
                value={profileForm.goal || ''}
                onChange={(e) => setProfileForm({ ...profileForm, goal: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Meta de calorias / dia (kcal)</label>
              <input
                type="number"
                className="input"
                value={profileForm.caloriesTarget || 2000}
                onChange={(e) => setProfileForm({ ...profileForm, caloriesTarget: Number(e.target.value) })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Meta de proteína / dia (g)</label>
              <input
                type="number"
                className="input"
                value={profileForm.proteinTarget || 120}
                onChange={(e) => setProfileForm({ ...profileForm, proteinTarget: Number(e.target.value) })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Meta de água / dia (ml)</label>
              <input
                type="number"
                step="100"
                className="input"
                value={profileForm.waterTargetMl || 2500}
                onChange={(e) => setProfileForm({ ...profileForm, waterTargetMl: Number(e.target.value) })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Restrições / Alergias</label>
              <input
                className="input"
                value={profileForm.restrictions || ''}
                onChange={(e) => setProfileForm({ ...profileForm, restrictions: e.target.value })}
                placeholder="Ex: Sem lactose, vegetariano..."
              />
            </div>
            <div className="form-group full">
              <label className="form-label">Preferências, horários e rotina</label>
              <textarea
                className="textarea"
                value={profileForm.preferences || ''}
                onChange={(e) => setProfileForm({ ...profileForm, preferences: e.target.value })}
              />
            </div>
          </div>
          <div style={{ marginTop: 18 }}>
            <button type="submit" className="btn btn-primary">
              Salvar Metas Nutricionais
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
