FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY blocks.mjs blocks.test.mjs ./
RUN npm test && rm -f blocks.test.mjs
COPY worker.mjs ./
USER node
CMD ["npm", "start"]
