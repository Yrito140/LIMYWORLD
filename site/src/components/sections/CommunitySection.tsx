'use client'

import SectionReveal from '@/components/ui/SectionReveal'
import GlassCard from '@/components/ui/GlassCard'
import { MessageCircle, Send, Users } from 'lucide-react'

const communities = [
  {
    icon: MessageCircle,
    name: 'Discord',
    desc: 'Общайся с игроками',
    members: '5,200+',
    color: '#5865F2',
    link: 'https://discord.gg/limyworld',
  },
  {
    icon: Send,
    name: 'Telegram',
    desc: 'Новости и обновления',
    members: '3,100+',
    color: '#229ED9',
    link: 'https://t.me/limyworld',
  },
  {
    icon: Users,
    name: 'VK',
    desc: 'Сообщество ВКонтакте',
    members: '8,400+',
    color: '#0077FF',
    link: 'https://vk.com/limyworld',
  },
]

export default function CommunitySection() {
  return (
    <SectionReveal className="py-24 px-4">
      <div className="max-w-4xl mx-auto text-center">
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Наше сообщество</h2>
        <p className="text-zinc-500 mb-12 max-w-lg mx-auto">Присоединяйся к тысячам игроков</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {communities.map((c) => (
            <a key={c.name} href={c.link} target="_blank" rel="noopener noreferrer">
              <GlassCard
                glowColor={`${c.color}15`}
                className="p-6 text-center hover:scale-[1.02] transition-transform duration-300"
              >
                <c.icon className="w-10 h-10 mx-auto mb-3" style={{ color: c.color }} />
                <h3 className="text-lg font-semibold text-white mb-1">{c.name}</h3>
                <p className="text-sm text-zinc-500 mb-3">{c.desc}</p>
                <span className="text-sm font-medium" style={{ color: c.color }}>
                  {c.members} участников
                </span>
              </GlassCard>
            </a>
          ))}
        </div>
      </div>
    </SectionReveal>
  )
}
