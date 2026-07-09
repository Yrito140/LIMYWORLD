'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'
import PageTransition from '@/components/ui/PageTransition'
import GlassCard from '@/components/ui/GlassCard'
import { Crown, Package, Key, ArrowRight } from 'lucide-react'

const donateCategories = [
  {
    icon: Crown,
    title: 'Привилегии',
    desc: 'Уникальные возможности и команды на сервере',
    color: '#8B5CF6',
    href: '/privileges',
    items: ['VIP — 149 ₽', 'PREMIUM — 299 ₽', 'ELITE — 499 ₽', 'IMPERATOR — 2999 ₽'],
  },
  {
    icon: Package,
    title: 'Ящики',
    desc: 'Испытай удачу и получи ценные награды',
    color: '#06B6D4',
    href: '/crates',
    items: ['Обычный — 49 ₽', 'Редкий — 149 ₽', 'Эпический — 299 ₽', 'Легендарный — 599 ₽'],
  },
  {
    icon: Key,
    title: 'Ключи',
    desc: 'Ключи для открытия ящиков',
    color: '#F59E0B',
    href: '/keys',
    items: [
      'Обычный ключ — от 39 ₽',
      'Редкий ключ — от 129 ₽',
      'Эпический ключ — от 269 ₽',
      'Легендарный ключ — от 549 ₽',
    ],
  },
]

export default function DonatePage() {
  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">Поддержи сервер</h1>
            <p className="text-zinc-500 max-w-lg mx-auto">
              Твоя поддержка помогает нам развиваться и делать сервер лучше
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {donateCategories.map((cat, i) => (
              <motion.div
                key={cat.title}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: i * 0.15 }}
              >
                <GlassCard glowColor={`${cat.color}15`} className="p-6 h-full flex flex-col">
                  <cat.icon className="w-10 h-10 mb-4" style={{ color: cat.color }} />
                  <h2 className="text-xl font-bold text-white mb-2">{cat.title}</h2>
                  <p className="text-sm text-zinc-500 mb-5">{cat.desc}</p>

                  <ul className="space-y-2 flex-1 mb-5">
                    {cat.items.map((item) => (
                      <li key={item} className="text-sm text-zinc-400 flex items-center gap-2">
                        <span className="w-1 h-1 rounded-full" style={{ background: cat.color }} />
                        {item}
                      </li>
                    ))}
                  </ul>

                  <Link
                    href={cat.href}
                    className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-medium transition-all duration-300 hover:scale-[1.02]"
                    style={{
                      background: `${cat.color}15`,
                      color: cat.color,
                      border: `1px solid ${cat.color}30`,
                    }}
                  >
                    Перейти <ArrowRight className="w-4 h-4" />
                  </Link>
                </GlassCard>
              </motion.div>
            ))}
          </div>

          <div className="text-center mt-12">
            <p className="text-sm text-zinc-600">
              Все покупки активируются автоматически после оплаты
            </p>
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
