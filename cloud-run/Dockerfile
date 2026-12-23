FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt
COPY src/tricount_exporter/ ./src/tricount_exporter/
ENV PYTHONPATH=/app/src
CMD exec gunicorn --bind :${PORT:-8080} --workers 1 --threads 2 --timeout 100 tricount_exporter.service:application
