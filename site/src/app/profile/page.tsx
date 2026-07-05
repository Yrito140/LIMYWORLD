'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import PageTransition from '@/components/ui/PageTransition';
import GlassCard from '@/components/ui/GlassCard';
import { formatPrice } from '@/lib/utils';
import { Crown, Clock, Calendar, History, Swords, Shield, Heart, Trophy, User, LogOut } from 'lucide-react';

interface ProfileData {
  nickname: string;
  avatar: string;
  uuid: string;
  balance: number;
  rank: string;
  state: string;
  playtime: string;
  joinDate: string;
  lastLogin: string;
  kills: number;
  deaths: number;
  kd: string;
  achievements: Array<{ name: string; description: string; unlocked: boolean }>;
  purchases: Array<{ name: string; date: string; price: number }>;
  role: string;
  telegramId?: string;
}

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await fetch('/api/profile');
        if (!res.ok) {
          if (res.status === 401) {
            router.push('/login');
            return;
          }
          throw new Error('Не удалось загрузить данные профиля.');
        }
        const data = await res.json();
        setProfile(data.profile);
      } catch (err: any) {
        setError(err.message || 'Ошибка подключения.');
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [router]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      localStorage.removeItem('user');
      window.dispatchEvent(new Event('auth_change'));
      router.push('/login');
      router.refresh();
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050505]">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-cyan-400"></div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#050505] text-white">
        <p className="text-red-400 font-semibold mb-4">{error || 'Профиль не найден'}</p>
        <button
          onClick={() => router.push('/login')}
          className="px-4 py-2 bg-cyan-500 text-black font-semibold rounded-lg hover:bg-cyan-400 transition-colors"
        >
          Войти заново
        </button>
      </div>
    );
  }

  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4 bg-[#050505] min-h-screen text-white">
        <div className="max-w-5xl mx-auto">
          
          {/* Upper banner/avatar header */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 mb-10 bg-white/[0.01] border border-white/5 rounded-3xl p-6 backdrop-blur-md">
            <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
              <img
                src={profile.avatar}
                alt={profile.nickname}
                className="w-24 h-24 rounded-2xl border border-white/10 shadow-lg shadow-cyan-500/5 bg-[#111]"
              />
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
                  {profile.nickname}
                </h1>
                <div className="flex flex-wrap items-center gap-3 mt-2 justify-center sm:justify-start">
                  <div className="flex items-center gap-1 bg-violet-500/10 border border-violet-500/20 px-3 py-1 rounded-full text-xs font-semibold text-violet-400 uppercase tracking-wide">
                    <Crown className="w-3.5 h-3.5" />
                    <span>{profile.rank}</span>
                  </div>
                  {profile.state && (
                    <div className="flex items-center gap-1 bg-cyan-500/10 border border-cyan-500/20 px-3 py-1 rounded-full text-xs font-semibold text-cyan-400">
                      <Shield className="w-3.5 h-3.5" />
                      <span>{profile.state}</span>
                    </div>
                  )}
                  {profile.role !== 'USER' && (
                    <div className="bg-red-500/20 border border-red-500/30 px-3 py-1 rounded-full text-xs font-bold text-red-400 uppercase tracking-wide">
                      {profile.role}
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {(profile.role === 'ADMIN' || profile.role === 'MODERATOR') && (
                <button
                  onClick={() => router.push('/admin')}
                  className="px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-all font-medium text-sm cursor-pointer"
                >
                  Админ Панель
                </button>
              )}
              <button
                onClick={handleLogout}
                className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all cursor-pointer"
                title="Выйти"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Quick Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-8">
            <GlassCard className="p-5 text-center flex flex-col items-center justify-center">
              <Calendar className="w-5 h-5 text-cyan-400 mb-2" />
              <p className="text-xs text-zinc-500 mb-1">Дата регистрации</p>
              <p className="text-white font-semibold text-sm">{profile.joinDate}</p>
            </GlassCard>
            <GlassCard className="p-5 text-center flex flex-col items-center justify-center">
              <Clock className="w-5 h-5 text-blue-400 mb-2" />
              <p className="text-xs text-zinc-500 mb-1">Время в игре</p>
              <p className="text-white font-semibold text-sm">{profile.playtime}</p>
            </GlassCard>
            <GlassCard className="p-5 text-center flex flex-col items-center justify-center">
              <Trophy className="w-5 h-5 text-yellow-400 mb-2" />
              <p className="text-xs text-zinc-500 mb-1">Баланс счета</p>
              <p className="text-white font-semibold text-sm">{formatPrice(profile.balance)}</p>
            </GlassCard>
            <GlassCard className="p-5 text-center flex flex-col items-center justify-center">
              <User className="w-5 h-5 text-purple-400 mb-2" />
              <p className="text-xs text-zinc-500 mb-1">UUID игрока</p>
              <p className="text-zinc-300 text-[10px] break-all font-mono select-all px-2 mt-1">{profile.uuid}</p>
            </GlassCard>
          </div>

          {/* Detailed Statistics and achievements */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* PvP Stats */}
            <GlassCard className="p-6 lg:col-span-1">
              <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                <Swords className="w-5 h-5 text-rose-500" />
                PvP Статистика
              </h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <span className="text-sm text-zinc-400">Убийства</span>
                  <span className="text-lg font-semibold text-emerald-400">{profile.kills}</span>
                </div>
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <span className="text-sm text-zinc-400">Смерти</span>
                  <span className="text-lg font-semibold text-rose-500">{profile.deaths}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-400">Соотношение K/D</span>
                  <span className="text-xl font-black bg-gradient-to-r from-amber-400 to-orange-500 bg-clip-text text-transparent">
                    {profile.kd}
                  </span>
                </div>
              </div>
            </GlassCard>

            {/* Achievements List */}
            <GlassCard className="p-6 lg:col-span-2">
              <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-500" />
                Игровые достижения
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {profile.achievements.length > 0 ? (
                  profile.achievements.map((ach, i) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex items-start gap-3 hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="w-8 h-8 rounded-lg bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center text-yellow-400 shrink-0 font-bold">
                        ★
                      </div>
                      <div>
                        <p className="text-white text-sm font-semibold">{ach.name}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">{ach.description}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-zinc-500 col-span-2">Достижения отсутствуют. Зайдите на сервер чтобы разблокировать их!</p>
                )}
              </div>
            </GlassCard>
          </div>

          {/* Purchase History */}
          <div className="mt-8">
            <GlassCard className="p-6">
              <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                <History className="w-5 h-5 text-cyan-400" />
                История транзакций
              </h2>
              <div className="space-y-3">
                {profile.purchases.length > 0 ? (
                  profile.purchases.map((p, i) => (
                    <div key={i} className="flex items-center justify-between py-3.5 px-5 rounded-2xl bg-white/[0.01] border border-white/5 hover:border-white/10 transition-all">
                      <div>
                        <p className="text-white text-sm font-semibold">{p.name}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">{p.date}</p>
                      </div>
                      <span className="text-cyan-400 font-bold">{formatPrice(p.price)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-zinc-500 py-4 text-center">У вас пока нет покупок на сайте.</p>
                )}
              </div>
            </GlassCard>
          </div>

          {/* Security / Telegram Linking */}
          <div className="mt-8">
            <GlassCard className="p-6">
              <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-400" />
                Безопасность
              </h2>
              <div className="flex flex-col sm:flex-row items-center justify-between py-4 px-5 rounded-2xl bg-white/[0.01] border border-white/5">
                <div>
                  <p className="text-white text-sm font-semibold">Привязка Telegram</p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {profile.telegramId ? 'Ваш аккаунт привязан к Telegram.' : 'Привяжите Telegram для защиты аккаунта.'}
                  </p>
                </div>
                {profile.telegramId ? (
                  <div className="flex items-center gap-2 mt-4 sm:mt-0 text-emerald-400 font-semibold bg-emerald-500/10 px-4 py-2 rounded-xl">
                    ✓ Привязан
                  </div>
                ) : (
                  <button
                    onClick={async () => {
                      try {
                        const res = await fetch('/api/profile/telegram');
                        const data = await res.json();
                        if (data.link) {
                          window.open(data.link, '_blank');
                        } else {
                          alert(data.error || 'Ошибка');
                        }
                      } catch (err) {
                        alert('Ошибка при генерации ссылки');
                      }
                    }}
                    className="mt-4 sm:mt-0 px-5 py-2.5 bg-[#229ED9] hover:bg-[#229ED9]/80 text-white font-semibold rounded-xl transition-colors shadow-lg shadow-[#229ED9]/20"
                  >
                    Привязать Telegram
                  </button>
                )}
              </div>
            </GlassCard>
          </div>

        </div>
      </div>
    </PageTransition>
  );
}
