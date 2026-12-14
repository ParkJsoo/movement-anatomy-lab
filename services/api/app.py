"""Local, stateless API. No external provider, database or alternate numerical engine."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from physiology import SimulationRequest, simulate
from physiology.schema import MODEL_ID, MODEL_VERSION, SCHEMA_VERSION
from services.api.scene_questions import ask
from services.api.assistant import AssistantPlanRequest, AssistantPlanResponse, plan
from services.api.local_http import LocalHTTP, MAX_REQUEST_BYTES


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
    return {"status": "ok", "model_id": MODEL_ID, "model_version": MODEL_VERSION,
            "schema_version": SCHEMA_VERSION}


def simulations(request: SimulationRequest):
    return simulate(request)


def assistant_plan(request: AssistantPlanRequest):
    return plan(request)


def create_app():
    api = FastAPI(title="Exercise Physiology Lab", version=MODEL_VERSION,
                  docs_url=None, redoc_url=None)
    api.add_middleware(LocalHTTP)
    api.add_exception_handler(RequestValidationError, validation_error)
    api.get("/api-docs", include_in_schema=False)(api_docs)
    api.get("/health")(health)
    api.post("/v1/anatomy/questions")(ask)
    api.post("/v1/simulations")(simulations)
    api.post("/v1/assistant/plan", response_model=AssistantPlanResponse)(assistant_plan)
    return api


app = create_app()
