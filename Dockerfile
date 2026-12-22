# What Railway runs. Step 1 builds the pages with Node. Step 2 keeps only the Python server and the built pages.
FROM node:22-slim AS pages
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run assets && npm run build

FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY offer.json .
COPY src/web/states.json src/web/states.json
COPY server server
COPY --from=pages /app/dist dist
# The server does not run as root. It may write only to data/, which only printed books use.
RUN useradd --no-create-home app && mkdir data && chown app data
USER app
# One copy only: the limits on repeated requests are counted in memory. The host sets PORT.
CMD ["sh", "-c", "exec python -m uvicorn server.main:app --host 0.0.0.0 --port ${PORT:-8080} --no-access-log"]
