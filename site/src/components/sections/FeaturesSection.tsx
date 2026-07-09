'use client'

import { motion } from 'framer-motion'
import { Shield, Zap, Users, Globe, Sword, Star } from 'lucide-react'
import SectionReveal from '@/components/ui/SectionReveal'
import GlassCard from '@/components/ui/GlassCard'

const features = [
  {
    icon: Sword,
    title: 'Уникальный геймплей',
    desc: 'Кастомные механики, квесты и события каждый день',
    color: '#06B6D4',
  },
  {
    icon: Shield,
    title: 'Анти-чит защита',
    desc: 'Продвинутая система защиты от читеров',
    color: '#3B82F6',
  },
  {
    icon: Zap,
    title: 'Без лагов',
    desc: 'Мощные серверы с TPS 20 и пингом <50ms',
    color: '#8B5CF6',
  },
  {
    icon: Users,
    title: 'Сообщество',
    desc: 'Более 125,000 игроков доверяют нам',
    color: '#EC4899',
  },
  {
    icon: Globe,
    title: '24/7 Онлайн',
    desc: 'Uptime 99.8% — мы всегда доступны',
    color: '#F59E0B',
  },
  {
    icon: Star,
    title: 'Регулярные обновления',
    desc: 'Новый контент каждую неделю',
    color: '#22C55E',
  },
]

export default function FeaturesSection() {
  return (
    <SectionReveal className="py-24 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Почему мы?</h2>
          <p className="text-zinc-500 max-w-lg mx-auto">
            Мы создаём лучший игровой опыт для каждого игрока
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
            >
              <GlassCard glowColor={`${f.color}15`} className="p-6 h-full">
                <f.icon className="w-8 h-8 mb-4" style={{ color: f.color }} />
                <h3 className="text-lg font-semibold text-white mb-2">{f.title}</h3>
                <p className="text-sm text-zinc-500 leading-relaxed">{f.desc}</p>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </div>
    </SectionReveal>
  )
}
