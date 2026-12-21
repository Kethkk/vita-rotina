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
} from 'lucide-react';
import { apiFetch } from '../api.js';

export default function SettingsPage({ theme, onThemeChange, onRefreshAll, showToast }) {
  const [settings, setSettings] = useState(null);
  const [userName, setUserName] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const load = async () => {
    const res = await apiFetch('/api/settings');
    setSettings(res);
    setUserName(res.user_name || '');
    setModel(res.gemini_model || 'gemini-2.5-flash');
  };

  useEffect(() => {
    load().catch((err) => showToast(err.message));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: {
          user_name: userName,
          gemini_model: model,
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
          gemini_model: model,
        },
      });
      setApiKeyInput('');
      setTestResult({ ok: true, message: res.reply });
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
    <div style={{ '--module-accent': 'var(--accent-brand)', '--module-accent-soft': 'var(--accent-brand-soft)' }}>
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Preferências & ZimaOS</div>
          <h1 className="page-title">Configurações</h1>
          <p className="page-subtitle">Conecte sua chave da Gemini API, personalize seu perfil e faça backup dos dados locais.</p>
        </div>
      </header>

      <div className="grid-main-side">
        <form className="card" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              <KeyRound size={18} /> Conexão com Google Gemini API
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              Os assistentes de <strong>Personal Trainer</strong> e <strong>Nutricionista</strong> usam a Gemini API. Você pode gerar uma chave gratuita em{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent-brand)', fontWeight: 600 }}
              >
                aistudio.google.com/apikey
              </a>{' '}
              e colar abaixo (ou definir <code>GEMINI_API_KEY</code> no Docker Compose do ZimaOS).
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
              <div className="form-group">
                <label className="form-label">Modelo Gemini</label>
                <select className="select" value={model} onChange={(e) => setModel(e.target.value)}>
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Recomendado — rápido)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Mais detalhado)</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                </select>
              </div>
              <div className="form-group">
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
              {testing ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Testar Gemini IA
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
