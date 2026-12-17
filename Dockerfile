FROM oven/bun:1.3
WORKDIR /app
COPY package.json bun.lock tsconfig.base.json ./
COPY apps/aegis-idp/package.json apps/aegis-idp/
COPY apps/aegis-console/package.json apps/aegis-console/
COPY packages/sdk/package.json packages/sdk/
COPY packages/contracts/package.json packages/contracts/
COPY examples/demo-app-a/package.json examples/demo-app-a/
COPY examples/demo-app-b/package.json examples/demo-app-b/
COPY examples/demo-sofon/package.json examples/demo-sofon/
# "prepare" installs the git hooks: no git in the image, and no use for them
RUN bun pm pkg delete scripts.prepare && bun install --frozen-lockfile
COPY apps/aegis-idp apps/aegis-idp
COPY packages packages
COPY apps/aegis-console apps/aegis-console
RUN cd apps/aegis-console && bunx vite build   # served by the IdP under /console/
WORKDIR /app/apps/aegis-idp
RUN DATABASE_URL=postgresql://x bunx prisma generate
# a break-in stays inside a user with no rights; a new log volume takes its owner from this directory
RUN mkdir -p logs && chown bun:bun logs
USER bun
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
# no curl in the image: probe readiness with bun itself
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# runs from TS source (no bundling); migrations first, then boot (boot creates the signing key)
CMD ["sh", "-c", "bunx prisma migrate deploy && bun src/server.ts"]
