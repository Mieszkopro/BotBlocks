FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY worker.mjs blocks.mjs ./
USER node
CMD ["npm", "start"]
