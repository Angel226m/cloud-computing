FROM node:24-alpine

WORKDIR /home/site/wwwroot

# Copiar archivos de dependencias primero (capa de cache)
COPY package*.json ./

# Instalar dependencias de producción
RUN npm install --omit=dev --no-audit --no-fund

# Copiar código fuente
COPY server.js db.js ./

# Copiar frontend estático
COPY frontend ./frontend

# Puerto de App Service Linux
ENV PORT=8080
ENV NODE_ENV=production

# Comando de arranque
CMD ["node", "server.js"]
