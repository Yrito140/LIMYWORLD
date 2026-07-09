'use client'

import { motion } from 'framer-motion'
import { crates } from '@/lib/mock-data'
import { formatPrice } from '@/lib/utils'
import GlassCard from '@/components/ui/GlassCard'
import PageTransition from '@/components/ui/PageTransition'
import { useCart } from '@/lib/cart-store'
import { ShoppingCart } from 'lucide-react'

const rarityColors: Record<string, string> = {
  common: '#9CA3AF',
  uncommon: '#22C55E',
  rare: '#3B82F6',
  epic: '#8B5CF6',
  legendary: '#F59E0B',
}

const rarityNames: Record<string, string> = {
  common: 'Обычный',
  uncommon: 'Необычный',
  rare: 'Редкий',
  epic: 'Эпический',
  legendary: 'Легендарный',
}

export default function CratesPage() {
  const { items, addItem, updateQuantity } = useCart()

  const handleAdd = (crate: (typeof crates)[0]) => {
    addItem(
      {
        id: crate.id,
        name: crate.name,
        price: crate.price,
        category: 'crate',
        description: crate.description,
        color: crate.color,
        gradient: crate.gradient,
      },
      ''
    )
  }

  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">Ящики</h1>
            <p className="text-zinc-500 max-w-lg mx-auto">
              Открывай ящики и получай уникальные награды
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {crates.map((crate, i) => {
              const cartItem = items.find((item) => item.product.id === crate.id)
              return (
                <motion.div
                  key={crate.id}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                >
                  <GlassCard glowColor={`${crate.color}15`} className="p-6 h-full">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <span className="text-4xl">{crate.icon}</span>
                        <div>
                          <h3 className="text-xl font-bold" style={{ color: crate.color }}>
                            {crate.name}
                          </h3>
                          <p className="text-sm text-zinc-500">{crate.description}</p>
                        </div>
                      </div>
                      <span className="text-2xl font-bold text-white">
                        {formatPrice(crate.price)}
                      </span>
                    </div>

                    <div className="space-y-2 mb-5">
                      <p className="text-xs text-zinc-600 uppercase tracking-wider font-medium">
                        Награды
                      </p>
                      {crate.rewards.map((r) => (
                        <div
                          key={r.name}
                          className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-white/[0.02]"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ background: rarityColors[r.rarity] }}
                            />
                            <span className="text-sm text-zinc-300">{r.name}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs" style={{ color: rarityColors[r.rarity] }}>
                              {rarityNames[r.rarity]}
                            </span>
                            <span className="text-xs text-zinc-500">{r.chance}%</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {cartItem ? (
                      <div
                        className="flex items-center justify-between rounded-xl overflow-hidden border w-full py-1.5"
                        style={{ borderColor: `${crate.color}30`, background: `${crate.color}08` }}
                      >
                        <motion.button
                          whileHover={{ background: `${crate.color}15` }}
                          whileTap={{ scale: 0.9 }}
                          onClick={() => updateQuantity(crate.id, cartItem.quantity - 1)}
                          className="px-4 py-1 text-lg font-medium transition-colors select-none"
                          style={{ color: crate.color }}
                        >
                          -
                        </motion.button>
                        <span className="px-2 py-1 text-sm font-semibold text-white min-w-[2rem] text-center select-none">
                          {cartItem.quantity}
                        </span>
                        <motion.button
                          whileHover={{ background: `${crate.color}15` }}
                          whileTap={{ scale: 0.9 }}
                          onClick={() => updateQuantity(crate.id, cartItem.quantity + 1)}
                          className="px-4 py-1 text-lg font-medium transition-colors select-none"
                          style={{ color: crate.color }}
                        >
                          +
                        </motion.button>
                      </div>
                    ) : (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleAdd(crate)}
                        className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-medium transition-all duration-300"
                        style={{
                          background: `${crate.color}15`,
                          color: crate.color,
                          border: `1px solid ${crate.color}30`,
                        }}
                      >
                        <ShoppingCart className="w-4 h-4" />+ Купить
                      </motion.button>
                    )}
                  </GlassCard>
                </motion.div>
              )
            })}
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
