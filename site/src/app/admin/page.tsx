'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import PageTransition from '@/components/ui/PageTransition'
import GlassCard from '@/components/ui/GlassCard'
import {
  Shield,
  ShieldAlert,
  Users,
  Landmark,
  FileText,
  Ban,
  Trash,
  Award,
  Clock,
} from 'lucide-react'

interface Player {
  id: number
  nickname: string
  email: string
  uuid: string
  balance: number
  rank: string
  state: string
  role: string
  email_verified: boolean
  reg_date: string
}

interface SecurityLog {
  id: number
  nickname: string
  action: string
  ip_address: string
  details: string | object
  created_at: string
}

interface AuditLog {
  id: number
  moderator: string
  target: string
  action: string
  details: string | object
  created_at: string
}

export default function AdminPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<'players' | 'logs'>('players')
  const [players, setPlayers] = useState<Player[]>([])
  const [securityLogs, setSecurityLogs] = useState<SecurityLog[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [currentUser, setCurrentUser] = useState<any>(null)

  const [banReason, setBanReason] = useState('')
  const [banDuration, setBanDuration] = useState('0') // 0 = permanent
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null)

  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true)
        // Load players
        const pRes = await fetch('/api/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'get_players' }),
        })
        const pData = await pRes.json()
        if (pRes.ok) setPlayers(pData.players || [])

        // Load logs
        const lRes = await fetch('/api/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'get_logs' }),
        })
        const lData = await lRes.json()
        if (lRes.ok) {
          setSecurityLogs(lData.securityLogs || [])
          setAuditLogs(lData.auditLogs || [])
        }
      } catch (err) {
        console.error('Failed to load admin data:', err)
      } finally {
        setLoading(false)
      }
    }

    const checkAuth = async () => {
      try {
        const res = await fetch('/api/profile')
        if (!res.ok) {
          router.push('/login')
          return
        }
        const data = await res.json()
        if (data.success && data.profile) {
          setCurrentUser(data.profile)
          if (data.profile.role !== 'ADMIN' && data.profile.role !== 'MODERATOR') {
            router.push('/profile')
          } else {
            await loadData()
          }
        } else {
          router.push('/login')
        }
      } catch (err) {
        router.push('/login')
      }
    }

    checkAuth()
  }, [router])

  const handleBan = async (playerId: number) => {
    if (!banReason) {
      setError('Пожалуйста, укажите причину блокировки.')
      return
    }
    setActionLoading(true)
    setError('')
    setMessage('')
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ban_player',
          targetId: playerId,
          reason: banReason,
          durationHours: banDuration === '0' ? null : parseInt(banDuration),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Ошибка при блокировке игрока.')
      } else {
        setMessage('Игрок успешно заблокирован.')
        setBanReason('')
        setSelectedPlayerId(null)
        // Refresh player list
        const pRes = await fetch('/api/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'get_players' }),
        })
        const pData = await pRes.json()
        if (pRes.ok) setPlayers(pData.players || [])
      }
    } catch (err) {
      setError('Сбой подключения.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUnban = async (playerId: number) => {
    setActionLoading(true)
    setError('')
    setMessage('')
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unban_player',
          targetId: playerId,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Ошибка при разблокировке игрока.')
      } else {
        setMessage('Игрок успешно разблокирован.')
        // Refresh player list
        const pRes = await fetch('/api/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'get_players' }),
        })
        const pData = await pRes.json()
        if (pRes.ok) setPlayers(pData.players || [])
      }
    } catch (err) {
      setError('Сбой подключения.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleRoleChange = async (playerId: number, newRole: string) => {
    setActionLoading(true)
    setError('')
    setMessage('')
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_role',
          targetId: playerId,
          newRole,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Ошибка при изменении роли.')
      } else {
        setMessage('Роль успешно обновлена.')
        // Refresh player list
        const pRes = await fetch('/api/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'get_players' }),
        })
        const pData = await pRes.json()
        if (pRes.ok) setPlayers(pData.players || [])
      }
    } catch (err) {
      setError('Сбой подключения.')
    } finally {
      setActionLoading(false)
    }
  }

  const renderDetails = (details: any) => {
    if (!details) return 'N/A'
    try {
      const parsed = typeof details === 'string' ? JSON.parse(details) : details
      return JSON.stringify(parsed, null, 2)
    } catch (e) {
      return String(details)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050505]">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-cyan-400"></div>
      </div>
    )
  }

  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4 bg-[#050505] min-h-screen text-white">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between gap-4 mb-8 bg-white/[0.01] border border-white/5 rounded-3xl p-6">
            <div className="flex items-center gap-3">
              <Shield className="w-8 h-8 text-amber-500 animate-pulse" />
              <div>
                <h1 className="text-2xl font-bold bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
                  Панель Администратора
                </h1>
                <p className="text-xs text-zinc-400">
                  Модерация игроков, просмотр системных логов и аудит безопасности
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-[#111] p-1 rounded-xl border border-white/5">
              <button
                onClick={() => setActiveTab('players')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${activeTab === 'players' ? 'bg-cyan-500 text-black' : 'text-zinc-400 hover:text-white'}`}
              >
                Игроки
              </button>
              <button
                onClick={() => setActiveTab('logs')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${activeTab === 'logs' ? 'bg-cyan-500 text-black' : 'text-zinc-400 hover:text-white'}`}
              >
                Логи & Аудит
              </button>
            </div>
          </div>

          {/* Feedback messages */}
          {error && (
            <div className="p-4 mb-6 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              {error}
            </div>
          )}
          {message && (
            <div className="p-4 mb-6 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
              {message}
            </div>
          )}

          {/* Tab Content: Players */}
          {activeTab === 'players' && (
            <GlassCard className="p-6 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-zinc-400 text-xs font-semibold uppercase tracking-wider">
                    <th className="pb-3">Игрок</th>
                    <th className="pb-3">Email</th>
                    <th className="pb-3">Баланс</th>
                    <th className="pb-3">Привилегия</th>
                    <th className="pb-3">Роль</th>
                    <th className="pb-3">Статус</th>
                    <th className="pb-3 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-sm">
                  {players.map((player) => (
                    <tr key={player.id} className="hover:bg-white/[0.01] transition-colors">
                      <td className="py-3.5 flex items-center gap-2">
                        <img
                          src={`https://mc-heads.net/avatar/${player.nickname}/32`}
                          className="w-8 h-8 rounded-lg"
                          alt=""
                        />
                        <div>
                          <span className="font-semibold text-white">{player.nickname}</span>
                          <span className="block text-[10px] text-zinc-500 font-mono">
                            {player.uuid}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 text-zinc-400">{player.email}</td>
                      <td className="py-3.5 text-cyan-400 font-medium">{player.balance} монета</td>
                      <td className="py-3.5 text-violet-400 font-semibold">
                        {player.rank.toUpperCase()}
                      </td>
                      <td className="py-3.5">
                        {currentUser?.role === 'ADMIN' ? (
                          <select
                            value={player.role}
                            onChange={(e) => handleRoleChange(player.id, e.target.value)}
                            className="bg-[#111] border border-white/10 rounded px-2 py-1 text-xs text-white"
                          >
                            <option value="USER">USER</option>
                            <option value="MODERATOR">MODERATOR</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        ) : (
                          <span className="text-zinc-400">{player.role}</span>
                        )}
                      </td>
                      <td className="py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${player.email_verified ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}
                        >
                          {player.email_verified ? 'Verified' : 'Unverified'}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        {selectedPlayerId === player.id ? (
                          <div className="inline-flex items-center gap-2 bg-[#111] p-2 rounded-xl border border-white/10">
                            <input
                              type="text"
                              placeholder="Причина бана"
                              value={banReason}
                              onChange={(e) => setBanReason(e.target.value)}
                              className="bg-black/50 border border-white/5 px-2 py-1 text-xs text-white rounded outline-none"
                            />
                            <select
                              value={banDuration}
                              onChange={(e) => setBanDuration(e.target.value)}
                              className="bg-black/50 border border-white/5 px-2 py-1 text-xs text-white rounded outline-none"
                            >
                              <option value="0">Перманентно</option>
                              <option value="1">1 час</option>
                              <option value="24">1 день</option>
                              <option value="168">7 дней</option>
                            </select>
                            <button
                              onClick={() => handleBan(player.id)}
                              className="p-1 text-red-400 hover:text-red-300 font-bold text-xs"
                            >
                              ОК
                            </button>
                            <button
                              onClick={() => setSelectedPlayerId(null)}
                              className="p-1 text-zinc-500 hover:text-zinc-300 font-bold text-xs"
                            >
                              X
                            </button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setSelectedPlayerId(player.id)}
                              className="p-1.5 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors"
                              title="Заблокировать"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleUnban(player.id)}
                              className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
                              title="Разблокировать"
                            >
                              <Award className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </GlassCard>
          )}

          {/* Tab Content: Logs */}
          {activeTab === 'logs' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Security Logs */}
              <GlassCard className="p-6">
                <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-red-500" />
                  Логи Безопасности
                </h2>
                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                  {securityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 bg-white/[0.01] border border-white/5 rounded-xl hover:bg-white/[0.02]"
                    >
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-zinc-300">
                          {log.nickname || 'Unknown User'}
                        </span>
                        <span className="text-zinc-500">
                          {new Date(log.created_at).toLocaleString('ru-RU')}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-cyan-400 mt-1">{log.action}</p>
                      <div className="text-[10px] text-zinc-500 font-mono mt-1">
                        IP: {log.ip_address}
                      </div>
                      <details className="text-[10px] text-zinc-500 font-mono mt-1">
                        <summary className="cursor-pointer">Details</summary>
                        <pre className="mt-1 p-2 bg-black/30 rounded text-white text-xs whitespace-pre-wrap break-all">
                          <code>{renderDetails(log.details)}</code>
                        </pre>
                      </details>
                    </div>
                  ))}
                </div>
              </GlassCard>

              {/* Audit Logs */}
              <GlassCard className="p-6">
                <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-cyan-400" />
                  Логи Действий (Аудит)
                </h2>
                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 bg-white/[0.01] border border-white/5 rounded-xl hover:bg-white/[0.02]"
                    >
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-amber-400">{log.moderator}</span>
                        <span className="text-zinc-500">
                          {new Date(log.created_at).toLocaleString('ru-RU')}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-white mt-1">
                        Действие: <span className="text-cyan-400">{log.action}</span> над{' '}
                        <span className="text-emerald-400">{log.target || 'N/A'}</span>
                      </p>
                      <details className="text-[10px] text-zinc-500 font-mono mt-1">
                        <summary className="cursor-pointer">Details</summary>
                        <pre className="mt-1 p-2 bg-black/30 rounded text-white text-xs whitespace-pre-wrap break-all">
                          <code>{renderDetails(log.details)}</code>
                        </pre>
                      </details>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  )
}
