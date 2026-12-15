import json
import time
from typing import Any

import httpx
from pydantic import BaseModel, ValidationError

from backend.config import LLM_API_KEY, LLM_BASE_URL, LLM_MAX_RETRIES, LLM_MODEL, LLM_PROVIDER, LLM_TEMPERATURE, LLM_TIMEOUT_SECONDS


class LLMError(RuntimeError):
    """Safe, actionable error returned by the configured LLM provider."""


class LLMClient:
    """OpenAI-compatible hosted chat completions client; provider endpoint is configurable."""

    def __init__(self):
        self.provider = LLM_PROVIDER
        self.model = LLM_MODEL
        self.available = bool(LLM_API_KEY)

    def generate_json(self, prompt: str, schema: type[BaseModel], system: str = "You are a careful marketing assistant.") -> BaseModel:
        if not LLM_API_KEY:
            raise LLMError("LLM is not configured. Set LLM_API_KEY on the backend.")
        payload: dict[str, Any] = {"model": LLM_MODEL, "temperature": LLM_TEMPERATURE,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            "response_format": {"type": "json_object"}}
        headers = {"Authorization": f"Bearer {LLM_API_KEY}", "Content-Type": "application/json"}
        last_error = None
        for attempt in range(max(1, LLM_MAX_RETRIES + 1)):
            try:
                response = httpx.post(f"{LLM_BASE_URL}/chat/completions", json=payload, headers=headers,
                                      timeout=LLM_TIMEOUT_SECONDS)
                if response.status_code == 429 or response.status_code >= 500:
                    response.raise_for_status()
                if response.is_error:
                    raise LLMError(f"LLM provider rejected the request (HTTP {response.status_code}). Check provider settings and model access.")
                raw = response.json()["choices"][0]["message"]["content"]
                try:
                    parsed = json.loads(raw)
                    return schema.model_validate(parsed)
                except (ValueError, KeyError, IndexError, ValidationError) as exc:
                    raise LLMError(f"LLM response did not match the required {schema.__name__} schema.") from exc
            except LLMError:
                raise
            except (httpx.TimeoutException, httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
                last_error = exc
                if attempt < LLM_MAX_RETRIES:
                    time.sleep(min(2 ** attempt, 4))
        raise LLMError(f"LLM provider request failed: {type(last_error).__name__ if last_error else 'unknown error'}.") from last_error
