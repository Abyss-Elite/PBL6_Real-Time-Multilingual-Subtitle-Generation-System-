"""Launch one configured API process using values from src/.env."""
import argparse
import os

from .settings import ENV_FILE  # Loads src/.env before reading service settings.
import uvicorn

SERVICES = {
    "ai": ("src.ai.api_service:app", "AI_HOST", "AI_PORT", "0.0.0.0", 8100),
    "stt": ("src.stt.stt_service:app", "STT_HOST", "STT_PORT", "127.0.0.1", 8101),
    "translate": ("src.translation.translate_service:app", "TRANSLATE_HOST", "TRANSLATE_PORT", "127.0.0.1", 8102),
    "backend": ("src.backend_demo.backend_service:app", "BE_HOST", "BE_PORT", "0.0.0.0", 8200),
}


def main():
    parser = argparse.ArgumentParser(description="Run one subtitle API using src/.env")
    parser.add_argument("service", choices=SERVICES)
    args = parser.parse_args()
    app, host_key, port_key, default_host, default_port = SERVICES[args.service]
    host = os.getenv(host_key, default_host)
    port = int(os.getenv(port_key, str(default_port)))
    uvicorn.run(app, host=host, port=port, workers=1)


if __name__ == "__main__":
    main()
