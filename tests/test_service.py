"""Tests for the private Cloud Run adapter."""

import io
import json
from typing import Any
from unittest.mock import Mock

import pytest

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
    assert body == {"error": "tricount_upstream"}
