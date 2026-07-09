import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asyncio
import logging
import random
import time
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from aiogram import Bot, Dispatcher, types, F
from aiogram.filters import Command
from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton
from dotenv import load_dotenv
from pathlib import Path
import database as db
import redis.asyncio as aioredis
import json

load_dotenv(Path(__file__).parent / '.env')

TOKEN = os.getenv("BOT_TOKEN") or os.getenv("TELEGRAM_BOT_TOKEN")

class SanitizedFormatter(logging.Formatter):
    def format(self, record):
        s = super().format(record)
        return s.replace('\n', ' ').replace('\r', ' ')

handler = logging.StreamHandler()
handler.setFormatter(SanitizedFormatter('%(levelname)s:%(name)s:%(message)s'))
logging.basicConfig(level=logging.INFO, handlers=[handler])

if not TOKEN:
    logging.error("BOT_TOKEN or TELEGRAM_BOT_TOKEN is not set in .env! Bot will not start.")
    sys.exit(1)

import re
if not re.match(r"^\d+:[\w-]{35}$", TOKEN):
    logging.error("Invalid BOT_TOKEN format! Bot will not start.")
    sys.exit(1)

bot = Bot(token=TOKEN)
dp = Dispatcher()

# Thread-safe storage for pending actions with lock
pending_actions = {}
pending_actions_lock = asyncio.Lock()

# Constants for security limits
MAX_PENDING_ACTIONS = 1000
PENDING_ACTION_TTL = 300  # 5 minutes
OTP_RATE_LIMIT = 3  # Max OTP requests per hour per user
OTP_RATE_WINDOW = 3600  # 1 hour in seconds


async def check_otp_rate_limit(user_id: int) -> bool:
    """Check if user has exceeded OTP rate limit (3 requests per hour)."""
    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
    r = None
    try:
        r = aioredis.from_url(redis_url)
        key = f"otp_rate_limit:{user_id}"
        current = await r.get(key)
        if current and int(current) >= OTP_RATE_LIMIT:
            return False
        if current:
            await r.incr(key)
        else:
            await r.setex(key, OTP_RATE_WINDOW, 1)
        return True
    except Exception as e:
        logging.error(f"Redis rate limit check failed (fail-closed): {e}")
        return False  # Block OTP on Redis failure (fail-closed)
    finally:
        if r:
            try:
                await r.close()
            except Exception:
                pass


def _cleanup_expired_pending_actions():
    """Remove expired entries from pending_actions to prevent memory leak."""
    current_time = time.time()
    expired_keys = [
        k for k, v in pending_actions.items()
        if current_time > v.get('expires_at', 0)
    ]
    for k in expired_keys:
        del pending_actions[k]
    return len(expired_keys)

async def send_otp_email(email: str, nickname: str, code: str):
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    try:
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
    except ValueError:
        smtp_port = 587
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASS", "")
    email_from = os.getenv("EMAIL_FROM", "noreply@limyworld.ru")

    if not smtp_user or not smtp_pass:
        logging.warning("SMTP credentials not set. Cannot send OTP email.")
        return False

    msg = MIMEMultipart()
    msg['From'] = email_from
    msg['To'] = email
    msg['Subject'] = "Подтверждение изменения 2FA - LIMYWORLD"

    body = f"""
    <html>
      <body style="background-color: #050505; color: #ffffff; padding: 40px; font-family: sans-serif; text-align: center;">
        <h1 style="color: #22d3ee;">Подтверждение 2FA</h1>
        <p style="font-size: 16px; color: #a1a1aa;">
          Приветствуем, {nickname}!<br>
          Был получен запрос на изменение настроек двухфакторной аутентификации через Telegram-бота.<br>
          Код подтверждения:
        </p>
        <div style="font-size: 32px; font-weight: bold; color: #22d3ee; margin: 20px 0; letter-spacing: 5px;">
          {code}
        </div>
        <p style="font-size: 12px; color: #52525b;">
          Код действителен в течение 5 минут. Если вы не запрашивали этот код, проигнорируйте это сообщение.
        </p>
      </body>
    </html>
    """
    msg.attach(MIMEText(body, 'html', 'utf-8'))

    try:
        def _send():
            use_ssl = smtp_port == 465
            if use_ssl:
                server = smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=10)
            else:
                server = smtplib.SMTP(smtp_host, smtp_port, timeout=10)
                server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(email_from, email, msg.as_string())
            server.quit()

        await asyncio.get_running_loop().run_in_executor(None, _send)
        return True
    except Exception as e:
        logging.error(f"Failed to send email: {e}")
        return False


def main_keyboard():
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="Мой персонаж", callback_data="profile")],
        [InlineKeyboardButton(text="Безопасность (2FA)", callback_data="security")]
    ])


@dp.message(Command("start"))
async def cmd_start(message: types.Message):
    # Validate that this is a private message from a real user, not a group
    if message.chat.type != 'private':
        await message.answer("Этот бот работает только в личных сообщениях.")
        return
    
    # Validate Telegram ID is present and valid
    if not message.from_user or not message.from_user.id:
        await message.answer("Ошибка: не удалось определить ваш Telegram ID.")
        return
    
    tg_user_id = message.from_user.id
    
    text = message.text or "/start"
    parts = text.split(maxsplit=1)

    if len(parts) > 1:
        token = parts[1]
        user_id = await db.verify_telegram_token(token)
        if user_id:
            await db.link_telegram_id(user_id, tg_user_id)
            await message.answer("Успешно! Ваш Telegram-аккаунт был привязан к профилю.", reply_markup=main_keyboard())
            return
        await message.answer("Ссылка для привязки устарела или недействительна.")

    user = await db.get_user_by_telegram_id(tg_user_id)
    if user:
        await message.answer(f"Добро пожаловать обратно, {user['nickname']}!", reply_markup=main_keyboard())
    else:
        await message.answer(
            "Привет! Я официальный бот **LIMYWORLD**.\n\n"
            "Ваш аккаунт ещё не привязан. Чтобы привязать аккаунт, зайдите на сайт "
            "или в игру, выберите 'Привязка Telegram' и введите этот ID:\n\n"
            f"`{tg_user_id}`\n\nИли авторизуйтесь на сайте и нажмите кнопку 'Привязать Telegram' в настройках.",
            parse_mode="Markdown"
        )


@dp.callback_query(F.data == "profile")
async def show_profile(callback: types.CallbackQuery):
    # Validate private chat
    if callback.message and hasattr(callback.message, 'chat') and callback.message.chat.type != 'private':
        await callback.answer("Этот бот работает только в личных сообщениях.", show_alert=True)
        return
    
    if not callback.from_user or not callback.from_user.id:
        await callback.answer("Ошибка идентификации пользователя.", show_alert=True)
        return
    
    user = await db.get_user_by_telegram_id(callback.from_user.id)
    if not user:
        await callback.answer("Аккаунт не привязан!", show_alert=True)
        return

    text = (
        f"**Профиль: {user['nickname']}**\n\n"
        f"Баланс: {user['balance']}\n"
        f"Наиграно: {user['playtime'] // 3600} часов\n"
        f"K/D: {user['kills']} / {user['deaths']}\n"
        f"Привилегия: {user['rank'].capitalize()}"
    )
    await callback.message.edit_text(text, reply_markup=main_keyboard(), parse_mode="Markdown")


@dp.callback_query(F.data == "security")
async def show_security(callback: types.CallbackQuery):
    # Validate private chat
    if callback.message and hasattr(callback.message, 'chat') and callback.message.chat.type != 'private':
        await callback.answer("Этот бот работает только в личных сообщениях.", show_alert=True)
        return
    
    if not callback.from_user or not callback.from_user.id:
        await callback.answer("Ошибка идентификации пользователя.", show_alert=True)
        return
    
    user = await db.get_user_by_telegram_id(callback.from_user.id)
    if not user:
        await callback.answer("Аккаунт не привязан!", show_alert=True)
        return

    status = "Включена" if user['two_factor_enabled'] else "Выключена"
    action = "disable_2fa" if user['two_factor_enabled'] else "enable_2fa"
    btn_text = "Выключить 2FA" if user['two_factor_enabled'] else "Включить 2FA"

    keyboard = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text=btn_text, callback_data=action)],
        [InlineKeyboardButton(text="Назад", callback_data="back_main")]
    ])

    await callback.message.edit_text(
        f"**Настройки безопасности**\n\nТекущий статус 2FA: {status}",
        reply_markup=keyboard,
        parse_mode="Markdown"
    )


@dp.callback_query(F.data == "back_main")
async def back_main(callback: types.CallbackQuery):
    await callback.message.edit_text("Главное меню:", reply_markup=main_keyboard())


@dp.callback_query(F.data.in_(["enable_2fa", "disable_2fa"]))
async def toggle_2fa_handler(callback: types.CallbackQuery):
    # Validate private chat
    if callback.message and hasattr(callback.message, 'chat') and callback.message.chat.type != 'private':
        await callback.answer("Этот бот работает только в личных сообщениях.", show_alert=True)
        return
    
    if not callback.from_user or not callback.from_user.id:
        await callback.answer("Ошибка идентификации пользователя.", show_alert=True)
        return
    
    user = await db.get_user_by_telegram_id(callback.from_user.id)
    if not user:
        await callback.answer("Аккаунт не привязан!", show_alert=True)
        return

    email = user['email']
    if not email or email.endswith('@placeholder.local'):
        await callback.answer("У вас не привязан email на сайте. Привяжите email в личном кабинете.", show_alert=True)
        return

    # Check OTP rate limit (3 requests per hour)
    if not await check_otp_rate_limit(user['id']):
        await callback.answer("Слишком много запросов кода. Попробуйте через час.", show_alert=True)
        return

    code = f"{random.randint(100000, 999999)}"
    enable = callback.data == "enable_2fa"

    sent = await send_otp_email(email, user['nickname'], code)
    if not sent:
        await callback.answer("Не удалось отправить код подтверждения на почту.", show_alert=True)
        return

    # Thread-safe update of pending_actions with cleanup
    async with pending_actions_lock:
        # Cleanup expired entries
        _cleanup_expired_pending_actions()
        
        # Check limit to prevent memory exhaustion
        if len(pending_actions) >= MAX_PENDING_ACTIONS:
            await callback.answer("Слишком много активных запросов. Попробуйте позже.", show_alert=True)
            return
        
        pending_actions[callback.from_user.id] = {
            'code': code,
            'enable': enable,
            'expires_at': time.time() + PENDING_ACTION_TTL,
        }

    masked_email = f"{email[:3]}***{email[email.find('@'):]}" if '@' in email else '***'
    await callback.message.answer(
        f"На вашу почту `{masked_email}` отправлен код подтверждения.\n"
        "Пожалуйста, введите этот 6-значный код в чат:",
        parse_mode="Markdown"
    )
    await callback.answer()


@dp.message(F.text.regexp(r"^\d{6}$"))
async def verify_otp_handler(message: types.Message):
    # Validate private chat
    if message.chat.type != 'private':
        return
    
    if not message.from_user or not message.from_user.id:
        return
    
    tg_id = message.from_user.id
    
    # Thread-safe access to pending_actions
    async with pending_actions_lock:
        if tg_id not in pending_actions:
            return
        action = pending_actions[tg_id]
        
        if time.time() > action['expires_at']:
            del pending_actions[tg_id]
            await message.answer("Время действия кода истекло. Пожалуйста, попробуйте ещё раз.")
            return

        if message.text.strip() == action['code']:
            del pending_actions[tg_id]
        else:
            await message.answer("Неверный код. Пожалуйста, попробуйте ещё раз:")
            return
    
    # Action was verified, proceed with DB update
    user = await db.get_user_by_telegram_id(tg_id)
    if user:
        await db.toggle_2fa(user['id'], action['enable'])
        await message.answer(
            f"Двухфакторная защита успешно {'включена' if action['enable'] else 'выключена'}!",
            reply_markup=main_keyboard()
        )


@dp.callback_query(F.data.startswith("auth_"))
async def auth_callback_handler(callback: types.CallbackQuery):
    parts = callback.data.split(":")
    action = parts[0]
    player = parts[1]

    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
    r = None
    try:
        r = aioredis.from_url(redis_url)
        if action == "auth_approve":
            payload = {"player": player, "status": "approved"}
            await r.publish("limyworld:auth_confirmations", json.dumps(payload))
            await callback.message.edit_text(
                f"✅ **Вход подтвержден** для игрока `{player}`.",
                reply_markup=None
            )
        elif action == "auth_deny":
            payload = {"player": player, "status": "denied"}
            await r.publish("limyworld:auth_confirmations", json.dumps(payload))
            await callback.message.edit_text(
                f"❌ **Вход отклонен** для игрока `{player}`.",
                reply_markup=None
            )
    except Exception as e:
        logging.error(f"Error publishing callback confirmation: {e}")
        await callback.answer("Ошибка при обработке запроса. Попробуйте еще раз.", show_alert=True)
    finally:
        if r:
            try:
                await r.close()
            except Exception:
                pass
    await callback.answer()


async def redis_listener():
    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
    backoff = 1
    while True:
        r = None
        try:
            r = aioredis.from_url(redis_url)
            pubsub = r.pubsub()
            await pubsub.subscribe("limyworld:bot_messages")
            logging.info("Subscribed to limyworld:bot_messages")
            backoff = 1  # Reset backoff on successful connection

            async for message in pubsub.listen():
                if message["type"] == "message":
                    try:
                        data = json.loads(message["data"])
                        telegram_id = data.get("telegram_id")
                        
                        # Validate telegram_id is a valid integer (not a group ID)
                        if not telegram_id or not bot:
                            continue
                        
                        # Ensure telegram_id is a positive integer (user IDs are positive, group IDs are negative)
                        try:
                            tg_id_int = int(telegram_id)
                            if tg_id_int <= 0:
                                logging.warning(f"Invalid telegram_id (group/channel): {telegram_id}")
                                continue
                        except (ValueError, TypeError):
                            logging.warning(f"Invalid telegram_id format: {telegram_id}")
                            continue
                            
                        msg_type = data.get("type")
                        if msg_type == "2fa_request":
                            player = data.get("player")
                            ip = data.get("ip")
                            code = data.get("code")
                            last_ip = data.get("last_ip")
                            
                            text = (
                                f"⚡️ **Попытка входа в аккаунт!**\n\n"
                                f"👤 Никнейм: `{player}`\n"
                                f"🌐 IP-адрес: `{ip}`\n"
                            )
                            if last_ip and last_ip != ip:
                                text += f"⚠️ **Внимание:** Этот IP отличается от вашего последнего входа (`{last_ip}`)!\n"
                            text += f"\n🔑 Код для ручного входа: `{code}`\n\nВы хотите подтвердить этот вход?"
                            
                            keyboard = InlineKeyboardMarkup(inline_keyboard=[
                                [
                                    InlineKeyboardButton(text="✅ Подтвердить", callback_data=f"auth_approve:{player}"),
                                    InlineKeyboardButton(text="❌ Отклонить", callback_data=f"auth_deny:{player}")
                                ]
                            ])
                            await bot.send_message(chat_id=telegram_id, text=text, reply_markup=keyboard, parse_mode="Markdown")
                        else:
                            text = data.get("text")
                            if text:
                                await bot.send_message(chat_id=telegram_id, text=text, parse_mode="Markdown")
                    except Exception as e:
                        logging.error(f"Error processing redis message: {e}")
        except Exception as e:
            logging.error(f"Redis connection failed: {e}. Reconnecting in {backoff}s...")
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 30)
        finally:
            if r:
                try:
                    await r.close()
                except Exception:
                    pass


async def main():
    if not bot:
        return
    logging.info("Starting Telegram Bot...")
    asyncio.create_task(redis_listener())
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
