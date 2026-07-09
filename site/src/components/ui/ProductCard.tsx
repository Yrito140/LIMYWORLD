'use client'

import { useRef } from 'react'
import { motion } from 'framer-motion'
import { useCart } from '@/lib/cart-store'
import { ShoppingCart } from 'lucide-react'
import { useMouseGlow } from '@/hooks/use-mouse-glow'
import { Product } from '@/types'
import { formatPrice } from '@/lib/utils'

interface ProductCardProps {
  product: Product
  onAdd?: (product: Product) => void
  index?: number
}

export default function ProductCard({ product, onAdd, index = 0 }: ProductCardProps) {
  const ref = useRef<HTMLDivElement>(null)
  const { position, isHovering } = useMouseGlow(ref)
  const { items, updateQuantity } = useCart()

  const cartItem = items.find((i) => i.product.id === product.id)

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay: index * 0.1 }}
      className="relative group rounded-2xl border border-white/[0.06] bg-white/[0.02] overflow-hidden transition-all duration-300 hover:border-white/[0.12]"
      style={{
        background: isHovering
          ? `radial-gradient(400px circle at ${position.x}px ${position.y}px, ${product.color}15, transparent 40%)`
          : undefined,
      }}
    >
      {/* Color accent bar */}
      <div
        className="h-1 w-full"
        style={{ background: `linear-gradient(to right, ${product.color}, transparent)` }}
      />

      <div className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
              {product.category === 'privilege'
                ? 'Привилегия'
                : product.category === 'crate'
                  ? 'Ящик'
                  : 'Ключ'}
            </span>
            <h3
              className="text-lg font-semibold text-white mt-0.5"
              style={{ color: product.color }}
            >
              {product.name}
            </h3>
          </div>
          {product.popular && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-medium">
              ХИТ
            </span>
          )}
        </div>

        <p className="text-sm text-zinc-500 line-clamp-2 mb-4 leading-relaxed">
          {product.description}
        </p>

        <div className="flex items-center justify-between">
          <span className="text-xl font-bold text-white">{formatPrice(product.price)}</span>
          {onAdd &&
            (cartItem ? (
              <div
                className="flex items-center rounded-xl overflow-hidden border"
                style={{ borderColor: `${product.color}30`, background: `${product.color}08` }}
              >
                <motion.button
                  whileHover={{ background: `${product.color}15` }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => updateQuantity(product.id, cartItem.quantity - 1)}
                  className="px-3 py-1.5 text-lg font-medium transition-colors select-none"
                  style={{ color: product.color }}
                >
                  -
                </motion.button>
                <span className="px-2 py-1.5 text-sm font-semibold text-white min-w-[1.8rem] text-center select-none">
                  {cartItem.quantity}
                </span>
                <motion.button
                  whileHover={{ background: `${product.color}15` }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => updateQuantity(product.id, cartItem.quantity + 1)}
                  className="px-3 py-1.5 text-lg font-medium transition-colors select-none"
                  style={{ color: product.color }}
                >
                  +
                </motion.button>
              </div>
            ) : (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => onAdd(product)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-300"
                style={{
                  background: `${product.color}15`,
                  color: product.color,
                  border: `1px solid ${product.color}30`,
                }}
              >
                <ShoppingCart className="w-4 h-4" />+ В корзину
              </motion.button>
            ))}
        </div>
      </div>
    </motion.div>
  )
}
