"""Read-only client for the Tricount registry API."""

from __future__ import annotations

import re
import uuid
from typing import Any, cast
from urllib.parse import quote

import requests
import rsa

TRICOUNT_USER_AGENT = "com.bunq.tricount.android:RELEASE:14.10.1:500004160:ANDROID:13:C"


class TricountResponseError(RuntimeError):
    """An upstream HTTP failure with a safe status code."""

    def __init__(self, message: str, status_code: int) -> None:
        super().__init__(message)
        self.status_code = status_code


def check_tricount_response(response: requests.Response, operation: str) -> None:
    if response.ok:
        return
    detail = ""
    try:
        entries = response.json().get("Error", [])
        if isinstance(entries, list) and entries and isinstance(entries[0], dict):
            description = entries[0].get("error_description", "")
            if isinstance(description, str):
                detail = re.sub(r"[\x00-\x1f\x7f]", " ", description)
                detail = re.sub(r"https?://\S+", "[redacted URL]", detail, flags=re.IGNORECASE)
                detail = re.sub(r"\b[A-Za-z0-9_-]{24,}\b", "[redacted]", detail).strip()[:240]
    except (ValueError, AttributeError):
        pass
    message = f"Tricount {operation} failed with HTTP {response.status_code}."
    raise TricountResponseError(f"{message} {detail}" if detail else message, response.status_code)


class TricountAPI:
    def __init__(self) -> None:
        self.base_url = "https://api.tricount.bunq.com"
        self.app_installation_id = str(uuid.uuid4())
        self.public_key, self.private_key = rsa.newkeys(2048)
        self.rsa_public_key_pem = self.public_key.save_pkcs1(format="PEM").decode()
        self.headers = {
            "User-Agent": TRICOUNT_USER_AGENT,
            "app-id": self.app_installation_id,
            "X-Bunq-Client-Request-Id": str(uuid.uuid4()),
        }
        self.auth_token: str | None = None
        self.user_id: int | None = None

    def authenticate(self) -> None:
        auth_url = f"{self.base_url}/v1/session-registry-installation"
        auth_payload = {
            "app_installation_uuid": self.app_installation_id,
            "client_public_key": self.rsa_public_key_pem,
            "device_description": "Android",
        }
        response = requests.post(auth_url, json=auth_payload, headers=self.headers, timeout=30)
        check_tricount_response(response, "authenticate")
        auth_data = response.json()

        response_items = auth_data["Response"]
        self.auth_token = next(item["Token"]["token"] for item in response_items if "Token" in item)
        self.user_id = next(
            item["UserPerson"]["id"] for item in response_items if "UserPerson" in item
        )
        self.headers["X-Bunq-Client-Authentication"] = self.auth_token

    def fetch_tricount_data(self, tricount_key: str) -> dict[str, Any]:
        if self.user_id is None:
            raise RuntimeError("authenticate() must be called before fetch_tricount_data()")
        tricount_url = (
            f"{self.base_url}/v1/user/{self.user_id}/registry"
            f"?public_identifier_token={quote(tricount_key, safe='')}"
        )
        self.headers["X-Bunq-Client-Request-Id"] = str(uuid.uuid4())
        response = requests.get(tricount_url, headers=self.headers, timeout=30)
        check_tricount_response(response, "fetch registry")
        return cast(dict[str, Any], response.json())
