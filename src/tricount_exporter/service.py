"""Private Cloud Run HTTP adapter for the read-only Tricount client."""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Iterable
from typing import Any
from wsgiref.types import StartResponse, WSGIEnvironment

import requests

from .api import TricountAPI, TricountResponseError

KEY_PATTERN = re.compile(r"[A-Za-z0-9_-]{1,128}")
MAX_BODY_BYTES = 1024
LOGGER = logging.getLogger(__name__)


def json_response(
    start_response: StartResponse, status: str, payload: dict[str, Any]
) -> Iterable[bytes]:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    start_response(
        status,
        [
            ("Content-Type", "application/json; charset=utf-8"),
            ("Content-Length", str(len(body))),
            ("Cache-Control", "no-store"),
        ],
    )
    return [body]


def application(environ: WSGIEnvironment, start_response: StartResponse) -> Iterable[bytes]:
    """Serve registry reads. Cloud Run IAM authenticates requests before this handler."""
    if environ.get("PATH_INFO") != "/v1/registry":
        return json_response(start_response, "404 Not Found", {"error": "not_found"})
    if environ.get("REQUEST_METHOD") != "POST":
        return json_response(start_response, "405 Method Not Allowed", {"error": "method"})
    if environ.get("CONTENT_TYPE", "").split(";", 1)[0].strip().lower() != "application/json":
        return json_response(
            start_response, "415 Unsupported Media Type", {"error": "content_type"}
        )
    try:
        length = int(environ.get("CONTENT_LENGTH") or "0")
    except (TypeError, ValueError):
        length = 0
    if not 0 < length <= MAX_BODY_BYTES:
        return json_response(start_response, "400 Bad Request", {"error": "body_size"})
    try:
        body = json.loads(environ["wsgi.input"].read(length))
    except (ValueError, UnicodeDecodeError):
        return json_response(start_response, "400 Bad Request", {"error": "invalid_json"})
    if not isinstance(body, dict) or set(body) != {"key"}:
        return json_response(start_response, "400 Bad Request", {"error": "invalid_key"})
    key = body["key"]
    if not isinstance(key, str) or not KEY_PATTERN.fullmatch(key):
        return json_response(start_response, "400 Bad Request", {"error": "invalid_key"})
    stage = "authenticate"
    try:
        client = TricountAPI()
        client.authenticate()
        stage = "fetch_registry"
        registry = client.fetch_tricount_data(key)
    except (
        requests.RequestException,
        RuntimeError,
        KeyError,
        ValueError,
        StopIteration,
        TypeError,
    ) as error:
        # Never log exception text, URLs, keys, or session credentials.
        reason = "timeout" if isinstance(error, requests.Timeout) else "upstream"
        status = error.status_code if isinstance(error, TricountResponseError) else None
        diagnostic = {"stage": stage, "reason": reason, "upstream_status": status}
        LOGGER.warning(json.dumps({"event": "tricount_upstream_failure", **diagnostic}))
        return json_response(
            start_response, "502 Bad Gateway", {"error": "tricount_upstream", **diagnostic}
        )
    return json_response(start_response, "200 OK", registry)
