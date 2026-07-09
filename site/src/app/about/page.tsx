'use client'

import { motion } from 'framer-motion'
import PageTransition from '@/components/ui/PageTransition'
import GlassCard from '@/components/ui/GlassCard'
import { team } from '@/lib/mock-data'
import { Shield, Zap, Globe, Users, Sword, Star, Heart } from 'lucide-react'

const features = [
  {
    icon: Sword,
    title: 'Выживание',
    desc: 'Классическое выживание с уникальными механиками',
    color: '#06B6D4',
  },
  {
    icon: Shield,
    title: 'Защита',
    desc: 'Привата территорий и безопасность игроков',
    color: '#3B82F6',
  },
  {
    icon: Zap,
    title: 'Производительность',
    desc: 'Оптимизированные серверы для плавного геймплея',
    color: '#8B5CF6',
  },
  { icon: Globe, title: 'Мир', desc: 'Огромный мир с уникальными локациями', color: '#22C55E' },
  {
    icon: Users,
    title: 'Кланы',
    desc: 'Система кланов с территориями и войнами',
    color: '#F59E0B',
  },
  {
    icon: Heart,
    title: 'Поддержка',
    desc: 'Круглосуточная помощь от администрации',
    color: '#EC4899',
  },
]

export default function AboutPage() {
  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">О сервере</h1>
            <p className="text-zinc-500 max-w-2xl mx-auto leading-relaxed">
              LIMYWORLD — это Minecraft сервер, созданный игроками для игроков. Мы предлагаем
              уникальный игровой опыт с кастомными механиками, активным сообществом и постоянными
              обновлениями.
            </p>
          </div>

          {/* History */}
          <GlassCard className="p-8 mb-12">
            <h2 className="text-2xl font-bold text-white mb-4">Наша история</h2>
            <p className="text-zinc-400 leading-relaxed">
              LIMYWORLD был основан в 2022 году группой энтузиастов, которые мечтали создать
              идеальный Minecraft сервер. За два года мы выросли от маленького сервера на 20 слотов
              до полноценного проекта с тысячами активных игроков. Наша команда постоянно работает
              над улучшением сервера, добавляя новый контент и прислушиваясь к сообществу.
            </p>
          </GlassCard>

          {/* Features */}
          <h2 className="text-2xl font-bold text-white mb-6">Возможности</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-12">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.08 }}
              >
                <GlassCard glowColor={`${f.color}15`} className="p-5 h-full">
                  <f.icon className="w-7 h-7 mb-3" style={{ color: f.color }} />
                  <h3 className="text-white font-semibold mb-1">{f.title}</h3>
                  <p className="text-sm text-zinc-500">{f.desc}</p>
                </GlassCard>
              </motion.div>
            ))}
          </div>

          {/* Team */}
          <h2 className="text-2xl font-bold text-white mb-6">Команда</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
            {team.map((m, i) => (
              <motion.div
                key={m.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
              >
                <GlassCard className="p-5 text-center">
                  <img src={m.avatar} alt={m.name} className="w-16 h-16 rounded-xl mx-auto mb-3" />
                  <h3 className="text-white font-medium text-sm">{m.name}</h3>
                  <p className="text-xs text-zinc-500">{m.role}</p>
                </GlassCard>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
