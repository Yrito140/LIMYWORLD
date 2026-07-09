'use client'

import { motion } from 'framer-motion'
import { privileges } from '@/lib/mock-data'
import { formatPrice } from '@/lib/utils'
import GlassCard from '@/components/ui/GlassCard'
import PageTransition from '@/components/ui/PageTransition'
import { useCart } from '@/lib/cart-store'
import { ShoppingCart } from 'lucide-react'

export default function PrivilegesPage() {
  const { items, addItem, updateQuantity } = useCart()

  const handleAdd = (priv: (typeof privileges)[0]) => {
    addItem(
      {
        id: priv.id,
        name: priv.name,
        price: priv.price,
        category: 'privilege',
        description: priv.features.join(', '),
        color: priv.color,
        gradient: priv.gradient,
      },
      ''
    )
  }

  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">Привилегии</h1>
            <p className="text-zinc-500 max-w-lg mx-auto">
              Выберите привилегию и получите уникальные возможности на сервере
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {privileges
              .filter((p) => p.price > 0)
              .map((priv, i) => {
                const cartItem = items.find((item) => item.product.id === priv.id)
                return (
                  <motion.div
                    key={priv.id}
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: i * 0.08 }}
                  >
                    <GlassCard glowColor={`${priv.color}15`} className="p-5 h-full flex flex-col">
                      {priv.popular && (
                        <span className="self-end text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-medium mb-2">
                          ХИТ
                        </span>
                      )}
                      <div className="text-center mb-4">
                        <span className="text-3xl">{priv.icon}</span>
                        <h3 className="text-xl font-bold mt-2" style={{ color: priv.color }}>
                          {priv.name}
                        </h3>
                        <span className="text-2xl font-bold text-white">
                          {formatPrice(priv.price)}
                        </span>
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

                      {cartItem ? (
                        <div
                          className="flex items-center justify-between rounded-xl overflow-hidden border w-full py-1.5"
                          style={{ borderColor: `${priv.color}30`, background: `${priv.color}08` }}
                        >
                          <motion.button
                            whileHover={{ background: `${priv.color}15` }}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => updateQuantity(priv.id, cartItem.quantity - 1)}
                            className="px-4 py-1 text-lg font-medium transition-colors select-none"
                            style={{ color: priv.color }}
                          >
                            -
                          </motion.button>
                          <span className="px-2 py-1 text-sm font-semibold text-white min-w-[2rem] text-center select-none">
                            {cartItem.quantity}
                          </span>
                          <motion.button
                            whileHover={{ background: `${priv.color}15` }}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => updateQuantity(priv.id, cartItem.quantity + 1)}
                            className="px-4 py-1 text-lg font-medium transition-colors select-none"
                            style={{ color: priv.color }}
                          >
                            +
                          </motion.button>
                        </div>
                      ) : (
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => handleAdd(priv)}
                          className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-medium transition-all duration-300"
                          style={{
                            background: `${priv.color}15`,
                            color: priv.color,
                            border: `1px solid ${priv.color}30`,
                          }}
                        >
                          <ShoppingCart className="w-4 h-4" />+ В корзину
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
