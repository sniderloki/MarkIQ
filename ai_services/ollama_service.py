import json

import httpx

from backend.config import OLLAMA_BASE_URL, OLLAMA_MODEL, OLLAMA_TIMEOUT_SECONDS


class OllamaError(RuntimeError):
    pass


class OllamaService:
    """Service layer for local LLM interactions via Ollama (https://ollama.com)."""

    def __init__(self, model: str | None = None, base_url: str | None = None):
        self.model = model or OLLAMA_MODEL
        self.base_url = (base_url or OLLAMA_BASE_URL).rstrip("/")

    def generate(self, prompt: str, system: str | None = None, json_mode: bool = False, temperature: float = 0.7) -> str:
        payload = {"model": self.model, "prompt": prompt, "stream": False, "options": {"temperature": temperature}}
        if system:
            payload["system"] = system
        if json_mode:
            payload["format"] = "json"
        try:
            r = httpx.post(f"{self.base_url}/api/generate", json=payload, timeout=OLLAMA_TIMEOUT_SECONDS)
            r.raise_for_status()
        except httpx.HTTPError as exc:
            raise OllamaError(f"Ollama request failed ({self.base_url}, model '{self.model}'): {exc}") from exc
        return r.json().get("response", "")

    def generate_json(self, prompt: str, system: str | None = None) -> dict:
        text = self.generate(prompt, system=system, json_mode=True, temperature=0.4)
        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise OllamaError(f"Model did not return valid JSON: {text[:200]}") from exc

    def is_available(self) -> bool:
        try:
            r = httpx.get(f"{self.base_url}/api/tags", timeout=3)
            return r.status_code == 200 and any(m.get("name", "").split(":")[0] == self.model.split(":")[0] for m in r.json().get("models", []))
        except httpx.HTTPError:
            return False
