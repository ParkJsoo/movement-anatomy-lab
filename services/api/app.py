"""Local, stateless API. No external provider, database or alternate numerical engine."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from physiology import SimulationRequest, simulate
from physiology.schema import MODEL_ID, MODEL_VERSION, SCHEMA_VERSION
from services.api.scene_questions import ask
from services.api.assistant import AssistantPlanRequest, AssistantPlanResponse, plan

MAX_REQUEST_BYTES = 65_536


class BodyLimit:
    """Bound received bytes, including chunked requests without Content-Length."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body.extend(message.get("body", b""))
            if len(body) > MAX_REQUEST_BYTES:
                response = JSONResponse(status_code=413, content={"detail": [{
                    "loc": ["body"], "msg": "Request exceeds 65536 bytes", "type": "body_too_large",
                }]})
                return await response(scope, receive, send)
            if not message.get("more_body", False):
                break

        pending = True

        async def bounded_receive():
            nonlocal pending
            if pending:
                pending = False
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, bounded_receive, send)


app = FastAPI(title="Exercise Physiology Lab", version=MODEL_VERSION,
              docs_url="/api-docs", redoc_url=None)
app.add_middleware(BodyLimit)
app.post('/v1/anatomy/questions')(ask)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, error: RequestValidationError):
    # Do not echo untrusted inputs (including NaN/Infinity) or exception objects.
    detail = [{"loc": list(item["loc"]), "msg": item["msg"], "type": item["type"]}
              for item in error.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.get("/health")
def health():
    return {"status": "ok", "model_id": MODEL_ID, "model_version": MODEL_VERSION,
            "schema_version": SCHEMA_VERSION}


@app.post("/v1/simulations")
def simulations(request: SimulationRequest):
    return simulate(request)


@app.post("/v1/assistant/plan", response_model=AssistantPlanResponse)
def assistant_plan(request: AssistantPlanRequest):
    return plan(request)
