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
  Flame,
  KeyRound,
  Wand2,
} from 'lucide-react';
import {
  apiFetch,
  formatBRL,
  formatDateBR,
  formatDaysLeft,
  formatTodayLong,
  getGreeting,
  statusBadgeClass,
} from '../api.js';

export default function TodayPage({ data, onRefresh, onNavigate, showToast }) {
  if (!data) {
    return (
      <div className="empty-state">
        <p>Carregando sua rotina de hoje...</p>
      </div>
    );
  }

  const { fitness, nutrition, skincare, medications, restock_alerts, total_restock_cost_30d } = data;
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
      showToast('Rotina de exemplo carregada! Você pode editar ou remover tudo.');
    } catch (err) {
      showToast(err.message);
    }
  };

  const coachMessage = (() => {
    if (fitness.worked_out_today) {
      return 'Treino de hoje garantido! Excelente constância — mantenha a hidratação e a proteína em dia.';
    }
    if (fitness.days_since_last === null) {
      return 'Ainda não há treinos registrados. Que tal pedir ao seu Personal IA um treino sob medida para começar hoje?';
    }
    if (fitness.days_since_last >= 3) {
      return `Faz ${fitness.days_since_last} dias desde o seu último treino. Vamos quebrar o ciclo hoje — mesmo 25 minutos já mantêm sua evolução viva!`;
    }
    return `Você completou ${fitness.workouts_this_week} de ${fitness.target_per_week} treinos nos últimos 7 dias. Pronto(a) para o próximo?`;
  })();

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
          <p className="page-subtitle">Seu painel diário de treinos, alimentação, skincare e remédios.</p>
        </div>
        <div className="header-actions">
          {!data.has_api_key && (
            <button type="button" className="btn btn-secondary" onClick={() => onNavigate('settings')}>
              <KeyRound size={15} /> Conectar Gemini IA
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('workouts')}>
            <Dumbbell size={15} /> Falar com Personal IA
          </button>
        </div>
      </header>

      {!data.has_any_data && (
        <div className="banner">
          <div>
            <strong>Seu Vita está pronto no ZimaOS!</strong>
            <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 2 }}>
              Comece adicionando seus produtos, remédios e metas — ou carregue uma rotina de exemplo para explorar tudo agora.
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
          style={{ cursor: 'pointer', '--card-accent': 'var(--accent-skincare)' }}
          onClick={() => onNavigate('skincare')}
        >
          <div className="stat-label">Skincare hoje</div>
          <div className="stat-value tabular">
            {morningDone + nightDone}/{skincare.morning.length + skincare.night.length}
          </div>
          <div className="stat-hint">
            Manhã {morningDone}/{skincare.morning.length} · Noite {nightDone}/{skincare.night.length}
          </div>
        </div>

        <div
          className="stat-card"
          style={{ cursor: 'pointer', '--card-accent': 'var(--accent-meds)' }}
          onClick={() => onNavigate('medications')}
        >
          <div className="stat-label">Reposições (30d)</div>
          <div className="stat-value tabular">{formatBRL(total_restock_cost_30d)}</div>
          <div className="stat-hint">
            {restock_alerts.length} {restock_alerts.length === 1 ? 'item acabando' : 'itens acabando'}
          </div>
        </div>
      </section>

      <div className="grid-main-side">
        {/* Left Column: Actionable Daily Routines */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Coach Check-in Card */}
          <section className="card">
            <div className="section-header">
              <h2 className="section-title" style={{ color: 'var(--accent-fitness)' }}>
                <Flame size={18} /> Pulso de Treino & Evolução
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('workouts')}>
                Abrir Treinos <ArrowRight size={14} />
              </button>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: '0.92rem', color: 'var(--text-secondary)' }}>{coachMessage}</p>
            {fitness.plans.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {fitness.plans.slice(0, 3).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onNavigate('workouts')}
                  >
                    <Dumbbell size={13} /> {p.title}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Quick Hydration & Nutrition */}
          <section className="card">
            <div className="section-header">
              <h2 className="section-title" style={{ color: 'var(--accent-nutrition)' }}>
                <Droplets size={18} /> Alimentação & Água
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
              <div
                className="progress-fill"
                style={{ width: `${waterPct}%`, background: 'var(--accent-nutrition)' }}
              />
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

          {/* Today's Medications */}
          <section className="card" style={{ '--module-accent': 'var(--accent-meds)' }}>
            <div className="section-header">
              <h2 className="section-title" style={{ color: 'var(--accent-meds)' }}>
                <Pill size={18} /> Remédios de Hoje ({dosesTaken}/{medications.today_doses.length})
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('medications')}>
                Gerenciar <ArrowRight size={14} />
              </button>
            </div>
            {medications.today_doses.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                Nenhum remédio agendado. Adicione seus remédios com preço e previsão de término na aba Remédios.
              </p>
            ) : (
              <div>
                {medications.today_doses.map((dose) => (
                  <button
                    key={`${dose.medication_id}-${dose.time}`}
                    type="button"
                    className={`check-row ${dose.taken ? 'done' : ''}`}
                    style={{ width: '100%', textAlign: 'left' }}
                    onClick={() => handleToggleMed(dose.medication_id, dose.time)}
                  >
                    <span className="check-circle">{dose.taken && <Check size={13} />}</span>
                    <span style={{ flex: 1 }}>
                      <strong style={{ fontSize: '0.9rem' }}>{dose.name}</strong>
                      {dose.dosage && (
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}> · {dose.dosage}</span>
                      )}
                    </span>
                    <span className="badge badge-neutral tabular">{dose.time}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Today's Skincare */}
          <section className="card" style={{ '--module-accent': 'var(--accent-skincare)' }}>
            <div className="section-header">
              <h2 className="section-title" style={{ color: 'var(--accent-skincare)' }}>
                <Sparkles size={18} /> Rotina de Skincare
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('skincare')}>
                Ver Produtos <ArrowRight size={14} />
              </button>
            </div>

            {skincare.morning.length === 0 && skincare.night.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                Cadastre seus produtos de skincare na aba Skincare para acompanhar passos, preços e quando vão acabar.
              </p>
            ) : (
              <div className="grid-2">
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      marginBottom: 8,
                    }}
                  >
                    <Sun size={14} /> Manhã ({morningDone}/{skincare.morning.length})
                  </div>
                  {skincare.morning.map((p) => {
                    const checked = skincare.checked_morning_ids.includes(p.id);
                    return (
                      <button
                        key={`m-${p.id}`}
                        type="button"
                        className={`check-row ${checked ? 'done' : ''}`}
                        style={{ width: '100%', textAlign: 'left', padding: '9px 10px' }}
                        onClick={() => handleToggleSkin(p.id, 'manha')}
                      >
                        <span className="check-circle">{checked && <Check size={13} />}</span>
                        <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>{p.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      marginBottom: 8,
                    }}
                  >
                    <Moon size={14} /> Noite ({nightDone}/{skincare.night.length})
                  </div>
                  {skincare.night.map((p) => {
                    const checked = skincare.checked_night_ids.includes(p.id);
                    return (
                      <button
                        key={`n-${p.id}`}
                        type="button"
                        className={`check-row ${checked ? 'done' : ''}`}
                        style={{ width: '100%', textAlign: 'left', padding: '9px 10px' }}
                        onClick={() => handleToggleSkin(p.id, 'noite')}
                      >
                        <span className="check-circle">{checked && <Check size={13} />}</span>
                        <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Restock & Shopping Forecast */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="card">
            <div className="section-header">
              <h2 className="section-title">
                <ShoppingBag size={18} /> Próximas Compras (30 dias)
              </h2>
            </div>

            <div className="inv-price-row" style={{ marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Total previsto para repor
                </div>
                <div className="inv-price tabular">{formatBRL(total_restock_cost_30d)}</div>
              </div>
              <div className="inv-date-block tabular">
                <div>Skincare: {formatBRL(skincare.restock_cost_30d)}</div>
                <div>Remédios: {formatBRL(medications.restock_cost_30d)}</div>
              </div>
            </div>

            {restock_alerts.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 10px' }}>
                <div className="empty-state-title">Estoque tranquilo</div>
                <p style={{ margin: 0, fontSize: '0.84rem' }}>
                  Nenhum produto de skincare ou remédio previsto para acabar nos próximos 30 dias.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {restock_alerts.map((item) => (
                  <div
                    key={`${item.item_type}-${item.id}`}
                    className="card-subtle"
                    style={{ padding: '12px 14px', cursor: 'pointer' }}
                    onClick={() => onNavigate(item.item_type === 'skincare' ? 'skincare' : 'medications')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.name}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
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
                        marginTop: 10,
                        fontSize: '0.82rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span>Término: {formatDateBR(item.run_out_date)}</span>
                      <strong className="tabular" style={{ color: 'var(--text-primary)' }}>
                        {formatBRL(item.price)}
                      </strong>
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
