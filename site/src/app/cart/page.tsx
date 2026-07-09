'use client'

import { motion } from 'framer-motion'
import PageTransition from '@/components/ui/PageTransition'
import { useCart } from '@/lib/cart-store'
import { formatPrice } from '@/lib/utils'
import { Trash2, Plus, Minus, ShoppingBag } from 'lucide-react'
import AnimatedButton from '@/components/ui/AnimatedButton'
import Link from 'next/link'

import { useState } from 'react'

export default function CartPage() {
  const { items, removeItem, updateQuantity, clearCart, totalPrice } = useCart()
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [checkoutMessage, setCheckoutMessage] = useState('')

  const handleCheckout = async () => {
    setIsCheckingOut(true)
    setCheckoutMessage('')
    try {
      const res = await fetch('/api/checkout/mock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ items }),
      })

      const data = await res.json()
      if (res.ok) {
        setCheckoutMessage('Оплата успешна! Товары выданы на сервере.')
        setTimeout(() => {
          clearCart()
        }, 3000)
      } else {
        setCheckoutMessage(data.error || 'Произошла ошибка при оплате')
      }
    } catch (err) {
      setCheckoutMessage('Ошибка сети. Попробуйте еще раз.')
    } finally {
      setIsCheckingOut(false)
    }
  }

  if (items.length === 0) {
    return (
      <PageTransition>
        <div className="pt-24 pb-16 px-4 min-h-[60vh] flex items-center justify-center">
          <div className="text-center">
            <ShoppingBag className="w-16 h-16 text-zinc-700 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-white mb-2">Корзина пуста</h1>
            <p className="text-zinc-500 mb-6">Добавьте товары из магазина</p>
            <Link href="/shop">
              <AnimatedButton variant="primary">Перейти в магазин</AnimatedButton>
            </Link>
          </div>
        </div>
      </PageTransition>
    )
  }

  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-3xl font-bold text-white">Корзина</h1>
            <button
              onClick={clearCart}
              className="text-sm text-zinc-500 hover:text-red-400 transition-colors"
            >
              Очистить
            </button>
          </div>

          <div className="space-y-3 mb-8">
            {items.map((item, i) => (
              <motion.div
                key={item.product.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                className="flex items-center gap-4 p-4 rounded-xl border border-white/[0.06] bg-white/[0.02]"
              >
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center"
                  style={{ background: `${item.product.color}15` }}
                >
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ background: item.product.color }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-white font-medium truncate">{item.product.name}</h3>
                  <p className="text-xs text-zinc-500 truncate">{item.product.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                    className="p-1.5 rounded-lg bg-white/5 text-zinc-400 hover:text-white transition-colors"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-sm text-white w-6 text-center">{item.quantity}</span>
                  <button
                    onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                    className="p-1.5 rounded-lg bg-white/5 text-zinc-400 hover:text-white transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <span className="text-white font-medium w-20 text-right">
                  {formatPrice(item.product.price * item.quantity)}
                </span>
                <button
                  onClick={() => removeItem(item.product.id)}
                  className="p-1.5 text-zinc-600 hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </motion.div>
            ))}
          </div>

          {/* Total */}
          <div className="p-6 rounded-xl border border-white/[0.06] bg-white/[0.02]">
            <div className="flex items-center justify-between mb-6">
              <span className="text-zinc-400">Итого</span>
              <span className="text-3xl font-bold text-white">{formatPrice(totalPrice)}</span>
            </div>
            <AnimatedButton
              variant="primary"
              className="w-full py-4 text-base"
              onClick={handleCheckout}
              disabled={isCheckingOut}
            >
              {isCheckingOut ? 'Обработка...' : 'Оплатить (Тестовый режим)'}
            </AnimatedButton>
            {checkoutMessage && (
              <div className="mt-4 text-center text-sm text-green-400">{checkoutMessage}</div>
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
