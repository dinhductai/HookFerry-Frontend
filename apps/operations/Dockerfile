# The Operations remote image. Build from the repository root: docker build -f apps/operations/Dockerfile .
# Images are pinned to a version tag and its verified multi-platform index digest.

FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /workspace
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
# Package files come from the lockfile alone, so this layer is reused until the lockfile changes. The install
# below still reads registry metadata, which pnpm 12 needs for its supply-chain policy check.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --prefer-offline --frozen-lockfile && pnpm --filter @hookferry/operations build

FROM nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce
COPY apps/operations/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /workspace/apps/operations/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
