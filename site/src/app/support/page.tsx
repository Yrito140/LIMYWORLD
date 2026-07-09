'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import PageTransition from '@/components/ui/PageTransition'
import GlassCard from '@/components/ui/GlassCard'
import { faq } from '@/lib/mock-data'
import { MessageCircle, Send, Users, ChevronDown, HelpCircle } from 'lucide-react'

const contacts = [
  {
    icon: MessageCircle,
    name: 'Discord',
    desc: 'Основная площадка для общения',
    color: '#5865F2',
    link: 'https://discord.gg/limyworld',
  },
  {
    icon: Send,
    name: 'Telegram',
    desc: 'Быстрая связь с администрацией',
    color: '#229ED9',
    link: 'https://t.me/limyworld',
  },
  {
    icon: Users,
    name: 'VK',
    desc: 'Сообщество ВКонтакте',
    color: '#0077FF',
    link: 'https://vk.com/limyworld',
  },
]

function FAQItem({ item }: { item: (typeof faq)[0] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border border-white/[0.06] rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-4 text-left hover:bg-white/[0.02] transition-colors"
      >
        <span className="text-white text-sm font-medium pr-4">{item.question}</span>
        <ChevronDown
          className={`w-4 h-4 text-zinc-500 transition-transform duration-300 flex-shrink-0 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <p className="px-4 pb-4 text-sm text-zinc-400 leading-relaxed">{item.answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function SupportPage() {
  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">Поддержка</h1>
            <p className="text-zinc-500">Мы всегда готовы помочь</p>
          </div>

          {/* Contact cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-16">
            {contacts.map((c) => (
              <a key={c.name} href={c.link} target="_blank" rel="noopener noreferrer">
                <GlassCard
                  glowColor={`${c.color}15`}
                  className="p-6 text-center hover:scale-[1.02] transition-transform duration-300"
                >
                  <c.icon className="w-10 h-10 mx-auto mb-3" style={{ color: c.color }} />
                  <h3 className="text-lg font-semibold text-white mb-1">{c.name}</h3>
                  <p className="text-sm text-zinc-500">{c.desc}</p>
                </GlassCard>
              </a>
            ))}
          </div>

          {/* FAQ */}
          <div className="flex items-center gap-2 mb-6">
            <HelpCircle className="w-5 h-5 text-cyan-400" />
            <h2 className="text-2xl font-bold text-white">Часто задаваемые вопросы</h2>
          </div>
          <div className="space-y-3">
            {faq.map((item, i) => (
              <motion.div
                key={item.question}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
              >
                <FAQItem item={item} />
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
