import React, { useState } from 'react';
import { Eye, EyeOff, Lock, LogIn, ShieldCheck, User } from 'lucide-react';

interface LoginViewProps {
  institutionName: string;
  onLoginSuccess: (payload: {
    token: string;
    user: { uid: string; username: string; displayName: string };
  }) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ institutionName, onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!username.trim() || !password) {
      setErrorMsg('Por favor ingresa usuario y contraseña.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: { uid: string; username: string; displayName: string };
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        setErrorMsg(data.error || 'Usuario o contraseña incorrectos.');
        return;
      }

      onLoginSuccess({ token: data.token, user: data.user });
    } catch {
      setErrorMsg('No se pudo conectar con el servidor de autenticación.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
      <div className="h-1.5 bg-gradient-to-r from-[#0F2A56] via-blue-700 to-sky-500 w-full" />

      <main className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-2 bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-sm">
          {/* Institutional Left Panel */}
          <div className="bg-[#0F2A56] text-white p-8 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-xl bg-blue-800/80 border border-blue-600 flex items-center justify-center text-sky-300">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <p className="text-xs font-semibold tracking-wider text-sky-300">
                SIGES EPS · Plataforma Asistencial
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance leading-snug">
                Control Integral de Citas, EPS y Horas por Especialista
              </h1>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                {institutionName}. Accede al tablero ejecutivo, gestión documental Excel,
                calendario diario de horas médicas e informes gerenciales exportables.
              </p>
            </div>

            <div className="pt-6 border-t border-blue-800/80 grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-blue-300 block">Módulos</span>
                <span className="font-semibold text-white">Dashboard · Tablas · Calendario</span>
              </div>
              <div>
                <span className="text-blue-300 block">Exportación</span>
                <span className="font-semibold text-white">Excel · PDF · Word (.docx)</span>
              </div>
            </div>
          </div>

          {/* Credentials Form Panel */}
          <div className="p-8 sm:p-10 flex flex-col justify-center bg-white">
            <div className="space-y-1.5 mb-7">
              <h2 className="text-xl font-bold text-slate-900">Iniciar sesión</h2>
              <p className="text-xs text-slate-500">
                Ingresa tus credenciales autorizadas para acceder al sistema
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-700">Usuario</span>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    placeholder="Ingresa tu usuario"
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-blue-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    autoFocus
                  />
                </div>
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-700">Contraseña</span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="Ingresa tu contraseña"
                    className="w-full pl-10 pr-11 py-2.5 bg-white border border-blue-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              {errorMsg && (
                <div
                  role="alert"
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 font-medium"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 mt-2"
              >
                <LogIn className="w-4 h-4" />
                {isSubmitting ? 'Verificando acceso...' : 'Ingresar al sistema'}
              </button>
            </form>
          </div>
        </div>
      </main>

      <footer className="py-4 px-6 text-center text-xs text-slate-400">
        {institutionName} · Acceso privado administrativo
      </footer>
    </div>
  );
};
