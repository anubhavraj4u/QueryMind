# Recipe for the API image. Build:  docker build -t dbsynaptix-server ./server
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Copy only package files first. Docker caches each step, so "npm ci" is skipped
# on the next build unless package.json or package-lock.json changed.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Then the code the running server needs (no tests, no evaluation, no benchmarks).
COPY src ./src
COPY scripts ./scripts

# Do not run as root inside the container.
USER node

EXPOSE 8000

# Docker marks the container "healthy" once /health answers.
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/index.js"]
