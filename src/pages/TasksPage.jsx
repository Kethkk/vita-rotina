import { useEffect, useState } from 'react';
import {
  CheckSquare,
  StickyNote,
  Plus,
  Check,
  Pencil,
  Trash2,
  X,
  Pin,
  Calendar,
  Clock,
  Flag,
} from 'lucide-react';
import { apiFetch, formatDateBR, todayISO } from '../api.js';

const TASK_CATEGORIES = ['Pessoal', 'Casa', 'Trabalho', 'Estudos', 'Compras', 'Saúde', 'Outro'];

const PRIORITY_LABELS = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
};

const NOTE_COLORS = [
  { id: 'amarelo', label: 'Amarelo', dot: '#eab308' },
  { id: 'coral', label: 'Coral', dot: '#f55442' },
  { id: 'menta', label: 'Menta', dot: '#0fa968' },
  { id: 'rosa', label: 'Rosa', dot: '#ec367e' },
  { id: 'azul', label: 'Azul', dot: '#0892ca' },
];

const EMPTY_TASK = () => ({
  title: '',
  notes: '',
  due_date: todayISO(),
  due_time: '',
  category: 'Pessoal',
  priority: 'media',
});

const EMPTY_NOTE = () => ({
  title: '',
  content: '',
  color: 'amarelo',
  pinned: false,
  note_date: '',
});

export default function TasksPage({ onDashboardRefresh, showToast }) {
  const [data, setData] = useState(null);
  const [subTab, setSubTab] = useState('tasks');
  const [filter, setFilter] = useState('pendentes');

  // Quick add bar state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDate, setQuickDate] = useState(() => todayISO());
  const [quickPriority, setQuickPriority] = useState('media');

  // Modals
  const [editingTask, setEditingTask] = useState(null); // null | 'new' | task
  const [taskForm, setTaskForm] = useState(EMPTY_TASK());

  const [editingNote, setEditingNote] = useState(null); // null | 'new' | note
  const [noteForm, setNoteForm] = useState(EMPTY_NOTE());

  const load = async () => {
    const res = await apiFetch('/api/tasks-notes');
    setData(res);
  };

  useEffect(() => {
    load().catch((err) => showToast(err.message));
  }, []);

  const today = data?.today || todayISO();
  const tasks = data?.tasks || [];
  const notes = data?.notes || [];
  const summary = data?.summary || {
    total_tasks: 0,
    pending_tasks: 0,
    completed_tasks: 0,
    due_today_count: 0,
    overdue_count: 0,
    total_notes: 0,
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    try {
      await apiFetch('/api/tasks', {
        method: 'POST',
        body: {
          title: quickTitle.trim(),
          due_date: quickDate,
          priority: quickPriority,
          category: 'Pessoal',
        },
      });
      setQuickTitle('');
      await load();
      onDashboardRefresh();
      showToast('Tarefa adicionada!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleToggleTask = async (task) => {
    try {
      const res = await apiFetch(`/api/tasks/${task.id}/toggle`, { method: 'POST' });
      await load();
      onDashboardRefresh();
      if (res.completed) showToast(`Tarefa concluída: ${task.title}`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const openNewTask = () => {
    setTaskForm(EMPTY_TASK());
    setEditingTask('new');
  };

  const openEditTask = (t) => {
    setTaskForm({
      title: t.title,
      notes: t.notes || '',
      due_date: t.due_date || '',
      due_time: t.due_time || '',
      category: t.category || 'Pessoal',
      priority: t.priority || 'media',
    });
    setEditingTask(t);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    try {
      if (editingTask === 'new') {
        await apiFetch('/api/tasks', { method: 'POST', body: taskForm });
        showToast('Tarefa criada!');
      } else {
        await apiFetch(`/api/tasks/${editingTask.id}`, { method: 'PUT', body: taskForm });
        showToast('Tarefa atualizada!');
      }
      setEditingTask(null);
      await load();
      onDashboardRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDeleteTask = async (t) => {
    if (!window.confirm(`Remover a tarefa "${t.title}"?`)) return;
    await apiFetch(`/api/tasks/${t.id}`, { method: 'DELETE' });
    await load();
    onDashboardRefresh();
    showToast('Tarefa removida.');
  };

  const openNewNote = () => {
    setNoteForm(EMPTY_NOTE());
    setEditingNote('new');
  };

  const openEditNote = (n) => {
    setNoteForm({
      title: n.title,
      content: n.content || '',
      color: n.color || 'amarelo',
      pinned: Boolean(n.pinned),
      note_date: n.note_date || '',
    });
    setEditingNote(n);
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    try {
      if (editingNote === 'new') {
        await apiFetch('/api/notes', { method: 'POST', body: noteForm });
        showToast('Anotação salva!');
      } else {
        await apiFetch(`/api/notes/${editingNote.id}`, { method: 'PUT', body: noteForm });
        showToast('Anotação atualizada!');
      }
      setEditingNote(null);
      await load();
      onDashboardRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleTogglePin = async (note) => {
    await apiFetch(`/api/notes/${note.id}`, {
      method: 'PUT',
      body: { pinned: !note.pinned },
    });
    await load();
  };

  const handleDeleteNote = async (n) => {
    if (!window.confirm(`Apagar a anotação "${n.title}"?`)) return;
    await apiFetch(`/api/notes/${n.id}`, { method: 'DELETE' });
    await load();
    onDashboardRefresh();
    showToast('Anotação removida.');
  };

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'pendentes') return !t.completed;
    if (filter === 'hoje') return !t.completed && t.due_date === today;
    if (filter === 'atrasadas') return !t.completed && t.due_date && t.due_date < today;
    if (filter === 'concluidas') return Boolean(t.completed);
    return true;
  });

  const dueBadge = (t) => {
    if (!t.due_date) return null;
    if (t.completed) {
      return <span className="badge badge-neutral tabular">{formatDateBR(t.due_date)}</span>;
    }
    if (t.due_date < today) {
      return <span className="badge badge-danger tabular">Atrasada · {formatDateBR(t.due_date)}</span>;
    }
    if (t.due_date === today) {
      return <span className="badge badge-warn tabular">Hoje{t.due_time ? ` · ${t.due_time}` : ''}</span>;
    }
    return (
      <span className="badge badge-neutral tabular">
        {formatDateBR(t.due_date)}
        {t.due_time ? ` · ${t.due_time}` : ''}
      </span>
    );
  };

  return (
    <div
      style={{
        '--module-accent': 'var(--accent-tasks)',
        '--module-accent-soft': 'var(--accent-tasks-soft)',
        '--module-hero-bg': 'var(--hero-tasks)',
      }}
    >
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Organização Pessoal & Lembretes</div>
          <h1 className="page-title">Tarefas & Anotações</h1>
          <p className="page-subtitle">
            Anote tudo o que precisa fazer, marque como concluído e acompanhe automaticamente na sua Agenda.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={openNewNote}>
            <StickyNote size={15} /> Nova Anotação
          </button>
          <button type="button" className="btn btn-primary" onClick={openNewTask}>
            <Plus size={15} /> Nova Tarefa
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Pendentes</div>
          <div className="stat-value tabular">{summary.pending_tasks}</div>
          <div className="stat-hint">
            {summary.overdue_count > 0 ? `${summary.overdue_count} atrasada(s)` : 'Em dia'}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Para hoje</div>
          <div className="stat-value tabular">{summary.due_today_count}</div>
          <div className="stat-hint">Na agenda de hoje</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Concluídas</div>
          <div className="stat-value tabular" style={{ color: 'var(--status-ok)' }}>
            {summary.completed_tasks}
          </div>
          <div className="stat-hint">Tarefas finalizadas</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Anotações</div>
          <div className="stat-value tabular">{summary.total_notes}</div>
          <div className="stat-hint">Notas salvas</div>
        </div>
      </section>

      <div className="tabs" role="tablist">
        <button type="button" className={`tab-btn ${subTab === 'tasks' ? 'active' : ''}`} onClick={() => setSubTab('tasks')}>
          <CheckSquare size={15} /> Tarefas ({summary.pending_tasks})
        </button>
        <button type="button" className={`tab-btn ${subTab === 'notes' ? 'active' : ''}`} onClick={() => setSubTab('notes')}>
          <StickyNote size={15} /> Anotações ({summary.total_notes})
        </button>
      </div>

      {/* ==========================================
          TAB 1: TAREFAS COM CHECK
          ========================================== */}
      {subTab === 'tasks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Quick add bar */}
          <form
            className="card"
            onSubmit={handleQuickAdd}
            style={{ padding: '14px 18px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
          >
            <input
              className="input"
              style={{ flex: 2, minWidth: 210 }}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Adicionar tarefa rápida (ex: Pagar academia, Comprar filtro solar)..."
            />
            <input
              type="date"
              className="input"
              style={{ width: 155 }}
              value={quickDate}
              onChange={(e) => setQuickDate(e.target.value)}
              title="Data na agenda (opcional)"
            />
            <select
              className="select"
              style={{ width: 125 }}
              value={quickPriority}
              onChange={(e) => setQuickPriority(e.target.value)}
            >
              <option value="alta">Alta</option>
              <option value="media">Média</option>
              <option value="baixa">Baixa</option>
            </select>
            <button type="submit" className="btn btn-primary" disabled={!quickTitle.trim()}>
              <Plus size={15} /> Adicionar
            </button>
          </form>

          <div className="pill-filters" style={{ marginBottom: 0 }}>
            {[
              ['pendentes', `Pendentes (${summary.pending_tasks})`],
              ['hoje', `Hoje (${summary.due_today_count})`],
              ['atrasadas', `Atrasadas (${summary.overdue_count})`],
              ['concluidas', `Concluídas (${summary.completed_tasks})`],
              ['todas', `Todas (${summary.total_tasks})`],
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

          {filteredTasks.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <CheckSquare size={28} style={{ color: 'var(--accent-tasks)' }} />
                <div className="empty-state-title">Nenhuma tarefa nesta lista</div>
                <p style={{ margin: '0 0 14px', fontSize: '0.88rem' }}>
                  Adicione tarefas acima com data para vê-las automaticamente na sua Agenda.
                </p>
                <button type="button" className="btn btn-primary" onClick={openNewTask}>
                  <Plus size={15} /> Criar Tarefa Detalhada
                </button>
              </div>
            </div>
          ) : (
            <section className="card">
              {filteredTasks.map((t) => (
                <div key={t.id} className={`check-row ${t.completed ? 'done' : ''}`} style={{ alignItems: 'flex-start' }}>
                  <button
                    type="button"
                    className="check-circle"
                    aria-label={t.completed ? 'Desmarcar tarefa' : 'Marcar tarefa como feita'}
                    style={{ marginTop: 2 }}
                    onClick={() => handleToggleTask(t)}
                  >
                    {Boolean(t.completed) && <Check size={13} />}
                  </button>

                  <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => handleToggleTask(t)}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.94rem',
                        textDecoration: t.completed ? 'line-through' : 'none',
                      }}
                    >
                      {t.title}
                    </div>
                    {t.notes && (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                        {t.notes}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 7 }}>
                      {dueBadge(t)}
                      <span className="badge badge-neutral">{t.category}</span>
                      {t.priority === 'alta' && (
                        <span className="badge badge-danger">
                          <Flag size={11} /> Alta
                        </span>
                      )}
                      {t.priority === 'baixa' && <span className="badge badge-ok">Baixa</span>}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" className="icon-btn" title="Editar" onClick={() => openEditTask(t)}>
                      <Pencil size={14} />
                    </button>
                    <button type="button" className="icon-btn" title="Excluir" onClick={() => handleDeleteTask(t)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* ==========================================
          TAB 2: ANOTAÇÕES COLORIDAS
          ========================================== */}
      {subTab === 'notes' && (
        <>
          {notes.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <StickyNote size={28} style={{ color: 'var(--accent-tasks)' }} />
                <div className="empty-state-title">Nenhuma anotação criada</div>
                <p style={{ margin: '0 0 14px', fontSize: '0.88rem' }}>
                  Guarde listas, ideias, recados ou observações do dia a dia — e se colocar data, ela aparece na Agenda!
                </p>
                <button type="button" className="btn btn-primary" onClick={openNewNote}>
                  <Plus size={15} /> Criar Primeira Anotação
                </button>
              </div>
            </div>
          ) : (
            <div className="inventory-grid">
              {notes.map((n) => (
                <article key={n.id} className={`note-card note-${n.color || 'amarelo'}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700 }}>{n.title}</h3>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{
                        width: 30,
                        height: 30,
                        color: n.pinned ? 'var(--accent-brand)' : undefined,
                      }}
                      title={n.pinned ? 'Desafixar' : 'Fixar no topo'}
                      onClick={() => handleTogglePin(n)}
                    >
                      <Pin size={14} />
                    </button>
                  </div>

                  <div
                    style={{
                      fontSize: '0.88rem',
                      color: 'var(--text-secondary)',
                      whiteSpace: 'pre-wrap',
                      flex: 1,
                      lineHeight: 1.55,
                    }}
                  >
                    {n.content || 'Sem texto.'}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 6 }}>
                    <div>
                      {n.note_date ? (
                        <span className="badge badge-neutral tabular">
                          <Calendar size={11} /> {formatDateBR(n.note_date)}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Anotação livre</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => openEditNote(n)}>
                        <Pencil size={13} />
                      </button>
                      <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => handleDeleteNote(n)}>
                        <Trash2 size={13} />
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
          MODAL: CREATE / EDIT TASK
          ========================================== */}
      {editingTask && (
        <div className="modal-backdrop" onClick={() => setEditingTask(null)}>
          <form className="modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveTask}>
            <div className="modal-header">
              <h2 className="modal-title">{editingTask === 'new' ? 'Nova Tarefa' : 'Editar Tarefa'}</h2>
              <button type="button" className="icon-btn" onClick={() => setEditingTask(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group full">
                <label className="form-label">O que você precisa fazer? *</label>
                <input
                  className="input"
                  value={taskForm.title}
                  onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                  placeholder="Ex: Marcar exames de rotina"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Data (aparece na Agenda)</label>
                <input
                  type="date"
                  className="input"
                  value={taskForm.due_date}
                  onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Horário (opcional)</label>
                <input
                  type="time"
                  className="input"
                  value={taskForm.due_time}
                  onChange={(e) => setTaskForm({ ...taskForm, due_time: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Categoria</label>
                <select
                  className="select"
                  value={taskForm.category}
                  onChange={(e) => setTaskForm({ ...taskForm, category: e.target.value })}
                >
                  {TASK_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Prioridade</label>
                <select
                  className="select"
                  value={taskForm.priority}
                  onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                >
                  {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group full">
                <label className="form-label">Anotações / Detalhes</label>
                <textarea
                  className="textarea"
                  value={taskForm.notes}
                  onChange={(e) => setTaskForm({ ...taskForm, notes: e.target.value })}
                  placeholder="Detalhes, endereço, checklist rápido..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditingTask(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar Tarefa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==========================================
          MODAL: CREATE / EDIT NOTE
          ========================================== */}
      {editingNote && (
        <div className="modal-backdrop" onClick={() => setEditingNote(null)}>
          <form className="modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveNote}>
            <div className="modal-header">
              <h2 className="modal-title">{editingNote === 'new' ? 'Nova Anotação' : 'Editar Anotação'}</h2>
              <button type="button" className="icon-btn" onClick={() => setEditingNote(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group full">
                <label className="form-label">Título *</label>
                <input
                  className="input"
                  value={noteForm.title}
                  onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                  placeholder="Ex: Lista de mercado, Ideias de receita..."
                  required
                />
              </div>
              <div className="form-group full">
                <label className="form-label">Anotação</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 130 }}
                  value={noteForm.content}
                  onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                  placeholder="Escreva livremente..."
                />
              </div>
              <div className="form-group">
                <label className="form-label">Data na Agenda (opcional)</label>
                <input
                  type="date"
                  className="input"
                  value={noteForm.note_date}
                  onChange={(e) => setNoteForm({ ...noteForm, note_date: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Cor do cartão</label>
                <div style={{ display: 'flex', gap: 8, paddingTop: 6 }}>
                  {NOTE_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      onClick={() => setNoteForm({ ...noteForm, color: c.id })}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        border: noteForm.color === c.id ? '3px solid var(--text-primary)' : '2px solid transparent',
                        background: c.dot,
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="form-group full">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={noteForm.pinned}
                    onChange={(e) => setNoteForm({ ...noteForm, pinned: e.target.checked })}
                  />
                  Fixar esta anotação no topo
                </label>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditingNote(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar Anotação
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
