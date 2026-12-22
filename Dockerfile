# Imagem única da publicação: a API entrega também o front compilado.
FROM node:22-alpine AS front
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine AS api
WORKDIR /app
COPY backend/package.json backend/package-lock.json backend/.npmrc ./
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production FRONT_DIR=/app/front
WORKDIR /app
COPY --from=api /app/package.json ./
COPY --from=api /app/node_modules ./node_modules
COPY --from=api /app/dist ./dist
COPY --from=front /app/dist/frontend/browser ./front
USER node
# CARREGAR_EXEMPLOS=true insere os dados fictícios, só se o banco estiver vazio.
CMD ["sh", "-c", "if [ \"$CARREGAR_EXEMPLOS\" = true ]; then node dist/database/executar-seed.js --se-vazio || exit 1; fi; exec node dist/main.js"]
