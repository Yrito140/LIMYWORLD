# Этап 1: Установка зависимостей для продакшена
# Используется та же версия Node.js (20-alpine) для консистентности
FROM node:20-alpine AS deps
WORKDIR /app

# Копируем package.json и package-lock.json для кэширования слоя с зависимостями
COPY package.json package-lock.json* ./

# Используем 'npm ci' для чистой, быстрой и воспроизводимой установки из lock-файла.
# Это ключевое отличие от 'npm install'.
RUN npm ci --omit=dev

# Этап 2: Сборка production-ready артефактов
# На этом этапе можно было бы собирать Next.js приложение, если бы оно запускалось в этом же контейнере
# FROM node:20-alpine AS builder
# WORKDIR /app
# COPY --from=deps /app/node_modules ./node_modules
# COPY . .
# RUN npm run build

# Этап 3: Финальный образ для запуска
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Создаем пользователя с ограниченными правами для повышения безопасности
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Копируем только необходимые для запуска артефакты из предыдущих этапов
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/package.json ./package.json
# Копируем только исходный код самого websocket-сервера, а не всего сайта
COPY src/websocket ./src/websocket

# Устанавливаем владельца файлов на пользователя с ограниченными правами
RUN chown -R nextjs:nodejs /app

# Переключаемся на пользователя с ограниченными правами
USER nextjs

# Указываем порт, который слушает websocket-сервер
EXPOSE 3001

# Команда для запуска сервера. Теперь здесь нет 'npm install'.
CMD ["node", "src/websocket/server.js"]
