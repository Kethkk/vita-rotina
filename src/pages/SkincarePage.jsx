import { useEffect, useState } from 'react';
import {
  Sparkles,
  Plus,
  Sun,
  Moon,
  Check,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  ExternalLink,
  ShoppingBag,
  Wand2,
  UserCheck,
  ShieldCheck,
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
import AiChatPanel from '../components/AiChatPanel.jsx';

const CATEGORIES = [
  'Limpeza',
  'Tônico',
  'Sérum',
  'Hidratante',
  'Protetor Solar',
  'Ácido / Tratamento',
  'Área dos Olhos',
  'Máscara / Esfoliante',
  'Outro',
];

const PERIOD_LABELS = {
  manha: 'Manhã',
  noite: 'Noite',
  ambos: 'Manhã e Noite',
};

const EMPTY_FORM = () => ({
  name: '',
  brand: '',
  category: 'Sérum',
  routine_period: 'ambos',
  step_order: 1,
  price: '',
  start_date: todayISO(),
  estimated_duration_days: 60,
  run_out_date: addDaysISO(todayISO(), 60),
  store_url: '',
  notes: '',
});

export default function SkincarePage({ hasApiKey, geminiModel, onOpenSettings, onDashboardRefresh, showToast }) {
  const [data, setData] = useState(null);
  const [subTab, setSubTab] = useState('inventory');
  const [filter, setFilter] = useState('todos');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockForm, setRestockForm] = useState({ price: '', estimated_duration_days: 60, run_out_date: '' });

  // Skincare AI & Profile state
  const [messages, setMessages] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [focusPrompt, setFocusPrompt] = useState('');
  const [profileForm, setProfileForm] = useState(null);

  const load = async () => {
    const [res, chat] = await Promise.all([
      apiFetch('/api/skincare'),
      apiFetch('/api/ai/skincare/messages'),
    ]);
    setData(res);
    setProfileForm(res.profile || {
      skinType: 'Mista',
      concerns: '',
      sensitivity: 'Baixa',
      budget: 'Intermediário (R$ 150 a R$ 300/mês)',
      notes: '',
    });
    setMessages(chat.messages || []);
  };

  useEffect(() => {
    load().catch((err) => showToast(err.message));
  }, []);

  const openNewModal = () => {
    setForm(EMPTY_FORM());
    setEditing('new');
  };

  const openEditModal = (product) => {
    setForm({
      name: product.name,
      brand: product.brand || '',
      category: product.category || 'Sérum',
      routine_period: product.routine_period || 'ambos',
      step_order: product.step_order || 1,
      price: String(product.price ?? ''),
      start_date: product.start_date,
      estimated_duration_days: product.estimated_duration_days || 60,
      run_out_date: product.run_out_date,
      store_url: product.store_url || '',
      notes: product.notes || '',
    });
    setEditing(product);
  };

  const openRestockModal = (product) => {
    const dur = product.estimated_duration_days || 60;
    setRestockTarget(product);
    setRestockForm({
      price: String(product.price ?? ''),
      estimated_duration_days: dur,
      run_out_date: addDaysISO(todayISO(), dur),
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        price: Number(String(form.price).replace(',', '.')) || 0,
        step_order: Number(form.step_order) || 1,
        estimated_duration_days: Number(form.estimated_duration_days) || 60,
      };
      if (editing === 'new') {
        await apiFetch('/api/skincare', { method: 'POST', body: payload });
        showToast('Produto de skincare adicionado!');
      } else {
        await apiFetch(`/api/skincare/${editing.id}`, { method: 'PUT', body: payload });
        showToast('Produto atualizado!');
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
      await apiFetch(`/api/skincare/${restockTarget.id}/restock`, {
        method: 'POST',
        body: {
          price: Number(String(restockForm.price).replace(',', '.')) || 0,
          estimated_duration_days: Number(restockForm.estimated_duration_days) || 60,
          run_out_date: restockForm.run_out_date,
        },
      });
      setRestockTarget(null);
      await load();
      onDashboardRefresh();
      showToast('Reposição registrada e nova data de término atualizada!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDelete = async (product) => {
    if (!window.confirm(`Remover "${product.name}" da sua rotina de skincare?`)) return;
    await apiFetch(`/api/skincare/${product.id}`, { method: 'DELETE' });
    await load();
    onDashboardRefresh();
    showToast('Produto removido.');
  };

  const handleToggleCheck = async (productId, period) => {
    await apiFetch('/api/skincare/checkin', {
      method: 'POST',
      body: { product_id: productId, period },
    });
    await load();
    onDashboardRefresh();
  };

  // Skincare AI handlers
  const handleSendChat = async (text) => {
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/skincare/chat', { method: 'POST', body: { message: text } });
      await load();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleGenerateRoutine = async () => {
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/skincare/generate-routine', {
        method: 'POST',
        body: { focus: focusPrompt },
      });
      setFocusPrompt('');
      await load();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleReviewProducts = async () => {
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/skincare/review-products', { method: 'POST' });
      await load();
    } catch (err) {
      showToast(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyRoutine = async (products, replace) => {
    try {
      await apiFetch('/api/skincare/apply-routine', {
        method: 'POST',
        body: { products, replace },
      });
      await load();
      onDashboardRefresh();
      showToast(
        replace
          ? 'Rotina de skincare substituída com os produtos da IA!'
          : 'Produtos da IA adicionados à sua rotina de skincare!'
      );
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/settings', { method: 'PUT', body: { skincare_profile: profileForm } });
      await load();
      showToast('Perfil de pele salvo! A Skincare IA já usa esses dados.');
    } catch (err) {
      showToast(err.message);
    }
  };

  const products = data?.products || [];
  const summary = data?.summary || {
    total_products: 0,
    ending_soon_count: 0,
    restock_cost_30d: 0,
    estimated_monthly_cost: 0,
  };

  const filteredProducts = products.filter((p) => {
    if (filter === 'acabando') return p.days_left <= 21;
    if (filter === 'manha') return p.routine_period === 'manha' || p.routine_period === 'ambos';
    if (filter === 'noite') return p.routine_period === 'noite' || p.routine_period === 'ambos';
    return true;
  });

  const morningList = [...products]
    .filter((p) => p.routine_period === 'manha' || p.routine_period === 'ambos')
    .sort((a, b) => a.step_order - b.step_order);
  const nightList = [...products]
    .filter((p) => p.routine_period === 'noite' || p.routine_period === 'ambos')
    .sort((a, b) => a.step_order - b.step_order);

  return (
    <div
      style={{
        '--module-accent': 'var(--accent-skincare)',
        '--module-accent-soft': 'var(--accent-skincare-soft)',
        '--module-hero-bg': 'var(--hero-skincare)',
      }}
    >
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Cuidados com a Pele & IA</div>
          <h1 className="page-title">Rotina de Skincare</h1>
          <p className="page-subtitle">Peça à IA para montar sua rotina ideal e controle preços e quando cada produto vai acabar.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setSubTab('ai')}>
            <Wand2 size={15} /> Criar Rotina com IA
          </button>
          <button type="button" className="btn btn-primary" onClick={openNewModal}>
            <Plus size={15} /> Adicionar Produto
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Produtos na rotina</div>
          <div className="stat-value tabular">{summary.total_products}</div>
          <div className="stat-hint">Ativos no estoque</div>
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
          <div className="stat-hint">Previsão de reposição</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Custo mensal médio</div>
          <div className="stat-value tabular">{formatBRL(summary.estimated_monthly_cost)}</div>
          <div className="stat-hint">Baseado na duração</div>
        </div>
      </section>

      <div className="tabs" role="tablist">
        <button type="button" className={`tab-btn ${subTab === 'inventory' ? 'active' : ''}`} onClick={() => setSubTab('inventory')}>
          <ShoppingBag size={15} /> Estoque & Reposição
        </button>
        <button type="button" className={`tab-btn ${subTab === 'routine' ? 'active' : ''}`} onClick={() => setSubTab('routine')}>
          <Sun size={15} /> Rotina de Hoje
        </button>
        <button type="button" className={`tab-btn ${subTab === 'ai' ? 'active' : ''}`} onClick={() => setSubTab('ai')}>
          <Sparkles size={15} /> Skincare IA
        </button>
        <button type="button" className={`tab-btn ${subTab === 'profile' ? 'active' : ''}`} onClick={() => setSubTab('profile')}>
          <UserCheck size={15} /> Perfil de Pele
        </button>
      </div>

      {subTab === 'inventory' && (
        <>
          <div className="pill-filters">
            {[
              ['todos', `Todos (${products.length})`],
              ['acabando', `Acabando (${summary.ending_soon_count})`],
              ['manha', 'Manhã'],
              ['noite', 'Noite'],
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

          {filteredProducts.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <Sparkles size={28} style={{ color: 'var(--accent-skincare)' }} />
                <div className="empty-state-title">Nenhum produto encontrado</div>
                <p style={{ margin: '0 0 14px', fontSize: '0.88rem' }}>
                  Adicione seus produtos manualmente ou peça para a <strong>Skincare IA</strong> criar sua rotina completa!
                </p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" onClick={() => setSubTab('ai')}>
                    <Wand2 size={15} /> Criar Rotina com IA
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={openNewModal}>
                    <Plus size={15} /> Adicionar Manualmente
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="inventory-grid">
              {filteredProducts.map((p) => (
                <article key={p.id} className="inv-card">
                  <div className="inv-card-top">
                    <div>
                      <h3 className="inv-name">{p.name}</h3>
                      <div className="inv-sub">
                        {p.brand ? `${p.brand} · ` : ''}
                        {p.category} · {PERIOD_LABELS[p.routine_period] || p.routine_period}
                      </div>
                    </div>
                    <span className={statusBadgeClass(p.status)}>{formatDaysLeft(p.days_left)}</span>
                  </div>

                  <div>
                    <div className="progress-track">
                      <div className={progressClass(p.status)} style={{ width: `${p.percent_remaining}%` }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 5 }}>
                      <span>Início: {formatDateBR(p.start_date)}</span>
                      <span>Passo {p.step_order}</span>
                    </div>
                  </div>

                  <div className="inv-price-row">
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Preço</div>
                      <div className="inv-price tabular">{formatBRL(p.price)}</div>
                    </div>
                    <div className="inv-date-block">
                      <div>Vai acabar em</div>
                      <div className="inv-date-strong tabular">{formatDateBR(p.run_out_date)}</div>
                    </div>
                  </div>

                  {p.notes && <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{p.notes}</div>}

                  <div className="inv-actions">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => openRestockModal(p)}>
                      <RefreshCw size={13} /> Já comprei / Repor
                    </button>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {p.store_url && (
                        <a
                          href={p.store_url}
                          target="_blank"
                          rel="noreferrer"
                          className="icon-btn"
                          title="Abrir link de compra"
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                      <button type="button" className="icon-btn" title="Editar" onClick={() => openEditModal(p)}>
                        <Pencil size={14} />
                      </button>
                      <button type="button" className="icon-btn" title="Excluir" onClick={() => handleDelete(p)}>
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

      {subTab === 'routine' && (
        <div className="grid-2">
          <section className="card">
            <div className="section-header">
              <h2 className="section-title">
                <Sun size={18} /> Rotina da Manhã
              </h2>
              <span className="badge badge-accent tabular">
                {data?.checked_morning_ids?.length || 0}/{morningList.length}
              </span>
            </div>
            {morningList.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Nenhum produto marcado para a manhã.</p>
            ) : (
              morningList.map((p) => {
                const checked = (data?.checked_morning_ids || []).includes(p.id);
                return (
                  <button
                    key={`m-${p.id}`}
                    type="button"
                    className={`check-row ${checked ? 'done' : ''}`}
                    style={{ width: '100%', textAlign: 'left' }}
                    onClick={() => handleToggleCheck(p.id, 'manha')}
                  >
                    <span className="check-circle">{checked && <Check size={13} />}</span>
                    <span style={{ flex: 1 }}>
                      <strong>
                        {p.step_order}. {p.name}
                      </strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {p.brand || p.category}
                      </div>
                    </span>
                    <span className={statusBadgeClass(p.status)}>{formatDaysLeft(p.days_left)}</span>
                  </button>
                );
              })
            )}
          </section>

          <section className="card">
            <div className="section-header">
              <h2 className="section-title">
                <Moon size={18} /> Rotina da Noite
              </h2>
              <span className="badge badge-accent tabular">
                {data?.checked_night_ids?.length || 0}/{nightList.length}
              </span>
            </div>
            {nightList.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Nenhum produto marcado para a noite.</p>
            ) : (
              nightList.map((p) => {
                const checked = (data?.checked_night_ids || []).includes(p.id);
                return (
                  <button
                    key={`n-${p.id}`}
                    type="button"
                    className={`check-row ${checked ? 'done' : ''}`}
                    style={{ width: '100%', textAlign: 'left' }}
                    onClick={() => handleToggleCheck(p.id, 'noite')}
                  >
                    <span className="check-circle">{checked && <Check size={13} />}</span>
                    <span style={{ flex: 1 }}>
                      <strong>
                        {p.step_order}. {p.name}
                      </strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {p.brand || p.category}
                      </div>
                    </span>
                    <span className={statusBadgeClass(p.status)}>{formatDaysLeft(p.days_left)}</span>
                  </button>
                );
              })
            )}
          </section>
        </div>
      )}

      {subTab === 'ai' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: '14px 18px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Foco opcional (ex: pele oleosa com manchas, rotina econômica 4 passos)..."
            />
            <button type="button" className="btn btn-primary" disabled={aiLoading} onClick={handleGenerateRoutine}>
              <Wand2 size={15} /> Criar Rotina IA
            </button>
            <button type="button" className="btn btn-soft" disabled={aiLoading} onClick={handleReviewProducts}>
              <ShieldCheck size={15} /> Avaliar Meus Produtos
            </button>
          </div>

          <AiChatPanel
            title="Especialista em Skincare (Gemini)"
            subtitle="Monta sua rotina de manhã e noite sob medida com preços estimados e analisa seus ativos."
            messages={messages}
            loading={aiLoading}
            hasApiKey={hasApiKey}
            geminiModel={geminiModel}
            placeholder="Pergunte sobre ordem de ativos, manchas, protetor solar, substituições mais baratas..."
            quickActions={[
              { label: 'Criar minha rotina completa', icon: <Wand2 size={14} />, onClick: handleGenerateRoutine },
              { label: 'Avaliar produtos que já uso', icon: <ShieldCheck size={14} />, onClick: handleReviewProducts },
              {
                label: 'Sugerir rotina econômica',
                icon: <Sparkles size={14} />,
                onClick: () =>
                  handleSendChat('Monte uma rotina de skincare eficiente e econômica com 3 a 4 produtos essenciais fáceis de achar no Brasil.'),
              },
            ]}
            onSend={handleSendChat}
            onClear={async () => {
              await apiFetch('/api/ai/skincare/messages', { method: 'DELETE' });
              setMessages([]);
            }}
            onApplySkincareRoutine={handleApplyRoutine}
            onOpenSettings={onOpenSettings}
          />
        </div>
      )}

      {subTab === 'profile' && profileForm && (
        <form className="card" onSubmit={handleSaveProfile} style={{ maxWidth: 720 }}>
          <div className="section-header">
            <h2 className="section-title">Seu Perfil de Pele (usado pela Skincare IA)</h2>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Tipo de pele</label>
              <select
                className="select"
                value={profileForm.skinType || 'Mista'}
                onChange={(e) => setProfileForm({ ...profileForm, skinType: e.target.value })}
              >
                <option>Mista</option>
                <option>Oleosa</option>
                <option>Seca</option>
                <option>Normal</option>
                <option>Sensível / Reativa</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Sensibilidade</label>
              <select
                className="select"
                value={profileForm.sensitivity || 'Baixa'}
                onChange={(e) => setProfileForm({ ...profileForm, sensitivity: e.target.value })}
              >
                <option>Baixa</option>
                <option>Moderada (irrita com ácidos fortes)</option>
                <option>Alta (pele sensível / rosácea)</option>
              </select>
            </div>
            <div className="form-group full">
              <label className="form-label">Principais objetivos / queixas</label>
              <input
                className="input"
                value={profileForm.concerns || ''}
                onChange={(e) => setProfileForm({ ...profileForm, concerns: e.target.value })}
                placeholder="Ex: Controle de oleosidade, manchas de sol, acne, linhas finas, hidratação..."
              />
            </div>
            <div className="form-group full">
              <label className="form-label">Faixa de orçamento</label>
              <input
                className="input"
                value={profileForm.budget || ''}
                onChange={(e) => setProfileForm({ ...profileForm, budget: e.target.value })}
                placeholder="Ex: Econômico (até R$ 150), Intermediário (R$ 150–300), Flexível"
              />
            </div>
            <div className="form-group full">
              <label className="form-label">Preferências, alergias ou ativos que gosta/evita</label>
              <textarea
                className="textarea"
                value={profileForm.notes || ''}
                onChange={(e) => setProfileForm({ ...profileForm, notes: e.target.value })}
                placeholder="Ex: Não gosto de textura oleosa, prefiro toque seco, não posso usar fragrância..."
              />
            </div>
          </div>
          <div style={{ marginTop: 18 }}>
            <button type="submit" className="btn btn-primary">
              Salvar Perfil de Pele
            </button>
          </div>
        </form>
      )}

      {/* Modal: Add/Edit Product */}
      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <form className="modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="modal-header">
              <h2 className="modal-title">{editing === 'new' ? 'Novo Produto de Skincare' : 'Editar Produto'}</h2>
              <button type="button" className="icon-btn" onClick={() => setEditing(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group full">
                <label className="form-label">Nome do produto *</label>
                <input
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: Sérum Vitamina C 10%"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Marca</label>
                <input
                  className="input"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="Ex: Principia, CeraVe, Creamy"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Categoria</label>
                <select
                  className="select"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Quando usa</label>
                <select
                  className="select"
                  value={form.routine_period}
                  onChange={(e) => setForm({ ...form, routine_period: e.target.value })}
                >
                  <option value="manha">Manhã</option>
                  <option value="noite">Noite</option>
                  <option value="ambos">Manhã e Noite</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Ordem na rotina (passo)</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  className="input"
                  value={form.step_order}
                  onChange={(e) => setForm({ ...form, step_order: Number(e.target.value) })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Preço para comprar (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="79.90"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Duração estimada (dias)</label>
                <input
                  type="number"
                  min="1"
                  className="input"
                  value={form.estimated_duration_days}
                  onChange={(e) => {
                    const days = Number(e.target.value) || 30;
                    setForm({
                      ...form,
                      estimated_duration_days: days,
                      run_out_date: addDaysISO(form.start_date || todayISO(), days),
                    });
                  }}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Data que começou a usar</label>
                <input
                  type="date"
                  className="input"
                  value={form.start_date}
                  onChange={(e) => {
                    const start = e.target.value;
                    setForm({
                      ...form,
                      start_date: start,
                      run_out_date: addDaysISO(start, form.estimated_duration_days || 60),
                    });
                  }}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Quando vai acabar *</label>
                <input
                  type="date"
                  className="input"
                  value={form.run_out_date}
                  onChange={(e) => setForm({ ...form, run_out_date: e.target.value })}
                  required
                />
              </div>
              <div className="form-group full">
                <label className="form-label">Link da loja (opcional)</label>
                <input
                  type="url"
                  className="input"
                  value={form.store_url}
                  onChange={(e) => setForm({ ...form, store_url: e.target.value })}
                  placeholder="https://..."
                />
              </div>
              <div className="form-group full">
                <label className="form-label">Observações</label>
                <textarea
                  className="textarea"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Ex: Aplicar 3 gotas antes do protetor solar"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar Produto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Confirm Restock */}
      {restockTarget && (
        <div className="modal-backdrop" onClick={() => setRestockTarget(null)}>
          <form className="modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleConfirmRestock}>
            <div className="modal-header">
              <h2 className="modal-title">Repor {restockTarget.name}</h2>
              <button type="button" className="icon-btn" onClick={() => setRestockTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ margin: '0 0 16px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Confirme o valor pago e a nova previsão de término para renovar o ciclo deste produto.
            </p>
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
                <label className="form-label">Duração estimada (dias)</label>
                <input
                  type="number"
                  min="1"
                  className="input"
                  value={restockForm.estimated_duration_days}
                  onChange={(e) => {
                    const days = Number(e.target.value) || 60;
                    setRestockForm({
                      ...restockForm,
                      estimated_duration_days: days,
                      run_out_date: addDaysISO(todayISO(), days),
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
