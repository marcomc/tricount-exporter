"""Tests for the private Cloud Run adapter."""

import io
import json
from typing import Any
from unittest.mock import Mock

import pytest
import requests

from tricount_exporter import service


def call_service(
    body: bytes = b'{"key":"example"}',
    *,
    method: str = "POST",
    path: str = "/v1/registry",
    content_type: str = "application/json",
) -> tuple[str, dict[str, Any]]:
    status = []

    def start_response(value: str, headers: list[tuple[str, str]], exc_info: Any = None) -> Any:
        status.append(value)
        return lambda data: None

    environ = {
        "PATH_INFO": path,
        "REQUEST_METHOD": method,
        "CONTENT_TYPE": content_type,
        "CONTENT_LENGTH": str(len(body)),
        "wsgi.input": io.BytesIO(body),
    }
    result = b"".join(service.application(environ, start_response))
    return status[0], json.loads(result)


@pytest.mark.parametrize(
    ("body", "options", "expected"),
    [
        (b"{}", {}, "400"),
        (b'{"key":"https://example.test"}', {}, "400"),
        (b'{"key":"a","url":"https://example.test"}', {}, "400"),
        (b"x" * 1025, {}, "400"),
        (b"{", {}, "400"),
        (b'{"key":"a"}', {"method": "GET"}, "405"),
        (b'{"key":"a"}', {"path": "/other"}, "404"),
        (b'{"key":"a"}', {"content_type": "text/plain"}, "415"),
    ],
)
def test_invalid_requests_do_not_call_upstream(
    monkeypatch: pytest.MonkeyPatch, body: bytes, options: dict[str, str], expected: str
) -> None:
    client = Mock()
    monkeypatch.setattr(service, "TricountAPI", client)
    status, _ = call_service(body, **options)
    assert status.startswith(expected)
    client.assert_not_called()


def test_registry_read(monkeypatch: pytest.MonkeyPatch) -> None:
    client = Mock()
    client.return_value.fetch_tricount_data.return_value = {
        "Response": [{"Registry": {"title": "Trip"}}]
    }
    monkeypatch.setattr(service, "TricountAPI", client)
    status, body = call_service()
    assert status.startswith("200")
    assert body["Response"][0]["Registry"]["title"] == "Trip"
    client.return_value.authenticate.assert_called_once_with()
    client.return_value.fetch_tricount_data.assert_called_once_with("example")


def test_upstream_errors_are_redacted(monkeypatch: pytest.MonkeyPatch) -> None:
    client = Mock()
    client.return_value.authenticate.side_effect = RuntimeError("secret token")
    monkeypatch.setattr(service, "TricountAPI", client)
    status, body = call_service()
    assert status.startswith("502")
    assert body == {
        "error": "tricount_upstream",
        "stage": "authenticate",
        "reason": "upstream",
        "upstream_status": None,
    }
    assert "secret token" not in str(body)


@pytest.mark.parametrize("stage", ["authenticate", "fetch_registry"])
def test_upstream_timeout_is_identified(monkeypatch: pytest.MonkeyPatch, stage: str) -> None:
    client = Mock()
    method = "fetch_tricount_data" if stage == "fetch_registry" else stage
    getattr(client.return_value, method).side_effect = requests.Timeout("private URL")
    monkeypatch.setattr(service, "TricountAPI", client)
    status, body = call_service()
    assert status.startswith("502")
    assert body["stage"] == stage
    assert body["reason"] == "timeout"
    assert "private URL" not in str(body)


def test_upstream_http_status_is_safe(monkeypatch: pytest.MonkeyPatch) -> None:
    from tricount_exporter.api import TricountResponseError

    client = Mock()
    client.return_value.fetch_tricount_data.side_effect = TricountResponseError(
        "secret shared key", 403
    )
    monkeypatch.setattr(service, "TricountAPI", client)
    _, body = call_service()
    assert body["stage"] == "fetch_registry"
    assert body["upstream_status"] == 403
    assert "secret shared key" not in str(body)
