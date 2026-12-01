import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';

interface EpsBatchRow {
  eps: string;
  total: number;
  specialties: Record<string, number>;
}

interface SpecialistDailyDetail {
  specialist: string;
  specialty: string;
  appointments: number;
  days: Record<string, number>;
}

interface StoredBatch {
  id: string;
  ownerId: string;
  fileName: string;
  year: number;
  month: number;
  periodLabel: string;
  enabled: boolean;
  sourceFormat: 'columnas_26' | 'tabular_eps' | 'transaccional';
  rawRowCount: number;
  totalAppointments: number;
  columnMapping: Record<string, string>;
  epsRows: EpsBatchRow[];
  specialistRows?: SpecialistDailyDetail[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredWorkspaceSettings {
  ownerId: string;
  institutionName: string;
  cutoffDayOfYear2026: number;
  workingDaysPerYear: number;
  hoursPerSpecialistYear: number;
  defaultGrowth2027Pct: number;
  specialtyMinutes: Record<string, number>;
  epsGrowthOverrides: Record<string, number>;
  savedColumnMapping: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

interface StoreState {
  batches: StoredBatch[];
  settings: StoredWorkspaceSettings;
}

interface SessionPayload {
  uid: string;
  username: string;
  displayName: string;
  exp: number;
}

const DEFAULT_SPECIALTY_MINUTES: Record<string, number> = {
  'Alergología': 25,
  'Cirugía pediátrica': 20,
  'Cirugía plástica': 25,
  'Dermatología': 20,
  'Endocrinología ped.': 30,
  'Gastroenterología ped.': 30,
  'Infectología': 30,
  'Medicina familiar': 20,
  'Nefrología ped.': 30,
  'Neumología ped.': 25,
  'Neurocirugía': 25,
  'Neurología ped.': 30,
  'Nutrición y dietética': 30,
  'Oftalmología': 20,
  'Ortopedia y traumatología': 20,
  'Otorrinolaringología': 20,
  'Pediatría': 20,
  'Psicología': 40,
};

function createInitialSettings(): StoredWorkspaceSettings {
  const now = new Date().toISOString();
  return {
    ownerId: 'admindm',
    institutionName: 'Hospital Infantil · Planeación Asistencial',
    cutoffDayOfYear2026: 329,
    workingDaysPerYear: 240,
    hoursPerSpecialistYear: 1920,
    defaultGrowth2027Pct: 8,
    specialtyMinutes: { ...DEFAULT_SPECIALTY_MINUTES },
    epsGrowthOverrides: {},
    savedColumnMapping: {},
    createdAt: now,
    updatedAt: now,
  };
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'siges-store.json');
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Ruta de almacenamiento inválida');
}

const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

const DEFAULT_PASS_SALT = 'siges_dm_2026_salt_9f3a';
const DEFAULT_PASS_HASH = Buffer.from(
  '14d4f57f74ce355b0651015fee3db8e41410d4e4ce4e41ed3378655fea15e259ccfa0d030fd8bb2507a0fa107ea1339f88c7855b0542f459de0b864104607512',
  'hex',
);

function verifyCredentials(usernameInput: string, passwordInput: string): boolean {
  const expectedUser = (process.env.ADMIN_USERNAME || 'admindm').trim();
  const userBuf = Buffer.from(usernameInput.trim(), 'utf8');
  const expectedUserBuf = Buffer.from(expectedUser, 'utf8');
  if (userBuf.length !== expectedUserBuf.length) return false;
  if (!crypto.timingSafeEqual(userBuf, expectedUserBuf)) return false;

  const envPassword = (process.env.ADMIN_PASSWORD || '').trim();
  if (envPassword.length > 0) {
    const a = crypto.createHash('sha256').update(passwordInput, 'utf8').digest();
    const b = crypto.createHash('sha256').update(envPassword, 'utf8').digest();
    return crypto.timingSafeEqual(a, b);
  }

  const derived = crypto.scryptSync(passwordInput, DEFAULT_PASS_SALT, 64);
  if (derived.length !== DEFAULT_PASS_HASH.length) return false;
  return crypto.timingSafeEqual(derived, DEFAULT_PASS_HASH);
}

function signSessionToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function readStore(): Promise<StoreState> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    return {
      batches: Array.isArray(parsed.batches) ? parsed.batches : [],
      settings: parsed.settings
        ? { ...createInitialSettings(), ...parsed.settings }
        : createInitialSettings(),
    };
  } catch {
    return {
      batches: [],
      settings: createInitialSettings(),
    };
  }
}

let writeQueue: Promise<void> = Promise.resolve();

async function writeStore(next: StoreState): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpPath = path.resolve(DATA_DIR, `siges-store.${crypto.randomBytes(6).toString('hex')}.tmp`);
    if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Ruta temporal inválida');
    }
    await fs.writeFile(tmpPath, JSON.stringify(next, null, 2), 'utf8');
    await fs.rename(tmpPath, STORE_PATH);
  });
  await writeQueue;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeBatch(input: unknown): StoredBatch | null {
  if (!input || typeof input !== 'object') return null;
  const b = input as Record<string, unknown>;
  const id = typeof b.id === 'string' ? b.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) : '';
  if (!VALID_ID_REGEX.test(id)) return null;

  const year = Number(b.year);
  const month = Number(b.month);
  if (!Number.isInteger(year) || year < 2020 || year > 2035) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;

  const fileName = String(b.fileName ?? '').trim().slice(0, 180);
  if (!fileName) return null;

  const periodLabel = String(b.periodLabel ?? '').trim().slice(0, 40) || `${month}/${year}`;
  const enabled = Boolean(b.enabled);
  const rawFormat = b.sourceFormat;
  const sourceFormat =
    rawFormat === 'columnas_26' || rawFormat === 'tabular_eps' || rawFormat === 'transaccional'
      ? rawFormat
      : 'columnas_26';

  const rawRowCount = Math.max(0, Math.min(1000000, Math.round(Number(b.rawRowCount) || 0)));
  const totalAppointments = Math.max(
    0,
    Math.min(10000000, Math.round(Number(b.totalAppointments) || 0)),
  );

  const columnMapping: Record<string, string> = {};
  if (b.columnMapping && typeof b.columnMapping === 'object') {
    for (const [k, v] of Object.entries(b.columnMapping as Record<string, unknown>).slice(0, 32)) {
      columnMapping[String(k).slice(0, 80)] = String(v ?? '').slice(0, 120);
    }
  }

  const epsRows: EpsBatchRow[] = [];
  if (Array.isArray(b.epsRows)) {
    for (const row of b.epsRows.slice(0, 150)) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const eps = String(r.eps ?? '').trim().slice(0, 120);
      if (!eps) continue;
      const specialties: Record<string, number> = {};
      if (r.specialties && typeof r.specialties === 'object') {
        for (const [sk, sv] of Object.entries(r.specialties as Record<string, unknown>).slice(0, 24)) {
          const val = Math.max(0, Math.round(Number(sv) || 0));
          specialties[String(sk).slice(0, 80)] = val;
        }
      }
      const total = Math.max(0, Math.round(Number(r.total) || 0));
      epsRows.push({ eps, total, specialties });
    }
  }
  if (epsRows.length === 0) return null;

  const specialistRows: SpecialistDailyDetail[] = [];
  if (Array.isArray(b.specialistRows)) {
    for (const item of b.specialistRows.slice(0, 400)) {
      if (!item || typeof item !== 'object') continue;
      const it = item as Record<string, unknown>;
      const specialist = String(it.specialist ?? '').trim().slice(0, 120);
      const specialty = String(it.specialty ?? '').trim().slice(0, 80);
      if (!specialist || !specialty) continue;
      const days: Record<string, number> = {};
      let sumDays = 0;
      if (it.days && typeof it.days === 'object') {
        for (const [dk, dv] of Object.entries(it.days as Record<string, unknown>)) {
          const dayNum = Number(dk);
          if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) continue;
          const cnt = Math.max(0, Math.round(Number(dv) || 0));
          if (cnt > 0) {
            days[String(dayNum)] = cnt;
            sumDays += cnt;
          }
        }
      }
      const appointments = Math.max(sumDays, Math.round(Number(it.appointments) || 0));
      if (appointments > 0) {
        specialistRows.push({ specialist, specialty, appointments, days });
      }
    }
  }

  const now = new Date().toISOString();
  return {
    id,
    ownerId: 'admindm',
    fileName,
    year,
    month,
    periodLabel,
    enabled,
    sourceFormat,
    rawRowCount,
    totalAppointments,
    columnMapping,
    epsRows,
    specialistRows,
    notes: String(b.notes ?? '').slice(0, 400),
    createdAt: typeof b.createdAt === 'string' ? b.createdAt : now,
    updatedAt: now,
  };
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesión no autorizada. Inicia sesión.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesión expirada o inválida.' });
    return;
  }
  (req as Request & { sessionUser?: SessionPayload }).sessionUser = payload;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Auth routes
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!username.trim() || !password) {
      res.status(400).json({ error: 'Ingresa usuario y contraseña.' });
      return;
    }

    if (!verifyCredentials(username, password)) {
      res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
      return;
    }

    const sessionUser: SessionPayload = {
      uid: 'admindm',
      username: username.trim(),
      displayName: 'Administrador DM',
      exp: Date.now() + 1000 * 60 * 60 * 12,
    };
    const token = signSessionToken(sessionUser);
    res.json({ token, user: sessionUser });
  });

  app.get('/api/auth/session', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { sessionUser?: SessionPayload }).sessionUser;
    res.json({ user });
  });

  // Batches routes
  app.get('/api/batches', requireAuth, async (_req: Request, res: Response) => {
    const store = await readStore();
    res.json({ batches: store.batches });
  });

  app.post('/api/batches/bulk', requireAuth, async (req: Request, res: Response) => {
    const body = req.body as { batches?: unknown[]; replaceExisting?: unknown };
    if (!Array.isArray(body?.batches) || body.batches.length === 0) {
      res.status(400).json({ error: 'No se recibieron lotes válidos para guardar.' });
      return;
    }

    const sanitized: StoredBatch[] = [];
    for (const item of body.batches) {
      const clean = sanitizeBatch(item);
      if (clean) sanitized.push(clean);
    }

    if (sanitized.length === 0) {
      res.status(400).json({ error: 'Los lotes enviados no superaron la validación.' });
      return;
    }

    const store = await readStore();
    const map = new Map<string, StoredBatch>();
    if (!body.replaceExisting) {
      for (const existing of store.batches) {
        map.set(existing.id, existing);
      }
    }
    for (const nb of sanitized) {
      map.set(nb.id, nb);
    }

    const nextBatches = Array.from(map.values()).sort(
      (a, b) => b.year - a.year || b.month - a.month || a.fileName.localeCompare(b.fileName),
    );
    await writeStore({ ...store, batches: nextBatches });
    res.json({ batches: nextBatches });
  });

  app.patch('/api/batches/:id', requireAuth, async (req: Request, res: Response) => {
    const batchId = String(req.params.id ?? '');
    if (!VALID_ID_REGEX.test(batchId)) {
      res.status(400).json({ error: 'ID de lote inválido.' });
      return;
    }

    const store = await readStore();
    const idx = store.batches.findIndex((b) => b.id === batchId);
    if (idx === -1) {
      res.status(404).json({ error: 'Lote no encontrado.' });
      return;
    }

    const current = store.batches[idx];
    const patch = req.body as {
      enabled?: unknown;
      year?: unknown;
      month?: unknown;
      periodLabel?: unknown;
    };

    const nextBatch: StoredBatch = {
      ...current,
      updatedAt: new Date().toISOString(),
    };

    if (typeof patch.enabled === 'boolean') {
      nextBatch.enabled = patch.enabled;
    }
    if (patch.year !== undefined) {
      const yr = Number(patch.year);
      if (Number.isInteger(yr) && yr >= 2020 && yr <= 2035) {
        nextBatch.year = yr;
      }
    }
    if (patch.month !== undefined) {
      const mo = Number(patch.month);
      if (Number.isInteger(mo) && mo >= 1 && mo <= 12) {
        nextBatch.month = mo;
      }
    }
    if (typeof patch.periodLabel === 'string' && patch.periodLabel.trim()) {
      nextBatch.periodLabel = patch.periodLabel.trim().slice(0, 40);
    }

    const nextBatches = [...store.batches];
    nextBatches[idx] = nextBatch;
    nextBatches.sort((a, b) => b.year - a.year || b.month - a.month || a.fileName.localeCompare(b.fileName));
    await writeStore({ ...store, batches: nextBatches });
    res.json({ batches: nextBatches });
  });

  app.delete('/api/batches/:id', requireAuth, async (req: Request, res: Response) => {
    const batchId = String(req.params.id ?? '');
    if (!VALID_ID_REGEX.test(batchId)) {
      res.status(400).json({ error: 'ID de lote inválido.' });
      return;
    }
    const store = await readStore();
    const nextBatches = store.batches.filter((b) => b.id !== batchId);
    await writeStore({ ...store, batches: nextBatches });
    res.json({ batches: nextBatches });
  });

  app.delete('/api/batches', requireAuth, async (_req: Request, res: Response) => {
    const store = await readStore();
    await writeStore({ ...store, batches: [] });
    res.json({ batches: [] });
  });

  // Settings routes
  app.get('/api/settings', requireAuth, async (_req: Request, res: Response) => {
    const store = await readStore();
    res.json({ settings: store.settings });
  });

  app.patch('/api/settings', requireAuth, async (req: Request, res: Response) => {
    const store = await readStore();
    const patch = req.body as Partial<StoredWorkspaceSettings>;
    const current = store.settings;

    const nextSettings: StoredWorkspaceSettings = {
      ...current,
      updatedAt: new Date().toISOString(),
    };

    if (typeof patch.institutionName === 'string' && patch.institutionName.trim()) {
      nextSettings.institutionName = patch.institutionName.trim().slice(0, 140);
    }
    if (patch.cutoffDayOfYear2026 !== undefined) {
      const v = Math.round(Number(patch.cutoffDayOfYear2026));
      if (Number.isFinite(v) && v >= 1 && v <= 365) nextSettings.cutoffDayOfYear2026 = v;
    }
    if (patch.workingDaysPerYear !== undefined) {
      const v = Math.round(Number(patch.workingDaysPerYear));
      if (Number.isFinite(v) && v >= 100 && v <= 365) nextSettings.workingDaysPerYear = v;
    }
    if (patch.hoursPerSpecialistYear !== undefined) {
      const v = Math.round(Number(patch.hoursPerSpecialistYear));
      if (Number.isFinite(v) && v >= 500 && v <= 3000) nextSettings.hoursPerSpecialistYear = v;
    }
    if (patch.defaultGrowth2027Pct !== undefined) {
      const v = Number(patch.defaultGrowth2027Pct);
      if (Number.isFinite(v) && v >= -50 && v <= 200) nextSettings.defaultGrowth2027Pct = v;
    }
    if (patch.specialtyMinutes && typeof patch.specialtyMinutes === 'object') {
      const cleanMinutes: Record<string, number> = {};
      for (const [k, v] of Object.entries(patch.specialtyMinutes).slice(0, 30)) {
        const num = Math.max(5, Math.min(120, Math.round(Number(v) || 20)));
        cleanMinutes[String(k).slice(0, 80)] = num;
      }
      nextSettings.specialtyMinutes = cleanMinutes;
    }
    if (patch.epsGrowthOverrides && typeof patch.epsGrowthOverrides === 'object') {
      const cleanOverrides: Record<string, number> = {};
      for (const [k, v] of Object.entries(patch.epsGrowthOverrides).slice(0, 150)) {
        const num = Number(v);
        if (Number.isFinite(num) && num >= -50 && num <= 200) {
          cleanOverrides[String(k).slice(0, 120)] = num;
        }
      }
      nextSettings.epsGrowthOverrides = cleanOverrides;
    }

    await writeStore({ ...store, settings: nextSettings });
    res.json({ settings: nextSettings });
  });

  // Frontend Vite / Static serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SIGES EPS server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
