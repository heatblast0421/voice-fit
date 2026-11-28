FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib.mjs llm.mjs server.mjs ./
ENV PORT=8787
EXPOSE 8787
USER node
CMD ["node", "server.mjs"]
