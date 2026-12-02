FROM node:20-slim AS builder

WORKDIR /app

# sqlite3 빌드에 필요한 최소 패키지 설치
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

FROM node:20-slim

WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY . .

EXPOSE 3000

ENV PORT=3000
ENV MQTT_URL=mqtt://mosquitto:1883
ENV MQTT_STATUS_TOPIC_SUFFIX=_IOT/STATUS
ENV MQTT_CONTROL_TOPIC_SUFFIX=_IOT/CLICK
ENV ENABLE_DEMO=false
ENV TZ=Asia/Seoul
ENV APP_TIME_ZONE=Asia/Seoul

CMD ["npm", "start"]
