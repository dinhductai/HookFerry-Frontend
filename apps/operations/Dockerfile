# The Operations remote image. Build from the repository root: docker build -f apps/operations/Dockerfile .
# Images are pinned to a version tag and its verified multi-platform index digest.

FROM node:24.24.0-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build
WORKDIR /workspace
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
# Package files come from the lockfile alone, so this layer is reused until the lockfile changes. The install
# below still reads registry metadata, which pnpm 12 needs for its supply-chain policy check.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --prefer-offline --frozen-lockfile && pnpm --filter @hookferry/operations build

FROM nginx:1.30.9-alpine@sha256:f4d899d80aace5e118306956588eb256be0a1bcac97058d98e4788cd1c9082d5
COPY apps/operations/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /workspace/apps/operations/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
