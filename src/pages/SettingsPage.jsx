import { useEffect, useState } from 'react';
import {
  KeyRound,
  CheckCircle2,
  Download,
  Sun,
  Moon,
  Server,
  Sparkles,
  Loader2,
  Wand2,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../api.js';

const PRESET_GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Recomendado · rápido e grátis)' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Mais novo · excelente qualidade)' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite (Leve · grátis)' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview (Raciocínio avançado)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
  { id: 'gemini-4-argon', label: 'Gemini 4 Argon' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon' },
  { id: 'gemini-helium', label: 'Gemini Helium' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
];

export default function SettingsPage({ theme, onThemeChange, onRefreshAll, showToast }) {
  const [settings, setSettings] = useState(null);
  const [userName, setUserName] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [model, setModel] = useState('gemini-3.5-flash-lite');
  const [customMode, setCustomMode] = useState(false);
  const [liveModels, setLiveModels] = useState([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const load = async () => {
    const res = await apiFetch('/api/settings');
    setSettings(res);
    setUserName(res.user_name || '');
    const currentModel = res.gemini_model || 'gemini-3.5-flash-lite';
    setModel(currentModel);
    const inPresets = PRESET_GEMINI_MODELS.some((m) => m.id === currentModel);
    setCustomMode(!inPresets);
  };

  useEffect(() => {
    load().catch((err) => showToast(err.message));
  }, []);

  const allOptions = liveModels.length
    ? liveModels.map((m) => ({ id: m.id, label: `${m.displayName} (${m.id})` }))
    : PRESET_GEMINI_MODELS;

  const handleFetchModels = async () => {
    setLoadingModels(true);
    try {
      const res = await apiFetch('/api/settings/gemini-models', {
        method: 'POST',
        body: { gemini_api_key: apiKeyInput.trim() || undefined },
      });
      setLiveModels(res.models || []);
      if (res.models?.length) {
        if (!res.models.some((m) => m.id === model)) {
          setModel(res.models[0].id);
        }
        setCustomMode(false);
        showToast(`${res.models.length} modelos Gemini carregados da sua chave!`);
      } else {
        showToast('Nenhum modelo de texto encontrado nessa chave.');
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: {
          user_name: userName,
          gemini_model: model.trim() || 'gemini-3.5-flash-lite',
          ...(apiKeyInput.trim() ? { gemini_api_key: apiKeyInput.trim() } : {}),
        },
      });
      setApiKeyInput('');
      await load();
      await onRefreshAll();
      showToast('Configurações salvas!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleTestGemini = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await apiFetch('/api/settings/test-gemini', {
        method: 'POST',
        body: {
          gemini_api_key: apiKeyInput.trim() || undefined,
          gemini_model: model.trim() || 'gemini-3.5-flash-lite',
        },
      });
      setApiKeyInput('');
      setTestResult({ ok: true, message: `[${res.model}] ${res.reply}` });
      await load();
      await onRefreshAll();
    } catch (err) {
      setTestResult({ ok: false, message: err.message });
    } finally {
      setTesting(false);
    }
  };

  const handleTheme = async (nextTheme) => {
    onThemeChange(nextTheme);
    await apiFetch('/api/settings', { method: 'PUT', body: { theme: nextTheme } });
  };

  return (
    <div
      style={{
        '--module-accent': 'var(--accent-settings)',
        '--module-accent-soft': 'var(--accent-settings-soft)',
        '--module-hero-bg': 'var(--hero-settings)',
      }}
    >
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Preferências & ZimaOS</div>
          <h1 className="page-title">Configurações</h1>
          <p className="page-subtitle">Escolha qualquer modelo Gemini, conecte sua chave e gerencie seus dados locais.</p>
        </div>
      </header>

      <div className="grid-main-side">
        <form className="card" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              <KeyRound size={18} /> Conexão & Modelo Google Gemini
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              Os assistentes de <strong>Personal Trainer</strong>, <strong>Nutricionista</strong> e <strong>Skincare IA</strong> usam o modelo escolhido abaixo. Gere sua chave em{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent-settings)', fontWeight: 700 }}
              >
                aistudio.google.com/apikey
              </a>
              .
            </p>

            {settings?.has_api_key && (
              <div
                className="card-subtle"
                style={{
                  marginBottom: 14,
                  padding: '10px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: '0.84rem' }}>
                  <CheckCircle2 size={15} style={{ color: 'var(--status-ok)', verticalAlign: -3, marginRight: 6 }} />
                  Chave ativa ({settings.api_key_source === 'env' ? 'via variável ZimaOS' : 'salva no banco local'}):{' '}
                  <code>{settings.masked_api_key}</code>
                </div>
                {settings.api_key_source === 'saved' && (
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={async () => {
                      await apiFetch('/api/settings', { method: 'PUT', body: { clear_api_key: true } });
                      await load();
                      await onRefreshAll();
                      showToast('Chave removida.');
                    }}
                  >
                    Remover
                  </button>
                )}
              </div>
            )}

            <div className="form-grid">
              <div className="form-group full">
                <label className="form-label">Gemini API Key</label>
                <input
                  type="password"
                  className="input"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={settings?.has_api_key ? 'Cole uma nova chave apenas se quiser trocar' : 'AIzaSy...'}
                />
              </div>

              <div className="form-group full">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <label className="form-label">Modelo Gemini ativo</label>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    disabled={loadingModels}
                    onClick={handleFetchModels}
                  >
                    {loadingModels ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Buscar modelos da minha chave
                  </button>
                </div>

                <select
                  className="select"
                  value={customMode ? '__custom__' : model}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setCustomMode(true);
                    } else {
                      setCustomMode(false);
                      setModel(e.target.value);
                    }
                  }}
                >
                  {allOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                  <option value="__custom__">Outro modelo Gemini (digitar ID manualmente)...</option>
                </select>
              </div>

              {customMode && (
                <div className="form-group full">
                  <label className="form-label">ID exato do modelo Gemini</label>
                  <input
                    className="input"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Ex: gemini-3.8-flash, gemini-3.5-flash-lite, gemini-2.5-pro"
                  />
                </div>
              )}

              <div className="form-group full">
                <label className="form-label">Seu nome (para os assistentes)</label>
                <input
                  className="input"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Como você prefere ser chamado(a)?"
                />
              </div>
            </div>
          </div>

          {testResult && (
            <div
              className="card-subtle"
              style={{
                padding: '12px 14px',
                background: testResult.ok ? 'var(--status-ok-soft)' : 'var(--status-danger-soft)',
                color: testResult.ok ? 'var(--status-ok)' : 'var(--status-danger)',
                fontSize: '0.86rem',
              }}
            >
              <strong>{testResult.ok ? 'Conexão OK:' : 'Erro:'}</strong> {testResult.message}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary">
              Salvar Configurações
            </button>
            <button type="button" className="btn btn-secondary" disabled={testing} onClick={handleTestGemini}>
              {testing ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Testar Modelo Gemini
            </button>
          </div>
        </form>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="card">
            <h2 className="section-title" style={{ marginBottom: 12 }}>Aparência</h2>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className={`btn ${theme === 'light' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ flex: 1 }}
                onClick={() => handleTheme('light')}
              >
                <Sun size={15} /> Claro
              </button>
              <button
                type="button"
                className={`btn ${theme === 'dark' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ flex: 1 }}
                onClick={() => handleTheme('dark')}
              >
                <Moon size={15} /> Escuro
              </button>
            </div>
          </section>

          <section className="card">
            <h2 className="section-title" style={{ marginBottom: 10 }}>
              <Server size={18} /> Armazenamento ZimaOS
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Todos os seus dados (treinos, alimentação, skincare, remédios e histórico) ficam salvos localmente em SQLite no volume <code>/data/vita.db</code> do seu servidor ZimaOS.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <a href="/api/export" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
                <Download size={15} /> Baixar Backup Completo (JSON)
              </a>
              <button
                type="button"
                className="btn btn-soft"
                onClick={async () => {
                  await apiFetch('/api/seed-demo', { method: 'POST' });
                  await onRefreshAll();
                  showToast('Dados de exemplo carregados nas abas vazias!');
                }}
              >
                <Wand2 size={15} /> Preencher abas vazias com exemplo
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
