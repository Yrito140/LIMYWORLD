import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUserOrRefresh, setTokenCookies } from '@/lib/auth'
import { redis } from '@/lib/redis'
import { query } from '@/lib/db'
import { products } from '@/lib/mock-data'
import { getClientIp } from '@/lib/ip'

export async function POST(req: NextRequest) {
  try {
    const { user, newTokens } = await getAuthenticatedUserOrRefresh(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const response = await handleCheckout(req, user)
    if (newTokens && response.status === 200) {
      setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken)
    }
    return response
  } catch (error) {
    console.error('Checkout Mock Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

async function handleCheckout(req: NextRequest, user: any) {
  const ip = getClientIp(req)
  const body = await req.json()
  const { items } = body

  if (!items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: 'Cart is empty' }, { status: 400 })
  }

  // 1. Calculate total cost based on server-side prices and validate server-side products
  let totalPriceCents = 0
  for (const item of items) {
    if (!item || !item.product || typeof item.product.id !== 'string') {
      return NextResponse.json({ error: 'Неверные данные товара.' }, { status: 400 })
    }
    const serverProduct = products.find((p) => p.id === item.product.id)
    if (!serverProduct) {
      return NextResponse.json({ error: `Товар не найден.` }, { status: 400 })
    }
    totalPriceCents += Math.round(serverProduct.price * 100) * item.quantity
  }
  const totalPrice = totalPriceCents / 100

  // 2 & 3. Deduct balance from user atomically. This prevents race conditions.
  const updateRes = await query(
    'UPDATE users SET balance = balance - $1 WHERE id = $2 AND balance >= $1',
    [totalPrice, user.userId]
  )
  if (updateRes.rowCount === 0) {
    return NextResponse.json(
      { error: 'Недостаточно средств на балансе. Пожалуйста, пополните баланс.' },
      { status: 400 }
    )
  }

  // Generate commands for the minecraft server
  const commands: string[] = []
  const nicknameRegex = /^[A-Za-z0-9_]{3,16}$/

  for (const item of items) {
    const serverProduct = products.find((p) => p.id === item.product.id)!

    // Support gift nickname in the cart item
    const targetNickname =
      item.nickname && typeof item.nickname === 'string' && item.nickname.trim().length > 0
        ? item.nickname.trim()
        : user.nickname

    if (!nicknameRegex.test(targetNickname)) {
      // Refund balance before returning error
      await query('UPDATE users SET balance = balance + $1 WHERE id = $2', [
        totalPrice,
        user.userId,
      ])
      return NextResponse.json({ error: 'Неверный формат никнейма получателя.' }, { status: 400 })
    }

    if (serverProduct.category === 'privilege') {
      commands.push(`lp user ${targetNickname} parent set ${serverProduct.id}`)
    } else if (serverProduct.category === 'key' || serverProduct.category === 'crate') {
      commands.push(`give ${targetNickname} diamond ${item.quantity}`)
    } else {
      commands.push(`broadcast ${targetNickname} купил ${serverProduct.name}!`)
    }
  }

  // Always add a nice broadcast message
  commands.push(`broadcast §aИгрок §b${user.nickname} §aуспешно приобрел товары на сайте!`)

  // Prepare JSON payload for RedisSubscriber (Java Plugin)
  const payload = {
    player: user.nickname,
    commands: commands,
  }

  try {
    // Publish to the Redis channel
    await redis.publish('limyworld:deliveries', JSON.stringify(payload))
  } catch (redisError) {
    console.error('[Checkout Error] Redis delivery failed, rolling back balance:', redisError)
    // Refund the user's balance
    await query('UPDATE users SET balance = balance + $1 WHERE id = $2', [totalPrice, user.userId])
    return NextResponse.json(
      { error: 'Ошибка доставки товара. Баланс восстановлен. Пожалуйста, попробуйте позже.' },
      { status: 500 }
    )
  }

  // Log transaction
  await query(
    `INSERT INTO security_logs (user_id, action, ip_address, user_agent, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      user.userId,
      'purchase_completed',
      ip,
      req.headers.get('user-agent'),
      JSON.stringify({
        items: items.map((i) => ({
          id: i.product.id,
          qty: i.quantity,
          recipient: i.nickname || user.nickname,
        })),
        total: totalPrice,
      }),
    ]
  )

  return NextResponse.json({ success: true, message: 'Products delivered successfully' })
}
