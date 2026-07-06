import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserOrRefresh, setTokenCookies } from '@/lib/auth';
import { redis } from '@/lib/redis';
import { query } from '@/lib/db';
import { products } from '@/lib/mock-data';
import { getClientIp } from '@/lib/ip';

export async function POST(req: NextRequest) {
  try {
    const { user, newTokens } = await getAuthenticatedUserOrRefresh(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const response = await handleCheckout(req, user);
    // Always attach rotated tokens when a refresh happened, regardless of the
    // business-logic status (e.g. 400 "insufficient balance"). Otherwise a user
    // whose access token expired mid-request would be silently logged out on
    // the next request because their old cookies point at an expired session.
    if (newTokens) {
      setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken);
    }
    return response;
  } catch (error) {
    console.error('Checkout Mock Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function handleCheckout(req: NextRequest, user: any) {
  const ip = getClientIp(req);
  const body = await req.json();
  const { items } = body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: 'Cart is empty' }, { status: 400 });
  }

  // 1. Calculate total cost based on server-side prices and validate server-side products
  const MAX_QUANTITY = 1000;
  let totalPrice = 0;
  for (const item of items) {
    if (!item || !item.product || typeof item.product.id !== 'string') {
      return NextResponse.json({ error: 'Неверные данные товара.' }, { status: 400 });
    }
    // Never trust client-supplied quantity: it must be a positive, safe integer
    // within a sane range. Otherwise negative/NaN/huge values could invert the
    // balance deduction or break item delivery.
    if (
      typeof item.quantity !== 'number' ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_QUANTITY
    ) {
      return NextResponse.json({ error: 'Неверное количество товара.' }, { status: 400 });
    }
    const serverProduct = products.find(p => p.id === item.product.id);
    if (!serverProduct) {
      return NextResponse.json({ error: `Товар не найден.` }, { status: 400 });
    }
    totalPrice += serverProduct.price * item.quantity;
  }

  // 2 & 3. Deduct balance from user atomically. This prevents race conditions.
  const updateRes = await query(
    'UPDATE users SET balance = balance - $1 WHERE id = $2 AND balance >= $1',
    [totalPrice, user.userId]
  );
  if (updateRes.rowCount === 0) {
    return NextResponse.json({ error: 'Недостаточно средств на балансе. Пожалуйста, пополните баланс.' }, { status: 400 });
  }

  // Generate commands for the minecraft server
  const commands: string[] = [];

  for (const item of items) {
    const serverProduct = products.find(p => p.id === item.product.id)!;
    
    // Support gift nickname in the cart item
    const targetNickname = item.nickname && typeof item.nickname === 'string' && item.nickname.trim().length > 0
      ? item.nickname.trim()
      : user.nickname;

    if (serverProduct.category === 'privilege') {
      commands.push(`lp user ${targetNickname} parent set ${serverProduct.id}`);
    } else if (serverProduct.category === 'key' || serverProduct.category === 'crate') {
      commands.push(`give ${targetNickname} diamond ${item.quantity}`);
    } else {
      commands.push(`broadcast ${targetNickname} купил ${serverProduct.name}!`);
    }
  }

  // Always add a nice broadcast message
  commands.push(`broadcast §aИгрок §b${user.nickname} §aуспешно приобрел товары на сайте!`);

  // Prepare JSON payload for RedisSubscriber (Java Plugin)
  const payload = {
    player: user.nickname,
    commands: commands
  };

  // Publish to the Redis channel
  await redis.publish('limyworld:deliveries', JSON.stringify(payload));

  // Log transaction
  await query(
    `INSERT INTO security_logs (user_id, action, ip_address, user_agent, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      user.userId,
      'purchase_completed',
      ip,
      req.headers.get('user-agent'),
      JSON.stringify({ items: items.map(i => ({ id: i.product.id, qty: i.quantity, recipient: i.nickname || user.nickname })), total: totalPrice })
    ]
  );

  return NextResponse.json({ success: true, message: 'Products delivered successfully' });
}
