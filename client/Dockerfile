# Two stages: build the static site with Node, then serve it with nginx.
# Build:  docker build -t dbsynaptix-client --build-arg VITE_API_URL=http://localhost:8000 ./client

# ---- Stage 1: build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Vite copies VITE_API_URL into the JavaScript at BUILD time, so it has to be
# given here, not when the container starts. It is the address the BROWSER uses
# to reach the API.
ARG VITE_API_URL=http://localhost:8000
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# ---- Stage 2: serve ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
