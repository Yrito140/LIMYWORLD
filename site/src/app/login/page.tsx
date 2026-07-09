'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Gamepad2, Mail, Lock, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (searchParams.get('verified') === 'true') {
      setSuccess('Email успешно подтвержден! Теперь вы можете войти.')
    }
  }, [searchParams])

  const [requires2fa, setRequires2fa] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [methodMessage, setMethodMessage] = useState('')

  const isValid = requires2fa
    ? totpCode.trim().length > 0
    : identifier.trim().length > 0 && password.length > 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!isValid) {
      setError('Заполните все поля.')
      return
    }

    setLoading(true)

    try {
      const payload: any = { identifier, password }
      if (requires2fa) {
        payload.totpCode = totpCode
      }

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (res.status === 403 && data.requires2fa) {
        setRequires2fa(true)
        setMethodMessage(data.error) // We returned instructions in 'error' field
        setError('')
        setLoading(false)
        return
      }

      if (!res.ok) {
        setError(data.error || 'Произошла ошибка при входе.')
        setLoading(false)
        return
      }

      setSuccess('Успешный вход! Перенаправление...')

      // Store auth in local storage for instant navbar state updates if needed
      localStorage.setItem('user', JSON.stringify(data.user))
      window.dispatchEvent(new Event('auth_change'))

      setTimeout(() => {
        router.push('/profile')
        router.refresh()
      }, 1500)
    } catch (err) {
      setError('Не удалось подключиться к серверу.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen relative flex items-center justify-center px-4 overflow-hidden bg-[#030303]">
      {/* Dynamic Background Glows */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none animate-pulse" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-violet-600/10 rounded-full blur-[120px] pointer-events-none animate-pulse duration-5000" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-md z-10"
      >
        {/* Glassmorphic Container */}
        <div className="bg-[#0a0a0a]/60 backdrop-blur-2xl border border-white/5 rounded-3xl p-8 shadow-2xl relative">
          {/* Header */}
          <div className="text-center mb-8">
            <Link href="/" className="inline-flex items-center gap-2 mb-4 group">
              <Gamepad2 className="w-8 h-8 text-cyan-400 group-hover:text-cyan-300 transition-colors" />
              <span className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
                LIMYWORLD
              </span>
            </Link>
            <h2 className="text-2xl font-semibold text-white">Добро пожаловать обратно</h2>
            <p className="text-sm text-zinc-400 mt-1">Войдите в свой игровой аккаунт</p>
          </div>

          {/* Feedback Messages */}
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
              className="flex items-center gap-2 p-4 mb-6 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{success}</span>
            </motion.div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {!requires2fa ? (
              <>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                    Никнейм или Email
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                    <input
                      type="text"
                      required
                      placeholder="Steve_Pro или steve@mail.ru"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      aria-invalid={identifier.length > 0 && identifier.trim().length === 0}
                      className="w-full bg-[#111]/40 border border-white/5 focus:border-cyan-500/50 rounded-xl py-3 pl-12 pr-4 text-white placeholder-zinc-600 outline-none transition-all duration-300 focus:shadow-[0_0_20px_rgba(34,211,238,0.15)]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Пароль
                    </label>
                    <Link
                      href="/support"
                      className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
                    >
                      Забыли пароль?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      aria-invalid={false}
                      className="w-full bg-[#111]/40 border border-white/5 focus:border-cyan-500/50 rounded-xl py-3 pl-12 pr-4 text-white placeholder-zinc-600 outline-none transition-all duration-300 focus:shadow-[0_0_20px_rgba(34,211,238,0.15)]"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                  Код двухфакторной аутентификации
                </label>
                <div className="text-sm text-cyan-400 mb-3">{methodMessage}</div>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                  <input
                    type="text"
                    required
                    placeholder="000000"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    className="w-full bg-[#111]/40 border border-white/5 focus:border-cyan-500/50 rounded-xl py-3 pl-12 pr-4 text-white placeholder-zinc-600 outline-none transition-all duration-300 focus:shadow-[0_0_20px_rgba(34,211,238,0.15)] text-center tracking-widest text-lg"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !isValid}
              className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold py-3 rounded-xl transition-all duration-300 shadow-lg shadow-cyan-500/10 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : requires2fa ? (
                'Подтвердить'
              ) : (
                'Войти в аккаунт'
              )}
            </button>
          </form>

          {/* Footer Link */}
          <div className="text-center mt-6 text-sm text-zinc-500">
            Нет аккаунта?{' '}
            <Link
              href="/register"
              className="text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
            >
              Создать аккаунт
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#030303] flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  )
}
