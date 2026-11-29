FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*
RUN groupadd -r runner && useradd -r -g runner -u 1002 runner
WORKDIR /runner
COPY server.mjs ./server.mjs
USER runner
EXPOSE 8090
CMD ["node", "server.mjs"]
