'use client'

import { motion } from 'framer-motion'
import PageTransition from '@/components/ui/PageTransition'
import GlassCard from '@/components/ui/GlassCard'
import { serverRules } from '@/lib/mock-data'
import { AlertTriangle } from 'lucide-react'

export default function RulesPage() {
  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">Правила</h1>
            <p className="text-zinc-500">Ознакомьтесь с правилами сервера</p>
          </div>

          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-sm flex items-start gap-3 mb-8">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p>
              Незнание правил не освобождает от ответственности. Нарушение правил может привести к
              временному или перманентному бану.
            </p>
          </div>

          <div className="space-y-5">
            {serverRules.map((section, i) => (
              <motion.div
                key={section.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
              >
                <GlassCard className="p-6">
                  <h2 className="text-lg font-semibold text-white mb-4">{section.title}</h2>
                  <ul className="space-y-2">
                    {section.rules.map((rule) => (
                      <li key={rule} className="text-sm text-zinc-400 flex items-start gap-2">
                        <span className="mt-1.5 w-1 h-1 rounded-full bg-cyan-500 flex-shrink-0" />
                        {rule}
                      </li>
                    ))}
                  </ul>
                </GlassCard>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
