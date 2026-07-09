'use client'

import { motion } from 'framer-motion'
import { keys, crates } from '@/lib/mock-data'
import { formatPrice } from '@/lib/utils'
import GlassCard from '@/components/ui/GlassCard'
import PageTransition from '@/components/ui/PageTransition'
import { useCart } from '@/lib/cart-store'
import { ShoppingCart, Key, Plus } from 'lucide-react'

export default function KeysPage() {
  const { items, addItem, updateQuantity } = useCart()

  const handleAdd = (key: (typeof keys)[0]) => {
    const crate = crates.find((c) => c.id === key.crateId)
    addItem(
      {
        id: key.id,
        name: key.name,
        price: key.price,
        category: 'key',
        description: `Ключ для ${crate?.name || 'ящика'} x${key.amount}`,
        color: key.color,
        gradient: key.gradient,
      },
      ''
    )
  }

  // Group by crate
  const grouped = crates.map((c) => ({
    crate: c,
    keys: keys.filter((k) => k.crateId === c.id),
  }))

  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">Ключи</h1>
            <p className="text-zinc-500 max-w-lg mx-auto">Приобретайте ключи для открытия ящиков</p>
          </div>

          <div className="space-y-8">
            {grouped.map(({ crate, keys: crateKeys }, gi) => (
              <motion.div
                key={crate.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: gi * 0.1 }}
              >
                <h2
                  className="text-lg font-semibold mb-4 flex items-center gap-2"
                  style={{ color: crate.color }}
                >
                  <span>{crate.icon}</span> {crate.name}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {crateKeys.map((key, i) => {
                    const cartItem = items.find((item) => item.product.id === key.id)
                    return (
                      <GlassCard
                        key={key.id}
                        glowColor={`${key.color}15`}
                        className="p-5 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-4">
                          <div
                            className="w-12 h-12 rounded-xl flex items-center justify-center"
                            style={{ background: `${key.color}15` }}
                          >
                            <Key className="w-6 h-6" style={{ color: key.color }} />
                          </div>
                          <div>
                            <h3 className="text-white font-medium">{key.name}</h3>
                            <p className="text-sm text-zinc-500">
                              x{key.amount} {key.amount > 1 ? 'ключей' : 'ключ'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="text-xl font-bold text-white">
                            {formatPrice(key.price)}
                          </span>
                          {cartItem ? (
                            <div
                              className="flex items-center rounded-xl overflow-hidden border"
                              style={{
                                borderColor: `${key.color}30`,
                                background: `${key.color}08`,
                              }}
                            >
                              <button
                                onClick={() => updateQuantity(key.id, cartItem.quantity - 1)}
                                className="px-2.5 py-1.5 text-sm font-medium transition-colors select-none"
                                style={{ color: key.color }}
                              >
                                -
                              </button>
                              <span className="px-1 text-xs font-semibold text-white min-w-[1.2rem] text-center select-none">
                                {cartItem.quantity}
                              </span>
                              <button
                                onClick={() => updateQuantity(key.id, cartItem.quantity + 1)}
                                className="px-2.5 py-1.5 text-sm font-medium transition-colors select-none"
                                style={{ color: key.color }}
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => handleAdd(key)}
                              className="p-2.5 rounded-xl transition-all duration-300 flex items-center gap-1"
                              style={{
                                background: `${key.color}15`,
                                color: key.color,
                                border: `1px solid ${key.color}30`,
                              }}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <ShoppingCart className="w-4 h-4" />
                            </motion.button>
                          )}
                        </div>
                      </GlassCard>
                    )
                  })}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
