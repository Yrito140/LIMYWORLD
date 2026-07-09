'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'
import SectionReveal from '@/components/ui/SectionReveal'
import GlassCard from '@/components/ui/GlassCard'
import { crates } from '@/lib/mock-data'
import { formatPrice } from '@/lib/utils'
import { ArrowRight } from 'lucide-react'

const rarityColors: Record<string, string> = {
  common: '#9CA3AF',
  uncommon: '#22C55E',
  rare: '#3B82F6',
  epic: '#8B5CF6',
  legendary: '#F59E0B',
}

export default function PopularCrates() {
  return (
    <SectionReveal className="py-24 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-end justify-between mb-12">
          <div>
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-3">Ящики</h2>
            <p className="text-zinc-500">Испытай удачу!</p>
          </div>
          <Link
            href="/crates"
            className="hidden sm:flex items-center gap-2 text-sm text-cyan-400 hover:text-cyan-300 transition-colors"
          >
            Все ящики <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {crates.map((crate, i) => (
            <motion.div
              key={crate.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
            >
              <GlassCard glowColor={`${crate.color}15`} className="p-5 h-full flex flex-col">
                <div className="text-center mb-4">
                  <span className="text-4xl">{crate.icon}</span>
                  <h3 className="text-lg font-bold mt-2" style={{ color: crate.color }}>
                    {crate.name}
                  </h3>
                  <span className="text-xl font-bold text-white">{formatPrice(crate.price)}</span>
                </div>
                <div className="flex-1 space-y-1.5 mb-4">
                  {crate.rewards.slice(0, 4).map((r) => (
                    <div key={r.name} className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400 truncate mr-2">{r.name}</span>
                      <span
                        className="font-medium flex-shrink-0"
                        style={{ color: rarityColors[r.rarity] }}
                      >
                        {r.chance}%
                      </span>
                    </div>
                  ))}
                </div>
                <Link
                  href="/crates"
                  className="text-center text-xs py-2 rounded-lg transition-all"
                  style={{ background: `${crate.color}10`, color: crate.color }}
                >
                  Подробнее
                </Link>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </div>
    </SectionReveal>
  )
}
