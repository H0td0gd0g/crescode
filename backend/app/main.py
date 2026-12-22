import os
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Request
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.staticfiles import StaticFiles

from . import errors
from .auth import require_access
from .db import init_db
from .routes import auth, plugins, projects

# Blocks every request to another origin, so the app cannot reach outside at runtime.
CSP = (
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
    "object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
)

# Plugins run in a worker started by this page. The page is a sandbox with an origin of its own,
# so a plugin can reach neither the network nor the app's API, storage or screen.
PLUGIN_HOST = "/plugin-host.html"
PLUGIN_HOST_CSP = (
    "sandbox allow-scripts; default-src 'none'; script-src {origin}/plugin-host.js; worker-src blob:; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
errors.install(app)
app.include_router(auth.router)
app.include_router(projects.router, dependencies=[Depends(require_access)])
app.include_router(plugins.router, dependencies=[Depends(require_access)])


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.middleware("http")
async def headers(request: Request, call_next):
    # Browsers name the page a write comes from. Refuse other sites.
    origin = request.headers.get("origin")
    foreign = origin is not None and urlsplit(origin).netloc != request.headers.get("host")
    if foreign and request.method not in ("GET", "HEAD"):
        return errors.body(403, "REQUEST_FAILED")
    response = await call_next(request)
    policy = CSP
    if request.url.path == PLUGIN_HOST:
        policy = PLUGIN_HOST_CSP.format(origin=f"{request.url.scheme}://{request.url.netloc}")
    response.headers["Content-Security-Policy"] = policy
    response.headers["X-Content-Type-Options"] = "nosniff"
    hashed = request.url.path.startswith("/assets/") and response.status_code == 200
    response.headers["Cache-Control"] = (
        "public, max-age=31536000, immutable" if hashed else "no-cache"
    )
    return response


# Other host names could be another site pointing here (DNS rebinding).
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])

static_dir = Path(os.environ.get("CRESCODE_STATIC", "/app/static"))
if static_dir.is_dir():
    app.mount("/", StaticFiles(directory=static_dir, html=True))
