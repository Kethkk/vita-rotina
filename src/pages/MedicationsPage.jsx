import { useEffect, useState } from 'react';
import {
  Pill,
  Plus,
  Check,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  Clock,
  FileWarning,
  ShoppingBag,
} from 'lucide-react';
import {
  apiFetch,
  formatBRL,
  formatDateBR,
  formatDaysLeft,
  progressClass,
  statusBadgeClass,
  todayISO,
  addDaysISO,
} from '../api.js';

const MED_TYPE_LABELS = {
  continuo: 'Uso contínuo',
  suplemento: 'Suplemento / Vitamina',
  temporario: 'Tratamento temporário',
  sos: 'SOS (quando precisar)',
};

const EMPTY_FORM = () => ({
  name: '',
  dosage: '',
  med_type: 'continuo',
  schedulesText: '08:00',
  price: '',
  units_per_box: 30,
  units_remaining: 30,
  doses_per_day: 1,
  start_date: todayISO(),
  run_out_date: addDaysISO(todayISO(), 30),
  needs_prescription: false,
  pharmacy_notes: '',
});

export default function MedicationsPage({ onDashboardRefresh, showToast }) {
  const [data, setData] = useState(null);
  const [subTab, setSubTab] = useState('inventory');
  const [filter, setFilter] = useState('todos');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockForm, setRestockForm] = useState({ price: '', units_per_box: 30, run_out_date: '' });

  const load = async () => {
    const res = await apiFetch('/api/medications');
    setData(res);
  };

  useEffect(() => {
    load().catch((err) => showToast(err.message));
  }, []);

  const recalcRunOut = (unitsRemaining, dosesPerDay) => {
    const days = Math.max(0, Math.floor((Number(unitsRemaining) || 0) / Math.max(0.25, Number(dosesPerDay) || 1)));
    return addDaysISO(todayISO(), days);
  };

  const openNewModal = () => {
    setForm(EMPTY_FORM());
    setEditing('new');
  };

  const openEditModal = (med) => {
    setForm({
      name: med.name,
      dosage: med.dosage || '',
      med_type: med.med_type || 'continuo',
      schedulesText: (med.schedules || ['08:00']).join(', '),
      price: String(med.price ?? ''),
      units_per_box: med.units_per_box || 30,
      units_remaining: med.units_remaining ?? 30,
      doses_per_day: med.doses_per_day || 1,
      start_date: med.start_date,
      run_out_date: med.run_out_date,
      needs_prescription: Boolean(med.needs_prescription),
      pharmacy_notes: med.pharmacy_notes || '',
    });
    setEditing(med);
  };

  const openRestockModal = (med) => {
    const perBox = med.units_per_box || 30;
    const perDay = med.doses_per_day || 1;
    const duration = Math.max(1, Math.round(perBox / Math.max(0.25, perDay)));
    setRestockTarget(med);
    setRestockForm({
      price: String(med.price ?? ''),
      units_per_box: perBox,
      run_out_date: addDaysISO(todayISO(), duration),
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const schedules = form.schedulesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        name: form.name,
        dosage: form.dosage,
        med_type: form.med_type,
        schedules: schedules.length ? schedules : ['08:00'],
        price: Number(String(form.price).replace(',', '.')) || 0,
        units_per_box: Number(form.units_per_box) || 30,
        units_remaining: Number(form.units_remaining) || 0,
        doses_per_day: Number(form.doses_per_day) || 1,
        start_date: form.start_date,
        run_out_date: form.run_out_date,
        needs_prescription: form.needs_prescription,
        pharmacy_notes: form.pharmacy_notes,
      };
      if (editing === 'new') {
        await apiFetch('/api/medications', { method: 'POST', body: payload });
        showToast('Remédio adicionado!');
      } else {
        await apiFetch(`/api/medications/${editing.id}`, { method: 'PUT', body: payload });
        showToast('Remédio atualizado!');
      }
      setEditing(null);
      await load();
      onDashboardRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleConfirmRestock = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/medications/${restockTarget.id}/restock`, {
        method: 'POST',
        body: {
          price: Number(String(restockForm.price).replace(',', '.')) || 0,
          units_per_box: Number(restockForm.units_per_box) || 30,
          run_out_date: restockForm.run_out_date,
        },
      });
      setRestockTarget(null);
      await load();
      onDashboardRefresh();
      showToast('Caixa reposta e estoque renovado!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDelete = async (med) => {
    if (!window.confirm(`Remover "${med.name}" do seu controle de remédios?`)) return;
    await apiFetch(`/api/medications/${med.id}`, { method: 'DELETE' });
    await load();
    onDashboardRefresh();
    showToast('Remédio removido.');
  };

  const handleToggleDose = async (medId, time) => {
    await apiFetch('/api/medications/checkin', {
      method: 'POST',
      body: { medication_id: medId, schedule_time: time },
    });
    await load();
    onDashboardRefresh();
  };

  const meds = data?.medications || [];
  const summary = data?.summary || {
    total_medications: 0,
    ending_soon_count: 0,
    restock_cost_30d: 0,
    estimated_monthly_cost: 0,
  };
  const takenSet = new Set((data?.checkins || []).map((c) => `${c.medication_id}:${c.schedule_time}`));

  const todayDoses = [];
  for (const m of meds) {
    if (m.med_type === 'sos') continue;
    for (const time of m.schedules || ['08:00']) {
      todayDoses.push({
        medication_id: m.id,
        name: m.name,
        dosage: m.dosage,
        time,
        taken: takenSet.has(`${m.id}:${time}`),
        days_left: m.days_left,
        status: m.status,
        units_remaining: m.units_remaining,
      });
    }
  }
  todayDoses.sort((a, b) => a.time.localeCompare(b.time));

  const filteredMeds = meds.filter((m) => {
    if (filter === 'acabando') return m.days_left <= 21;
    if (filter === 'continuo') return m.med_type === 'continuo';
    if (filter === 'suplemento') return m.med_type === 'suplemento';
    return true;
  });

  return (
    <div
      style={{
        '--module-accent': 'var(--accent-meds)',
        '--module-accent-soft': 'var(--accent-meds-soft)',
        '--module-hero-bg': 'var(--hero-meds)',
      }}
    >
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Saúde & Farmácia Pessoal</div>
          <h1 className="page-title">Remédios & Suplementos</h1>
          <p className="page-subtitle">Controle seus horários, preços e quando cada caixa vai acabar para nunca ficar sem.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-primary" onClick={openNewModal}>
            <Plus size={15} /> Adicionar Remédio
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Em uso</div>
          <div className="stat-value tabular">{summary.total_medications}</div>
          <div className="stat-hint">Itens cadastrados</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Acabando em breve</div>
          <div className="stat-value tabular" style={{ color: summary.ending_soon_count > 0 ? 'var(--status-danger)' : undefined }}>
            {summary.ending_soon_count}
          </div>
          <div className="stat-hint">Nos próximos 21 dias</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Comprar em 30 dias</div>
          <div className="stat-value tabular">{formatBRL(summary.restock_cost_30d)}</div>
          <div className="stat-hint">Orçamento farmácia</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Custo mensal médio</div>
          <div className="stat-value tabular">{formatBRL(summary.estimated_monthly_cost)}</div>
          <div className="stat-hint">Estimativa mensal</div>
        </div>
      </section>

      <div className="tabs">
        <button type="button" className={`tab-btn ${subTab === 'inventory' ? 'active' : ''}`} onClick={() => setSubTab('inventory')}>
          <ShoppingBag size={15} /> Estoque, Preço & Término
        </button>
        <button type="button" className={`tab-btn ${subTab === 'today' ? 'active' : ''}`} onClick={() => setSubTab('today')}>
          <Clock size={15} /> Doses de Hoje ({todayDoses.filter((d) => d.taken).length}/{todayDoses.length})
        </button>
      </div>

      {subTab === 'inventory' && (
        <>
          <div className="pill-filters">
            {[
              ['todos', `Todos (${meds.length})`],
              ['acabando', `Acabando (${summary.ending_soon_count})`],
              ['continuo', 'Uso contínuo'],
              ['suplemento', 'Suplementos'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`pill-btn ${filter === key ? 'active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredMeds.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <Pill size={28} style={{ color: 'var(--accent-meds)' }} />
                <div className="empty-state-title">Nenhum remédio cadastrado</div>
                <p style={{ margin: '0 0 14px', fontSize: '0.88rem' }}>
                  Adicione seus remédios ou suplementos com preço e quando vão acabar para receber avisos de compra.
                </p>
                <button type="button" className="btn btn-primary" onClick={openNewModal}>
                  <Plus size={15} /> Adicionar Primeiro Remédio
                </button>
              </div>
            </div>
          ) : (
            <div className="inventory-grid">
              {filteredMeds.map((m) => (
                <article key={m.id} className="inv-card">
                  <div className="inv-card-top">
                    <div>
                      <h3 className="inv-name">
                        {m.name} {m.dosage && <span style={{ fontWeight: 500, color: 'var(--text-secondary)' }}>· {m.dosage}</span>}
                      </h3>
                      <div className="inv-sub">
                        {MED_TYPE_LABELS[m.med_type] || m.med_type} · Horários: {(m.schedules || []).join(', ')}
                      </div>
                    </div>
                    <span className={statusBadgeClass(m.status)}>{formatDaysLeft(m.days_left)}</span>
                  </div>

                  <div>
                    <div className="progress-track">
                      <div className={progressClass(m.status)} style={{ width: `${m.percent_remaining}%` }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 5 }}>
                      <span className="tabular">
                        Restam <strong>{m.units_remaining}</strong> de {m.units_per_box} un.
                      </span>
                      {Boolean(m.needs_prescription) && (
                        <span style={{ color: 'var(--status-warn)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <FileWarning size={12} /> Precisa receita
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="inv-price-row">
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Preço</div>
                      <div className="inv-price tabular">{formatBRL(m.price)}</div>
                    </div>
                    <div className="inv-date-block">
                      <div>Vai acabar em</div>
                      <div className="inv-date-strong tabular">{formatDateBR(m.run_out_date)}</div>
                    </div>
                  </div>

                  {m.pharmacy_notes && <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{m.pharmacy_notes}</div>}

                  <div className="inv-actions">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => openRestockModal(m)}>
                      <RefreshCw size={13} /> Repor caixa
                    </button>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="icon-btn" title="Editar" onClick={() => openEditModal(m)}>
                        <Pencil size={14} />
                      </button>
                      <button type="button" className="icon-btn" title="Excluir" onClick={() => handleDelete(m)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {subTab === 'today' && (
        <section className="card" style={{ maxWidth: 700 }}>
          <div className="section-header">
            <h2 className="section-title">
              <Clock size={18} /> Checklist de Doses de Hoje
            </h2>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Ao marcar como tomado, o estoque diminui automaticamente.
            </span>
          </div>
          {todayDoses.length === 0 ? (
            <div className="empty-state" style={{ padding: 24 }}>
              Nenhuma dose agendada para hoje.
            </div>
          ) : (
            todayDoses.map((dose) => (
              <button
                key={`${dose.medication_id}-${dose.time}`}
                type="button"
                className={`check-row ${dose.taken ? 'done' : ''}`}
                style={{ width: '100%', textAlign: 'left' }}
                onClick={() => handleToggleDose(dose.medication_id, dose.time)}
              >
                <span className="check-circle">{dose.taken && <Check size={13} />}</span>
                <span style={{ flex: 1 }}>
                  <strong>{dose.name}</strong>
                  {dose.dosage && <span style={{ color: 'var(--text-secondary)' }}> · {dose.dosage}</span>}
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Estoque atual: {dose.units_remaining} un.
                  </div>
                </span>
                <span className="badge badge-neutral tabular">{dose.time}</span>
              </button>
            ))
          )}
        </section>
      )}

      {/* Modal: Add/Edit Medication */}
      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <form className="modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="modal-header">
              <h2 className="modal-title">{editing === 'new' ? 'Novo Remédio / Suplemento' : 'Editar Remédio'}</h2>
              <button type="button" className="icon-btn" onClick={() => setEditing(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Nome *</label>
                <input
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: Vitamina D3, Levotiroxina"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Dosagem</label>
                <input
                  className="input"
                  value={form.dosage}
                  onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                  placeholder="Ex: 50 mcg, 1 cápsula"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Tipo</label>
                <select
                  className="select"
                  value={form.med_type}
                  onChange={(e) => setForm({ ...form, med_type: e.target.value })}
                >
                  {Object.entries(MED_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Horários (separados por vírgula)</label>
                <input
                  className="input"
                  value={form.schedulesText}
                  onChange={(e) => setForm({ ...form, schedulesText: e.target.value })}
                  placeholder="08:00, 20:00"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Preço da caixa (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="49.90"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Doses por dia</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.25"
                  className="input"
                  value={form.doses_per_day}
                  onChange={(e) => {
                    const perDay = Number(e.target.value) || 1;
                    setForm({
                      ...form,
                      doses_per_day: perDay,
                      run_out_date: recalcRunOut(form.units_remaining, perDay),
                    });
                  }}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Unidades na caixa</label>
                <input
                  type="number"
                  min="1"
                  className="input"
                  value={form.units_per_box}
                  onChange={(e) => setForm({ ...form, units_per_box: Number(e.target.value) })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Unidades restantes agora</label>
                <input
                  type="number"
                  min="0"
                  className="input"
                  value={form.units_remaining}
                  onChange={(e) => {
                    const rem = Number(e.target.value);
                    setForm({
                      ...form,
                      units_remaining: rem,
                      run_out_date: recalcRunOut(rem, form.doses_per_day),
                    });
                  }}
                />
              </div>
              <div className="form-group full">
                <label className="form-label">Quando vai acabar (calculado automaticamente ou escolha a data) *</label>
                <input
                  type="date"
                  className="input"
                  value={form.run_out_date}
                  onChange={(e) => setForm({ ...form, run_out_date: e.target.value })}
                  required
                />
              </div>
              <div className="form-group full">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.needs_prescription}
                    onChange={(e) => setForm({ ...form, needs_prescription: e.target.checked })}
                  />
                  Precisa de receita médica para comprar
                </label>
              </div>
              <div className="form-group full">
                <label className="form-label">Observações / Farmácia</label>
                <textarea
                  className="textarea"
                  value={form.pharmacy_notes}
                  onChange={(e) => setForm({ ...form, pharmacy_notes: e.target.value })}
                  placeholder="Ex: Tomar em jejum 30min antes do café"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar Remédio
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Restock Medication */}
      {restockTarget && (
        <div className="modal-backdrop" onClick={() => setRestockTarget(null)}>
          <form className="modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleConfirmRestock}>
            <div className="modal-header">
              <h2 className="modal-title">Repor {restockTarget.name}</h2>
              <button type="button" className="icon-btn" onClick={() => setRestockTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Valor pago (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={restockForm.price}
                  onChange={(e) => setRestockForm({ ...restockForm, price: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Unidades na nova caixa</label>
                <input
                  type="number"
                  min="1"
                  className="input"
                  value={restockForm.units_per_box}
                  onChange={(e) => {
                    const perBox = Number(e.target.value) || 30;
                    const duration = Math.max(1, Math.round(perBox / Math.max(0.25, restockTarget.doses_per_day || 1)));
                    setRestockForm({
                      ...restockForm,
                      units_per_box: perBox,
                      run_out_date: addDaysISO(todayISO(), duration),
                    });
                  }}
                />
              </div>
              <div className="form-group full">
                <label className="form-label">Nova data em que vai acabar</label>
                <input
                  type="date"
                  className="input"
                  value={restockForm.run_out_date}
                  onChange={(e) => setRestockForm({ ...restockForm, run_out_date: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setRestockTarget(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Confirmar Reposição
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
