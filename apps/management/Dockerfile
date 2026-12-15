# The Management remote image (M1-5). Build from the repository root: docker build -f apps/management/Dockerfile .
# Images are pinned to a version tag and its verified multi-platform index digest.

FROM node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS build
WORKDIR /workspace
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
# Package files come from the lockfile alone, so this layer is reused until the lockfile changes. The install
# below still reads registry metadata, which pnpm 12 needs for its supply-chain policy check.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --prefer-offline --frozen-lockfile && pnpm --filter @hookferry/management build

FROM nginx:1.30.8-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3
COPY apps/management/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /workspace/apps/management/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
