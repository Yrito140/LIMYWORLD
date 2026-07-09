# Промпт для настройки проекта LIMYWORLD

Скопируйте и отправьте этот промпт другой нейросети (например, Claude 3.5 Sonnet, ChatGPT-4o или Gemini), чтобы она помогла вам настроить все плагины, исправить ошибки и перевести интерфейсы.

---

```markdown
Привет! Ты — эксперт по настройке и администрированию Minecraft серверов, баз данных и веб-приложений. 
Мне нужно, чтобы ты помог полностью настроить и перевести на русский язык проект игрового сервера под названием **LIMYWORLD**.
Проект имеет следующую структуру:
1. **Сайт (Next.js)** в папке `site/` (работает с PostgreSQL и падает на SQLite при ошибках, а также имеет WebSocket-сервер).
2. **Telegram-бот** в папке `limyworld_bot/` на Python.
3. **Minecraft Прокси (Velocity)** в папке `limyworldstart/proxy/`.
4. **Лобби сервер (Purpur 1.20.1)** в папке `limyworldstart/lobby/`.
5. **Выживание/Геополитика (Purpur 1.20.1)** в папке `limyworldstart/survival/`.
6. **Docker-контейнеры (PostgreSQL и Redis)** через `docker-compose.yml` в корне.

Ниже приведён подробный разбор ошибок по логам и список задач, которые тебе нужно выполнить.

---

### 1. АНАЛИЗ ЛОГОВ И ОШИБОК

#### А. Ошибки подключения к Redis и PostgreSQL (Сайт, Бот, Плагины)
* **Симптомы:** 
  - Лог `site/ws.log` забит ошибками `ECONNREFUSED 127.0.0.1:6379`.
  - В `ws.log` пишется: `[WS-DB] PostgreSQL query failed, switching to SQLite`.
  - Лог `survival/logs/latest.log` бесконечно спамит ошибками подключения к Redis: `JedisConnectionException: Failed to connect to any host resolved for DNS name`.
* **Причина:** В корне проекта отсутствует файл `.env`. Из-за этого `docker compose` при запуске через `start.bat` не получает переменные `${POSTGRES_PASSWORD}` и `${REDIS_PASSWORD}`, контейнеры либо не запускаются, либо запускаются неверно. Также в `limyworld_bot/.env` указан `REDIS_URL=redis://localhost:6379` без пароля, в то время как сайт в `site/.env` пытается подключиться с паролем `redis_secure_pass_2026`.

#### Б. Краш сервера Лобби (Lobby)
* **Симптомы:** Сервер Лобби не запускается и сразу выключается.
* **Лог ошибки (`lobby/logs/latest.log`):**
  ```
  [Server thread/ERROR]: Error loading saved data: raids
  java.io.IOException: Root tag must be a named compound tag
  ...
  Caused by: java.io.IOException: Invalid tag id: 16
  ```
* **Причина:** Файлы данных мира (`lobby/world/data/raids.dat` и `lobby/world/level.dat`) повреждены (битые NBT-теги после некорректного завершения работы сервера).

#### В. Дубликаты плагинов на сервере Выживания (Survival)
* **Лог ошибки (`survival/logs/latest.log`):**
  ```
  [Server thread/ERROR]: [ModernPluginLoadingStrategy] Ambiguous plugin name 'LimyTownHelper' for files 'plugins\LimyTownHelper.jar' and 'plugins\LimyTownHelper-1.0.jar' in 'plugins'
  ```
* **Причина:** В папке плагинов лежат две версии самописного плагина `LimyTownHelper`.

#### Г. Краш Geyser на прокси (Velocity)
* **Лог ошибки (`proxy/logs/latest.log`):**
  ```
  [VelocityEventManager]: Couldn't pass ListenerBoundEvent to geyser
  java.lang.NoClassDefFoundError: net/kyori/adventure/text/serializer/json/legacyimpl/NBTLegacyHoverEventSerializer
  ```
* **Причина:** Версия плагина Geyser-Velocity конфликтует с библиотеками Kyori в используемой сборке Velocity 3.3.0-SNAPSHOT.

#### Д. Рекомендации по оптимизации прокси от SkinsRestorer
* **Лог ошибки (`proxy/logs/latest.log`):**
  ```
  [skinsrestorer]: ViaVersion is installed on the proxy. You should not run ViaVersion or other Via* plugins on your proxy... Install Via* plugins only on all backend servers, never on the proxy.
  ```

---

### 2. СПИСОК ТВОИХ ЗАДАЧ

#### Задача 1: Исправление окружения (.env и базы данных)
1. Напиши содержимое файла `.env` для корня проекта на основе `.env.example`, прописав туда пароли:
   - `POSTGRES_PASSWORD=limyworld_secure_pass_2026`
   - `REDIS_PASSWORD=redis_secure_pass_2026`
2. Обнови `limyworld_bot/.env`, добавив туда пароль от Redis: `REDIS_URL=redis://:redis_secure_pass_2026@localhost:6379`.
3. Подскажи пользователю, как перезапустить докер-контейнеры (`docker compose down && docker compose up -d`), чтобы применились новые пароли и поднялись базы данных.

#### Задача 2: Восстановление Лобби сервера
1. Дай четкую инструкцию, как исправить краш мира лобби:
   - Удалить поврежденный файл `lobby/world/data/raids.dat` (он автоматически пересоздастся).
   - Заменить битый `lobby/world/level.dat` на бэкап `lobby/world/level.dat_old` (переименовав его).

#### Задача 3: Очистка плагинов на Survival
1. Напиши инструкцию по удалению дубликата `LimyTownHelper-1.0.jar` или `LimyTownHelper.jar` из папки `survival/plugins/`, чтобы осталась только одна рабочая версия.

#### Задача 4: Устранение конфликтов на прокси (Velocity)
1. Дай инструкцию по исправлению Geyser: нужно обновить `Geyser-Velocity.jar` до последней стабильной сборки, совместимой с Velocity 3.3.0, либо откатить/обновить сам Velocity.
2. Дай инструкцию по удалению `ViaVersion` с прокси (папка `proxy/plugins/`), так как SkinsRestorer рекомендует держать ViaVersion только на серверах Лобби и Выживания.

#### Задача 5: Перевод и Кастомизация под бренд "LIMYWORLD"
1. **Перевод LimboAuth (`proxy/plugins/limboauth/config.yml`):**
   Переведи все оставшиеся сообщения (раздел `strings:`) на красивый русский язык. Сделай их в едином стиле с использованием MiniMessage градиентов под бренд **LIMYWORLD** (основные цвета: салатовый/бирюзовый/голубой).
   *Пример стиля:* `<gradient:#55ff55:#55ffff>LIMYWORLD</gradient> <yellow>»</yellow>`
   Переведи строки:
   - `wrong-password` (Неверный пароль)
   - `not-registered` (Вы не зарегистрированы...)
   - `ratelimited` (Подождите перед повторным использованием)
   - `database-error-kick` (Ошибка базы данных)
   - `cracked-command` (Эта команда недоступна для премиум-аккаунтов)
   - `nickname-invalid-kick` (Ник содержит недопустимые символы)
   - `reconnect-kick` (Перезайдите для подтверждения аккаунта)
   - `ip-limit-kick` (Превышен лимит регистраций с одного IP)
2. **Настройка MiniMOTD (`proxy/plugins/minimotd-velocity/main.conf`):**
   Напиши красивый MOTD на русском языке для списка серверов. 
   Используй MiniMessage градиенты. Например:
   - *Первая строка:* `      <gradient:#55ff55:#3f9f3f><bold>LIMYWORLD</bold></gradient> <gray>• <white>Уникальный Политический RP`
   - *Вторая строка:* `      <gradient:#55ffff:#00aaaa>Выживание и Геополитика <gray>| <gradient:#ffaa00:#ff5500>Версия 1.20.1`
3. **Кастомизация менюшек (DeluxeMenus):**
   Проверь файлы `lobby_rules.yml` and `server_selector.yml` в папках `DeluxeMenus/gui_menus` на обоих серверах (Lobby и Survival). Убедись, что все названия кнопок, описания (lore) и команды перехода переведены на русский язык и красиво оформлены под тематику геополитики и выживания LIMYWORLD.

Напиши пошаговые инструкции, файлы конфигурации целиком там, где нужно внести изменения, и команды для консоли. Давай сделаем LIMYWORLD идеальным!
```

Удачи в настройке! Если появятся вопросы по коду или файлам — пиши.
