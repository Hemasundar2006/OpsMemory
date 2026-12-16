"""Small OpenAI-compatible client for the xAI Grok API."""
import asyncio
import json
import logging
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

logger = logging.getLogger(__name__)

class GrokError(RuntimeError):
    pass


def _provider_message(detail):
    try:
        value = json.loads(detail)
    except (TypeError, ValueError):
        return ""
    error = value.get("error") if isinstance(value, dict) else None
    if isinstance(error, dict):
        return str(error.get("message") or "")
    if isinstance(error, str):
        return error
    return ""


def _response_content(body):
    if isinstance(body.get("output"), list):
        chunks = []
        for item in body["output"]:
            if not isinstance(item, dict):
                continue
            for part in item.get("content") or []:
                if isinstance(part, dict) and part.get("type") == "output_text":
                    text = part.get("text")
                    if isinstance(text, str):
                        chunks.append(text)
        return "".join(chunks)
    choices = body.get("choices")
    if isinstance(choices, list) and choices and isinstance(choices[0], dict):
        message = choices[0].get("message") or {}
        return message.get("content", "") if isinstance(message, dict) else ""
    return ""


def _call(messages):
    api_key = os.getenv("XAI_API_KEY", "").strip()
    if not api_key:
        raise GrokError("Set XAI_API_KEY to enable the guided incident agent.")
    endpoint = os.getenv("XAI_BASE_URL", "https://api.x.ai/v1/responses").rstrip("/")
    if endpoint.endswith("/chat/completions"):
        payload_data = {"model": os.getenv("XAI_MODEL", "grok-4.7"), "messages": messages, "temperature": 0.2, "max_tokens": 700}
    else:
        if not endpoint.endswith("/responses"):
            endpoint += "/responses"
        payload_data = {"model": os.getenv("XAI_MODEL", "grok-4.7"), "input": messages, "store": False}
    payload = json.dumps(payload_data).encode()
    request = Request(endpoint, data=payload, method="POST", headers={
        "Authorization": "Bearer " + api_key,
        "Content-Type": "application/json",
        "Accept": "application/json",
    })
    try:
        with urlopen(request, timeout=18) as response:
            raw = response.read(1_000_001)
    except HTTPError as exc:
        detail = exc.read(2000).decode("utf-8", "replace")
        logger.error("xAI Grok request failed: status=%s body=%s", exc.code, detail[:1000])
        provider_message = _provider_message(detail)
        if exc.code in (401, 403):
            raise GrokError("Grok API authentication failed. Check XAI_API_KEY in Render.") from exc
        if exc.code == 404:
            raise GrokError("The configured Grok model or endpoint was not found. Check XAI_MODEL.") from exc
        if exc.code == 429:
            raise GrokError("Grok API rate limit reached. Try again shortly.") from exc
        if 400 <= exc.code < 500:
            safe_detail = str(provider_message).replace("\n", " ")[:240]
            message = "Grok rejected the request. Check XAI_MODEL and the API configuration."
            if safe_detail:
                message += " Provider: " + safe_detail
            raise GrokError(message) from exc
        raise GrokError("The guided incident agent is temporarily unavailable.") from exc
    except (URLError, TimeoutError, OSError) as exc:
        logger.error("xAI Grok network request failed: %s", exc)
        raise GrokError("The guided incident agent is temporarily unavailable.") from exc
    if len(raw) > 1_000_000:
        raise GrokError("The guided incident agent returned an oversized response.")
    try:
        body = json.loads(raw)
        content = _response_content(body)
        if not isinstance(content, str) or not content.strip():
            raise ValueError("xAI response contained no text")
        if not isinstance(content, str):
            return content
        cleaned = content.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.split("\n", 1)[-1]
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3].strip()
        start, end = cleaned.find("{"), cleaned.rfind("}")
        if start >= 0 and end > start:
            cleaned = cleaned[start:end + 1]
        return json.loads(cleaned)
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        logger.exception("xAI Grok response parsing failed")
        raise GrokError("The guided incident agent returned an invalid response.") from exc


async def ask_grok(messages):
    return await asyncio.to_thread(_call, messages)
