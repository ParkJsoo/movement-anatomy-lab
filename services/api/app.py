"""Loopback API for questions about the current anatomy scene."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from services.api.scene_questions import ask
from services.api.local_http import LocalHTTP


async def validation_error(_request: Request, error: RequestValidationError):
    # An unknown field name is also user input. Only return known schema paths.
    detail = []
    for item in error.errors()[:16]:
        loc = list(item["loc"])
        if item["type"] == "extra_forbidden":
            loc[-1:] = ["<extra>"]
        detail.append({"loc": loc, "msg": item["msg"], "type": item["type"]})
    return JSONResponse(status_code=422, content={"detail": detail})


def api_docs(request: Request):
    """Serve the local contract without Swagger UI's external scripts or fonts."""
    return request.app.openapi()


def health():
    return {"status": "ok"}


def create_app():
    api = FastAPI(title="Movement Anatomy Lab", version="0.1.0",
                  docs_url=None, redoc_url=None)
    api.add_middleware(LocalHTTP)
    api.add_exception_handler(RequestValidationError, validation_error)
    api.get("/api-docs", include_in_schema=False)(api_docs)
    api.get("/health")(health)
    api.post("/v1/anatomy/questions")(ask)
    return api


app = create_app()
