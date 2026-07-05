'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Gamepad2, User, Mail, Lock, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

const NICKNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const validation = useMemo(() => {
    const nicknameValid = NICKNAME_RE.test(nickname);
    const emailValid = EMAIL_RE.test(email);
    const passwordValid =
      password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
    const passwordsMatch =
      password === confirmPassword && confirmPassword.length > 0;
    return {
      nicknameValid,
      emailValid,
      passwordValid,
      passwordsMatch,
      isValid: nicknameValid && emailValid && passwordValid && passwordsMatch,
    };
  }, [nickname, email, password, confirmPassword]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!validation.isValid) {
      setError('Проверьте корректность полей формы.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname, email, password, confirmPassword }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Произошла ошибка при регистрации.');
        setLoading(false);
        return;
      }

      setSuccess(data.message || 'Регистрация прошла успешно! Проверьте вашу почту.');
      setNickname('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setLoading(false);

    } catch (err) {
      setError('Не удалось подключиться к серверу.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center px-4 overflow-hidden bg-[#030303]">
      {/* Background Glows */}
      <div className="absolute top-1/4 right-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none animate-pulse" />
      <div className="absolute bottom-1/4 left-1/4 w-96 h-96 bg-violet-600/10 rounded-full blur-[120px] pointer-events-none animate-pulse duration-5000" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-md z-10 my-8"
      >
        <div className="bg-[#0a0a0a]/60 backdrop-blur-2xl border border-white/5 rounded-3xl p-8 shadow-2xl relative">

          {/* Header */}
          <div className="text-center mb-8">
            <Link href="/" className="inline-flex items-center gap-2 mb-4 group">
              <Gamepad2 className="w-8 h-8 text-cyan-400 group-hover:text-cyan-300 transition-colors" />
              <span className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
                LIMYWORLD
              </span>
            </Link>
            <h2 className="text-2xl font-semibold text-white">Создать аккаунт</h2>
            <p className="text-sm text-zinc-400 mt-1">Один профиль для сайта и Minecraft сервера</p>
          </div>

          {/* Feedback messages */}
          {error && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2 p-4 mb-6 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm"
            >
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}

          {success && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-start gap-2 p-4 mb-6 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{success}</span>
            </motion.div>
          )}

          {/* Register Form */}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Никнейм в Minecraft
              </label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                <input
                  type="text"
                  required
                  placeholder="Steve_Pro"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  aria-invalid={nickname.length > 0 && !validation.nicknameValid}
                  className="w-full bg-[#111]/40 border border-white/5 focus:border-cyan-500/50 rounded-xl py-3 pl-12 pr-4 text-white placeholder-zinc-600 outline-none transition-all duration-300 focus:shadow-[0_0_20px_rgba(34,211,238,0.15)]"
                />
              </div>
              {nickname.length > 0 && !validation.nicknameValid && (
                <p className="text-[10px] text-red-400 mt-1">3-16 символов, только латиница, цифры и _</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Email адрес
              </label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                <input
                  type="email"
                  required
                  placeholder="steve@mail.ru"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={email.length > 0 && !validation.emailValid}
                  className="w-full bg-[#111]/40 border border-white/5 focus:border-cyan-500/50 rounded-xl py-3 pl-12 pr-4 text-white placeholder-zinc-600 outline-none transition-all duration-300 focus:shadow-[0_0_20px_rgba(34,211,238,0.15)]"
                />
              </div>
              {email.length > 0 && !validation.emailValid && (
                <p className="text-[10px] text-red-400 mt-1">Введите корректный email</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Пароль
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={password.length > 0 && !validation.passwordValid}
                  className="w-full bg-[#111]/40 border border-white/5 focus:border-cyan-500/50 rounded-xl py-3 pl-12 pr-4 text-white placeholder-zinc-600 outline-none transition-all duration-300 focus:shadow-[0_0_20px_rgba(34,211,238,0.15)]"
                />
              </div>
              <p className="text-[10px] text-zinc-500 mt-1">Минимум 8 символов, 1 буква и 1 цифра</p>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Повторите пароль
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={confirmPassword.length > 0 && !validation.passwordsMatch}
                  className="w-full bg-[#111]/40 border border-white/5 focus:border-cyan-500/50 rounded-xl py-3 pl-12 pr-4 text-white placeholder-zinc-600 outline-none transition-all duration-300 focus:shadow-[0_0_20px_rgba(34,211,238,0.15)]"
                />
              </div>
              {confirmPassword.length > 0 && !validation.passwordsMatch && (
                <p className="text-[10px] text-red-400 mt-1">Пароли не совпадают</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !validation.isValid}
              className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold py-3 rounded-xl transition-all duration-300 shadow-lg shadow-cyan-500/10 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                'Зарегистрироваться'
              )}
            </button>
          </form>

          {/* Footer Link */}
          <div className="text-center mt-6 text-sm text-zinc-500">
            Уже есть аккаунт?{' '}
            <Link href="/login" className="text-cyan-400 hover:text-cyan-300 transition-colors font-medium">
              Войти
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
