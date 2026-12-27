import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db, {
  getSetting,
  setSetting,
  getGeminiApiKey,
  todayISO,
  addDaysISO,
  daysUntil,
} from './db.js';
import {
  callGemini,
  listGeminiModels,
  buildTrainerContext,
  buildNutritionContext,
  buildSkincareContext,
} from './gemini.js';
import {
  ACTIVES_CATALOG,
  inferActiveGroup,
  analyzeSkincareActives,
} from './skincareAnalysis.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const app = express();
const PORT = Number(process.env.PORT || 3080);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

function normalizeActivesList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((a) => a && String(a.name || '').trim())
    .map((a) => ({
      name: String(a.name).trim(),
      concentration: String(a.concentration || '').trim(),
      group: inferActiveGroup(a.name, a.group),
    }));
}

function enrichInventoryItem(item) {
  const daysLeft = daysUntil(item.run_out_date);
  const totalDays = Math.max(
    1,
    item.estimated_duration_days ||
      Math.max(1, daysUntil(item.run_out_date) - daysUntil(item.start_date))
  );
  const percentRemaining = Math.max(0, Math.min(100, Math.round((daysLeft / totalDays) * 100)));

  let status = 'ok';
  if (daysLeft <= 0) status = 'acabou';
  else if (daysLeft <= 7) status = 'critico';
  else if (daysLeft <= 21) status = 'atencao';

  const monthlyCost = totalDays > 0 ? Number(((Number(item.price) || 0) * (30 / totalDays)).toFixed(2)) : 0;

  return {
    ...item,
    days_left: daysLeft,
    percent_remaining: percentRemaining,
    status,
    monthly_cost: monthlyCost,
  };
}

function enrichSkincareItem(item) {
  const base = enrichInventoryItem(item);
  let actives = [];
  try {
    actives = normalizeActivesList(JSON.parse(item.actives_json || '[]'));
  } catch {
    actives = [];
  }
  const expDate = String(item.expiration_date || '').trim();
  const daysUntilExpiry = expDate ? daysUntil(expDate) : null;
  let expiryStatus = 'none';
  if (daysUntilExpiry !== null) {
    if (daysUntilExpiry <= 0) expiryStatus = 'vencido';
    else if (daysUntilExpiry <= 30) expiryStatus = 'vence_breve';
    else if (daysUntilExpiry <= 60) expiryStatus = 'vence_atencao';
    else expiryStatus = 'ok';
  }
  return {
    ...base,
    expiration_date: expDate,
    days_until_expiry: daysUntilExpiry,
    expiry_status: expiryStatus,
    actives,
  };
}

function parseWorkoutWeekdays(dayStr) {
  const s = String(dayStr || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!s) return [];
  if (s.includes('todos') || s.includes('diario') || s.includes('todo dia')) {
    return [0, 1, 2, 3, 4, 5, 6];
  }
  if (s.includes('segunda a sexta') || s.includes('seg a sex')) {
    return [1, 2, 3, 4, 5];
  }
  const days = new Set();
  if (/\bdom/.test(s)) days.add(0);
  if (/\bseg/.test(s)) days.add(1);
  if (/\bter/.test(s)) days.add(2);
  if (/\bqua/.test(s)) days.add(3);
  if (/\bqui/.test(s)) days.add(4);
  if (/\bsex/.test(s)) days.add(5);
  if (/\bsab/.test(s)) days.add(6);
  return [...days];
}

function computeStreak(logDates) {
  const uniqueDates = [...new Set(logDates)].sort().reverse();
  if (!uniqueDates.length) return 0;

  const today = todayISO();
  const yesterday = addDaysISO(today, -1);
  if (uniqueDates[0] !== today && uniqueDates[0] !== yesterday) {
    return 0;
  }

  let streak = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    const prev = new Date(`${uniqueDates[i - 1]}T12:00:00Z`);
    const curr = new Date(`${uniqueDates[i]}T12:00:00Z`);
    const diff = Math.round((prev.getTime() - curr.getTime()) / 86400000);
    if (diff === 1) streak++;
    else break;
  }
  return streak;
}

function parseJsonBlock(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

// ==========================================
// HEALTH & SETTINGS
// ==========================================

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'Vita — Rotina Pessoal',
    hasApiKey: Boolean(getGeminiApiKey()),
    model: getSetting('gemini_model', 'gemini-3.5-flash-lite'),
    today: todayISO(),
  });
});

app.get('/api/settings', (_req, res) => {
  const storedKey = getSetting('gemini_api_key', '').trim();
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  const activeKey = storedKey || envKey;

  const maskKey = (k) => {
    if (!k) return '';
    if (k.length <= 10) return '••••••••';
    return `${k.slice(0, 6)}••••••${k.slice(-4)}`;
  };

  res.json({
    user_name: getSetting('user_name', ''),
    gemini_model: getSetting('gemini_model', 'gemini-3.5-flash-lite'),
    theme: getSetting('theme', 'light'),
    calendar_default_view: getSetting('calendar_default_view', 'week'),
    fitness_profile: JSON.parse(getSetting('fitness_profile', '{}') || '{}'),
    nutrition_profile: JSON.parse(getSetting('nutrition_profile', '{}') || '{}'),
    skincare_profile: JSON.parse(getSetting('skincare_profile', '{}') || '{}'),
    has_api_key: Boolean(activeKey),
    api_key_source: storedKey ? 'saved' : envKey ? 'env' : 'none',
    masked_api_key: maskKey(activeKey),
  });
});

app.put('/api/settings', (req, res) => {
  const {
    user_name,
    gemini_api_key,
    clear_api_key,
    gemini_model,
    theme,
    calendar_default_view,
    fitness_profile,
    nutrition_profile,
    skincare_profile,
  } = req.body || {};

  if (typeof user_name === 'string') setSetting('user_name', user_name.trim());
  if (typeof gemini_model === 'string' && gemini_model.trim()) {
    setSetting('gemini_model', gemini_model.trim());
  }
  if (theme === 'light' || theme === 'dark') setSetting('theme', theme);
  if (calendar_default_view === 'week' || calendar_default_view === 'month') {
    setSetting('calendar_default_view', calendar_default_view);
  }
  if (fitness_profile && typeof fitness_profile === 'object') {
    setSetting('fitness_profile', JSON.stringify(fitness_profile));
  }
  if (nutrition_profile && typeof nutrition_profile === 'object') {
    setSetting('nutrition_profile', JSON.stringify(nutrition_profile));
  }
  if (skincare_profile && typeof skincare_profile === 'object') {
    setSetting('skincare_profile', JSON.stringify(skincare_profile));
  }
  if (clear_api_key) {
    setSetting('gemini_api_key', '');
  } else if (typeof gemini_api_key === 'string' && gemini_api_key.trim()) {
    setSetting('gemini_api_key', gemini_api_key.trim());
  }

  res.json({ ok: true });
});

app.post('/api/settings/gemini-models', async (req, res) => {
  try {
    const keyOverride = req.body?.gemini_api_key?.trim();
    const models = await listGeminiModels(keyOverride);
    res.json({ ok: true, models });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({
      ok: false,
      error: err.message || 'Falha ao buscar modelos Gemini.',
    });
  }
});

app.post('/api/settings/test-gemini', async (req, res) => {
  try {
    const testKey = req.body?.gemini_api_key?.trim();
    const testModel = req.body?.gemini_model?.trim() || getSetting('gemini_model', 'gemini-3.5-flash-lite');
    if (testKey) {
      setSetting('gemini_api_key', testKey);
    }
    if (testModel) {
      setSetting('gemini_model', testModel);
    }
    const result = await callGemini({
      modelOverride: testModel,
      systemInstruction: 'Responda apenas com uma saudação curta de 1 frase em português confirmando que a conexão funcionou.',
      messages: [{ role: 'user', content: 'Teste de conexão do app Vita.' }],
    });
    res.json({ ok: true, model: result.model, reply: result.text });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({
      ok: false,
      error: err.message || 'Falha ao conectar com a Gemini API.',
    });
  }
});

app.get('/api/export', (_req, res) => {
  const payload = {
    exported_at: new Date().toISOString(),
    app: 'Vita',
    settings: {
      user_name: getSetting('user_name', ''),
      gemini_model: getSetting('gemini_model', 'gemini-3.5-flash-lite'),
      theme: getSetting('theme', 'light'),
      fitness_profile: JSON.parse(getSetting('fitness_profile', '{}') || '{}'),
      nutrition_profile: JSON.parse(getSetting('nutrition_profile', '{}') || '{}'),
      skincare_profile: JSON.parse(getSetting('skincare_profile', '{}') || '{}'),
    },
    workout_plans: db.prepare('SELECT * FROM workout_plans').all(),
    workout_logs: db.prepare('SELECT * FROM workout_logs').all(),
    fitness_metrics: db.prepare('SELECT * FROM fitness_metrics').all(),
    meal_plan: db.prepare('SELECT * FROM meal_plan').all(),
    meal_logs: db.prepare('SELECT * FROM meal_logs').all(),
    water_logs: db.prepare('SELECT * FROM water_logs').all(),
    skincare_products: db.prepare('SELECT * FROM skincare_products').all(),
    medications: db.prepare('SELECT * FROM medications').all(),
    restock_history: db.prepare('SELECT * FROM restock_history').all(),
    tasks: db.prepare('SELECT * FROM tasks').all(),
    notes: db.prepare('SELECT * FROM notes').all(),
  };

  res.setHeader('Content-Disposition', `attachment; filename="vita-backup-${todayISO()}.json"`);
  res.json(payload);
});

app.post('/api/seed-demo', (_req, res) => {
  const today = todayISO();

  const existingWorkouts = db.prepare('SELECT COUNT(*) as c FROM workout_plans').get().c;
  if (existingWorkouts === 0) {
    db.prepare(`
      INSERT INTO workout_plans (title, sport, day_of_week, duration_min, intensity, exercises_json, ai_generated)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Treino A — Inferiores & Core',
      'Musculação',
      'Segunda / Quinta',
      50,
      'Moderada-Alta',
      JSON.stringify([
        { name: 'Agachamento Livre', sets: '4', reps: '10', rest: '90s', notes: 'Foco em amplitude e postura' },
        { name: 'Leg Press 45°', sets: '3', reps: '12', rest: '75s', notes: 'Controle na descida' },
        { name: 'Stiff com Halteres', sets: '3', reps: '12', rest: '75s', notes: 'Coluna neutra' },
        { name: 'Prancha Isométrica', sets: '3', reps: '45s', rest: '45s', notes: 'Abdômen firme' },
      ]),
      1
    );

    db.prepare(`
      INSERT INTO workout_plans (title, sport, day_of_week, duration_min, intensity, exercises_json, ai_generated)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Corrida Leve — Base Aeróbica',
      'Corrida',
      'Quarta / Sábado',
      35,
      'Leve-Moderada',
      JSON.stringify([
        { name: 'Aquecimento caminhada + mobilidade', sets: '1', reps: '5 min', rest: '-', notes: 'Tornozelos e quadris' },
        { name: 'Trote contínuo Zona 2', sets: '1', reps: '25 min', rest: '-', notes: 'Ritmo confortável conversando' },
        { name: 'Desaquecimento + alongamento', sets: '1', reps: '5 min', rest: '-', notes: 'Panturrilha e posterior' },
      ]),
      1
    );

    db.prepare(`
      INSERT INTO workout_logs (title, sport, date, duration_min, feeling, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('Treino A — Inferiores & Core', 'Musculação', addDaysISO(today, -2), 48, 4, 'Consegui subir 5kg no agachamento!');
  }

  const existingMeals = db.prepare('SELECT COUNT(*) as c FROM meal_plan').get().c;
  if (existingMeals === 0) {
    const insertPlan = db.prepare('INSERT INTO meal_plan (meal_type, title, items, calories, protein_g, notes) VALUES (?, ?, ?, ?, ?, ?)');
    insertPlan.run('cafe', 'Café da Manhã Proteico', '2 ovos mexidos, 2 fatias de pão integral, 1 fruta (mamão ou banana) e café sem açúcar', 420, 22, 'Energia estável para a manhã');
    insertPlan.run('almoco', 'Almoço Equilibrado', '130g de frango ou peixe grelhado, 4 colheres de arroz, 1 concha de feijão e salada variada com azeite', 580, 42, 'Metade do prato de vegetais');
    insertPlan.run('lanche', 'Lanche da Tarde', '1 pote de iogurte natural com aveia, chia e frutas vermelhas', 290, 16, 'Evita fome exagerada à noite');
    insertPlan.run('jantar', 'Jantar Leve', 'Omelete de 2 ovos com espinafre e queijo branco + salada de folhas e tomate', 440, 32, 'Digestão leve antes de dormir');
  }

  const existingSkincare = db.prepare('SELECT COUNT(*) as c FROM skincare_products').get().c;
  if (existingSkincare === 0) {
    const insertSkin = db.prepare(`
      INSERT INTO skincare_products (name, brand, category, routine_period, step_order, price, start_date, run_out_date, expiration_date, estimated_duration_days, notes, actives_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertSkin.run(
      'Gel de Limpeza Suave',
      'CeraVe',
      'Limpeza',
      'ambos',
      1,
      79.9,
      addDaysISO(today, -50),
      addDaysISO(today, 12),
      addDaysISO(today, 140),
      62,
      'Usar 1 pump manhã e noite',
      JSON.stringify([
        { name: 'Ceramidas', concentration: '', group: 'Barreira' },
        { name: 'Ácido Hialurônico', concentration: '', group: 'Hidratação' },
      ])
    );
    insertSkin.run(
      'Sérum Vitamina C 10%',
      'Principia',
      'Sérum',
      'manha',
      2,
      59.0,
      addDaysISO(today, -40),
      addDaysISO(today, 5),
      addDaysISO(today, 22),
      45,
      'Aplicar antes do protetor solar',
      JSON.stringify([
        { name: 'Vitamina C', concentration: '10%', group: 'Vitamina C' },
        { name: 'Ácido Ferúlico', concentration: '0.5%', group: 'Antioxidante' },
      ])
    );
    insertSkin.run(
      'Protetor Solar FPS 60 Toque Seco',
      'La Roche-Posay',
      'Protetor Solar',
      'manha',
      3,
      94.9,
      addDaysISO(today, -20),
      addDaysISO(today, 25),
      addDaysISO(today, 190),
      45,
      'Reaplicar ao meio-dia',
      JSON.stringify([{ name: 'Niacinamida', concentration: '', group: 'Niacinamida' }])
    );
    insertSkin.run(
      'Hidratante Reparador',
      'Creamy',
      'Hidratante',
      'noite',
      2,
      64.9,
      addDaysISO(today, -35),
      addDaysISO(today, 18),
      addDaysISO(today, 95),
      53,
      'Camada generosa à noite',
      JSON.stringify([
        { name: 'Ceramidas', concentration: '', group: 'Barreira' },
        { name: 'Pantenol (B5)', concentration: '5%', group: 'Barreira' },
      ])
    );
  }

  const existingMeds = db.prepare('SELECT COUNT(*) as c FROM medications').get().c;
  if (existingMeds === 0) {
    const insertMed = db.prepare(`
      INSERT INTO medications (name, dosage, med_type, schedules_json, price, units_per_box, units_remaining, doses_per_day, start_date, run_out_date, estimated_duration_days, needs_prescription, pharmacy_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMed.run('Vitamina D3', '2000 UI', 'suplemento', '["08:00"]', 42.5, 30, 6, 1, addDaysISO(today, -24), addDaysISO(today, 6), 30, 0, 'Tomar junto com o café da manhã');
    insertMed.run('Magnésio Dimalato', '350 mg', 'suplemento', '["21:30"]', 68.0, 60, 22, 1, addDaysISO(today, -38), addDaysISO(today, 22), 60, 0, 'Ajuda na recuperação muscular e sono');
    insertMed.run('Ômega 3 EPA/DHA', '1000 mg', 'suplemento', '["12:30", "20:00"]', 89.9, 60, 14, 2, addDaysISO(today, -23), addDaysISO(today, 7), 30, 0, 'Tomar com refeições principais');
  }

  const existingTasks = db.prepare('SELECT COUNT(*) as c FROM tasks').get().c;
  if (existingTasks === 0) {
    const insertTask = db.prepare('INSERT INTO tasks (title, notes, due_date, due_time, category, priority) VALUES (?, ?, ?, ?, ?, ?)');
    insertTask.run('Separar marmitas da semana', 'Frango, arroz integral e legumes assados', today, '18:00', 'Casa', 'alta');
    insertTask.run('Marcar consulta dermatologista', 'Levar lista dos ácidos atuais do app', addDaysISO(today, 2), '10:00', 'Saúde', 'media');
    insertTask.run('Fazer pedido da farmácia', 'Conferir Vitamina D3 e Vitamina C', addDaysISO(today, 4), '', 'Compras', 'media');
  }

  const existingNotes = db.prepare('SELECT COUNT(*) as c FROM notes').get().c;
  if (existingNotes === 0) {
    const insertNote = db.prepare('INSERT INTO notes (title, content, color, pinned, note_date) VALUES (?, ?, ?, ?, ?)');
    insertNote.run('Ideias de compras do mês', '- Protetor solar bastão para bolsa\n- Garrafa térmica 1L\n- Pote para marmita de vidro', 'amarelo', 1, '');
    insertNote.run('Lembrete de metas do mês', 'Manter 4 treinos na semana, beber 2.5L de água por dia e não dormir sem limpar a pele.', 'menta', 0, '');
  }

  res.json({ ok: true });
});

// ==========================================
// DASHBOARD & UNIFIED CALENDAR (AGENDA)
// ==========================================

app.get('/api/calendar', (req, res) => {
  const today = todayISO();
  const start = String(req.query.start || addDaysISO(today, -15)).slice(0, 10);
  const end = String(req.query.end || addDaysISO(today, 45)).slice(0, 10);

  const startMs = new Date(`${start}T12:00:00Z`).getTime();
  const endMs = new Date(`${end}T12:00:00Z`).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return res.status(400).json({ error: 'Intervalo de datas inválido.' });
  }
  const dayCount = Math.min(90, Math.round((endMs - startMs) / 86400000) + 1);

  const plans = db.prepare('SELECT * FROM workout_plans WHERE active = 1 ORDER BY id ASC').all();
  const logs = db
    .prepare('SELECT * FROM workout_logs WHERE date >= ? AND date <= ? ORDER BY date ASC, id ASC')
    .all(start, end);
  const skinRaw = db
    .prepare('SELECT * FROM skincare_products WHERE active = 1 ORDER BY step_order ASC, id ASC')
    .all();
  const skinProducts = skinRaw.map(enrichSkincareItem);
  const medsRaw = db.prepare('SELECT * FROM medications WHERE active = 1 ORDER BY run_out_date ASC').all();
  const meds = medsRaw.map((m) => ({
    ...enrichInventoryItem(m),
    schedules: JSON.parse(m.schedules_json || '["08:00"]'),
  }));

  const skinCheckins = db
    .prepare('SELECT date, product_id, period FROM skincare_checkins WHERE date >= ? AND date <= ?')
    .all(start, end);
  const medCheckins = db
    .prepare('SELECT date, medication_id, schedule_time FROM medication_checkins WHERE date >= ? AND date <= ?')
    .all(start, end);

  const events = [];

  // 1. Logged completed workouts
  const loggedKeys = new Set();
  for (const log of logs) {
    loggedKeys.add(`${log.date}:${log.plan_id || log.title}`);
    events.push({
      id: `wlog-${log.id}`,
      date: log.date,
      category: 'workout',
      kind: 'workout_done',
      title: log.title,
      subtitle: `${log.sport} · ${log.duration_min} min (Concluído)`,
      done: true,
      meta: { sport: log.sport, duration_min: log.duration_min, feeling: log.feeling, notes: log.notes },
    });
  }

  // 2. Scheduled workout days from active plans
  const parsedPlans = plans.map((p) => ({
    ...p,
    weekdays: parseWorkoutWeekdays(p.day_of_week),
  }));

  const morningCount = skinProducts.filter((p) => p.routine_period === 'manha' || p.routine_period === 'ambos').length;
  const nightCount = skinProducts.filter((p) => p.routine_period === 'noite' || p.routine_period === 'ambos').length;
  const activeDailyMeds = meds.filter((m) => m.med_type !== 'sos');
  const dailyDosesTotal = activeDailyMeds.reduce((sum, m) => sum + (m.schedules?.length || 0), 0);

  for (let i = 0; i < dayCount; i++) {
    const d = new Date(startMs + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const dow = d.getUTCDay(); // 0=Dom .. 6=Sab

    for (const plan of parsedPlans) {
      if (plan.weekdays.includes(dow)) {
        if (loggedKeys.has(`${iso}:${plan.id}`) || loggedKeys.has(`${iso}:${plan.title}`)) continue;
        events.push({
          id: `wplan-${plan.id}-${iso}`,
          date: iso,
          category: 'workout',
          kind: 'workout_plan',
          title: plan.title,
          subtitle: `${plan.sport} · ${plan.duration_min} min`,
          done: false,
          meta: { plan_id: plan.id, sport: plan.sport, duration_min: plan.duration_min, intensity: plan.intensity },
        });
      }
    }

    // Skincare daily summary marker (for today and dates with checkins, or all days if user has skincare)
    if (morningCount + nightCount > 0) {
      const daySkinDone = skinCheckins.filter((c) => c.date === iso).length;
      if (iso >= today || daySkinDone > 0) {
        events.push({
          id: `skin-day-${iso}`,
          date: iso,
          category: 'skincare',
          kind: 'skincare_routine',
          title: `Skincare (${morningCount}M / ${nightCount}N)`,
          subtitle: daySkinDone > 0 ? `${daySkinDone}/${morningCount + nightCount} passos feitos` : 'Rotina manhã e noite',
          done: daySkinDone >= morningCount + nightCount && morningCount + nightCount > 0,
          meta: { done_count: daySkinDone, total: morningCount + nightCount },
        });
      }
    }

    if (dailyDosesTotal > 0) {
      const dayMedDone = medCheckins.filter((c) => c.date === iso).length;
      if (iso === today || dayMedDone > 0) {
        events.push({
          id: `med-day-${iso}`,
          date: iso,
          category: 'medications',
          kind: 'med_routine',
          title: `Remédios (${dayMedDone}/${dailyDosesTotal})`,
          subtitle: dayMedDone >= dailyDosesTotal ? 'Todas as doses tomadas' : 'Doses do dia',
          done: dayMedDone >= dailyDosesTotal,
          meta: { done_count: dayMedDone, total: dailyDosesTotal },
        });
      }
    }
  }

  // 3. Skincare restock (run_out_date) & expiration (expiration_date)
  for (const p of skinProducts) {
    if (p.run_out_date && p.run_out_date >= start && p.run_out_date <= end) {
      events.push({
        id: `skin-buy-${p.id}`,
        date: p.run_out_date,
        category: 'shopping',
        kind: 'skincare_restock',
        title: `Comprar: ${p.name}`,
        subtitle: `Skincare · ${p.brand || p.category}`,
        price: Number(p.price) || 0,
        meta: { item_id: p.id, item_type: 'skincare', days_left: p.days_left },
      });
    }
    if (p.expiration_date && p.expiration_date >= start && p.expiration_date <= end) {
      events.push({
        id: `skin-exp-${p.id}`,
        date: p.expiration_date,
        category: 'expiry',
        kind: 'skincare_expiry',
        title: `Vence: ${p.name}`,
        subtitle: `Validade Skincare · ${p.brand || p.category}`,
        meta: { item_id: p.id, item_type: 'skincare', days_until_expiry: p.days_until_expiry },
      });
    }
  }

  // 4. Medication restock (run_out_date)
  for (const m of meds) {
    if (m.run_out_date && m.run_out_date >= start && m.run_out_date <= end) {
      events.push({
        id: `med-buy-${m.id}`,
        date: m.run_out_date,
        category: 'shopping',
        kind: 'med_restock',
        title: `Comprar: ${m.name}`,
        subtitle: `Remédio${m.dosage ? ` · ${m.dosage}` : ''}${m.needs_prescription ? ' · Precisa receita' : ''}`,
        price: Number(m.price) || 0,
        meta: { item_id: m.id, item_type: 'medication', days_left: m.days_left, needs_prescription: Boolean(m.needs_prescription) },
      });
    }
  }

  // 5. Tasks & Dated Notes
  const datedTasks = db
    .prepare("SELECT * FROM tasks WHERE due_date != '' AND due_date >= ? AND due_date <= ? ORDER BY completed ASC, due_time ASC, id ASC")
    .all(start, end);
  for (const t of datedTasks) {
    events.push({
      id: `task-${t.id}`,
      date: t.due_date,
      category: 'tasks',
      kind: 'task',
      title: t.due_time ? `${t.due_time} ${t.title}` : t.title,
      subtitle: `${t.category}${t.notes ? ` · ${t.notes}` : ''}`,
      done: Boolean(t.completed),
      meta: { task_id: t.id, priority: t.priority, due_time: t.due_time, category: t.category },
    });
  }

  const datedNotes = db
    .prepare("SELECT * FROM notes WHERE note_date != '' AND note_date >= ? AND note_date <= ? ORDER BY pinned DESC, id DESC")
    .all(start, end);
  for (const n of datedNotes) {
    events.push({
      id: `note-${n.id}`,
      date: n.note_date,
      category: 'tasks',
      kind: 'note',
      title: `Nota: ${n.title}`,
      subtitle: n.content ? n.content.slice(0, 90) : 'Anotação pessoal',
      done: false,
      meta: { note_id: n.id, color: n.color },
    });
  }

  res.json({ today, start, end, events });
});

app.get('/api/dashboard', (_req, res) => {
  const today = todayISO();
  const userName = getSetting('user_name', '');
  const fitnessProfile = JSON.parse(getSetting('fitness_profile', '{}') || '{}');
  const nutritionProfile = JSON.parse(getSetting('nutrition_profile', '{}') || '{}');

  // Fitness stats
  const allLogs = db.prepare('SELECT * FROM workout_logs ORDER BY date DESC, id DESC LIMIT 60').all();
  const sevenDaysAgo = addDaysISO(today, -6);
  const workoutsThisWeek = allLogs.filter((l) => l.date >= sevenDaysAgo).length;
  const workedOutToday = allLogs.some((l) => l.date === today);
  const daysSinceLast = allLogs.length ? -daysUntil(allLogs[0].date) : null;
  const streakDays = computeStreak(allLogs.map((l) => l.date));
  const activePlans = db.prepare('SELECT * FROM workout_plans WHERE active = 1 ORDER BY id DESC LIMIT 6').all().map((p) => ({
    ...p,
    exercises: JSON.parse(p.exercises_json || '[]'),
  }));

  // Nutrition stats
  const todayMeals = db.prepare('SELECT * FROM meal_logs WHERE date = ? ORDER BY id ASC').all(today);
  const waterRow = db.prepare('SELECT ml FROM water_logs WHERE date = ?').get(today);
  const waterMl = waterRow ? waterRow.ml : 0;
  const caloriesToday = todayMeals.reduce((sum, m) => sum + (Number(m.calories) || 0), 0);
  const proteinToday = todayMeals.reduce((sum, m) => sum + (Number(m.protein_g) || 0), 0);

  // Skincare stats
  const skinRaw = db.prepare('SELECT * FROM skincare_products WHERE active = 1 ORDER BY step_order ASC, id ASC').all();
  const skinProducts = skinRaw.map(enrichSkincareItem);
  const skinCheckins = db.prepare('SELECT product_id, period FROM skincare_checkins WHERE date = ?').all(today);
  const checkedMorningIds = skinCheckins.filter((c) => c.period === 'manha').map((c) => c.product_id);
  const checkedNightIds = skinCheckins.filter((c) => c.period === 'noite').map((c) => c.product_id);

  // Medications stats
  const medsRaw = db.prepare('SELECT * FROM medications WHERE active = 1 ORDER BY run_out_date ASC').all();
  const meds = medsRaw.map((m) => ({
    ...enrichInventoryItem(m),
    schedules: JSON.parse(m.schedules_json || '["08:00"]'),
  }));
  const medCheckins = db.prepare('SELECT medication_id, schedule_time FROM medication_checkins WHERE date = ?').all(today);
  const takenSet = new Set(medCheckins.map((c) => `${c.medication_id}:${c.schedule_time}`));

  const todayDoses = [];
  for (const m of meds) {
    if (m.med_type === 'sos') continue;
    for (const time of m.schedules) {
      todayDoses.push({
        medication_id: m.id,
        name: m.name,
        dosage: m.dosage,
        time,
        taken: takenSet.has(`${m.id}:${time}`),
        days_left: m.days_left,
        units_remaining: m.units_remaining,
      });
    }
  }
  todayDoses.sort((a, b) => a.time.localeCompare(b.time));

  // Tasks & Notes stats
  const allTasks = db
    .prepare(`
      SELECT * FROM tasks
      ORDER BY completed ASC, CASE WHEN due_date = '' THEN 1 ELSE 0 END ASC, due_date ASC, id DESC
    `)
    .all();
  const pendingTasks = allTasks.filter((t) => !t.completed);
  const tasksDueToday = pendingTasks.filter((t) => t.due_date === today).length;
  const tasksOverdue = pendingTasks.filter((t) => t.due_date && t.due_date < today).length;
  const notesCount = db.prepare('SELECT COUNT(*) as c FROM notes').get().c;
  const focusTasks = allTasks
    .filter((t) => !t.completed || t.due_date === today)
    .slice(0, 8);

  // Combined Restock Alerts (ending within 30 days)
  const restockAlerts = [
    ...skinProducts
      .filter((p) => p.days_left <= 30)
      .map((p) => ({
        id: p.id,
        item_type: 'skincare',
        name: p.name,
        subtitle: p.brand || p.category,
        price: Number(p.price) || 0,
        run_out_date: p.run_out_date,
        days_left: p.days_left,
        status: p.status,
        needs_prescription: false,
      })),
    ...meds
      .filter((m) => m.days_left <= 30)
      .map((m) => ({
        id: m.id,
        item_type: 'medication',
        name: m.name,
        subtitle: m.dosage || m.med_type,
        price: Number(m.price) || 0,
        run_out_date: m.run_out_date,
        days_left: m.days_left,
        status: m.status,
        needs_prescription: Boolean(m.needs_prescription),
      })),
  ].sort((a, b) => a.days_left - b.days_left);

  // Skincare expiry alerts (expired or expiring within 60 days)
  const expiringAlerts = skinProducts
    .filter((p) => p.days_until_expiry !== null && p.days_until_expiry <= 60)
    .map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand || p.category,
      expiration_date: p.expiration_date,
      days_until_expiry: p.days_until_expiry,
      expiry_status: p.expiry_status,
    }))
    .sort((a, b) => a.days_until_expiry - b.days_until_expiry);

  const totalRestockCost30d = Number(restockAlerts.reduce((s, i) => s + i.price, 0).toFixed(2));
  const skinRestockCost30d = Number(
    restockAlerts.filter((i) => i.item_type === 'skincare').reduce((s, i) => s + i.price, 0).toFixed(2)
  );
  const medRestockCost30d = Number(
    restockAlerts.filter((i) => i.item_type === 'medication').reduce((s, i) => s + i.price, 0).toFixed(2)
  );

  const hasAnyData =
    activePlans.length > 0 ||
    allLogs.length > 0 ||
    skinProducts.length > 0 ||
    meds.length > 0 ||
    todayMeals.length > 0 ||
    allTasks.length > 0 ||
    notesCount > 0;

  res.json({
    today,
    user_name: userName,
    has_api_key: Boolean(getGeminiApiKey()),
    gemini_model: getSetting('gemini_model', 'gemini-3.5-flash-lite'),
    calendar_default_view: getSetting('calendar_default_view', 'week'),
    has_any_data: hasAnyData,
    fitness: {
      workouts_this_week: workoutsThisWeek,
      target_per_week: Number(fitnessProfile.daysPerWeek) || 4,
      streak_days: streakDays,
      days_since_last: daysSinceLast,
      worked_out_today: workedOutToday,
      plans: activePlans,
      last_log: allLogs[0] || null,
    },
    nutrition: {
      water_ml: waterMl,
      water_target_ml: Number(nutritionProfile.waterTargetMl) || 2500,
      calories_today: caloriesToday,
      calories_target: Number(nutritionProfile.caloriesTarget) || 2000,
      protein_today: proteinToday,
      protein_target: Number(nutritionProfile.proteinTarget) || 120,
      meals_today_count: todayMeals.length,
    },
    skincare: {
      morning: skinProducts.filter((p) => p.routine_period === 'manha' || p.routine_period === 'ambos'),
      night: skinProducts.filter((p) => p.routine_period === 'noite' || p.routine_period === 'ambos'),
      checked_morning_ids: checkedMorningIds,
      checked_night_ids: checkedNightIds,
      restock_cost_30d: skinRestockCost30d,
    },
    medications: {
      today_doses: todayDoses,
      restock_cost_30d: medRestockCost30d,
    },
    tasks: {
      pending_count: pendingTasks.length,
      due_today_count: tasksDueToday,
      overdue_count: tasksOverdue,
      notes_count: notesCount,
      focus_list: focusTasks,
    },
    restock_alerts: restockAlerts,
    expiring_alerts: expiringAlerts,
    total_restock_cost_30d: totalRestockCost30d,
  });
});

// ==========================================
// FITNESS / TREINOS
// ==========================================

app.get('/api/fitness/overview', (_req, res) => {
  const today = todayISO();
  const plans = db
    .prepare('SELECT * FROM workout_plans WHERE active = 1 ORDER BY id DESC')
    .all()
    .map((p) => ({ ...p, exercises: JSON.parse(p.exercises_json || '[]') }));
  const logs = db.prepare('SELECT * FROM workout_logs ORDER BY date DESC, id DESC LIMIT 40').all();
  const metrics = db.prepare('SELECT * FROM fitness_metrics ORDER BY date DESC, id DESC LIMIT 30').all();
  const profile = JSON.parse(getSetting('fitness_profile', '{}') || '{}');

  const sevenDaysAgo = addDaysISO(today, -6);
  const workoutsThisWeek = logs.filter((l) => l.date >= sevenDaysAgo).length;
  const daysSinceLast = logs.length ? -daysUntil(logs[0].date) : null;
  const streakDays = computeStreak(logs.map((l) => l.date));

  res.json({
    profile,
    plans,
    logs,
    metrics,
    stats: {
      workouts_this_week: workoutsThisWeek,
      target_per_week: Number(profile.daysPerWeek) || 4,
      streak_days: streakDays,
      days_since_last: daysSinceLast,
      total_workouts: logs.length,
    },
  });
});

app.post('/api/fitness/plans', (req, res) => {
  const { title, sport, day_of_week, duration_min, intensity, exercises, ai_generated } = req.body || {};
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Título do treino é obrigatório.' });
  }
  const info = db
    .prepare(`
      INSERT INTO workout_plans (title, sport, day_of_week, duration_min, intensity, exercises_json, ai_generated)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      title.trim(),
      (sport || 'Musculação').trim(),
      (day_of_week || 'Flexível').trim(),
      Number(duration_min) || 45,
      (intensity || 'Moderada').trim(),
      JSON.stringify(Array.isArray(exercises) ? exercises : []),
      ai_generated ? 1 : 0
    );

  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/fitness/plans/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM workout_plans WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Treino não encontrado.' });

  const b = req.body || {};
  const nextExercises = Array.isArray(b.exercises)
    ? JSON.stringify(b.exercises)
    : existing.exercises_json;

  db.prepare(`
    UPDATE workout_plans SET
      title = ?, sport = ?, day_of_week = ?, duration_min = ?, intensity = ?, exercises_json = ?
    WHERE id = ?
  `).run(
    String(b.title ?? existing.title).trim(),
    String(b.sport ?? existing.sport).trim(),
    String(b.day_of_week ?? existing.day_of_week).trim() || 'Flexível',
    Number(b.duration_min ?? existing.duration_min) || 45,
    String(b.intensity ?? existing.intensity).trim(),
    nextExercises,
    id
  );

  res.json({ ok: true });
});

app.post('/api/fitness/plans/apply-week', (req, res) => {
  const { plans, replace } = req.body || {};
  if (!Array.isArray(plans) || !plans.length) {
    return res.status(400).json({ error: 'Lista semanal de treinos inválida.' });
  }

  if (replace) {
    db.prepare('DELETE FROM workout_plans').run();
  }

  const stmt = db.prepare(`
    INSERT INTO workout_plans (title, sport, day_of_week, duration_min, intensity, exercises_json, ai_generated)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);

  for (const p of plans) {
    stmt.run(
      String(p.title || 'Treino').trim(),
      String(p.sport || 'Musculação').trim(),
      String(p.day_of_week || 'Segunda').trim(),
      Number(p.duration_min) || 45,
      String(p.intensity || 'Moderada').trim(),
      JSON.stringify(Array.isArray(p.exercises) ? p.exercises : [])
    );
  }

  res.status(201).json({ ok: true, added: plans.length });
});

app.delete('/api/fitness/plans/:id', (req, res) => {
  db.prepare('DELETE FROM workout_plans WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/fitness/logs', (req, res) => {
  const { plan_id, title, sport, date, duration_min, feeling, notes } = req.body || {};
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Informe o nome do treino realizado.' });
  }
  const info = db
    .prepare(`
      INSERT INTO workout_logs (plan_id, title, sport, date, duration_min, feeling, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      plan_id ? Number(plan_id) : null,
      title.trim(),
      (sport || 'Musculação').trim(),
      date || todayISO(),
      Number(duration_min) || 45,
      Math.max(1, Math.min(5, Number(feeling) || 4)),
      (notes || '').trim()
    );
  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.delete('/api/fitness/logs/:id', (req, res) => {
  db.prepare('DELETE FROM workout_logs WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/fitness/metrics', (req, res) => {
  const { date, metric_type, label, value, unit, notes } = req.body || {};
  if (!label || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return res.status(400).json({ error: 'Informe a métrica e o valor numérico.' });
  }
  const info = db
    .prepare(`
      INSERT INTO fitness_metrics (date, metric_type, label, value, unit, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      date || todayISO(),
      (metric_type || 'custom').trim(),
      label.trim(),
      Number(value),
      (unit || 'kg').trim(),
      (notes || '').trim()
    );
  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.delete('/api/fitness/metrics/:id', (req, res) => {
  db.prepare('DELETE FROM fitness_metrics WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Trainer AI endpoints
app.get('/api/ai/trainer/messages', (_req, res) => {
  const rows = db
    .prepare('SELECT id, role, content, metadata_json, created_at FROM ai_messages WHERE assistant = ? ORDER BY id ASC LIMIT 60')
    .all('trainer')
    .map((r) => ({
      ...r,
      metadata: r.metadata_json ? JSON.parse(r.metadata_json) : null,
    }));
  res.json({ messages: rows });
});

app.delete('/api/ai/trainer/messages', (_req, res) => {
  db.prepare('DELETE FROM ai_messages WHERE assistant = ?').run('trainer');
  res.json({ ok: true });
});

app.post('/api/ai/trainer/chat', async (req, res) => {
  const { message } = req.body || {};
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Escreva uma mensagem.' });
  }
  try {
    const ctx = buildTrainerContext();
    const history = db
      .prepare('SELECT role, content FROM ai_messages WHERE assistant = ? ORDER BY id DESC LIMIT 12')
      .all('trainer')
      .reverse();

    const messages = [...history, { role: 'user', content: message.trim() }];
    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages,
    });

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run('trainer', 'user', message.trim());
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)')
      .run('trainer', 'model', text);

    res.json({ id: Number(info.lastInsertRowid), reply: text });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

app.post('/api/ai/trainer/checkin', async (_req, res) => {
  try {
    const ctx = buildTrainerContext();
    const prompt = `Faça um check-in ativo comigo agora como meu personal trainer!
Analise quantos dias faz desde meu último treino, quantos treinos fiz nos últimos 7 dias comparado à minha meta semanal, me cobre de forma motivadora e faça 2 perguntas diretas sobre minha evolução física, energia e foco de hoje.`;

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [{ role: 'user', content: prompt }],
    });

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run(
      'trainer',
      'user',
      'Fazer check-in de cobrança e evolução'
    );
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)')
      .run('trainer', 'model', text);

    res.json({ id: Number(info.lastInsertRowid), reply: text });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

app.post('/api/ai/trainer/generate-workout', async (req, res) => {
  const focus = (req.body?.focus || '').trim();
  try {
    const ctx = buildTrainerContext();
    const prompt = `Sugira um treino completo e personalizado para mim${focus ? ` com foco em: "${focus}"` : ' considerando meu perfil e histórico recente'}.
Retorne APENAS um JSON válido no formato exato abaixo (sem texto fora do JSON):
{
  "summary": "Explicação curta e motivadora em português do porquê esse treino faz sentido hoje e uma pergunta sobre evolução.",
  "plan": {
    "title": "Nome claro do treino",
    "sport": "Musculação ou Corrida ou Funcional etc",
    "day_of_week": "Ex: Terça / Sexta ou Hoje",
    "duration_min": 45,
    "intensity": "Moderada",
    "exercises": [
      { "name": "Nome do exercício", "sets": "3", "reps": "12", "rest": "60s", "notes": "Dica técnica curta" }
    ]
  }
}`;

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [{ role: 'user', content: prompt }],
      responseMimeType: 'application/json',
    });

    const parsed = parseJsonBlock(text);
    const summaryText = parsed.summary || 'Preparei este treino personalizado para você!';
    const plan = parsed.plan || null;

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run(
      'trainer',
      'user',
      focus ? `Gerar treino focado em: ${focus}` : 'Sugerir um treino personalizado para hoje'
    );
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content, metadata_json) VALUES (?, ?, ?, ?)')
      .run('trainer', 'model', summaryText, plan ? JSON.stringify({ workout_plan: plan }) : null);

    res.json({ id: Number(info.lastInsertRowid), reply: summaryText, plan });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

app.post('/api/ai/trainer/generate-week', async (req, res) => {
  const focus = (req.body?.focus || '').trim();
  try {
    const ctx = buildTrainerContext();
    const targetDays = Number(ctx.profile.daysPerWeek) || 4;
    const prompt = `Monte uma programação COMPLETA DE TREINOS PARA A SEMANA TODA (exatamente ${targetDays} dias de treino bem distribuídos na semana com descanso adequado entre grupos musculares)${focus ? `, com foco especial em: "${focus}"` : ''}.
IMPORTANTE: No campo "day_of_week" de cada treino, use EXATAMENTE o nome do dia em português ("Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado" ou "Domingo") para que ele entre automaticamente no calendário da Agenda!
Retorne APENAS um JSON válido no formato exato abaixo (sem texto fora do JSON):
{
  "summary": "Explicação motivadora em português sobre como a semana foi dividida, por que faz sentido para sua evolução e dicas de recuperação.",
  "week_plans": [
    {
      "title": "Treino A — Inferiores & Glúteos",
      "sport": "Musculação",
      "day_of_week": "Segunda",
      "duration_min": 50,
      "intensity": "Moderada-Alta",
      "exercises": [
        { "name": "Agachamento Livre", "sets": "4", "reps": "10", "rest": "90s", "notes": "Dica técnica curta" }
      ]
    }
  ]
}`;

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [{ role: 'user', content: prompt }],
      responseMimeType: 'application/json',
    });

    const parsed = parseJsonBlock(text);
    const summaryText = parsed.summary || 'Montei sua semana completa de treinos pronta para entrar na Agenda!';
    const weekPlans = Array.isArray(parsed.week_plans) ? parsed.week_plans : null;

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run(
      'trainer',
      'user',
      focus ? `Gerar semana completa de treinos: ${focus}` : 'Gerar programação completa de treinos para a semana toda'
    );
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content, metadata_json) VALUES (?, ?, ?, ?)')
      .run('trainer', 'model', summaryText, weekPlans ? JSON.stringify({ weekly_workout_plan: weekPlans }) : null);

    res.json({ id: Number(info.lastInsertRowid), reply: summaryText, week_plans: weekPlans });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

// ==========================================
// NUTRITION / NUTRICIONISTA
// ==========================================

app.get('/api/nutrition/summary', (req, res) => {
  const date = req.query.date || todayISO();
  const profile = JSON.parse(getSetting('nutrition_profile', '{}') || '{}');
  const meals = db.prepare('SELECT * FROM meal_logs WHERE date = ? ORDER BY id ASC').all(date);
  const mealPlan = db.prepare('SELECT * FROM meal_plan ORDER BY id ASC').all();
  const waterRow = db.prepare('SELECT ml FROM water_logs WHERE date = ?').get(date);
  const waterMl = waterRow ? waterRow.ml : 0;

  res.json({
    date,
    profile,
    meals,
    meal_plan: mealPlan,
    water_ml: waterMl,
    totals: {
      calories: meals.reduce((s, m) => s + (Number(m.calories) || 0), 0),
      protein_g: meals.reduce((s, m) => s + (Number(m.protein_g) || 0), 0),
    },
  });
});

app.post('/api/nutrition/meals', (req, res) => {
  const { date, meal_type, description, calories, protein_g, adherence } = req.body || {};
  if (!description || !description.trim()) {
    return res.status(400).json({ error: 'Descreva a refeição.' });
  }
  const info = db
    .prepare(`
      INSERT INTO meal_logs (date, meal_type, description, calories, protein_g, adherence)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      date || todayISO(),
      meal_type || 'almoco',
      description.trim(),
      Number(calories) || 0,
      Number(protein_g) || 0,
      adherence || 'ok'
    );
  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.delete('/api/nutrition/meals/:id', (req, res) => {
  db.prepare('DELETE FROM meal_logs WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/nutrition/water', (req, res) => {
  const date = req.body?.date || todayISO();
  const row = db.prepare('SELECT ml FROM water_logs WHERE date = ?').get(date);
  let nextMl = row ? row.ml : 0;
  if (typeof req.body?.ml === 'number') {
    nextMl = Math.max(0, req.body.ml);
  } else if (typeof req.body?.delta_ml === 'number') {
    nextMl = Math.max(0, nextMl + req.body.delta_ml);
  }
  db.prepare('INSERT INTO water_logs (date, ml) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET ml = excluded.ml').run(
    date,
    nextMl
  );
  res.json({ ok: true, date, ml: nextMl });
});

app.post('/api/nutrition/plan', (req, res) => {
  const { meal_type, title, items, calories, protein_g, notes } = req.body || {};
  if (!title || !items) {
    return res.status(400).json({ error: 'Título e alimentos são obrigatórios.' });
  }
  const info = db
    .prepare('INSERT INTO meal_plan (meal_type, title, items, calories, protein_g, notes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(meal_type || 'almoco', title.trim(), items.trim(), Number(calories) || 0, Number(protein_g) || 0, (notes || '').trim());
  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.post('/api/nutrition/plan/replace', (req, res) => {
  const { meals } = req.body || {};
  if (!Array.isArray(meals) || !meals.length) {
    return res.status(400).json({ error: 'Lista de refeições inválida.' });
  }
  db.prepare('DELETE FROM meal_plan').run();
  const stmt = db.prepare('INSERT INTO meal_plan (meal_type, title, items, calories, protein_g, notes) VALUES (?, ?, ?, ?, ?, ?)');
  for (const m of meals) {
    stmt.run(
      m.meal_type || 'almoco',
      (m.title || 'Refeição').trim(),
      (m.items || '').trim(),
      Number(m.calories) || 0,
      Number(m.protein_g) || 0,
      (m.notes || '').trim()
    );
  }
  res.json({ ok: true });
});

app.delete('/api/nutrition/plan/:id', (req, res) => {
  db.prepare('DELETE FROM meal_plan WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Nutritionist AI endpoints
app.get('/api/ai/nutritionist/messages', (_req, res) => {
  const rows = db
    .prepare('SELECT id, role, content, metadata_json, created_at FROM ai_messages WHERE assistant = ? ORDER BY id ASC LIMIT 60')
    .all('nutritionist')
    .map((r) => ({
      ...r,
      metadata: r.metadata_json ? JSON.parse(r.metadata_json) : null,
    }));
  res.json({ messages: rows });
});

app.delete('/api/ai/nutritionist/messages', (_req, res) => {
  db.prepare('DELETE FROM ai_messages WHERE assistant = ?').run('nutritionist');
  res.json({ ok: true });
});

app.post('/api/ai/nutritionist/chat', async (req, res) => {
  const { message } = req.body || {};
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Escreva uma mensagem.' });
  }
  try {
    const ctx = buildNutritionContext();
    const history = db
      .prepare('SELECT role, content FROM ai_messages WHERE assistant = ? ORDER BY id DESC LIMIT 12')
      .all('nutritionist')
      .reverse();

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [...history, { role: 'user', content: message.trim() }],
    });

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run('nutritionist', 'user', message.trim());
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)')
      .run('nutritionist', 'model', text);

    res.json({ id: Number(info.lastInsertRowid), reply: text });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

app.post('/api/ai/nutritionist/review-day', async (_req, res) => {
  try {
    const ctx = buildNutritionContext();
    const prompt = `Analise minha alimentação e hidratação registradas hoje. Me diga o que está ótimo, o que está faltando (proteína, fibras, água, energia) e sugira ajustes práticos para as próximas refeições.`;

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [{ role: 'user', content: prompt }],
    });

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run(
      'nutritionist',
      'user',
      'Avaliar minha alimentação de hoje'
    );
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)')
      .run('nutritionist', 'model', text);

    res.json({ id: Number(info.lastInsertRowid), reply: text });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

app.post('/api/ai/nutritionist/generate-plan', async (req, res) => {
  const preference = (req.body?.preference || '').trim();
  try {
    const ctx = buildNutritionContext();
    const prompt = `Monte um cardápio diário completo e prático (Café da Manhã, Almoço, Lanche da Tarde e Jantar) alinhado ao meu perfil nutricional${preference ? ` e pedido específico: "${preference}"` : ''}.
Retorne APENAS um JSON válido no formato exato abaixo:
{
  "summary": "Explicação acolhedora e prática em português sobre esse cardápio e dicas de preparo.",
  "meals": [
    { "meal_type": "cafe", "title": "Café da Manhã", "items": "Alimentos e porções práticas", "calories": 420, "protein_g": 24, "notes": "Dica rápida" },
    { "meal_type": "almoco", "title": "Almoço", "items": "...", "calories": 600, "protein_g": 42, "notes": "..." },
    { "meal_type": "lanche", "title": "Lanche da Tarde", "items": "...", "calories": 280, "protein_g": 18, "notes": "..." },
    { "meal_type": "jantar", "title": "Jantar", "items": "...", "calories": 480, "protein_g": 34, "notes": "..." }
  ]
}`;

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [{ role: 'user', content: prompt }],
      responseMimeType: 'application/json',
    });

    const parsed = parseJsonBlock(text);
    const summaryText = parsed.summary || 'Montei um cardápio diário personalizado para você!';
    const meals = Array.isArray(parsed.meals) ? parsed.meals : null;

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run(
      'nutritionist',
      'user',
      preference ? `Montar cardápio: ${preference}` : 'Montar meu cardápio diário personalizado'
    );
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content, metadata_json) VALUES (?, ?, ?, ?)')
      .run('nutritionist', 'model', summaryText, meals ? JSON.stringify({ meal_plan: meals }) : null);

    res.json({ id: Number(info.lastInsertRowid), reply: summaryText, meals });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

// ==========================================
// SKINCARE
// ==========================================

app.get('/api/skincare', (_req, res) => {
  const today = todayISO();
  const rows = db
    .prepare('SELECT * FROM skincare_products WHERE active = 1 ORDER BY run_out_date ASC, step_order ASC')
    .all();
  const products = rows.map(enrichSkincareItem);
  const checkins = db.prepare('SELECT product_id, period FROM skincare_checkins WHERE date = ?').all(today);
  const history = db
    .prepare('SELECT * FROM restock_history WHERE item_type = ? ORDER BY purchased_at DESC, id DESC LIMIT 12')
    .all('skincare');

  const restock30d = products.filter((p) => p.days_left <= 30);
  const restockCost30d = Number(restock30d.reduce((s, p) => s + (Number(p.price) || 0), 0).toFixed(2));
  const totalCatalogValue = Number(products.reduce((s, p) => s + (Number(p.price) || 0), 0).toFixed(2));
  const estimatedMonthlyCost = Number(products.reduce((s, p) => s + (Number(p.monthly_cost) || 0), 0).toFixed(2));
  const expiringSoonCount = products.filter((p) => p.days_until_expiry !== null && p.days_until_expiry <= 45).length;

  res.json({
    today,
    profile: JSON.parse(getSetting('skincare_profile', '{}') || '{}'),
    products,
    checked_morning_ids: checkins.filter((c) => c.period === 'manha').map((c) => c.product_id),
    checked_night_ids: checkins.filter((c) => c.period === 'noite').map((c) => c.product_id),
    summary: {
      total_products: products.length,
      ending_soon_count: products.filter((p) => p.days_left <= 21).length,
      expiring_soon_count: expiringSoonCount,
      restock_cost_30d: restockCost30d,
      total_catalog_value: totalCatalogValue,
      estimated_monthly_cost: estimatedMonthlyCost,
    },
    actives_catalog: ACTIVES_CATALOG,
    actives_analysis: analyzeSkincareActives(products),
    history,
  });
});

app.post('/api/skincare/apply-routine', (req, res) => {
  const { products, replace } = req.body || {};
  if (!Array.isArray(products) || !products.length) {
    return res.status(400).json({ error: 'Lista de produtos inválida.' });
  }

  const today = todayISO();
  if (replace) {
    db.prepare('DELETE FROM skincare_checkins').run();
    db.prepare('DELETE FROM skincare_products').run();
  }

  const stmt = db.prepare(`
    INSERT INTO skincare_products
    (name, brand, category, routine_period, step_order, price, start_date, run_out_date, expiration_date, estimated_duration_days, store_url, notes, actives_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of products) {
    const duration = Math.max(7, Number(item.estimated_duration_days) || 60);
    const period = ['manha', 'noite', 'ambos'].includes(item.routine_period) ? item.routine_period : 'ambos';
    const actives = normalizeActivesList(item.actives);
    stmt.run(
      String(item.name || 'Produto Skincare').trim(),
      String(item.brand || '').trim(),
      String(item.category || 'Sérum').trim(),
      period,
      Number(item.step_order) || 1,
      Number(item.price) || 0,
      today,
      addDaysISO(today, duration),
      String(item.expiration_date || '').trim(),
      duration,
      '',
      String(item.notes || '').trim(),
      JSON.stringify(actives)
    );
  }

  res.status(201).json({ ok: true, added: products.length });
});

app.post('/api/skincare', (req, res) => {
  const {
    name,
    brand,
    category,
    routine_period,
    step_order,
    price,
    start_date,
    run_out_date,
    expiration_date,
    estimated_duration_days,
    store_url,
    notes,
    actives,
  } = req.body || {};

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Nome do produto é obrigatório.' });
  }

  const startDate = start_date || todayISO();
  const durationDays = Number(estimated_duration_days) || 60;
  const runOutDate = run_out_date || addDaysISO(startDate, durationDays);
  const computedDuration = Math.max(
    1,
    Math.round((new Date(`${runOutDate}T12:00:00Z`) - new Date(`${startDate}T12:00:00Z`)) / 86400000) || durationDays
  );

  const info = db
    .prepare(`
      INSERT INTO skincare_products
      (name, brand, category, routine_period, step_order, price, start_date, run_out_date, expiration_date, estimated_duration_days, store_url, notes, actives_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      name.trim(),
      (brand || '').trim(),
      (category || 'Sérum').trim(),
      routine_period || 'ambos',
      Number(step_order) || 1,
      Number(price) || 0,
      startDate,
      runOutDate,
      String(expiration_date || '').trim(),
      computedDuration,
      (store_url || '').trim(),
      (notes || '').trim(),
      JSON.stringify(normalizeActivesList(actives))
    );

  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/skincare/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM skincare_products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Produto não encontrado.' });

  const b = req.body || {};
  const startDate = b.start_date || existing.start_date;
  const runOutDate = b.run_out_date || existing.run_out_date;
  const computedDuration =
    Number(b.estimated_duration_days) ||
    Math.max(1, Math.round((new Date(`${runOutDate}T12:00:00Z`) - new Date(`${startDate}T12:00:00Z`)) / 86400000)) ||
    existing.estimated_duration_days;
  const nextActivesJson =
    b.actives !== undefined ? JSON.stringify(normalizeActivesList(b.actives)) : existing.actives_json || '[]';

  db.prepare(`
    UPDATE skincare_products SET
      name = ?, brand = ?, category = ?, routine_period = ?, step_order = ?,
      price = ?, start_date = ?, run_out_date = ?, expiration_date = ?, estimated_duration_days = ?, store_url = ?, notes = ?, actives_json = ?
    WHERE id = ?
  `).run(
    (b.name ?? existing.name).trim(),
    (b.brand ?? existing.brand).trim(),
    (b.category ?? existing.category).trim(),
    b.routine_period ?? existing.routine_period,
    Number(b.step_order ?? existing.step_order) || 1,
    Number(b.price ?? existing.price) || 0,
    startDate,
    runOutDate,
    b.expiration_date !== undefined ? String(b.expiration_date || '').trim() : existing.expiration_date || '',
    computedDuration,
    (b.store_url ?? existing.store_url).trim(),
    (b.notes ?? existing.notes).trim(),
    nextActivesJson,
    id
  );

  res.json({ ok: true });
});

app.put('/api/skincare/:id/actives', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM skincare_products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Produto não encontrado.' });
  const actives = normalizeActivesList(req.body?.actives);
  db.prepare('UPDATE skincare_products SET actives_json = ? WHERE id = ?').run(JSON.stringify(actives), id);
  res.json({ ok: true, actives });
});

app.post('/api/skincare/:id/restock', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM skincare_products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Produto não encontrado.' });

  const today = todayISO();
  const nextPrice = req.body?.price !== undefined ? Number(req.body.price) : Number(existing.price);
  const duration = Number(req.body?.estimated_duration_days) || Number(existing.estimated_duration_days) || 60;
  const nextRunOut = req.body?.run_out_date || addDaysISO(today, duration);
  const nextExpiry =
    req.body?.expiration_date !== undefined ? String(req.body.expiration_date || '').trim() : existing.expiration_date || '';

  db.prepare(`
    UPDATE skincare_products
    SET price = ?, start_date = ?, run_out_date = ?, expiration_date = ?, estimated_duration_days = ?
    WHERE id = ?
  `).run(nextPrice, today, nextRunOut, nextExpiry, duration, id);

  db.prepare(`
    INSERT INTO restock_history (item_type, item_id, item_name, price, purchased_at)
    VALUES (?, ?, ?, ?, ?)
  `).run('skincare', id, existing.name, nextPrice, today);

  res.json({ ok: true, run_out_date: nextRunOut });
});

app.delete('/api/skincare/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM skincare_checkins WHERE product_id = ?').run(id);
  db.prepare('DELETE FROM skincare_products WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/skincare/checkin', (req, res) => {
  const { date, product_id, period } = req.body || {};
  const d = date || todayISO();
  const pid = Number(product_id);
  const p = period === 'noite' ? 'noite' : 'manha';

  const existing = db
    .prepare('SELECT id FROM skincare_checkins WHERE date = ? AND product_id = ? AND period = ?')
    .get(d, pid, p);

  if (existing) {
    db.prepare('DELETE FROM skincare_checkins WHERE id = ?').run(existing.id);
    res.json({ checked: false });
  } else {
    db.prepare('INSERT INTO skincare_checkins (date, product_id, period) VALUES (?, ?, ?)').run(d, pid, p);
    res.json({ checked: true });
  }
});

// Skincare AI endpoints
app.get('/api/ai/skincare/messages', (_req, res) => {
  const rows = db
    .prepare('SELECT id, role, content, metadata_json, created_at FROM ai_messages WHERE assistant = ? ORDER BY id ASC LIMIT 60')
    .all('skincare')
    .map((r) => ({
      ...r,
      metadata: r.metadata_json ? JSON.parse(r.metadata_json) : null,
    }));
  res.json({ messages: rows });
});

app.delete('/api/ai/skincare/messages', (_req, res) => {
  db.prepare('DELETE FROM ai_messages WHERE assistant = ?').run('skincare');
  res.json({ ok: true });
});

app.post('/api/ai/skincare/chat', async (req, res) => {
  const { message } = req.body || {};
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Escreva uma mensagem.' });
  }
  try {
    const ctx = buildSkincareContext();
    const history = db
      .prepare('SELECT role, content FROM ai_messages WHERE assistant = ? ORDER BY id DESC LIMIT 12')
      .all('skincare')
      .reverse();

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [...history, { role: 'user', content: message.trim() }],
    });

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run('skincare', 'user', message.trim());
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)')
      .run('skincare', 'model', text);

    res.json({ id: Number(info.lastInsertRowid), reply: text });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

app.post('/api/ai/skincare/review-products', async (_req, res) => {
  try {
    const ctx = buildSkincareContext();
    const prompt = `Analise os produtos de skincare que eu já tenho cadastrados (incluindo os ácidos/substâncias e validades).
Verifique:
1. Se a ordem de aplicação de manhã e à noite está ideal.
2. Se existe algum conflito de ativos ou risco de irritação.
3. Se há produtos muito parecidos que posso pausar ou descartar.
4. O que está faltando de essencial para o meu tipo de pele e orçamento.`;

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [{ role: 'user', content: prompt }],
    });

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run(
      'skincare',
      'user',
      'Avaliar meus produtos atuais de skincare'
    );
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)')
      .run('skincare', 'model', text);

    res.json({ id: Number(info.lastInsertRowid), reply: text });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

app.post('/api/ai/skincare/analyze-actives', async (_req, res) => {
  try {
    const ctx = buildSkincareContext();
    const prompt = `Faça uma análise detalhada de QUÍMICA E MISTURA DE ATIVOS dos meus produtos de skincare cadastrados:
1. **O que posso misturar no mesmo horário** (Manhã e Noite) com segurança e boa sinergia.
2. **O que NÃO devo misturar** e um cronograma semanal prático (ex: Noite A / Noite B / Noite de descanso) para alternar os ácidos sem irritar a pele.
3. **Produtos muito parecidos / redundantes:** aponte claramente se tenho produtos com a mesma substância ou mesma função e me ajude a decidir qual manter e qual descartar ou deixar para comprar depois (levando em conta preço e validade!).`;

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [{ role: 'user', content: prompt }],
    });

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run(
      'skincare',
      'user',
      'Analisar ácidos, misturas e produtos parecidos para descartar'
    );
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)')
      .run('skincare', 'model', text);

    res.json({ id: Number(info.lastInsertRowid), reply: text });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

app.post('/api/ai/skincare/generate-routine', async (req, res) => {
  const focus = (req.body?.focus || '').trim();
  try {
    const ctx = buildSkincareContext();
    const prompt = `Crie uma rotina completa, segura e personalizada de skincare (Manhã e Noite) para o meu perfil de pele${focus ? ` com foco em: "${focus}"` : ''}.
Use produtos reais fáceis de achar no Brasil, com estimativa realista de preço em reais (R$), duração em dias e os principais ácidos/ativos de cada produto.
Retorne APENAS um JSON válido no formato exato abaixo (sem texto fora do JSON):
{
  "summary": "Explicação acolhedora e prática em português sobre como usar essa rotina de manhã e à noite, e cuidados importantes.",
  "products": [
    {
      "name": "Nome do produto",
      "brand": "Marca conhecida no Brasil",
      "category": "Limpeza ou Sérum ou Hidratante ou Protetor Solar ou Ácido / Tratamento ou Área dos Olhos",
      "routine_period": "manha ou noite ou ambos",
      "step_order": 1,
      "price": 79.9,
      "estimated_duration_days": 60,
      "notes": "Como e quando aplicar",
      "actives": [
        { "name": "Niacinamida", "concentration": "5%", "group": "Niacinamida" }
      ]
    }
  ]
}`;

    const { text } = await callGemini({
      systemInstruction: ctx.systemInstruction,
      messages: [{ role: 'user', content: prompt }],
      responseMimeType: 'application/json',
    });

    const parsed = parseJsonBlock(text);
    const summaryText = parsed.summary || 'Criei sua rotina personalizada de skincare!';
    const products = Array.isArray(parsed.products) ? parsed.products : null;

    db.prepare('INSERT INTO ai_messages (assistant, role, content) VALUES (?, ?, ?)').run(
      'skincare',
      'user',
      focus ? `Criar rotina de skincare focada em: ${focus}` : 'Criar minha rotina completa de skincare'
    );
    const info = db
      .prepare('INSERT INTO ai_messages (assistant, role, content, metadata_json) VALUES (?, ?, ?, ?)')
      .run('skincare', 'model', summaryText, products ? JSON.stringify({ skincare_routine: products }) : null);

    res.json({ id: Number(info.lastInsertRowid), reply: summaryText, products });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 502).json({ error: err.message });
  }
});

// ==========================================
// MEDICATIONS / REMÉDIOS
// ==========================================

app.get('/api/medications', (_req, res) => {
  const today = todayISO();
  const rows = db.prepare('SELECT * FROM medications WHERE active = 1 ORDER BY run_out_date ASC, name ASC').all();
  const medications = rows.map((m) => ({
    ...enrichInventoryItem(m),
    schedules: JSON.parse(m.schedules_json || '["08:00"]'),
  }));
  const checkins = db.prepare('SELECT medication_id, schedule_time FROM medication_checkins WHERE date = ?').all(today);
  const history = db
    .prepare('SELECT * FROM restock_history WHERE item_type = ? ORDER BY purchased_at DESC, id DESC LIMIT 12')
    .all('medication');

  const restock30d = medications.filter((m) => m.days_left <= 30);
  const restockCost30d = Number(restock30d.reduce((s, m) => s + (Number(m.price) || 0), 0).toFixed(2));
  const totalCatalogValue = Number(medications.reduce((s, m) => s + (Number(m.price) || 0), 0).toFixed(2));
  const estimatedMonthlyCost = Number(medications.reduce((s, m) => s + (Number(m.monthly_cost) || 0), 0).toFixed(2));

  res.json({
    today,
    medications,
    checkins,
    summary: {
      total_medications: medications.length,
      ending_soon_count: medications.filter((m) => m.days_left <= 21).length,
      restock_cost_30d: restockCost30d,
      total_catalog_value: totalCatalogValue,
      estimated_monthly_cost: estimatedMonthlyCost,
    },
    history,
  });
});

app.post('/api/medications', (req, res) => {
  const {
    name,
    dosage,
    med_type,
    schedules,
    price,
    units_per_box,
    units_remaining,
    doses_per_day,
    start_date,
    run_out_date,
    estimated_duration_days,
    needs_prescription,
    pharmacy_notes,
  } = req.body || {};

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Nome do remédio é obrigatório.' });
  }

  const startDate = start_date || todayISO();
  const scheduleList = Array.isArray(schedules) && schedules.length
    ? schedules.filter(Boolean)
    : typeof schedules === 'string' && schedules.trim()
      ? schedules.split(',').map((s) => s.trim()).filter(Boolean)
      : ['08:00'];

  const perBox = Number(units_per_box) || 30;
  const remaining = units_remaining !== undefined && units_remaining !== '' ? Number(units_remaining) : perBox;
  const perDay = Number(doses_per_day) || Math.max(1, scheduleList.length);
  const autoDuration = Math.max(1, Math.round(perBox / Math.max(0.25, perDay)));
  const durationDays = Number(estimated_duration_days) || autoDuration;

  const computedRunOut =
    run_out_date || addDaysISO(todayISO(), Math.max(0, Math.floor(remaining / Math.max(0.25, perDay))));

  const info = db
    .prepare(`
      INSERT INTO medications
      (name, dosage, med_type, schedules_json, price, units_per_box, units_remaining, doses_per_day, start_date, run_out_date, estimated_duration_days, needs_prescription, pharmacy_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      name.trim(),
      (dosage || '').trim(),
      med_type || 'continuo',
      JSON.stringify(scheduleList),
      Number(price) || 0,
      perBox,
      remaining,
      perDay,
      startDate,
      computedRunOut,
      durationDays,
      needs_prescription ? 1 : 0,
      (pharmacy_notes || '').trim()
    );

  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/medications/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM medications WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Medicamento não encontrado.' });

  const b = req.body || {};
  const scheduleList = Array.isArray(b.schedules)
    ? b.schedules.filter(Boolean)
    : typeof b.schedules === 'string'
      ? b.schedules.split(',').map((s) => s.trim()).filter(Boolean)
      : JSON.parse(existing.schedules_json || '["08:00"]');

  const perBox = Number(b.units_per_box ?? existing.units_per_box) || 30;
  const remaining = b.units_remaining !== undefined ? Number(b.units_remaining) : existing.units_remaining;
  const perDay = Number(b.doses_per_day ?? existing.doses_per_day) || 1;
  const runOutDate = b.run_out_date || existing.run_out_date;
  const durationDays = Number(b.estimated_duration_days ?? existing.estimated_duration_days) || Math.max(1, Math.round(perBox / Math.max(0.25, perDay)));

  db.prepare(`
    UPDATE medications SET
      name = ?, dosage = ?, med_type = ?, schedules_json = ?, price = ?,
      units_per_box = ?, units_remaining = ?, doses_per_day = ?,
      start_date = ?, run_out_date = ?, estimated_duration_days = ?,
      needs_prescription = ?, pharmacy_notes = ?
    WHERE id = ?
  `).run(
    (b.name ?? existing.name).trim(),
    (b.dosage ?? existing.dosage).trim(),
    b.med_type ?? existing.med_type,
    JSON.stringify(scheduleList.length ? scheduleList : ['08:00']),
    Number(b.price ?? existing.price) || 0,
    perBox,
    remaining,
    perDay,
    b.start_date || existing.start_date,
    runOutDate,
    durationDays,
    b.needs_prescription !== undefined ? (b.needs_prescription ? 1 : 0) : existing.needs_prescription,
    (b.pharmacy_notes ?? existing.pharmacy_notes).trim(),
    id
  );

  res.json({ ok: true });
});

app.post('/api/medications/:id/restock', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM medications WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Medicamento não encontrado.' });

  const today = todayISO();
  const nextPrice = req.body?.price !== undefined ? Number(req.body.price) : Number(existing.price);
  const perBox = Number(req.body?.units_per_box) || Number(existing.units_per_box) || 30;
  const perDay = Number(existing.doses_per_day) || 1;
  const duration = Number(req.body?.estimated_duration_days) || Math.max(1, Math.round(perBox / Math.max(0.25, perDay)));
  const nextRunOut = req.body?.run_out_date || addDaysISO(today, duration);

  db.prepare(`
    UPDATE medications
    SET price = ?, units_per_box = ?, units_remaining = ?, start_date = ?, run_out_date = ?, estimated_duration_days = ?
    WHERE id = ?
  `).run(nextPrice, perBox, perBox, today, nextRunOut, duration, id);

  db.prepare(`
    INSERT INTO restock_history (item_type, item_id, item_name, price, purchased_at)
    VALUES (?, ?, ?, ?, ?)
  `).run('medication', id, existing.name, nextPrice, today);

  res.json({ ok: true, run_out_date: nextRunOut });
});

app.delete('/api/medications/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM medication_checkins WHERE medication_id = ?').run(id);
  db.prepare('DELETE FROM medications WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/medications/checkin', (req, res) => {
  const { date, medication_id, schedule_time } = req.body || {};
  const d = date || todayISO();
  const mid = Number(medication_id);
  const time = String(schedule_time || '08:00');

  const med = db.prepare('SELECT * FROM medications WHERE id = ?').get(mid);
  if (!med) return res.status(404).json({ error: 'Medicamento não encontrado.' });

  const existing = db
    .prepare('SELECT id FROM medication_checkins WHERE date = ? AND medication_id = ? AND schedule_time = ?')
    .get(d, mid, time);

  if (existing) {
    db.prepare('DELETE FROM medication_checkins WHERE id = ?').run(existing.id);
    const nextUnits = Math.min(med.units_per_box || 999, (Number(med.units_remaining) || 0) + 1);
    db.prepare('UPDATE medications SET units_remaining = ? WHERE id = ?').run(nextUnits, mid);
    res.json({ taken: false, units_remaining: nextUnits });
  } else {
    db.prepare('INSERT INTO medication_checkins (date, medication_id, schedule_time) VALUES (?, ?, ?)').run(d, mid, time);
    const nextUnits = Math.max(0, (Number(med.units_remaining) || 0) - 1);
    db.prepare('UPDATE medications SET units_remaining = ? WHERE id = ?').run(nextUnits, mid);
    res.json({ taken: true, units_remaining: nextUnits });
  }
});

// ==========================================
// TASKS & NOTES / TAREFAS E ANOTAÇÕES
// ==========================================

app.get('/api/tasks-notes', (_req, res) => {
  const today = todayISO();
  const tasks = db
    .prepare(`
      SELECT * FROM tasks
      ORDER BY
        completed ASC,
        CASE WHEN due_date = '' THEN 1 ELSE 0 END ASC,
        due_date ASC,
        CASE priority WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END ASC,
        id DESC
    `)
    .all();

  const notes = db
    .prepare('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC, id DESC')
    .all();

  const pending = tasks.filter((t) => !t.completed);
  const completed = tasks.filter((t) => Boolean(t.completed));
  const dueToday = pending.filter((t) => t.due_date === today).length;
  const overdue = pending.filter((t) => t.due_date && t.due_date < today).length;

  res.json({
    today,
    tasks,
    notes,
    summary: {
      total_tasks: tasks.length,
      pending_tasks: pending.length,
      completed_tasks: completed.length,
      due_today_count: dueToday,
      overdue_count: overdue,
      total_notes: notes.length,
    },
  });
});

app.post('/api/tasks', (req, res) => {
  const { title, notes, due_date, due_time, category, priority } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Título da tarefa é obrigatório.' });
  }
  const prio = ['alta', 'media', 'baixa'].includes(priority) ? priority : 'media';
  const info = db
    .prepare(`
      INSERT INTO tasks (title, notes, due_date, due_time, category, priority)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      String(title).trim(),
      String(notes || '').trim(),
      String(due_date || '').trim(),
      String(due_time || '').trim(),
      String(category || 'Pessoal').trim(),
      prio
    );

  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Tarefa não encontrada.' });

  const b = req.body || {};
  const prio = ['alta', 'media', 'baixa'].includes(b.priority) ? b.priority : existing.priority;
  const completed = b.completed !== undefined ? (b.completed ? 1 : 0) : existing.completed;
  const completedAt = completed ? existing.completed_at || new Date().toISOString() : '';

  db.prepare(`
    UPDATE tasks SET
      title = ?, notes = ?, due_date = ?, due_time = ?, category = ?, priority = ?, completed = ?, completed_at = ?
    WHERE id = ?
  `).run(
    String(b.title ?? existing.title).trim(),
    String(b.notes ?? existing.notes).trim(),
    b.due_date !== undefined ? String(b.due_date || '').trim() : existing.due_date,
    b.due_time !== undefined ? String(b.due_time || '').trim() : existing.due_time,
    String(b.category ?? existing.category).trim(),
    prio,
    completed,
    completedAt,
    id
  );

  res.json({ ok: true });
});

app.post('/api/tasks/:id/toggle', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Tarefa não encontrada.' });

  const nextCompleted = existing.completed ? 0 : 1;
  const completedAt = nextCompleted ? new Date().toISOString() : '';
  db.prepare('UPDATE tasks SET completed = ?, completed_at = ? WHERE id = ?').run(nextCompleted, completedAt, id);

  res.json({ ok: true, completed: Boolean(nextCompleted) });
});

app.delete('/api/tasks/:id', (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/notes', (req, res) => {
  const { title, content, color, pinned, note_date } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Título da anotação é obrigatório.' });
  }
  const validColor = ['amarelo', 'coral', 'menta', 'rosa', 'azul'].includes(color) ? color : 'amarelo';
  const info = db
    .prepare(`
      INSERT INTO notes (title, content, color, pinned, note_date, updated_at)
      VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `)
    .run(
      String(title).trim(),
      String(content || '').trim(),
      validColor,
      pinned ? 1 : 0,
      String(note_date || '').trim()
    );

  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/notes/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Anotação não encontrada.' });

  const b = req.body || {};
  const validColor = ['amarelo', 'coral', 'menta', 'rosa', 'azul'].includes(b.color) ? b.color : existing.color;
  db.prepare(`
    UPDATE notes SET
      title = ?, content = ?, color = ?, pinned = ?, note_date = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    String(b.title ?? existing.title).trim(),
    String(b.content ?? existing.content).trim(),
    validColor,
    b.pinned !== undefined ? (b.pinned ? 1 : 0) : existing.pinned,
    b.note_date !== undefined ? String(b.note_date || '').trim() : existing.note_date,
    id
  );

  res.json({ ok: true });
});

app.delete('/api/notes/:id', (req, res) => {
  db.prepare('DELETE FROM notes WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ==========================================
// STATIC FRONTEND (PRODUCTION / DOCKER)
// ==========================================

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Vita server running on http://0.0.0.0:${PORT}`);
});
