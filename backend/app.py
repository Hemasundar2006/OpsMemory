"""OpsMemory ticket API and application entry point."""
import asyncio
import json
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, UUID4

from services.database import connect, init_database
from accounts import authorize, bootstrap_account, init_accounts, require_investigator, session_identity, session_router
from assistant import router as assistant_router
from services.hindsight_client import get_hindsight_client

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "frontend" / "dist"
SERVICE = "opsmemory-live"
lock = asyncio.Lock()

def bank_id():
    value = os.getenv("OPSMEMORY_BANK_ID", "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,120}", value) or value == "1124" or value.startswith("opsmemory-demo-"):
        raise RuntimeError("Configure a separate OPSMEMORY_BANK_ID for live ticket history.")
    return value

@asynccontextmanager
async def lifespan(app):
    bank_id()
    if not os.getenv("HINDSIGHT_API_KEY"):
        raise RuntimeError("Set HINDSIGHT_API_KEY in server secrets.")
    if os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.ai").rstrip("/") not in {
        "https://api.hindsight.ai","https://api.hindsight.vectorize.io"
    }:
        raise RuntimeError("Use the official Hindsight Cloud API URL.")
    init_database()
    init_accounts()
    bootstrap_account()
    with connect() as con:
        con.execute("INSERT INTO services(id,name) VALUES(%s,%s) ON CONFLICT(id) DO NOTHING",(SERVICE,"OpsMemory Live"))
        con.execute("CREATE TABLE IF NOT EXISTS live_fix_refs (ticket_id TEXT PRIMARY KEY REFERENCES incidents(id), bank_id TEXT NOT NULL, doc TEXT NOT NULL)")
    try:
        yield
    finally:
        client = getattr(get_hindsight_client, "cache_info", None)
        if client is not None and client().currsize:
            await get_hindsight_client().aclose()

app = FastAPI(title="OpsMemory", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
api = APIRouter(prefix="/api/tickets", dependencies=[Depends(authorize)])

@app.middleware("http")
async def headers(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    return response

@app.get("/health")
def health():
    return {"status":"ok"}

class TicketInput(BaseModel):
    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)
    request_id: UUID4
    issue: str = Field(min_length=10,max_length=1600)

class FixInput(BaseModel):
    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)
    cause: str = Field(min_length=3,max_length=1000)
    fix: str = Field(min_length=5,max_length=1600)
    confirmed: bool

class PreviewInput(BaseModel):
    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)
    issue: str = Field(min_length=10,max_length=1600)

class TicketMessageInput(BaseModel):
    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1,max_length=1600)

class TicketCreateInput(TicketInput):
    messages: list[TicketMessageInput] = Field(default_factory=list,max_length=30)

class FeedbackInput(BaseModel):
    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)
    verdict: str = Field(pattern="^(resolved|not_resolved)$")
    message: str = Field(default="",max_length=1600)

class ResolutionNotification(BaseModel):
    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)
    content: str = Field(min_length=1,max_length=1600)

def safe(text):
    """Only clean summaries are eligible for external knowledge storage."""
    patterns = [
        r"(?is)-----BEGIN [^\n]*PRIVATE KEY-----.*?-----END [^\n]*PRIVATE KEY-----",
        r"(?i)\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|(?:api[-_ ]?key|password|secret|token)\s*[:=]\s*(?:\"[^\"]*\"|'[^']*'|[^\s,;]+))",
        r"\b(?:hsk_|sk-)[A-Za-z0-9_-]{8,}\b",
        r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
    ]
    for pattern in patterns:
        text = re.sub(pattern, "[redacted]", text)
    return text

def row_for(ticket_id, request=None):
    params=[ticket_id,SERVICE]
    visibility=""
    if request is not None:
        identity=session_identity(request)
        if identity and identity["role"]!="investigator":
            visibility=" AND i.created_by=%s"
            params.append(identity["username"])
    with connect() as con:
        row=con.execute("SELECT i.id,i.title,i.symptoms,i.status,i.root_cause,i.resolution,i.created_by,i.created_at,r.bank_id,r.doc FROM incidents i LEFT JOIN live_fix_refs r ON r.ticket_id=i.id WHERE i.id=%s AND i.service_id=%s"+visibility,params).fetchone()
    if not row:
        raise HTTPException(404,"Ticket not found.")
    out=dict(row)
    out["memory_saved"] = out.pop("bank_id") == bank_id() and bool(out["doc"])
    out.pop("doc")
    with connect() as con:
        out["messages"] = [dict(message) for message in con.execute(
            "SELECT id,sender_role,sender_username,content,created_at FROM incident_messages WHERE incident_id=%s ORDER BY created_at,id",
            (ticket_id,),
        ).fetchall()]
    return out

def add_message(ticket_id, role, content, username=""):
    if not content:
        return
    with connect() as con:
        con.execute(
            "INSERT INTO incident_messages(incident_id,sender_role,sender_username,content) VALUES(%s,%s,%s,%s)",
            (ticket_id,role,username,content[:1600]),
        )

def troubleshooting(issue):
    s=issue.lower()
    if re.search(r"\b(?:timeout|slow|502|503|504|queue|latency)\b",s):
        return ["Check the error timestamp against service logs and any recent changes.","Compare request latency, queue depth, and worker capacity with a healthy period.","Confirm which component fails before changing settings."]
    if re.search(r"\b(?:login|password|session|auth|401|403)\b",s):
        return ["Confirm the exact error and whether it affects more than one account.","Check sign-in logs, account status and recent configuration changes.","Verify the expected permissions; do not share passwords or tokens."]
    return ["Record the exact error, time, and steps to reproduce.","Check recent changes and review logs for the affected feature.","Verify the cause before changing anything. Save the fix only after it works."]

def terms(s):
    return set(re.findall(r"[a-z0-9]+",s.lower())) - set("the of a an to was is for with that user please issue problem how can we i my on in and when after again".split())

async def lookup_issue(issue, request=None, exclude_id=None):
    kb=bank_id()
    params=[SERVICE,kb]
    exclusion=""
    if exclude_id:
        exclusion=" AND i.id<>%s"
        params.append(exclude_id)
    visibility=""
    identity=session_identity(request) if request is not None else None
    if identity and identity["role"]!="investigator":
        visibility=" AND i.created_by=%s"
        params.append(identity["username"])
    with connect() as con:
        rows=con.execute("SELECT i.id,i.symptoms,i.root_cause,i.resolution,r.doc FROM incidents i JOIN live_fix_refs r ON r.ticket_id=i.id WHERE i.service_id=%s AND i.status='resolved' AND r.bank_id=%s"+exclusion+visibility,params).fetchall()
    if not rows:
        return {"state":"no_match","steps":troubleshooting(issue)}
    try:
        recall=await asyncio.wait_for(get_hindsight_client().arecall(bank_id=kb,query=safe(issue)[:1200],tags=[GRAPH_TAG],tags_match="all_strict"),12)
    except Exception:
        return {"state":"unavailable","steps":troubleshooting(issue)}
    by_doc={r["doc"]:r for r in rows}
    current=terms(issue)
    hits={}
    for hit in recall.results:
        value=hit.text if isinstance(hit.text,str) else ""
        linked=by_doc.get(getattr(hit,"document_id",None))
        if linked is None:
            ids=re.findall(r"\bOPS-[0-9a-fA-F]{32}\b",value)
            linked=next((by_doc["live-fix-"+x.lower()] for x in ids if "live-fix-"+x.lower() in by_doc),None)
        if not linked:
            continue
        prev=terms(linked["symptoms"])
        shared=current & prev
        cur_codes={x for x in current if re.fullmatch(r"[45]\d\d",x)}
        old_codes={x for x in prev if re.fullmatch(r"[45]\d\d",x)}
        if cur_codes and old_codes and cur_codes.isdisjoint(old_codes):
            continue
        score=len(shared)/max(min(len(current),len(prev)),1)
        if len(shared)>=2 and score>=.30:
            hits[linked["id"]]=(score,linked)
    ranked=sorted(hits.values(),key=lambda item:item[0],reverse=True)
    if not ranked:
        return {"state":"no_match","steps":troubleshooting(issue)}
    if len(ranked)>1 and ranked[0][0]-ranked[1][0]<.12 and ranked[0][1]["resolution"]!=ranked[1][1]["resolution"]:
        return {"state":"ambiguous","steps":troubleshooting(issue)}
    source=ranked[0][1]
    return {"state":"match","source":source["id"],"cause":source["root_cause"],"fix":source["resolution"],"steps":[source["resolution"],"Confirm the affected service has recovered and the original symptom is gone.","If the problem returns, report the new error and timestamp so the investigator can compare the recurrence."],"previous_report":True}

async def lookup(row, request=None):
    return await lookup_issue(row["symptoms"], request, row["id"])

@api.get("")
def tickets(request:Request):
    identity=session_identity(request)
    params=[SERVICE]
    visibility=""
    if identity["role"]!="investigator":
        visibility=" AND created_by=%s"
        params.append(identity["username"])
    with connect() as con:
        return [dict(row) for row in con.execute("SELECT id,title,status,created_at FROM incidents WHERE service_id=%s"+visibility+" ORDER BY created_at DESC,id DESC LIMIT 100",params)]

@api.get("/notifications")
def notifications(request:Request):
    identity=session_identity(request)
    with connect() as con:
        return [dict(row) for row in con.execute(
            "SELECT id,incident_id,kind,content,created_at FROM incident_notifications WHERE recipient=%s AND read_at IS NULL ORDER BY created_at,id LIMIT 20",
            (identity["username"],),
        ).fetchall()]

@api.post("/notifications/{notification_id}/read")
def mark_notification_read(notification_id:int,request:Request):
    identity=session_identity(request)
    with connect() as con:
        con.execute(
            "UPDATE incident_notifications SET read_at=CURRENT_TIMESTAMP WHERE id=%s AND recipient=%s",
            (notification_id,identity["username"]),
        )
    return {"ok":True}

@api.get("/{ticket_id}")
def get_ticket(ticket_id:str,request:Request):
    return row_for(ticket_id,request)

@api.post("/preview")
async def preview(body:PreviewInput,request:Request):
    issue=safe(body.issue)
    return {"answer":await lookup_issue(issue,request)}

@api.post("",status_code=201)
async def create(body:TicketCreateInput,request:Request):
    ticket_id="OPS-"+body.request_id.hex
    issue=safe(body.issue)
    title=issue.splitlines()[0][:125]
    identity=session_identity(request)
    with connect() as con:
        inserted=con.execute("INSERT INTO incidents(id,service_id,title,symptoms,severity,created_by) VALUES(%s,%s,%s,%s,%s,%s) ON CONFLICT(id) DO NOTHING",(ticket_id,SERVICE,title,issue,"SEV-3",identity["username"])).rowcount==1
        if inserted:
            messages=body.messages or [TicketMessageInput(role="user",content=issue)]
            for message in messages:
                role="requester" if message.role=="user" else message.role
                sender=identity["username"] if role=="requester" else ""
                con.execute("INSERT INTO incident_messages(incident_id,sender_role,sender_username,content) VALUES(%s,%s,%s,%s)",(ticket_id,role,sender,safe(message.content)))
    ticket=row_for(ticket_id,request)
    if ticket["symptoms"]!=issue:
        raise HTTPException(409,"This request was already used for a different issue.")
    return {"ticket":ticket,"answer":await lookup(ticket,request)}

@api.post("/{ticket_id}/feedback")
async def feedback(ticket_id:str,body:FeedbackInput,request:Request):
    ticket=row_for(ticket_id,request)
    identity=session_identity(request)
    detail=safe(body.message)
    content="Requester confirmed the solution resolved the problem." if body.verdict=="resolved" else "Requester marked the solution as not resolved."+(f" Additional details: {detail}" if detail else "")
    add_message(ticket_id,"requester",content,identity["username"])
    if body.verdict=="not_resolved":
        with connect() as con:
            con.execute("UPDATE incidents SET status='investigating',resolved_at=NULL WHERE id=%s AND service_id=%s",(ticket_id,SERVICE))
            investigators=con.execute("SELECT username FROM accounts WHERE role='investigator'").fetchall()
            for investigator in investigators:
                con.execute("INSERT INTO incident_notifications(incident_id,recipient,kind,content) VALUES(%s,%s,%s,%s)",(ticket_id,investigator["username"],"requester_followup",f"Requester marked {ticket_id} as not resolved and added a follow-up message."))
    return {"ticket":row_for(ticket_id,request)}

@api.post("/{ticket_id}/search")
async def search(ticket_id:str,request:Request):
    return await lookup(row_for(ticket_id,request),request)

@api.post("/{ticket_id}/resolve",dependencies=[Depends(require_investigator)])
async def resolve(ticket_id:str,body:FixInput,request:Request):
    if not body.confirmed:
        raise HTTPException(422,"Confirm the fix worked first.")
    async with lock:
        ticket=row_for(ticket_id,request)
        cause,fix=safe(body.cause),safe(body.fix)
        doc="live-fix-"+ticket_id.lower()
        kb=bank_id()
        with connect() as con:
            con.execute("UPDATE incidents SET status='resolved',root_cause=%s,resolution=%s,resolved_at=COALESCE(resolved_at,CURRENT_TIMESTAMP) WHERE id=%s AND service_id=%s",(cause,fix,ticket_id,SERVICE))
            con.execute("DELETE FROM live_fix_refs WHERE ticket_id=%s",(ticket_id,))
            con.execute("INSERT INTO incident_messages(incident_id,sender_role,sender_username,content) VALUES(%s,%s,%s,%s)",(ticket_id,"investigator",session_identity(request)["username"],f"Confirmed cause: {cause}\nSuccessful action: {fix}"))
            if ticket["created_by"]:
                con.execute("INSERT INTO incident_notifications(incident_id,recipient,kind,content) VALUES(%s,%s,%s,%s)",(ticket_id,ticket["created_by"],"resolution_updated",f"An investigator updated the solution for {ticket_id}.\nConfirmed cause: {cause}\nTroubleshooting steps: {fix}\nPlease review the solution and choose Resolved or Not resolved."))
        content=json.dumps({"ticket_id":ticket_id,"issue":ticket["symptoms"],"confirmed_cause":cause,"verified_fix":fix},ensure_ascii=False)
        try:
            result=await asyncio.wait_for(get_hindsight_client().aretain(bank_id=kb,document_id=doc,content=content,update_mode="replace",tags=[GRAPH_TAG],observation_scopes="per_tag"),15)
            if getattr(result,"success",True) is False:
                raise RuntimeError("Not accepted")
        except Exception:
            return {"ticket":row_for(ticket_id,request),"memory_saved":False}
        with connect() as con:
            con.execute("INSERT INTO live_fix_refs(ticket_id,bank_id,doc) VALUES(%s,%s,%s)",(ticket_id,kb,doc))
        return {"ticket":row_for(ticket_id,request),"memory_saved":True}

app.include_router(api)
app.include_router(session_router)
app.include_router(assistant_router)
app.mount("/frontend/assets",StaticFiles(directory=DIST / "assets",check_dir=False),name="assets")

@app.get("/")
@app.get("/frontend/")
def index():
    # The production UI is hosted by Vercel.  Keep the API service healthy
    # when Render deploys only the backend and therefore has no frontend/dist.
    if not (DIST / "index.html").is_file():
        return JSONResponse({"status": "ok", "service": "opsmemory-api", "frontend": "deployed separately"})
    return FileResponse(DIST / "index.html")

GRAPH_TAG = "opsmemory-verified-fix"

def fetch_graph():
    from urllib.parse import urlencode
    from urllib.request import Request as HttpRequest, build_opener, HTTPRedirectHandler

    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):
            return None

    base = os.getenv("HINDSIGHT_BASE_URL","https://api.hindsight.ai").rstrip("/")
    if base not in {"https://api.hindsight.ai","https://api.hindsight.vectorize.io"}:
        raise ValueError("Unsupported memory provider")
    params = urlencode({"limit":150,"tags":GRAPH_TAG,"tags_match":"all_strict"})
    req = HttpRequest(f"{base}/v1/default/banks/{bank_id()}/graph?{params}",
        headers={"Authorization":"Bearer "+os.environ["HINDSIGHT_API_KEY"],"Accept":"application/json"})
    with build_opener(NoRedirect).open(req,timeout=10) as res:
        raw = res.read(2_000_001)
    if len(raw)>2_000_000:
        raise ValueError("Graph response exceeds supported size")
    return json.loads(raw)

def summarize_graph(payload):
    from collections import Counter
    nodes = {str(n["data"]["id"]):n["data"] for n in payload["nodes"] if n.get("data",{}).get("id")}
    edges = {}
    for edge in payload["edges"]:
        e = edge.get("data",{})
        source,target = str(e.get("source","")),str(e.get("target",""))
        if source==target or source not in nodes or target not in nodes:
            continue
        kind = re.sub(r"[^a-z_]+","",str(e.get("linkType","")).lower()) or "other"
        key = (tuple(sorted((source,target))), kind)
        edges.setdefault(key,e)
    kinds=Counter(key[1] for key in edges)
    shared=Counter()
    for (_,kind),edge in edges.items():
        label = safe(str(edge.get("entityName") or "")).strip()[:90]
        if kind=="entity" and label and label not in ("[redacted]","None"):
            shared[label]+=1
    return {"memory_count":len(nodes),"connection_count":len(edges),
        "link_types":[{"label":k,"count":v} for k,v in kinds.most_common(5)],
        "shared_entities":[{"label":k,"count":v} for k,v in shared.most_common(5)],
        "is_sample":len(nodes)>=150 or int(payload.get("total_units") or 0)>len(nodes)}

@app.get("/api/graph-summary",dependencies=[Depends(require_investigator)])
def graph_summary():
    try:
        return summarize_graph(fetch_graph())
    except Exception:
        raise HTTPException(503,"Hindsight graph is temporarily unavailable. Try again.") from None
