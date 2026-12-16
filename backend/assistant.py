"""Grok-powered adaptive incident intake."""
import logging
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from accounts import authorize
from services.grok_agent import GrokError, ask_grok

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/assistant", dependencies=[Depends(authorize)])

SYSTEM = """You are OpsMemory's incident-intake agent for an internal B2B operations team.
Your job is to gather enough context to understand an operational problem, one concise question at a time.
Ask a useful next question based on what the requester already answered; never repeat a known detail.
Do not diagnose or invent facts. Ask about service, impact, timing, recent changes, observed errors, and reproduction only when useful.
After enough context, finish and produce a clean incident summary. Finish within five requester answers.
Never ask for passwords, API keys, tokens, customer identities, or raw secret-bearing logs.
Return only valid JSON with exactly these fields:
{
  "done": boolean,
  "question": string,
  "assistant_message": string,
  "summary": string,
  "issue_text": string
}
When done is false, question must contain the single next question and the other final fields may be empty.
When done is true, issue_text must contain the complete sanitized incident context in plain text and assistant_message must briefly explain what you understood.
"""


class ConversationMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=1600)


class TurnInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    messages: list[ConversationMessage] = Field(default_factory=list, max_length=12)


def scrub(text):
    patterns = [
        r"(?is)-----BEGIN [^\n]*PRIVATE KEY-----.*?-----END [^\n]*PRIVATE KEY-----",
        r"(?i)\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|(?:api[-_ ]?key|password|secret|token)\s*[:=]\s*(?:\"[^\"]*\"|'[^']*'|[^\s,;]+))",
        r"\b(?:hsk_|sk-)[A-Za-z0-9_-]{8,}\b",
        r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
    ]
    for pattern in patterns:
        text = re.sub(pattern, "[redacted]", text)
    return text


@router.post("/turn")
async def turn(body: TurnInput):
    requester_messages = [m for m in body.messages if m.role == "user"]
    if not requester_messages:
        return {"done": False, "question": "Which service or area is affected?", "assistant_message": "", "summary": "", "issue_text": ""}
    messages = [{"role": "system", "content": SYSTEM}]
    for message in body.messages:
        messages.append({"role": message.role, "content": scrub(message.content)})
    if len(requester_messages) >= 5:
        messages.append({"role": "system", "content": "The requester has answered five questions. Finish now with the best supported incident summary."})
    try:
        result = await ask_grok(messages)
    except GrokError as exc:
        raise HTTPException(503, str(exc)) from None
    except Exception:
        logger.exception("Unexpected guided incident agent failure")
        raise HTTPException(503, "The guided incident agent failed unexpectedly. Check Render logs.") from None
    if not isinstance(result, dict):
        raise HTTPException(503, "The guided incident agent returned an invalid response.")
    done = bool(result.get("done"))
    question = scrub(str(result.get("question") or ""))[:500]
    assistant_message = scrub(str(result.get("assistant_message") or ""))[:800]
    summary = scrub(str(result.get("summary") or ""))[:1600]
    issue_text = scrub(str(result.get("issue_text") or ""))[:1600]
    if not done and not question:
        raise HTTPException(503, "The guided incident agent did not provide a next question.")
    if done and not issue_text:
        issue_text = summary or scrub("\n".join(m.content for m in requester_messages))[:1600]
    return {"done": done, "question": question, "assistant_message": assistant_message, "summary": summary, "issue_text": issue_text}
