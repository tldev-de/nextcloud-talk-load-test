# Pin the Playwright tag to match the version in package.json.
# When bumping the playwright dependency, bump this tag too.
FROM mcr.microsoft.com/playwright:v1.60.0-noble

WORKDIR /app

COPY package.json package-lock.json ./
# Browsers are preinstalled in /ms-playwright — skip the postinstall download.
RUN npm ci --omit=dev --ignore-scripts

COPY testJoin.js stresstestNexcloud.js ./

USER pwuser

ENTRYPOINT ["node"]
CMD ["stresstestNexcloud.js"]
