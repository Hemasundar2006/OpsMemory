"""Deterministic incident intake for the requester chat."""
import re

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from accounts import authorize

router = APIRouter(prefix="/api/assistant", dependencies=[Depends(authorize)])

INITIAL_QUESTION = "Which service or area is affected?"


class ConversationMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=1600)


class TurnInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    messages: list[ConversationMessage] = Field(default_factory=list, max_length=14)


def scrub(text):
    patterns = [
        r"(?is)-----BEGIN [^\n]*PRIVATE KEY-----.*?-----END [^\n]*PRIVATE KEY-----",
        r"(?i)\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|(?:api[-_ ]?key|password|secret|token)\s*[:=]\s*(?:\"[^\"]*\"|'[^']*'|[^\s,;]+))",
        r"\b(?:hsk_|sk-)[A-Za-z0-9_-]{8,}\b",
        r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
    ]
    for pattern in patterns:
        text = re.sub(pattern, "[redacted]", text)
    return text.strip()


def question_for(answer_count, answers):
    if answer_count == 0:
        return INITIAL_QUESTION
    if answer_count == 1:
        service = answers[0].lower()
        if re.search(r"\b(login|auth|access|password|sso|permission|401|403)\b", service):
            return "What exact sign-in or permission error are you seeing?"
        return "What is the main symptom or error you are seeing?"
    if answer_count == 2:
        return "How is this affecting you or your team?"
    if answer_count == 3:
        return "When did it start, and does it happen every time?"
    if answer_count == 4:
        return "Was there a recent deployment, configuration change, or error message?"
    return "What is the problem you want us to investigate?"


def incident_text(answers):
    labels = [
        "Affected service or area",
        "Observed symptom or error",
        "Business or team impact",
        "Timing and reproduction",
        "Recent changes or additional evidence",
        "Requester problem statement",
    ]
    return "\n".join(
        f"{label}: {answer}" for label, answer in zip(labels, answers) if answer
    )[:1600]


@router.post("/turn")
async def turn(body: TurnInput):
    answers = [scrub(message.content) for message in body.messages if message.role == "user"]
    if not answers:
        return {"done": False, "question": INITIAL_QUESTION, "assistant_message": "", "summary": "", "issue_text": ""}

    if len(answers) < 6:
        return {
            "done": False,
            "question": question_for(len(answers), answers),
            "assistant_message": "",
            "summary": "",
            "issue_text": "",
        }

    issue_text = incident_text(answers)
    return {
        "done": True,
        "question": "",
        "assistant_message": "I have enough details to understand the incident. I’ll create the ticket and check whether a verified fix exists for a similar problem.",
        "summary": issue_text,
        "issue_text": issue_text,
    }
