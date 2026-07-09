'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'
import SectionReveal from '@/components/ui/SectionReveal'
import GlassCard from '@/components/ui/GlassCard'
import { privileges } from '@/lib/mock-data'
import { formatPrice } from '@/lib/utils'
import { ArrowRight } from 'lucide-react'

export default function PopularPrivileges() {
  const popular = privileges.filter((p) => p.popular || p.id === 'imperator').slice(0, 3)

  return (
    <SectionReveal className="py-24 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-end justify-between mb-12">
          <div>
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-3">
              Популярные привилегии
            </h2>
            <p className="text-zinc-500">Выберите свой уровень</p>
          </div>
          <Link
            href="/privileges"
            className="hidden sm:flex items-center gap-2 text-sm text-cyan-400 hover:text-cyan-300 transition-colors"
          >
            Все привилегии <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {popular.map((priv, i) => (
            <motion.div
              key={priv.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.15 }}
            >
              <GlassCard glowColor={`${priv.color}15`} className="p-6 h-full flex flex-col">
                <div className="flex items-center gap-3 mb-4">
                  <span className="text-2xl">{priv.icon}</span>
                  <div>
                    <h3 className="text-xl font-bold" style={{ color: priv.color }}>
                      {priv.name}
                    </h3>
                    <span className="text-2xl font-bold text-white">{formatPrice(priv.price)}</span>
                  </div>
                </div>
                <ul className="space-y-2 flex-1 mb-5">
                  {priv.features.map((f) => (
                    <li key={f} className="text-sm text-zinc-400 flex items-start gap-2">
                      <span
                        className="mt-1.5 w-1 h-1 rounded-full flex-shrink-0"
                        style={{ background: priv.color }}
                      />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/privileges"
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-medium transition-all duration-300"
                  style={{
                    background: `${priv.color}15`,
                    color: priv.color,
                    border: `1px solid ${priv.color}30`,
                  }}
                >
                  Подробнее
                </Link>
              </GlassCard>
            </motion.div>
          ))}
        </div>

        <Link
          href="/privileges"
          className="flex sm:hidden items-center justify-center gap-2 mt-8 text-sm text-cyan-400"
        >
          Все привилегии <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </SectionReveal>
  )
}
