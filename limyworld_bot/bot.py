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

logging.basicConfig(level=logging.INFO)

if TOKEN:
    bot = Bot(token=TOKEN)
else:
    bot = None
    logging.warning("BOT_TOKEN or TELEGRAM_BOT_TOKEN is not set in .env! Bot will not start.")
dp = Dispatcher()

pending_actions = {}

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
    text = message.text or "/start"
    parts = text.split(maxsplit=1)

    if len(parts) > 1:
        token = parts[1]
        user_id = await db.verify_telegram_token(token)
        if user_id:
            await db.link_telegram_id(user_id, message.from_user.id)
            await message.answer("Успешно! Ваш Telegram-аккаунт был привязан к профилю.", reply_markup=main_keyboard())
            return
        await message.answer("Ссылка для привязки устарела или недействительна.")

    user = await db.get_user_by_telegram_id(message.from_user.id)
    if user:
        await message.answer(f"Добро пожаловать обратно, {user['nickname']}!", reply_markup=main_keyboard())
    else:
        await message.answer(
            "Привет! Я официальный бот **LIMYWORLD**.\n\n"
            "Ваш аккаунт ещё не привязан. Чтобы привязать аккаунт, зайдите на сайт "
            "или в игру, выберите 'Привязка Telegram' и введите этот ID:\n\n"
            f"`{message.from_user.id}`\n\nИли авторизуйтесь на сайте и нажмите кнопку 'Привязать Telegram' в настройках.",
            parse_mode="Markdown"
        )


@dp.callback_query(F.data == "profile")
async def show_profile(callback: types.CallbackQuery):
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
    user = await db.get_user_by_telegram_id(callback.from_user.id)
    if not user:
        await callback.answer("Аккаунт не привязан!", show_alert=True)
        return

    email = user['email']
    if not email or email.endswith('@placeholder.local'):
        await callback.answer("У вас не привязан email на сайте. Привяжите email в личном кабинете.", show_alert=True)
        return

    code = f"{random.randint(100000, 999999)}"
    enable = callback.data == "enable_2fa"

    sent = await send_otp_email(email, user['nickname'], code)
    if not sent:
        await callback.answer("Не удалось отправить код подтверждения на почту.", show_alert=True)
        return

    pending_actions[callback.from_user.id] = {
        'code': code,
        'enable': enable,
        'expires_at': time.time() + 300,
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
    tg_id = message.from_user.id
    if tg_id not in pending_actions:
        return

    action = pending_actions[tg_id]
    if time.time() > action['expires_at']:
        del pending_actions[tg_id]
        await message.answer("Время действия кода истекло. Пожалуйста, попробуйте ещё раз.")
        return

    if message.text.strip() == action['code']:
        user = await db.get_user_by_telegram_id(tg_id)
        if user:
            await db.toggle_2fa(user['id'], action['enable'])
            await message.answer(
                f"Двухфакторная защита успешно {'включена' if action['enable'] else 'выключена'}!",
                reply_markup=main_keyboard()
            )
        del pending_actions[tg_id]
    else:
        await message.answer("Неверный код. Пожалуйста, попробуйте ещё раз:")


@dp.callback_query(F.data.startswith("auth_"))
async def auth_callback_handler(callback: types.CallbackQuery):
    parts = callback.data.split(":")
    action = parts[0]
    player = parts[1]

    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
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
        await r.close()
    except Exception as e:
        logging.error(f"Error publishing callback confirmation: {e}")
        await callback.answer("Ошибка при обработке запроса. Попробуйте еще раз.", show_alert=True)
    await callback.answer()


async def redis_listener():
    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
    try:
        r = aioredis.from_url(redis_url)
        pubsub = r.pubsub()
        await pubsub.subscribe("limyworld:bot_messages")
        logging.info("Subscribed to limyworld:bot_messages")

        async for message in pubsub.listen():
            if message["type"] == "message":
                try:
                    data = json.loads(message["data"])
                    telegram_id = data.get("telegram_id")
                    
                    if not telegram_id or not bot:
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
        logging.error(f"Redis connection failed: {e}")


async def main():
    if not bot:
        return
    logging.info("Starting Telegram Bot...")
    asyncio.create_task(redis_listener())
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
