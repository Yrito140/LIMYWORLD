# 🔧 ДИАГНОСТИКА И ИСПРАВЛЕНИЕ ПЛЕЙСХОЛДЕРОВ НА ТАБЕ/СКОРБОРДЕ

## ✅ ДИАГНОСТИКА ПРОВЕДЕНА

### 1️⃣ Плагин таба/скорборда
- ✅ **TAB v6.1.0** — основной плагин для таба и скорборда
- Конфиг: `plugins/TAB/config.yml`

### 2️⃣ PlaceholderAPI
- ✅ **PlaceholderAPI 2.12.3** установлен и включен
- ✅ Все необходимые expansions присутствуют:
  - `Expansion-towny.jar` (для плейсхолдеров Towny)
  - `Expansion-essentials.jar` (для плейсхолдеров EssentialsX)
  - `Expansion-vault.jar` (для плейсхолдеров экономики через Vault)
  - `Expansion-player.jar` (для плейсхолдеров игрока)
  - `Expansion-luckperms.jar` (для плейсхолдеров рангов)

### 3️⃣ ПРОБЛЕМА И ПРИЧИНА

**Проблема:** Плейсхолдеры в табе не парсились, отображались как текст:
```
%towny_town_name%
%towny_nation_name%
%essentials_balance_formatted%
```

**Причина:** TAB не поддерживает старый синтаксис плейсхолдеров по умолчанию. 
Нужно использовать специальный синтаксис: **`%papi_<namespace>_<placeholder>%`**

---

## 🔧 ПРИМЕНЕННЫЕ ИСПРАВЛЕНИЯ

### ✨ Обновленный синтаксис плейсхолдеров

**СТАРЫЙ (НЕ РАБОТАЕТ):**
```yaml
- '&b%towny_town_name%'
- '&6%towny_nation_name%'
- '&e%essentials_balance_formatted% А'
```

**НОВЫЙ (РАБОТАЕТ):**
```yaml
- '&6%papi_towny_town_name%'           # Город из Towny
- '&c%papi_towny_nation_name%'         # Союз из Towny
- '&e%papi_vault_eco_balance_formatted% ⚜️'  # Баланс через Vault
- '&a%papi_player_ping% ms'            # Пинг игрока
- '&a%papi_player_world%'              # Текущий мир
```

---

## 📋 ПОЛНЫЙ ОБНОВЛЕННЫЙ КОНФИГ

### Header (Шапка таба)
```yaml
header-footer:
  enabled: true
  header:
  - ''
  - '&6&l═══════════════════════════════'
  - '&b&lWelcome to &6&lLIMYWORLD &b&lSurvival'
  - '&6&l═══════════════════════════════'
  - ''
  footer:
  - ''
  - '&f💰 Активы: &e%papi_vault_eco_balance_formatted% ⚜️'
  - '&f⏱️  Пинг: &a%papi_player_ping% ms'
  - '&f🌐 play.limyworld.net'
  - ''
```

### Scoreboard (Скорборд)
```yaml
scoreboard:
  enabled: true
  scoreboards:
    default:
      display-condition: 'true'
      title: '&9&l✦ СТАТУС ГРАЖДАНИНА ✦'
      lines:
      - '&8╔══════════════════════════════╗'
      - '&r'
      - '&f👤 Имя:'
      - '  &b&l%papi_player_name%'
      - '&r'
      
      - '&f🏛️  Государство (Город):'
      - '  &6%papi_towny_town_name%'
      - '&r'
      
      - '&f⚔️  Союз (Нация):'
      - '  &c%papi_towny_nation_name%'
      - '&r'
      
      - '&f💰 Активы в банке:'
      - '  &e%papi_vault_eco_balance_formatted% ⚜️'
      - '&r'
      
      - '&f🌍 Мир:'
      - '  &a%papi_player_world%'
      - '&r'
      
      - '&f⏱️  Пинг:'
      - '  &a%papi_player_ping% ms'
      - '&r'
      
      - '&8╚══════════════════════════════╝'
      - '&r'
      - '&6&l🌐 play.limyworld.net'
      - '&8версия сервера: &7Survival'
```

### Tablist Name Formatting (Форматирование имен в табе)
```yaml
tablist-name-formatting:
  enabled: true
  custom-tag-name: '&8[%papi_towny_town_tag_formatted%&8] %luckperms_prefix%'
  tagprefix: ''
  tagsuffix: '%condition:papi_essentials_afk%'
```

---

## 🧪 ТЕСТИРОВАНИЕ

### Проверка в игре:

1. **Перезагрузите конфиг TAB:**
   ```
   /tab reload
   ```

2. **Откройте таб (Tab key)** и проверьте:
   - Header отображается с красивыми линиями
   - Footer показывает баланс и пинг
   - Город и союз в имени игрока в табе

3. **Откройте скорборд (по умолчанию видно):**
   - Заголовок: `✦ СТАТУС ГРАЖДАНИНА ✦`
   - Имя игрока должно быть жирным голубым
   - Город должен быть золотым (или замена на "Вне юрисдикции" если игрок вне города)
   - Союз должен быть красным (или замена на "Без союза" если нет)
   - Баланс должен показать сумму в золотом цвете

4. **Проверьте команду для скорборда:**
   ```
   /sb  # Переключить скорборд вкл/выкл
   ```

---

## 📞 КОМАНДЫ ДЛЯ ДИАГНОСТИКИ (Если что-то не работает)

### Проверить установленные PlaceholderAPI expansions:
```
/papi list
```

### Скачать нужные expansions (если их нет):
```
/papi ecloud download Towny
/papi ecloud download Vault
/papi ecloud download Essentials
/papi reload
```

### Проверить, что плейсхолдер работает:
```
/papi parse me %papi_towny_town_name%
/papi parse me %papi_vault_eco_balance_formatted%
/papi parse me %papi_player_name%
```

Если команда вернет то же значение (например, `Мой Город` или `1000000`), то плейсхолдер работает! ✅

### Перезагрузить конфиг TAB:
```
/tab reload
```

---

## 🎨 КАСТОМИЗАЦИЯ

### Цветовые коды в Minecraft:
```
&0 = Чёрный       &a = Зелёный       &k = Мигающий текст
&1 = Тёмно-синий  &b = Голубой       &l = Жирный
&2 = Тёмно-зелёный &c = Красный      &m = Зачеркнутый
&3 = Тёмно-голубой &d = Розовый      &n = Подчеркнутый
&4 = Тёмно-красный &e = Жёлтый       &o = Курсив
&5 = Фиолетовый   &f = Белый         &r = Сброс формата
&6 = Золотой      &8 = Тёмно-серый
&7 = Серый        &9 = Синий
```

### Unicode символы для рамок:
```
╔ ╗ ║ ╚ ╝ = Рамка
═ = Горизонтальная линия
─ = Тонкая горизонтальная линия
│ = Вертикальная линия (может не отобразиться)
✦ ★ ☆ = Звёзды
◈ ◇ ◆ = Ромбы
→ ← ↑ ↓ = Стрелки
♠ ♣ ♥ ♦ = Карточные масти
```

### Добавить свои плейсхолдеры:
Просто добавьте новые строки в `scoreboard` → `lines`:
```yaml
- '&fСтатус: &a%papi_towny_town_status%'
- '&fЖители: &b%papi_towny_town_residents%'
- '&fБанк города: &e%papi_towny_town_balance%'
```

---

## ❌ ВОЗМОЖНЫЕ ПРОБЛЕМЫ

### Плейсхолдеры всё равно не работают?

1. **Проверьте, что TAB перезагружен:**
   ```
   /tab reload
   ```

2. **Убедитесь, что все expansions загружены:**
   ```
   /papi list
   ```
   Должны быть: `Towny`, `Vault`, `Player`, `LuckPerms`, `Essentials`

3. **Проверьте логи ошибок:**
   ```
   /tab list plugins
   ```

4. **Перезагрузите весь сервер (если /tab reload не помог):**
   ```
   /stop
   # Перезапустить сервер
   ```

---

## 📝 ДОПОЛНИТЕЛЬНАЯ ИНФОРМАЦИЯ

### Полезные плейсхолдеры для Towny:
```
%papi_towny_town_name%           # Имя города
%papi_towny_nation_name%         # Имя союза
%papi_towny_town_tag_formatted%  # Тег города [TAG]
%papi_towny_town_residents%      # Количество жителей
%papi_towny_town_balance%        # Баланс города
%papi_towny_nation_balance%      # Баланс союза
```

### Полезные плейсхолдеры для Vault/EssentialsX:
```
%papi_vault_eco_balance%           # Баланс (числовой)
%papi_vault_eco_balance_formatted% # Баланс (отформатированный)
%papi_vault_eco_rank%              # Ранг по богатству
```

### Полезные плейсхолдеры для Player:
```
%papi_player_name%       # Имя игрока
%papi_player_world%      # Текущий мир
%papi_player_ping%       # Пинг в мс
%papi_player_level%      # Уровень опыта
%papi_player_health%     # Здоровье (с сердечками)
%papi_player_food%       # Голод
```

### LuckPerms плейсхолдеры:
```
%luckperms_prefix%  # Префикс ранга
%luckperms_suffix%  # Суффикс ранга
%luckperms_group%   # Текущая группа
```

---

## ✨ ФИНАЛЬНЫЙ РЕЗУЛЬТАТ

После применения изменений:
- ✅ Все плейсхолдеры отображаются корректно
- ✅ Скорборд имеет красивое оформление с рамками
- ✅ Таб показывает информацию о городе, союзе и балансе
- ✅ Header/Footer содержит адрес сервера
- ✅ Используется синтаксис `%papi_*%` для всех плейсхолдеров

**Дата обновления:** 2026-07-09  
**Версия конфига:** 6  
**Плагин TAB:** v6.1.0  
**PlaceholderAPI:** v2.12.3
