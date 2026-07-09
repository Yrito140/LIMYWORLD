import Link from 'next/link'
import { Gamepad2 } from 'lucide-react'

const footerLinks = [
  {
    title: 'Магазин',
    links: [
      { href: '/privileges', label: 'Привилегии' },
      { href: '/crates', label: 'Ящики' },
      { href: '/keys', label: 'Ключи' },
      { href: '/shop', label: 'Все товары' },
    ],
  },
  {
    title: 'Информация',
    links: [
      { href: '/about', label: 'О сервере' },
      { href: '/rules', label: 'Правила' },
      { href: '/support', label: 'Поддержка' },
      { href: '/donate', label: 'Донат' },
    ],
  },
  {
    title: 'Сообщество',
    links: [
      { href: 'https://discord.gg/limyworld', label: 'Discord' },
      { href: 'https://t.me/limyworld', label: 'Telegram' },
      { href: 'https://vk.com/limyworld', label: 'VK' },
    ],
  },
]

export default function Footer() {
  return (
    <footer className="bg-[#050505] border-t border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Brand */}
          <div>
            <Link href="/" className="flex items-center gap-2 mb-4">
              <Gamepad2 className="w-6 h-6 text-cyan-400" />
              <span className="text-lg font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
                LIMYWORLD
              </span>
            </Link>
            <p className="text-sm text-zinc-500 leading-relaxed">
              Лучший Minecraft сервер с уникальными возможностями и дружным сообществом.
            </p>
            <p className="text-sm text-zinc-600 mt-3">play.limyworld.ru</p>
          </div>

          {footerLinks.map((group) => (
            <div key={group.title}>
              <h4 className="text-sm font-semibold text-white mb-4">{group.title}</h4>
              <ul className="space-y-2">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-zinc-600">
            © {new Date().getFullYear()} LIMYWORLD. Все права защищены.
          </p>
          <p className="text-xs text-zinc-600">Minecraft — торговая марка Mojang AB.</p>
        </div>
      </div>
    </footer>
  )
}
