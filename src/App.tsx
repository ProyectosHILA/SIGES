import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  FileSpreadsheet,
  FolderUp,
  Home,
  LogOut,
  Menu,
  Presentation,
  TableProperties,
  Users,
  X,
} from 'lucide-react';
import { Dashboard15Charts } from './components/Dashboard15Charts';
import { DocumentManagerView } from './components/DocumentManagerView';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  Cupos2027View,
  DatosAnualesView,
  Especialistas2027View,
  ResumenEpsView,
} from './components/ExcelTableViews';
import { LoginView } from './components/LoginView';
import { ModuleHubView } from './components/ModuleHubView';
import { ReportsPresentationView } from './components/ReportsPresentationView';
import { SpecialistCalendarView } from './components/SpecialistCalendarView';
import { computeConsolidatedAnalytics } from './lib/analyticsEngine';
import {
  AppView,
  DocumentBatch,
  MONTHS_ES,
  VALIDATION_LIMITS,
  WorkspaceSettings,
  createDefaultWorkspaceSettings,
} from './types/analytics';

interface SessionUser {
  uid: string;
  username: string;
  displayName: string;
}

const SIDEBAR_ITEMS: Array<{
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'dashboard', label: 'Dashboard (15)', icon: BarChart3 },
  { id: 'resumen_eps', label: 'Resumen_EPS', icon: TableProperties },
  { id: 'datos_anuales', label: 'Datos por Año', icon: FileSpreadsheet },
  { id: 'cupos_2027', label: 'Cupos 2027', icon: CalendarRange },
  { id: 'especialistas_2027', label: 'Especialistas_2027', icon: Users },
  { id: 'calendario_especialistas', label: 'Calendario Horas', icon: CalendarDays },
  { id: 'informes', label: 'Informes PPTX', icon: Presentation },
  { id: 'gestion_documental', label: 'Gestión Documental', icon: FolderUp },
];

function AppShell() {
  // In-memory Bearer session token: forces LoginView on entry and reload
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [activeView, setActiveView] = useState<AppView>('inicio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [batches, setBatches] = useState<DocumentBatch[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [settings, setSettings] = useState<WorkspaceSettings>(() =>
    createDefaultWorkspaceSettings('admindm'),
  );
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');
  const [apiError, setApiError] = useState('');

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers);
      if (sessionToken) {
        headers.set('Authorization', `Bearer ${sessionToken}`);
      }
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, { ...options, headers });
      if (res.status === 401) {
        setSessionToken(null);
        setSessionUser(null);
        throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
      }
      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Error al comunicarse con el servidor.');
      }
      return data;
    },
    [sessionToken],
  );

  // Load workspace batches & settings once authenticated
  useEffect(() => {
    if (!sessionToken) return;
    let cancelled = false;
    setLoadingData(true);
    setApiError('');

    void Promise.all([
      apiFetch<{ batches: DocumentBatch[] }>('/api/batches'),
      apiFetch<{ settings: WorkspaceSettings }>('/api/settings'),
    ])
      .then(([batchesRes, settingsRes]) => {
        if (cancelled) return;
        setBatches(batchesRes.batches ?? []);
        if (settingsRes.settings) {
          setSettings(settingsRes.settings);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setApiError(err instanceof Error ? err.message : 'No se pudieron cargar los datos.');
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionToken, apiFetch]);

  const handleLoginSuccess = (payload: { token: string; user: SessionUser }) => {
    setSessionToken(payload.token);
    setSessionUser(payload.user);
    setActiveView('inicio');
    setApiError('');
  };

  const handleLogout = () => {
    setSessionToken(null);
    setSessionUser(null);
    setBatches([]);
    setSettings(createDefaultWorkspaceSettings('admindm'));
    setMobileMenuOpen(false);
  };

  const handleSaveBatches = async (
    batchPayloads: Omit<DocumentBatch, 'createdAt' | 'updatedAt'>[],
    options?: { replaceExisting?: boolean },
  ) => {
    if (batchPayloads.length === 0) return;
    const res = await apiFetch<{ batches: DocumentBatch[] }>('/api/batches/bulk', {
      method: 'POST',
      body: JSON.stringify({
        batches: batchPayloads,
        replaceExisting: Boolean(options?.replaceExisting),
      }),
    });
    setBatches(res.batches);
  };

  const handleToggleBatch = async (batch: DocumentBatch) => {
    const res = await apiFetch<{ batches: DocumentBatch[] }>(`/api/batches/${batch.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !batch.enabled }),
    });
    setBatches(res.batches);
  };

  const handleUpdateBatchPeriod = async (
    batch: DocumentBatch,
    year: number,
    month: number,
  ) => {
    const periodLabel = `${MONTHS_ES[month - 1]} ${year}`.slice(
      0,
      VALIDATION_LIMITS.MAX_PERIOD_LABEL_LEN,
    );
    const res = await apiFetch<{ batches: DocumentBatch[] }>(`/api/batches/${batch.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ year, month, periodLabel }),
    });
    setBatches(res.batches);
  };

  const handleDeleteBatch = async (batchId: string) => {
    const res = await apiFetch<{ batches: DocumentBatch[] }>(`/api/batches/${batchId}`, {
      method: 'DELETE',
    });
    setBatches(res.batches);
  };

  const handleDeleteAllBatches = async () => {
    if (batches.length === 0) return;
    const res = await apiFetch<{ batches: DocumentBatch[] }>('/api/batches', {
      method: 'DELETE',
    });
    setBatches(res.batches);
  };

  const handleUpdateSettings = async (patch: Partial<WorkspaceSettings>) => {
    const res = await apiFetch<{ settings: WorkspaceSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setSettings(res.settings);
  };

  const effectiveMonthFilter =
    activeView === 'dashboard' || activeView === 'informes' ? monthFilter : 'all';

  const analytics = useMemo(
    () => computeConsolidatedAnalytics(batches, settings, effectiveMonthFilter),
    [batches, settings, effectiveMonthFilter],
  );

  const navigateTo = (view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  // Dedicated login screen before entering the app
  if (!sessionToken || !sessionUser) {
    return (
      <LoginView
        institutionName={settings.institutionName}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-blue-100 px-5 lg:px-7 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-blue-50"
            aria-label="Abrir menú"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => navigateTo('inicio')}
            className="text-lg font-bold tracking-tight text-blue-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            SIGES EPS
          </button>
        </div>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => navigateTo('inicio')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'inicio'
                ? 'text-blue-700 border-blue-700 font-semibold'
                : 'border-transparent hover:text-blue-900'
            }`}
          >
            Inicio
          </button>
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'dashboard'
                ? 'text-blue-700 border-blue-700 font-semibold'
                : 'border-transparent hover:text-blue-900'
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigateTo('resumen_eps')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'resumen_eps' ||
              activeView === 'datos_anuales' ||
              activeView === 'cupos_2027' ||
              activeView === 'especialistas_2027'
                ? 'text-blue-700 border-blue-700 font-semibold'
                : 'border-transparent hover:text-blue-900'
            }`}
          >
            Tablas EPS
          </button>
          <button
            type="button"
            onClick={() => navigateTo('calendario_especialistas')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'calendario_especialistas'
                ? 'text-blue-700 border-blue-700 font-semibold'
                : 'border-transparent hover:text-blue-900'
            }`}
          >
            Calendario
          </button>
          <button
            type="button"
            onClick={() => navigateTo('gestion_documental')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'gestion_documental'
                ? 'text-blue-700 border-blue-700 font-semibold'
                : 'border-transparent hover:text-blue-900'
            }`}
          >
            Documentos
          </button>
        </nav>

        {/* Zone 3: 1 Primary Session Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleLogout}
            title={`Cerrar sesión (${sessionUser.username})`}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-medium text-blue-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-blue-700" />
            <span>Cerrar sesión ({sessionUser.username})</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Layout: Sidebar + Content Viewport */}
      <div className="flex-1 flex min-h-0">
        {/* Sidebar Navigation (256px desktop, drawer on mobile) */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-16 left-0 z-40 block' : 'hidden'
          } lg:block w-64 shrink-0 bg-white border-r border-blue-100 p-4 overflow-y-auto`}
        >
          <div className="space-y-1.5">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                    isActive
                      ? 'bg-blue-700 text-white font-semibold shadow-xs'
                      : 'text-slate-700 hover:bg-blue-50 hover:text-blue-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-blue-700'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-8 pt-5 border-t border-blue-100 space-y-3 text-xs">
            <div>
              <span className="text-slate-500 block">Documentos activos</span>
              <span className="text-slate-900 font-mono tabular-nums font-semibold">
                {analytics.enabledBatchesCount} / {analytics.totalBatchesCount} lotes
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Sesión activa</span>
              <span className="text-blue-700 font-medium">{sessionUser.username}</span>
            </div>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-5 lg:p-7 overflow-x-hidden bg-[#F8FAFC]">
          {apiError && (
            <div className="mb-5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-4 py-3">
              {apiError}
            </div>
          )}

          {loadingData ? (
            <div className="bg-white border border-blue-100 rounded-2xl p-10 space-y-4">
              <div className="h-6 w-64 bg-blue-100 rounded animate-pulse" />
              <div className="h-4 w-96 bg-slate-100 rounded animate-pulse" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
                <div className="h-36 bg-blue-50 rounded-xl animate-pulse" />
                <div className="h-36 bg-blue-50 rounded-xl animate-pulse" />
                <div className="h-36 bg-blue-50 rounded-xl animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {activeView === 'inicio' && (
                <ModuleHubView
                  analytics={analytics}
                  institutionName={settings.institutionName}
                  onNavigate={navigateTo}
                />
              )}
              {activeView === 'dashboard' && (
                <Dashboard15Charts
                  analytics={analytics}
                  monthFilter={monthFilter}
                  onMonthFilterChange={setMonthFilter}
                  onGoToDocuments={() => navigateTo('gestion_documental')}
                />
              )}
              {activeView === 'resumen_eps' && <ResumenEpsView analytics={analytics} />}
              {activeView === 'datos_anuales' && <DatosAnualesView analytics={analytics} />}
              {activeView === 'cupos_2027' && (
                <Cupos2027View
                  analytics={analytics}
                  settings={settings}
                  onUpdateSettings={handleUpdateSettings}
                />
              )}
              {activeView === 'especialistas_2027' && (
                <Especialistas2027View
                  analytics={analytics}
                  settings={settings}
                  onUpdateSettings={handleUpdateSettings}
                />
              )}
              {activeView === 'calendario_especialistas' && (
                <SpecialistCalendarView
                  batches={batches}
                  settings={settings}
                  onGoToDocuments={() => navigateTo('gestion_documental')}
                />
              )}
              {activeView === 'informes' && (
                <ReportsPresentationView
                  analytics={analytics}
                  institutionName={settings.institutionName}
                  monthFilter={monthFilter}
                  onMonthFilterChange={setMonthFilter}
                />
              )}
              {activeView === 'gestion_documental' && (
                <DocumentManagerView
                  batches={batches}
                  onSaveBatches={handleSaveBatches}
                  onToggleBatch={handleToggleBatch}
                  onUpdateBatchPeriod={handleUpdateBatchPeriod}
                  onDeleteBatch={handleDeleteBatch}
                  onDeleteAllBatches={handleDeleteAllBatches}
                  ownerId={sessionUser.uid}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
