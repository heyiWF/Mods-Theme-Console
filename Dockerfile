FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 BIND=0.0.0.0
COPY --chown=10001:10001 requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && mkdir -p /data/clock /data/calendar /data/ops && chown -R 10001:10001 /data
COPY --chown=10001:10001 vendor/clockmods/contract.py vendor/clockmods/schema.sql vendor/clockmods/service.py vendor/clockmods/
COPY --chown=10001:10001 vendor/calendarmods/contract.py vendor/calendarmods/schema.sql vendor/calendarmods/service.py vendor/calendarmods/
COPY --chown=10001:10001 console_app.py manage.py accounts.py workshop.py snapshots.py ops.sql studio.sql ./
COPY --chown=10001:10001 templates/ templates/
COPY --chown=10001:10001 static/ static/
USER 10001:10001
EXPOSE 8780
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=4 CMD ["python","-c","import urllib.request; urllib.request.urlopen('http://127.0.0.1:8780/health',timeout=4).close()"]
CMD ["python", "console_app.py"]
