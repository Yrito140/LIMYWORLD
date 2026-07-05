# Инструкция по запуску LIMYWORLD после исправлений

Мы выполнили полную настройку, перевод на русский язык и исправление критических ошибок согласно логам.

## 🛠 Что было сделано:

1. **База данных и окружение (.env):**
   * Создан корневой файл `.env` с паролями от PostgreSQL и Redis (`limyworld_secure_pass_2026` и `redis_secure_pass_2026`).
   * Обновлен `limyworld_bot/.env`, прописано корректное подключение к Redis с паролем.
   * *Примечание:* Docker Desktop на вашем компьютере сейчас выключен (ошибка `failed to connect to the docker API`). Пожалуйста, запустите Docker Desktop перед запуском сервера.

2. **Исправление краша Лобби-сервера:**
   * Удален поврежденный файл `lobby/world/data/raids.dat` (будет сгенерирован заново).
   * Поврежденный `lobby/world/level.dat` заменен на рабочий бэкап из `level.dat_old`.

3. **Очистка плагинов:**
   * Удален дубликат `LimyTownHelper-1.0.jar` из папки `survival/plugins/`.
   * Удалены дубликаты `ViaVersion` и `ViaBackwards` с прокси-сервера (по рекомендациям плагина SkinsRestorer они должны работать только на бэкенд серверах).

4. **Исправление Geyser-Velocity:**
   * Скачана и установлена последняя стабильная сборка `Geyser-Velocity.jar` с официального сайта разработчиков для исправления ошибки `NBTLegacyHoverEventSerializer` (несовместимости Kyori/Velocity).

5. **Перевод и Брендинг:**
   * Переведены оставшиеся сообщения плагина `LimboAuth` в `proxy/plugins/limboauth/config.yml` на русский язык с красивыми MiniMessage градиентами бренда **LIMYWORLD**.
   * Изменен префикс в игре на `<gradient:#55ff55:#55ffff>LIMYWORLD</gradient> <yellow>»</yellow>`.
   * Настроены кастомные русские MOTD-описания в `proxy/plugins/minimotd-velocity/main.conf` для отображения красивого градиентного статуса в списке серверов.

---

## 🚀 Что нужно сделать сейчас:

1. **Запустите Docker Desktop** на вашей системе Windows.
2. Просто запустите файл **`start.bat`** в корневой папке проекта.
   * Скрипт сам автоматически поднимет PostgreSQL и Redis через Docker, запустит Next.js сайт, WebSocket-сервер, Telegram-бота, прокси-сервер Velocity, Лобби и Выживание.
