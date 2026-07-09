'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import SectionReveal from '@/components/ui/SectionReveal'
import { serverStats } from '@/lib/mock-data'
import { Users, TrendingUp, Server, Clock } from 'lucide-react'
import { useWebsocketStats } from '@/hooks/useWebsocketStats'

function AnimatedCounter({ target, suffix = '' }: { target: number | string; suffix?: string }) {
  const [count, setCount] = useState(0)
  const numTarget = typeof target === 'string' ? parseFloat(target) : target

  useEffect(() => {
    const duration = 2000
    const steps = 60
    const increment = numTarget / steps
    let current = 0
    const timer = setInterval(() => {
      current += increment
      if (current >= numTarget) {
        setCount(numTarget)
        clearInterval(timer)
      } else {
        setCount(Math.floor(current))
      }
    }, duration / steps)
    return () => clearInterval(timer)
  }, [numTarget])

  return (
    <span>
      {typeof target === 'string' ? count.toFixed(1) : count.toLocaleString()}
      {suffix}
    </span>
  )
}

export default function StatisticsSection() {
  const wsStats = useWebsocketStats()

  const stats = [
    {
      icon: Users,
      label: 'Онлайн сейчас',
      value:
        wsStats.online !== undefined && wsStats.online !== null
          ? wsStats.online
          : serverStats.online,
      color: '#22C55E',
    },
    {
      icon: TrendingUp,
      label: 'Рекорд онлайна',
      value:
        wsStats.maxOnline !== undefined && wsStats.maxOnline !== null
          ? wsStats.maxOnline
          : serverStats.maxOnline,
      color: '#3B82F6',
    },
    {
      icon: Server,
      label: 'Всего игроков',
      value:
        wsStats.totalPlayers !== undefined && wsStats.totalPlayers !== null
          ? wsStats.totalPlayers
          : serverStats.totalPlayers,
      color: '#8B5CF6',
    },
    {
      icon: Clock,
      label: 'Uptime',
      value: wsStats.uptime || serverStats.uptime,
      suffix: '',
      color: '#06B6D4',
      isString: true,
    },
  ]

  return (
    <SectionReveal className="py-24 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="text-center p-6 rounded-2xl border border-white/[0.06] bg-white/[0.02]"
            >
              <s.icon className="w-6 h-6 mx-auto mb-3" style={{ color: s.color }} />
              <div className="text-3xl sm:text-4xl font-bold text-white mb-1">
                {s.isString ? (
                  <span>{s.value}</span>
                ) : (
                  <AnimatedCounter target={s.value as number} />
                )}
              </div>
              <span className="text-xs text-zinc-500">{s.label}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </SectionReveal>
  )
}
