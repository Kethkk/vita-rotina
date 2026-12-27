import db, { getGeminiApiKey, getSetting, todayISO, daysUntil } from './db.js';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export async function listGeminiModels(apiKeyOverride) {
  const apiKey = (apiKeyOverride || '').trim() || getGeminiApiKey();
  if (!apiKey) {
    const err = new Error('Informe sua Gemini API Key para listar os modelos disponíveis.');
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  const url = `${GEMINI_BASE}?key=${encodeURIComponent(apiKey)}&pageSize=100`;
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Erro HTTP ${res.status} ao listar modelos Gemini.`);
  }

  const models = (data.models || [])
    .filter(
      (m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        String(m.name || '').includes('gemini') &&
        !String(m.name || '').includes('tts') &&
        !String(m.name || '').includes('image') &&
        !String(m.name || '').includes('embedding') &&
        !String(m.name || '').includes('native-audio')
    )
    .map((m) => ({
      id: String(m.name).replace(/^models\//, ''),
      displayName: m.displayName || String(m.name).replace(/^models\//, ''),
      description: m.description || '',
    }))
    .sort((a, b) => b.id.localeCompare(a.id));

  return models;
}

export async function callGemini({ systemInstruction, messages, modelOverride, responseMimeType }) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error(
      'Chave da Gemini API não configurada. Vá em Configurações para adicionar sua chave gratuita do Google AI Studio.'
    );
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  const model = (modelOverride || getSetting('gemini_model', 'gemini-3.5-flash-lite') || 'gemini-3.5-flash-lite').trim();
  const url = `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = messages.map((m) => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const body = {
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 2500,
      ...(responseMimeType ? { responseMimeType } : {}),
    },
  };

  if (systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: systemInstruction }],
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMsg = data?.error?.message || `Erro HTTP ${res.status} na Gemini API`;
    const err = new Error(`[Modelo: ${model}] ${apiMsg}`);
    err.status = res.status;
    throw err;
  }

  const text =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim() || '';

  if (!text) {
    throw new Error('A Gemini API retornou uma resposta vazia. Tente novamente ou troque o modelo em Configurações.');
  }

  return { text, model };
}

export function buildTrainerContext() {
  const userName = getSetting('user_name', '') || 'usuário(a)';
  const profile = JSON.parse(getSetting('fitness_profile', '{}') || '{}');
  const plans = db
    .prepare('SELECT id, title, sport, day_of_week, duration_min, intensity, exercises_json FROM workout_plans WHERE active = 1 ORDER BY id DESC LIMIT 10')
    .all();
  const logs = db
    .prepare('SELECT title, sport, date, duration_min, feeling, notes FROM workout_logs ORDER BY date DESC, id DESC LIMIT 14')
    .all();
  const metrics = db
    .prepare('SELECT date, label, value, unit, notes FROM fitness_metrics ORDER BY date DESC, id DESC LIMIT 10')
    .all();

  const today = todayISO();
  let daysSinceLast = null;
  if (logs.length > 0) {
    daysSinceLast = -daysUntil(logs[0].date);
  }

  const sevenDaysAgo = new Date(`${today}T12:00:00Z`);
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
  const weekStart = sevenDaysAgo.toISOString().slice(0, 10);
  const workoutsThisWeek = logs.filter((l) => l.date >= weekStart).length;

  return {
    userName,
    today,
    profile,
    plans,
    logs,
    metrics,
    daysSinceLast,
    workoutsThisWeek,
    systemInstruction: `Você é o Personal Trainer e Coach de Desenvolvimento Físico pessoal de ${userName} dentro do app Vita.
Responda SEMPRE em português do Brasil, com clareza, objetividade, empatia e energia.
Estilo de cobrança preferido: ${profile.coachTone || 'Firme e motivador'}.

DADOS ATUAIS (${today}):
- Objetivo: ${profile.goal || 'Não informado'}
- Esportes praticados: ${profile.sports || 'Não informado'}
- Nível: ${profile.level || 'Intermediário'}
- Meta semanal: ${profile.daysPerWeek || 4} treinos/semana (realizados nos últimos 7 dias: ${workoutsThisWeek})
- Equipamentos/local: ${profile.equipment || 'Não informado'}
- Restrições/lesões: ${profile.injuries || 'Nenhuma'}
- Dias desde o último treino registrado: ${daysSinceLast === null ? 'Nenhum treino registrado ainda' : `${daysSinceLast} dia(s)`}

PLANOS ATIVOS:
${plans.length ? plans.map((p) => `- ${p.title} (${p.sport}, ${p.day_of_week}, ${p.duration_min} min)`).join('\n') : 'Nenhum plano salvo ainda.'}

ÚLTIMOS TREINOS REGISTRADOS:
${logs.length ? logs.slice(0, 8).map((l) => `- ${l.date}: ${l.title} (${l.sport}, ${l.duration_min} min, sensação ${l.feeling}/5)${l.notes ? ` — "${l.notes}"` : ''}`).join('\n') : 'Nenhum treino registrado.'}

REGISTROS DE EVOLUÇÃO FÍSICA:
${metrics.length ? metrics.slice(0, 6).map((m) => `- ${m.date}: ${m.label} = ${m.value} ${m.unit}`).join('\n') : 'Nenhuma medição registrada ainda.'}

REGRAS:
1. Sempre acompanhe a evolução real usando os números acima. Pergunte como está o corpo, energia, cargas e consistência.
2. Cobre os treinos com firmeza amigável quando houver dias sem treinar ou meta semanal atrasada, e celebre conquistas quando cumprir.
3. Quando sugerir exercícios, informe séries, repetições, descanso e foco técnico.
4. Seja prático e estruturado com tópicos limpos, sem textos gigantescos desnecessários.`,
  };
}

export function buildNutritionContext() {
  const userName = getSetting('user_name', '') || 'usuário(a)';
  const profile = JSON.parse(getSetting('nutrition_profile', '{}') || '{}');
  const today = todayISO();
  const todayMeals = db
    .prepare('SELECT meal_type, description, calories, protein_g, adherence FROM meal_logs WHERE date = ? ORDER BY id ASC')
    .all(today);
  const recentMeals = db
    .prepare('SELECT date, meal_type, description, calories, protein_g FROM meal_logs ORDER BY date DESC, id DESC LIMIT 15')
    .all();
  const mealPlan = db
    .prepare('SELECT meal_type, title, items, calories, protein_g FROM meal_plan ORDER BY id ASC')
    .all();
  const waterRow = db.prepare('SELECT ml FROM water_logs WHERE date = ?').get(today);
  const waterMl = waterRow ? waterRow.ml : 0;

  const totalKcalToday = todayMeals.reduce((acc, m) => acc + (Number(m.calories) || 0), 0);
  const totalProtToday = todayMeals.reduce((acc, m) => acc + (Number(m.protein_g) || 0), 0);

  return {
    userName,
    today,
    profile,
    todayMeals,
    waterMl,
    totalKcalToday,
    totalProtToday,
    systemInstruction: `Você é o(a) Nutricionista pessoal de ${userName} dentro do app Vita.
Responda SEMPRE em português do Brasil, de forma prática, realista para alimentos facilmente encontrados no Brasil, sem terrorismo nutricional.

PERFIL NUTRICIONAL (${today}):
- Objetivo: ${profile.goal || 'Alimentação equilibrada'}
- Meta diária: ~${profile.caloriesTarget || 2000} kcal | ~${profile.proteinTarget || 120}g proteína | ${profile.waterTargetMl || 2500}ml água
- Restrições/alergias: ${profile.restrictions || 'Nenhuma'}
- Preferências/rotina: ${profile.preferences || 'Refeições práticas'}

CONSUMO REGISTRADO HOJE (${today}):
- Água: ${waterMl} ml / ${profile.waterTargetMl || 2500} ml
- Totais estimados hoje: ${totalKcalToday} kcal | ${totalProtToday}g proteína
${todayMeals.length ? todayMeals.map((m) => `- ${m.meal_type}: ${m.description} (${m.calories} kcal, ${m.protein_g}g prot)`).join('\n') : '- Nenhuma refeição registrada hoje ainda.'}

CARDÁPIO BASE ATUAL:
${mealPlan.length ? mealPlan.map((p) => `- ${p.meal_type} (${p.title}): ${p.items}`).join('\n') : 'Nenhum cardápio base cadastrado ainda.'}

HISTÓRICO RECENTE:
${recentMeals.length ? recentMeals.slice(0, 8).map((m) => `- ${m.date} [${m.meal_type}]: ${m.description}`).join('\n') : 'Sem histórico anterior.'}

REGRAS:
1. Ajude a organizar a alimentação diária, sugerindo combinações acessíveis, saborosas e alinhadas ao objetivo.
2. Estime calorias e proteínas aproximadas quando útil.
3. Lembre sobre hidratação e constância de forma acolhedora e objetiva.
4. Deixe claro quando um caso exigir avaliação clínica/exames presenciais.`,
  };
}

export function buildSkincareContext() {
  const userName = getSetting('user_name', '') || 'usuário(a)';
  const profile = JSON.parse(getSetting('skincare_profile', '{}') || '{}');
  const today = todayISO();
  const products = db
    .prepare('SELECT name, brand, category, routine_period, step_order, price, run_out_date, expiration_date, actives_json, notes FROM skincare_products WHERE active = 1 ORDER BY step_order ASC, id ASC')
    .all()
    .map((p) => {
      let actives = [];
      try {
        actives = JSON.parse(p.actives_json || '[]');
      } catch {
        actives = [];
      }
      return { ...p, actives };
    });

  return {
    userName,
    today,
    profile,
    products,
    systemInstruction: `Você é o(a) Especialista em Skincare pessoal de ${userName} dentro do app Vita.
Responda SEMPRE em português do Brasil, de forma clara, acolhedora e prática, sugerindo produtos reais e fáceis de encontrar no Brasil (ex: CeraVe, Principia, Creamy, La Roche-Posay, Bioderma, Neutrogena, Sallve, Eucerin, ISDIN, Mantecorp).

PERFIL DE PELE (${today}):
- Tipo de pele: ${profile.skinType || 'Mista'}
- Principais objetivos/queixas: ${profile.concerns || 'Hidratação e cuidado diário'}
- Sensibilidade: ${profile.sensitivity || 'Baixa'}
- Faixa de orçamento: ${profile.budget || 'Intermediário'}
- Observações pessoais: ${profile.notes || 'Nenhuma'}

PRODUTOS JÁ CADASTRADOS NA ROTINA:
${
  products.length
    ? products
        .map((p) => {
          const activesTxt = p.actives.length
            ? ` | Ativos: ${p.actives.map((a) => `${a.name}${a.concentration ? ` (${a.concentration})` : ''}`).join(', ')}`
            : '';
          const expTxt = p.expiration_date ? ` | Validade: ${p.expiration_date}` : '';
          return `- Passo ${p.step_order} (${p.routine_period}): ${p.name}${p.brand ? ` (${p.brand})` : ''} [${p.category}] — R$ ${Number(p.price || 0).toFixed(2)}, acaba em ${p.run_out_date}${expTxt}${activesTxt}`;
        })
        .join('\n')
    : 'Nenhum produto cadastrado ainda.'
}

REGRAS:
1. Sempre priorize segurança dermatológica: protetor solar FPS 50+ obrigatório pela manhã; evite misturar ativos irritantes juntos no mesmo período (ex: retinol + ácidos fortes na mesma noite para iniciantes).
2. Respeite o orçamento informado e indique sempre a ordem correta de aplicação (limpeza -> tratamento/sérum -> hidratação -> protetor solar).
3. Quando avaliar os produtos e ácidos existentes, diga claramente o que pode misturar, o que deve alternar por noites, e quais produtos são muito parecidos/redundantes para pausar ou descartar.
4. Avise se algum produto estiver perto da validade ou vencido.
5. Lembre que condições clínicas (acne severa, melasma resistente, dermatites) pedem avaliação de dermatologista.`,
  };
}
