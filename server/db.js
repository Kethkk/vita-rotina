import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'vita.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workout_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    sport TEXT NOT NULL DEFAULT 'Musculação',
    day_of_week TEXT DEFAULT 'Flexível',
    duration_min INTEGER DEFAULT 45,
    intensity TEXT DEFAULT 'Moderada',
    exercises_json TEXT NOT NULL DEFAULT '[]',
    ai_generated INTEGER DEFAULT 0,
    active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS workout_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER,
    title TEXT NOT NULL,
    sport TEXT NOT NULL DEFAULT 'Musculação',
    date TEXT NOT NULL,
    duration_min INTEGER DEFAULT 45,
    feeling INTEGER DEFAULT 4,
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS fitness_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    metric_type TEXT NOT NULL DEFAULT 'weight',
    label TEXT NOT NULL,
    value REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'kg',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS meal_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    meal_type TEXT NOT NULL,
    description TEXT NOT NULL,
    calories INTEGER DEFAULT 0,
    protein_g INTEGER DEFAULT 0,
    adherence TEXT DEFAULT 'ok',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS meal_plan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    meal_type TEXT NOT NULL,
    title TEXT NOT NULL,
    items TEXT NOT NULL,
    calories INTEGER DEFAULT 0,
    protein_g INTEGER DEFAULT 0,
    notes TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS water_logs (
    date TEXT PRIMARY KEY,
    ml INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS skincare_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    brand TEXT DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Sérum',
    routine_period TEXT NOT NULL DEFAULT 'ambos',
    step_order INTEGER DEFAULT 1,
    price REAL NOT NULL DEFAULT 0,
    start_date TEXT NOT NULL,
    run_out_date TEXT NOT NULL,
    estimated_duration_days INTEGER DEFAULT 60,
    store_url TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS skincare_checkins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    product_id INTEGER NOT NULL,
    period TEXT NOT NULL,
    UNIQUE(date, product_id, period)
  );

  CREATE TABLE IF NOT EXISTS medications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    dosage TEXT DEFAULT '',
    med_type TEXT NOT NULL DEFAULT 'continuo',
    schedules_json TEXT NOT NULL DEFAULT '["08:00"]',
    price REAL NOT NULL DEFAULT 0,
    units_per_box INTEGER DEFAULT 30,
    units_remaining INTEGER DEFAULT 30,
    doses_per_day REAL DEFAULT 1,
    start_date TEXT NOT NULL,
    run_out_date TEXT NOT NULL,
    estimated_duration_days INTEGER DEFAULT 30,
    needs_prescription INTEGER DEFAULT 0,
    pharmacy_notes TEXT DEFAULT '',
    active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS medication_checkins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    medication_id INTEGER NOT NULL,
    schedule_time TEXT NOT NULL,
    taken_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(date, medication_id, schedule_time)
  );

  CREATE TABLE IF NOT EXISTS restock_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_type TEXT NOT NULL,
    item_id INTEGER NOT NULL,
    item_name TEXT NOT NULL,
    price REAL NOT NULL DEFAULT 0,
    purchased_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assistant TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    metadata_json TEXT DEFAULT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    notes TEXT DEFAULT '',
    due_date TEXT DEFAULT '',
    due_time TEXT DEFAULT '',
    category TEXT DEFAULT 'Pessoal',
    priority TEXT DEFAULT 'media',
    completed INTEGER DEFAULT 0,
    completed_at TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    color TEXT DEFAULT 'amarelo',
    pinned INTEGER DEFAULT 0,
    note_date TEXT DEFAULT '',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('skincare_products', 'expiration_date', "TEXT DEFAULT ''");
ensureColumn('skincare_products', 'actives_json', "TEXT DEFAULT '[]'");
ensureColumn('medications', 'expiration_date', "TEXT DEFAULT ''");

const DEFAULT_SETTINGS = {
  user_name: '',
  gemini_model: 'gemini-3.5-flash-lite',
  theme: 'light',
  calendar_default_view: 'week',
  fitness_profile: JSON.stringify({
    goal: 'Condicionamento físico e força',
    sports: 'Musculação e Corrida',
    level: 'Intermediário',
    daysPerWeek: 4,
    equipment: 'Academia completa',
    injuries: 'Nenhuma',
    coachTone: 'Firme e motivador',
  }),
  nutrition_profile: JSON.stringify({
    goal: 'Alimentação equilibrada e energia',
    caloriesTarget: 2000,
    proteinTarget: 120,
    waterTargetMl: 2500,
    restrictions: 'Nenhuma',
    preferences: 'Refeições práticas para o dia a dia',
  }),
  skincare_profile: JSON.stringify({
    skinType: 'Mista',
    concerns: 'Hidratação, luminosidade e prevenção',
    sensitivity: 'Baixa',
    budget: 'Intermediário (R$ 150 a R$ 300/mês)',
    notes: 'Prefiro uma rotina prática e fácil de manter todos os dias',
  }),
};

const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
  insertSetting.run(key, value);
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    typeof value === 'string' ? value : JSON.stringify(value)
  );
}

export function getGeminiApiKey() {
  const stored = getSetting('gemini_api_key', '').trim();
  if (stored) return stored;
  return (process.env.GEMINI_API_KEY || '').trim();
}

export function getDbPath() {
  return DB_PATH;
}

export function todayISO() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function addDaysISO(dateStr, days) {
  const base = new Date(`${dateStr}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + Math.round(Number(days) || 0));
  return base.toISOString().slice(0, 10);
}

export function daysUntil(dateStr) {
  const today = new Date(`${todayISO()}T12:00:00Z`);
  const target = new Date(`${dateStr}T12:00:00Z`);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export default db;
