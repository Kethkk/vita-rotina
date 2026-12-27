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
  FlaskConical,
  AlertTriangle,
  CopyCheck,
  CheckCircle2,
  CalendarClock,
} from 'lucide-react';
import {
  apiFetch,
  formatBRL,
  formatDateBR,
  formatDaysLeft,
  formatExpiryDays,
  expiryBadgeClass,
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
  expiration_date: '',
  store_url: '',
  notes: '',
  actives: [],
});

function activeTagVariant(group) {
  if (group === 'AHA' || group === 'BHA' || group === 'PHA' || group === 'Ácido Azelaico') return 'active-tag acid';
  if (group === 'Retinoide' || group === 'Peróxido de Benzoíla') return 'active-tag retinoid';
  if (group === 'Vitamina C' || group === 'Antioxidante') return 'active-tag vitc';
  if (group === 'Hidratação' || group === 'Barreira') return 'active-tag barrier';
  if (group === 'Niacinamida' || group === 'Firmeza') return 'active-tag good';
  return 'active-tag';
}

export default function SkincarePage({ hasApiKey, geminiModel, onOpenSettings, onDashboardRefresh, showToast }) {
  const [data, setData] = useState(null);
  const [subTab, setSubTab] = useState('inventory');
  const [filter, setFilter] = useState('todos');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockForm, setRestockForm] = useState({
    price: '',
    estimated_duration_days: 60,
    run_out_date: '',
    expiration_date: '',
  });

  // Actives editor modal state
  const [activesTarget, setActivesTarget] = useState(null);
  const [activesDraft, setActivesDraft] = useState([]);
  const [customActiveName, setCustomActiveName] = useState('');
  const [customActiveConc, setCustomActiveConc] = useState('');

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
    setProfileForm(
      res.profile || {
        skinType: 'Mista',
        concerns: '',
        sensitivity: 'Baixa',
        budget: 'Intermediário (R$ 150 a R$ 300/mês)',
        notes: '',
      }
    );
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
      expiration_date: product.expiration_date || '',
      store_url: product.store_url || '',
      notes: product.notes || '',
      actives: Array.isArray(product.actives) ? product.actives : [],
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
      expiration_date: '',
    });
  };

  const openActivesModal = (product) => {
    setActivesTarget(product);
    setActivesDraft(Array.isArray(product.actives) ? [...product.actives] : []);
    setCustomActiveName('');
    setCustomActiveConc('');
  };

  const toggleDraftActive = (catalogItem) => {
    const exists = activesDraft.some((a) => a.name.toLowerCase() === catalogItem.name.toLowerCase());
    if (exists) {
      setActivesDraft(activesDraft.filter((a) => a.name.toLowerCase() !== catalogItem.name.toLowerCase()));
    } else {
      setActivesDraft([...activesDraft, { name: catalogItem.name, concentration: '', group: catalogItem.group }]);
    }
  };

  const addCustomDraftActive = (e) => {
    e.preventDefault();
    const trimmed = customActiveName.trim();
    if (!trimmed) return;
    if (activesDraft.some((a) => a.name.toLowerCase() === trimmed.toLowerCase())) {
      setActivesDraft(
        activesDraft.map((a) =>
          a.name.toLowerCase() === trimmed.toLowerCase()
            ? { ...a, concentration: customActiveConc.trim() }
            : a
        )
      );
    } else {
      setActivesDraft([...activesDraft, { name: trimmed, concentration: customActiveConc.trim(), group: 'Outro' }]);
    }
    setCustomActiveName('');
    setCustomActiveConc('');
  };

  const saveActivesModal = async () => {
    try {
      await apiFetch(`/api/skincare/${activesTarget.id}/actives`, {
        method: 'PUT',
        body: { actives: activesDraft },
      });
      setActivesTarget(null);
      await load();
      showToast('Ácidos e substâncias atualizados!');
    } catch (err) {
      showToast(err.message);
    }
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
          expiration_date: restockForm.expiration_date,
        },
      });
      setRestockTarget(null);
      await load();
      onDashboardRefresh();
      showToast('Reposição registrada e datas atualizadas!');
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

  const handleAnalyzeActivesAI = async () => {
    setSubTab('ai');
    setAiLoading(true);
    try {
      await apiFetch('/api/ai/skincare/analyze-actives', { method: 'POST' });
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
  const catalog = data?.actives_catalog || [];
  const analysis = data?.actives_analysis || {
    conflicts: [],
    redundancies: [],
    synergies: [],
    actives_in_use: [],
  };
  const summary = data?.summary || {
    total_products: 0,
    ending_soon_count: 0,
    expiring_soon_count: 0,
    restock_cost_30d: 0,
    estimated_monthly_cost: 0,
  };

  const filteredProducts = products.filter((p) => {
    if (filter === 'acabando') return p.days_left <= 21;
    if (filter === 'vencendo') return p.days_until_expiry !== null && p.days_until_expiry <= 60;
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
          <div className="page-eyebrow">Cuidados com a Pele, Validades & Ativos</div>
          <h1 className="page-title">Rotina de Skincare</h1>
          <p className="page-subtitle">
            Controle preços, validades, quando comprar mais e quais ácidos/substâncias combinar ou descartar.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setSubTab('actives')}>
            <FlaskConical size={15} /> Ácidos & Misturas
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
          <div className="stat-hint">{analysis.actives_in_use?.length || 0} ativos mapeados</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Acabando / Vencendo</div>
          <div
            className="stat-value tabular"
            style={{
              color: summary.ending_soon_count + summary.expiring_soon_count > 0 ? 'var(--status-danger)' : undefined,
            }}
          >
            {summary.ending_soon_count} / {summary.expiring_soon_count}
          </div>
          <div className="stat-hint">Acabam (21d) · Vencem (45d)</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Comprar em 30 dias</div>
          <div className="stat-value tabular">{formatBRL(summary.restock_cost_30d)}</div>
          <div className="stat-hint">Previsão de reposição</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Alertas de mistura</div>
          <div
            className="stat-value tabular"
            style={{ color: analysis.conflicts.length + analysis.redundancies.length > 0 ? 'var(--status-warn)' : 'var(--status-ok)' }}
          >
            {analysis.conflicts.length + analysis.redundancies.length}
          </div>
          <div className="stat-hint">
            {analysis.conflicts.length} conflito(s) · {analysis.redundancies.length} parecido(s)
          </div>
        </div>
      </section>

      <div className="tabs" role="tablist">
        <button type="button" className={`tab-btn ${subTab === 'inventory' ? 'active' : ''}`} onClick={() => setSubTab('inventory')}>
          <ShoppingBag size={15} /> Estoque & Validade
        </button>
        <button type="button" className={`tab-btn ${subTab === 'actives' ? 'active' : ''}`} onClick={() => setSubTab('actives')}>
          <FlaskConical size={15} /> Ativos & Misturas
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

      {/* ==========================================
          TAB 1: ESTOQUE, PREÇO & VALIDADE
          ========================================== */}
      {subTab === 'inventory' && (
        <>
          <div className="pill-filters">
            {[
              ['todos', `Todos (${products.length})`],
              ['acabando', `Acabando (${summary.ending_soon_count})`],
              ['vencendo', `Vencendo (${products.filter((p) => p.days_until_expiry !== null && p.days_until_expiry <= 60).length})`],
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
                  Adicione seus produtos com preço, validade e substâncias — ou peça para a <strong>Skincare IA</strong> criar sua rotina!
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

                  {/* Expiration Date Row */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 6,
                      fontSize: '0.78rem',
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                      <CalendarClock size={13} /> Validade:
                      <strong className="tabular" style={{ color: 'var(--text-primary)' }}>
                        {p.expiration_date ? formatDateBR(p.expiration_date) : 'Não informada'}
                      </strong>
                    </span>
                    {p.expiration_date && (
                      <span className={expiryBadgeClass(p.expiry_status)} style={{ fontSize: '0.7rem', padding: '3px 8px' }}>
                        {formatExpiryDays(p.days_until_expiry)}
                      </span>
                    )}
                  </div>

                  {/* Actives chips preview */}
                  {p.actives?.length > 0 && (
                    <div className="actives-tag-list">
                      {p.actives.map((a, idx) => (
                        <span key={idx} className={activeTagVariant(a.group)}>
                          {a.name}
                          {a.concentration ? ` ${a.concentration}` : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  {p.notes && <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{p.notes}</div>}

                  <div className="inv-actions">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => openRestockModal(p)}>
                      <RefreshCw size={13} /> Já comprei / Repor
                    </button>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Ácidos e substâncias"
                        onClick={() => openActivesModal(p)}
                      >
                        <FlaskConical size={14} />
                      </button>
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

      {/* ==========================================
          TAB 2: ATIVOS, ÁCIDOS, MISTURAS & DESCARTE
          ========================================== */}
      {subTab === 'actives' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Top AI deep-check bar */}
          <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
            <div>
              <h2 className="section-title" style={{ color: 'var(--accent-skincare)' }}>
                <FlaskConical size={18} /> Mapa de Ácidos, Substâncias & Compatibilidade
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Cadastre os ácidos e substâncias de cada produto abaixo para ver automaticamente o que pode misturar e quais produtos são parecidos demais.
              </p>
            </div>
            <button type="button" className="btn btn-primary" disabled={aiLoading} onClick={handleAnalyzeActivesAI}>
              <Sparkles size={15} /> Analisar Misturas & Descarte com IA
            </button>
          </div>

          {/* Automatic Analysis Results: Conflicts, Similar/Redundant Products, Synergies */}
          <div className="grid-2">
            {/* Conflicts */}
            <section className="card">
              <div className="section-header">
                <h2 className="section-title" style={{ color: 'var(--status-danger)' }}>
                  <AlertTriangle size={18} /> Cuidado ao Misturar ({analysis.conflicts.length})
                </h2>
              </div>
              {analysis.conflicts.length === 0 ? (
                <div className="analysis-box ok">
                  <strong style={{ color: 'var(--status-ok)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={16} /> Nenhum conflito perigoso detectado!
                  </strong>
                  <span style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                    Os ativos cadastrados até agora não apresentam conflitos diretos no mesmo horário. Cadastre os ácidos em todos os seus produtos para manter a verificação sempre completa.
                  </span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {analysis.conflicts.map((c, idx) => (
                    <div key={idx} className={`analysis-box ${c.severity === 'alta' ? 'danger' : 'warn'}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: '0.9rem' }}>{c.title}</strong>
                        <span className={c.severity === 'alta' ? 'badge badge-danger' : 'badge badge-warn'}>
                          {c.period}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        Produtos: {c.products.map((x) => `${x.name} (${x.active})`).join(' + ')}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{c.advice}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Redundant / Similar products to consider discarding */}
            <section className="card">
              <div className="section-header">
                <h2 className="section-title" style={{ color: 'var(--status-warn)' }}>
                  <CopyCheck size={18} /> Produtos Muito Próximos ({analysis.redundancies.length})
                </h2>
              </div>
              {analysis.redundancies.length === 0 ? (
                <div className="analysis-box ok">
                  <strong style={{ color: 'var(--status-ok)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={16} /> Rotina enxuta, sem duplicidades!
                  </strong>
                  <span style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                    Não encontramos produtos repetindo o mesmo ácido ou mesma família de ativo principal.
                  </span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {analysis.redundancies.map((r, idx) => (
                    <div key={idx} className="analysis-box warn">
                      <strong style={{ fontSize: '0.9rem' }}>{r.title}</strong>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {r.products.map((pr) => (
                          <div
                            key={pr.id}
                            style={{
                              fontSize: '0.8rem',
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '5px 8px',
                              borderRadius: 7,
                              background: 'var(--bg-surface)',
                            }}
                          >
                            <span>
                              <strong>{pr.name}</strong>
                              {pr.concentration ? ` (${pr.concentration})` : ''}
                            </span>
                            <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                              {formatBRL(pr.price)}
                              {pr.expiration_date ? ` · Val. ${formatDateBR(pr.expiration_date)}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{r.recommendation}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Synergies & Active Ingredient Summary */}
          {analysis.synergies.length > 0 && (
            <section className="card">
              <div className="section-header">
                <h2 className="section-title" style={{ color: 'var(--status-ok)' }}>
                  <CheckCircle2 size={18} /> Combinações que Funcionam Super Bem
                </h2>
              </div>
              <div className="grid-2">
                {analysis.synergies.map((syn, idx) => (
                  <div key={idx} className="analysis-box ok">
                    <strong style={{ fontSize: '0.88rem' }}>{syn.title}</strong>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{syn.note}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Product-by-product Substances Editor List */}
          <div className="grid-main-side">
            <section className="card">
              <div className="section-header">
                <h2 className="section-title">Substâncias por Produto</h2>
              </div>
              {products.length === 0 ? (
                <div className="empty-state" style={{ padding: 24 }}>
                  Adicione seus produtos de skincare primeiro para cadastrar os ácidos e substâncias de cada um.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {products.map((p) => (
                    <div key={p.id} className="card-subtle" style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
                        <div>
                          <strong style={{ fontSize: '0.96rem' }}>{p.name}</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                            {p.brand ? `${p.brand} · ` : ''}
                            {PERIOD_LABELS[p.routine_period] || p.routine_period}
                            {p.expiration_date ? ` · Validade ${formatDateBR(p.expiration_date)}` : ''}
                          </div>
                        </div>
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => openActivesModal(p)}>
                          <Plus size={13} /> Editar Ácidos / Ativos
                        </button>
                      </div>

                      {p.actives?.length ? (
                        <div className="actives-tag-list">
                          {p.actives.map((a, idx) => (
                            <span key={idx} className={activeTagVariant(a.group)}>
                              {a.name}
                              {a.concentration ? ` ${a.concentration}` : ''}
                              <span style={{ opacity: 0.72, fontWeight: 600 }}>· {a.group}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          Nenhuma substância cadastrada ainda. Clique em "Editar Ácidos / Ativos" para informar.
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* All Actives in Use Summary */}
            <aside className="card">
              <div className="section-header">
                <h2 className="section-title">Tudo o que você está usando</h2>
              </div>
              {!analysis.actives_in_use?.length ? (
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Assim que cadastrar os ácidos/substâncias dos seus produtos, o resumo completo aparece aqui.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  {analysis.actives_in_use.map((item, idx) => (
                    <div key={idx} className="card-subtle" style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className={activeTagVariant(item.group)}>{item.name}</span>
                        <span className="badge badge-neutral tabular">
                          {item.products.length} {item.products.length === 1 ? 'produto' : 'produtos'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 6 }}>
                        {item.products.map((pr) => `${pr.name}${pr.concentration ? ` (${pr.concentration})` : ''}`).join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* ==========================================
          TAB 3: ROTINA DE HOJE
          ========================================== */}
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
                        {p.actives?.length ? ` · ${p.actives.map((a) => a.name).join(', ')}` : ''}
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
                        {p.actives?.length ? ` · ${p.actives.map((a) => a.name).join(', ')}` : ''}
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

      {/* ==========================================
          TAB 4: SKINCARE IA
          ========================================== */}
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
            <button type="button" className="btn btn-soft" disabled={aiLoading} onClick={handleAnalyzeActivesAI}>
              <FlaskConical size={15} /> Analisar Ácidos & Descarte
            </button>
          </div>

          <AiChatPanel
            title="Especialista em Skincare (Gemini)"
            subtitle="Cria sua rotina sob medida, analisa ácidos/misturas e ajuda a descartar produtos duplicados."
            messages={messages}
            loading={aiLoading}
            hasApiKey={hasApiKey}
            geminiModel={geminiModel}
            placeholder="Pergunte se pode misturar dois ácidos, qual produto descartar, ordem correta..."
            quickActions={[
              { label: 'Criar minha rotina completa', icon: <Wand2 size={14} />, onClick: handleGenerateRoutine },
              { label: 'Analisar misturas e duplicados', icon: <FlaskConical size={14} />, onClick: handleAnalyzeActivesAI },
              { label: 'Avaliar minha rotina atual', icon: <ShieldCheck size={14} />, onClick: handleReviewProducts },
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

      {/* ==========================================
          TAB 5: PERFIL DE PELE
          ========================================== */}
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

      {/* ==========================================
          MODAL: ADD / EDIT PRODUCT (WITH EXPIRY + ACTIVES)
          ========================================== */}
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
                <label className="form-label">Quando vai acabar (repor) *</label>
                <input
                  type="date"
                  className="input"
                  value={form.run_out_date}
                  onChange={(e) => setForm({ ...form, run_out_date: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Data de validade (quando vence)</label>
                <input
                  type="date"
                  className="input"
                  value={form.expiration_date}
                  onChange={(e) => setForm({ ...form, expiration_date: e.target.value })}
                />
              </div>
              <div className="form-group full">
                <label className="form-label">Ácidos / Substâncias principais (toque para selecionar)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {catalog.slice(0, 16).map((item) => {
                    const selected = (form.actives || []).some(
                      (a) => a.name.toLowerCase() === item.name.toLowerCase()
                    );
                    return (
                      <button
                        key={item.name}
                        type="button"
                        className={`active-picker-chip ${selected ? 'selected' : ''}`}
                        onClick={() => {
                          const next = selected
                            ? form.actives.filter((a) => a.name.toLowerCase() !== item.name.toLowerCase())
                            : [...(form.actives || []), { name: item.name, concentration: '', group: item.group }];
                          setForm({ ...form, actives: next });
                        }}
                      >
                        {item.name}
                      </button>
                    );
                  })}
                </div>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Você também pode adicionar substâncias personalizadas e concentrações (%) na aba "Ativos & Misturas".
                </span>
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

      {/* ==========================================
          MODAL: EDIT ACTIVES & SUBSTANCES
          ========================================== */}
      {activesTarget && (
        <div className="modal-backdrop" onClick={() => setActivesTarget(null)}>
          <div className="modal-panel" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Ácidos & Substâncias</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                  {activesTarget.name} {activesTarget.brand ? `· ${activesTarget.brand}` : ''}
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setActivesTarget(null)}>
                <X size={16} />
              </button>
            </div>

            {/* Selected actives with concentration input */}
            <div style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ display: 'block', marginBottom: 8 }}>
                Substâncias selecionadas ({activesDraft.length})
              </label>
              {activesDraft.length === 0 ? (
                <div className="card-subtle" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Nenhuma substância selecionada ainda. Toque nos botões abaixo ou digite uma personalizada.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activesDraft.map((a, idx) => (
                    <div
                      key={`${a.name}-${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: 'var(--bg-subtle)',
                      }}
                    >
                      <span className={activeTagVariant(a.group)}>{a.name}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input
                          className="input"
                          style={{ width: 92, padding: '5px 8px', fontSize: '0.8rem' }}
                          placeholder="% (ex: 10%)"
                          value={a.concentration || ''}
                          onChange={(e) =>
                            setActivesDraft(
                              activesDraft.map((item, i) =>
                                i === idx ? { ...item, concentration: e.target.value } : item
                              )
                            )
                          }
                        />
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30 }}
                          onClick={() => setActivesDraft(activesDraft.filter((_, i) => i !== idx))}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Custom substance form */}
            <form onSubmit={addCustomDraftActive} style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 2, minWidth: 160 }}
                value={customActiveName}
                onChange={(e) => setCustomActiveName(e.target.value)}
                placeholder="Outra substância/ácido (ex: Thiamidol, Ácido Kójico)..."
              />
              <input
                className="input"
                style={{ width: 105 }}
                value={customActiveConc}
                onChange={(e) => setCustomActiveConc(e.target.value)}
                placeholder="Conc. (%)"
              />
              <button type="submit" className="btn btn-soft btn-sm">
                <Plus size={14} /> Adicionar
              </button>
            </form>

            {/* Quick pick catalog */}
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: 8 }}>
                Catálogo rápido (toque para adicionar ou remover)
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
                {catalog.map((item) => {
                  const selected = activesDraft.some((a) => a.name.toLowerCase() === item.name.toLowerCase());
                  return (
                    <button
                      key={item.name}
                      type="button"
                      className={`active-picker-chip ${selected ? 'selected' : ''}`}
                      title={item.role}
                      onClick={() => toggleDraftActive(item)}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setActivesTarget(null)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-primary" onClick={saveActivesModal}>
                Salvar Substâncias
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          MODAL: CONFIRM RESTOCK
          ========================================== */}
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
              Confirme o valor pago, a previsão de término e a validade da nova embalagem.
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
              <div className="form-group">
                <label className="form-label">Nova data em que vai acabar</label>
                <input
                  type="date"
                  className="input"
                  value={restockForm.run_out_date}
                  onChange={(e) => setRestockForm({ ...restockForm, run_out_date: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Nova data de validade (embalagem)</label>
                <input
                  type="date"
                  className="input"
                  value={restockForm.expiration_date}
                  onChange={(e) => setRestockForm({ ...restockForm, expiration_date: e.target.value })}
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
