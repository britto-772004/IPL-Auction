def main() -> None:
    import uvicorn

    from backend.core.config import settings

    uvicorn.run("backend.main:app", host=settings.app_host, port=settings.app_port)
