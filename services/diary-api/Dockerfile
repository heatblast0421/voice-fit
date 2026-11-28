FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
ENV PORT=8787 DATA_FILE=/data/db.json
EXPOSE 8787
CMD ["node", "src/server.js"]
