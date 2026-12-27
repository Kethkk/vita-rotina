import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, Trash2, Loader2, Check, KeyRound, SlidersHorizontal } from 'lucide-react';
import { formatBRL, MEAL_TYPE_LABELS } from '../api.js';

const PERIOD_SHORT = {
  manha: 'Manhã',
  noite: 'Noite',
  ambos: 'Manhã e Noite',
};

function renderFormattedText(text) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let listItems = [];

  const flushList = (key) => {
    if (listItems.length) {
      blocks.push(
        <ul key={`ul-${key}`}>
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
    } else {
      flushList(idx);
      blocks.push(<p key={`p-${idx}`}>{renderInline(line.replace(/^#+\s*/, ''))}</p>);
    }
  });
  flushList('end');
  return blocks;
}

function renderInline(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

export default function AiChatPanel({
  title,
  subtitle,
  messages,
  loading,
  hasApiKey,
  geminiModel,
  quickActions = [],
  placeholder,
  onSend,
  onClear,
  onSaveWorkoutPlan,
  onApplyWeeklyWorkoutPlan,
  onApplyMealPlan,
  onApplySkincareRoutine,
  onOpenSettings,
}) {
  const [input, setInput] = useState('');
  const [savedIds, setSavedIds] = useState({});
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');
    onSend(trimmed);
  };

  const handleSaveWorkout = async (msgId, plan) => {
    await onSaveWorkoutPlan(plan);
    setSavedIds((prev) => ({ ...prev, [msgId]: true }));
  };

  const handleApplyWeeklyWorkouts = async (msgId, plans, replace) => {
    await onApplyWeeklyWorkoutPlan(plans, replace);
    setSavedIds((prev) => ({ ...prev, [msgId]: true }));
  };

  const handleApplyMeals = async (msgId, meals) => {
    await onApplyMealPlan(meals);
    setSavedIds((prev) => ({ ...prev, [msgId]: true }));
  };

  const handleApplySkincare = async (msgId, products, replace) => {
    await onApplySkincareRoutine(products, replace);
    setSavedIds((prev) => ({ ...prev, [msgId]: true }));
  };

  return (
    <div className="chat-shell">
      <div className="chat-toolbar">
        <div>
          <div className="section-title" style={{ color: 'var(--module-accent)' }}>
            <Sparkles size={17} />
            {title}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>{subtitle}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {geminiModel && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenSettings}
              title="Trocar modelo Gemini nas Configurações"
            >
              <SlidersHorizontal size={13} /> {geminiModel}
            </button>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClear}
              title="Limpar conversa"
            >
              <Trash2 size={14} /> Limpar
            </button>
          )}
        </div>
      </div>

      {!hasApiKey && (
        <div
          style={{
            padding: '12px 18px',
            background: 'var(--status-warn-soft)',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            fontSize: '0.84rem',
          }}
        >
          <span>
            Configure sua <strong>Gemini API Key</strong> gratuita para ativar o assistente de IA.
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={onOpenSettings}>
            <KeyRound size={14} /> Configurar Chave
          </button>
        </div>
      )}

      {quickActions.length > 0 && (
        <div className="chat-quick-bar">
          {quickActions.map((act) => (
            <button
              key={act.label}
              type="button"
              className="btn btn-soft btn-sm"
              disabled={loading}
              onClick={act.onClick}
            >
              {act.icon}
              {act.label}
            </button>
          ))}
        </div>
      )}

      <div className="chat-messages" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="empty-state" style={{ padding: '42px 16px' }}>
            <Sparkles size={30} style={{ color: 'var(--module-accent)' }} />
            <div className="empty-state-title">Pronto para começar</div>
            <p style={{ margin: 0, maxWidth: 420, marginInline: 'auto', fontSize: '0.88rem' }}>
              Use os atalhos acima ou mande uma mensagem abaixo. Eu leio seu perfil e histórico reais do Vita para responder sob medida.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`chat-bubble ${m.role}`}>
              {renderFormattedText(m.content)}

              {m.metadata?.weekly_workout_plan && onApplyWeeklyWorkoutPlan && (
                <div className="ai-plan-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <strong>Programação Semanal de Treinos</strong>
                    <span className="badge badge-accent tabular">
                      {m.metadata.weekly_workout_plan.length} treinos na semana
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                    {m.metadata.weekly_workout_plan.map((wp, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          background: 'var(--bg-subtle)',
                          fontSize: '0.82rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <strong>
                            {wp.day_of_week} — {wp.title}
                          </strong>
                          <span className="badge badge-neutral">
                            {wp.sport} · {wp.duration_min} min
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
                          {(wp.exercises || [])
                            .map((ex) => `${ex.name} (${ex.sets}×${ex.reps})`)
                            .join(' · ')}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={savedIds[m.id]}
                      onClick={() => handleApplyWeeklyWorkouts(m.id, m.metadata.weekly_workout_plan, true)}
                    >
                      {savedIds[m.id] ? (
                        <>
                          <Check size={14} /> Semana salva na Agenda!
                        </>
                      ) : (
                        'Colocar semana na Agenda (Substituir)'
                      )}
                    </button>
                    {!savedIds[m.id] && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleApplyWeeklyWorkouts(m.id, m.metadata.weekly_workout_plan, false)}
                      >
                        Adicionar aos treinos atuais
                      </button>
                    )}
                  </div>
                </div>
              )}

              {m.metadata?.workout_plan && onSaveWorkoutPlan && (
                <div className="ai-plan-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <strong>{m.metadata.workout_plan.title}</strong>
                    <span className="badge badge-accent">
                      {m.metadata.workout_plan.sport} · {m.metadata.workout_plan.duration_min} min
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                    {(m.metadata.workout_plan.exercises || []).map((ex, i) => (
                      <div
                        key={i}
                        style={{
                          fontSize: '0.82rem',
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '6px 8px',
                          borderRadius: 8,
                          background: 'var(--bg-subtle)',
                        }}
                      >
                        <span>
                          <strong>{ex.name}</strong>
                          {ex.notes ? ` — ${ex.notes}` : ''}
                        </span>
                        <span className="tabular" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                          {ex.sets}×{ex.reps} {ex.rest && ex.rest !== '-' ? `(${ex.rest})` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={savedIds[m.id]}
                    onClick={() => handleSaveWorkout(m.id, m.metadata.workout_plan)}
                  >
                    {savedIds[m.id] ? (
                      <>
                        <Check size={14} /> Salvo em Meus Treinos
                      </>
                    ) : (
                      'Salvar em Meus Treinos'
                    )}
                  </button>
                </div>
              )}

              {m.metadata?.meal_plan && onApplyMealPlan && (
                <div className="ai-plan-card">
                  <strong style={{ display: 'block', marginBottom: 8 }}>Sugestão de Cardápio Diário</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                    {m.metadata.meal_plan.map((meal, i) => (
                      <div
                        key={i}
                        style={{
                          fontSize: '0.82rem',
                          padding: '7px 10px',
                          borderRadius: 8,
                          background: 'var(--bg-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <strong>{MEAL_TYPE_LABELS[meal.meal_type] || meal.title}</strong>
                          <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                            {meal.calories} kcal · {meal.protein_g}g prot
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{meal.items}</div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={savedIds[m.id]}
                    onClick={() => handleApplyMeals(m.id, m.metadata.meal_plan)}
                  >
                    {savedIds[m.id] ? (
                      <>
                        <Check size={14} /> Aplicado ao Meu Cardápio
                      </>
                    ) : (
                      'Aplicar como Meu Cardápio'
                    )}
                  </button>
                </div>
              )}

              {m.metadata?.skincare_routine && onApplySkincareRoutine && (
                <div className="ai-plan-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <strong>Rotina de Skincare Sugerida</strong>
                    <span className="badge badge-accent tabular">
                      {m.metadata.skincare_routine.length} produtos ·{' '}
                      {formatBRL(
                        m.metadata.skincare_routine.reduce((s, p) => s + (Number(p.price) || 0), 0)
                      )}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                    {m.metadata.skincare_routine.map((item, i) => (
                      <div
                        key={i}
                        style={{
                          fontSize: '0.82rem',
                          padding: '8px 10px',
                          borderRadius: 9,
                          background: 'var(--bg-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                          <span>
                            <strong>
                              {item.step_order || i + 1}. {item.name}
                            </strong>
                            {item.brand ? ` (${item.brand})` : ''}
                          </span>
                          <span className="tabular" style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                            {formatBRL(item.price)}
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-secondary)', marginTop: 3, fontSize: '0.78rem' }}>
                          {PERIOD_SHORT[item.routine_period] || item.routine_period} · {item.category} · ~{item.estimated_duration_days || 60} dias
                          {item.notes ? ` — ${item.notes}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={savedIds[m.id]}
                      onClick={() => handleApplySkincare(m.id, m.metadata.skincare_routine, false)}
                    >
                      {savedIds[m.id] ? (
                        <>
                          <Check size={14} /> Salvo na sua Skincare
                        </>
                      ) : (
                        'Adicionar à minha rotina'
                      )}
                    </button>
                    {!savedIds[m.id] && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleApplySkincare(m.id, m.metadata.skincare_routine, true)}
                      >
                        Substituir rotina atual
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="chat-bubble model" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Loader2 size={16} className="spin" /> Pensando na melhor resposta...
          </div>
        )}
      </div>

      <form className="chat-input-bar" onSubmit={handleSubmit}>
        <input
          className="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder || 'Digite sua mensagem...'}
          disabled={loading}
        />
        <button type="submit" className="btn btn-primary" disabled={loading || !input.trim()}>
          <Send size={15} /> Enviar
        </button>
      </form>
    </div>
  );
}
