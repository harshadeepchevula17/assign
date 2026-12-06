FROM node:22-alpine
WORKDIR /app
ENV PRISMA_SKIP_POSTINSTALL_GENERATE=true
COPY . .
RUN npm ci
RUN npm run db:generate
ARG SERVICE_WORKSPACE
RUN npm run build --workspace @parikshahub/events && npm run build --workspace ${SERVICE_WORKSPACE}
ENV SERVICE_WORKSPACE=${SERVICE_WORKSPACE}
CMD ["node", "scripts/container-start.cjs"]
