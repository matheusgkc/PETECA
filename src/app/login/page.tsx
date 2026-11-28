'use client';

import { useState, useEffect, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Eye, EyeOff, ArrowRight, Check } from 'lucide-react';

const PROFILES = [
  { id: 'matheus', label: 'Matheus', greeting: 'Bem-vindo, Matheus' },
  { id: 'julia', label: 'Julia', greeting: 'Bem-vinda, Julia' },
] as const;

type ProfileId = (typeof PROFILES)[number]['id'];

export default function LoginPage() {
  const router = useRouter();
  const [selectedProfile, setSelectedProfile] = useState<ProfileId>('matheus');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const savedRemember = localStorage.getItem('peteca_remember_me');
    const savedProfile = localStorage.getItem('peteca_last_profile');
    if (savedRemember === 'true') {
      setRememberMe(true);
    }
    if (savedProfile === 'matheus' || savedProfile === 'julia') {
      setSelectedProfile(savedProfile);
    }
  }, []);

  const activeProfile =
    PROFILES.find((p) => p.id === selectedProfile) ?? PROFILES[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: selectedProfile,
          password,
          rememberMe,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.error || 'Ops, essa senha caiu fora da quadra! Tenta de novo.');
        return;
      }

      if (rememberMe) {
        localStorage.setItem('peteca_remember_me', 'true');
        localStorage.setItem('peteca_last_profile', selectedProfile);
      } else {
        localStorage.removeItem('peteca_remember_me');
        localStorage.removeItem('peteca_last_profile');
      }

      router.replace('/');
      router.refresh();
    } catch {
      setError('Não foi possível conectar. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-6rem)] flex flex-col justify-center py-6">
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2">
          <img
            src="/logos/logoaplicativo.png?v=4"
            alt="PETECA"
            width={40}
            height={40}
            className="w-10 h-10 object-contain block"
          />
          <div>
            <h1 className="font-display text-3xl font-medium text-bark tracking-tight">
              peteca
            </h1>
            <p className="text-xs text-stone mt-0.5">
              Controle financeiro pessoal
            </p>
          </div>
        </div>

        {/* Login Card */}
        <div className="bg-cream border border-pebble rounded-2xl p-6 shadow-sm space-y-5">
          {/* Welcome Message */}
          <div className="text-center space-y-1">
            <h2 className="font-display text-xl font-medium text-bark tracking-tight">
              {activeProfile.greeting}
            </h2>
            <p className="text-xs text-stone">
              Escolha seu perfil e informe sua senha para entrar.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Profile Selector */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-stone block">
                Perfil
              </span>
              <div className="grid grid-cols-2 gap-2 bg-sand border border-pebble rounded-xl p-1">
                {PROFILES.map((profile) => {
                  const active = selectedProfile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => {
                        setSelectedProfile(profile.id);
                        setError(null);
                      }}
                      className={`py-2.5 rounded-lg text-xs font-medium transition-all ${
                        active
                          ? 'bg-bark text-cream'
                          : 'text-stone hover:text-bark'
                      }`}
                    >
                      {profile.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="text-[11px] font-medium text-stone mb-1.5 block"
              >
                Senha
              </label>
              <div className="flex items-center gap-2.5 bg-sand border border-pebble rounded-xl px-3.5 py-2.5 focus-within:border-bark">
                <Lock size={16} className="text-stone shrink-0" strokeWidth={1.8} />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  required
                  className="w-full bg-transparent text-sm text-bark placeholder:text-stone focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-stone hover:text-bark transition-colors shrink-0"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? (
                    <EyeOff size={16} strokeWidth={1.8} />
                  ) : (
                    <Eye size={16} strokeWidth={1.8} />
                  )}
                </button>
              </div>
            </div>

            {/* Remember Login Toggle */}
            <button
              type="button"
              role="checkbox"
              aria-checked={rememberMe}
              onClick={() => setRememberMe((prev) => !prev)}
              className="flex items-center gap-2.5 text-left group py-0.5"
            >
              <span
                className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                  rememberMe
                    ? 'bg-moss border-moss text-white'
                    : 'bg-sand border-pebble text-transparent group-hover:border-bark'
                }`}
              >
                <Check size={13} strokeWidth={2.5} />
              </span>
              <span className="text-xs font-medium text-bark">
                Manter login salvo
              </span>
            </button>

            {error && (
              <p className="text-xs font-medium text-clay bg-clay/10 border border-clay/25 rounded-xl px-3.5 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 bg-bark hover:bg-soil text-cream rounded-xl py-3.5 text-sm font-medium transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <span>{submitting ? 'Entrando...' : 'Entrar'}</span>
              {!submitting && <ArrowRight size={16} strokeWidth={2} />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
