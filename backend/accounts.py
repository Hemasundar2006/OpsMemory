"""Local account and browser session management."""
import argparse
import getpass
import hashlib
import hmac
import os
import re
import secrets
import time
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from services.database import connect

session_router = APIRouter(prefix="/api/session")
COOKIE = "opsmemory_session"
LIFETIME = 12 * 60 * 60
WINDOW = 15 * 60
LOOPBACK = {"127.0.0.1","localhost","::1"}

def init_accounts():
    statements = (
        "CREATE TABLE IF NOT EXISTS accounts(username TEXT PRIMARY KEY, salt BYTEA NOT NULL, password_hash BYTEA NOT NULL)",
        "CREATE TABLE IF NOT EXISTS account_sessions(token_hash TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES accounts(username), expires BIGINT NOT NULL)",
        "CREATE TABLE IF NOT EXISTS login_attempts(client TEXT NOT NULL, attempted_at BIGINT NOT NULL)",
        "CREATE INDEX IF NOT EXISTS attempts_by_client ON login_attempts(client,attempted_at)",
    )
    with connect() as con:
<<<<<<< HEAD
        for statement in statements:
            con.execute(statement)
=======
        con.executescript("""
        CREATE TABLE IF NOT EXISTS accounts(username TEXT PRIMARY KEY, salt BYTEA NOT NULL, password_hash BYTEA NOT NULL);
        CREATE TABLE IF NOT EXISTS account_sessions(token_hash TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES accounts(username), expires INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS login_attempts(client TEXT NOT NULL, attempted_at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS attempts_by_client ON login_attempts(client,attempted_at);
        """)
>>>>>>> 156db46ec4d52e7ee6573ddc544b188a3154229e

def bootstrap_account():
    username = os.getenv("OPSMEMORY_BOOTSTRAP_USERNAME", "").strip()
    password = os.getenv("OPSMEMORY_BOOTSTRAP_PASSWORD", "")
    if not username and not password:
        return
    if not username or not password.strip():
        raise RuntimeError("Set both OPSMEMORY_BOOTSTRAP_USERNAME and OPSMEMORY_BOOTSTRAP_PASSWORD.")
    create_account(username, password, first_only=True)

def digest(password,salt):
    return hashlib.scrypt(password.encode(),salt=salt,n=2**14,r=8,p=1,dklen=32)

def create_account(username,password, *, first_only=False):
    username=username.strip().lower()
    if not re.fullmatch(r"[a-z0-9][a-z0-9_.-]{2,39}",username):
        raise ValueError("Use 3–40 letters, digits, dots, underscores or hyphens for the username.")
    if not 16<=len(password)<=128:
        raise ValueError("Use a password of 16–128 characters.")
    salt=secrets.token_bytes(16)
    with connect() as con:
<<<<<<< HEAD
        row=con.execute("INSERT INTO accounts(username,salt,password_hash) VALUES(%s,%s,%s) ON CONFLICT(username) DO NOTHING",(username,salt,digest(password,salt)))
=======
        if first_only:
            if con.execute("SELECT 1 FROM accounts LIMIT 1").fetchone():
                return False
        row=con.execute("INSERT INTO accounts VALUES(?,?,?) ON CONFLICT(username) DO NOTHING",(username,salt,digest(password,salt)))
>>>>>>> 156db46ec4d52e7ee6573ddc544b188a3154229e
        return row.rowcount==1

class Credentials(BaseModel):
    model_config=ConfigDict(extra="forbid")
    username:str=Field(min_length=1,max_length=40)
    password:str=Field(min_length=1,max_length=128)

def write_guard(req:Request):
    site=req.headers.get("sec-fetch-site")
    origin=req.headers.get("origin")
    host=(req.headers.get("host") or "").lower()
    if site=="cross-site":
        raise HTTPException(403,"Use the OpsMemory app to send this request.")
    if origin:
        parsed=urlsplit(origin)
        if parsed.netloc.lower()!=host or parsed.path or parsed.query or parsed.fragment or (
            parsed.scheme!="https" and not (parsed.scheme=="http" and parsed.hostname in LOOPBACK)):
            raise HTTPException(403,"Use the OpsMemory app to send this request.")
    if req.headers.get("content-type","").split(";")[0].strip().lower()!="application/json":
        raise HTTPException(415,"JSON is required.")

def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def session_user(req):
    token=req.cookies.get(COOKIE,"")
    if not re.fullmatch(r"[A-Za-z0-9_-]{32,100}",token):
        return None
    with connect() as con:
        row=con.execute("SELECT username FROM account_sessions WHERE token_hash=%s AND expires>%s",
            (token_digest(token),int(time.time()))).fetchone()
    return row["username"] if row else None

def authorize(request:Request):
    if not session_user(request):
        raise HTTPException(401,"Sign in to OpsMemory.")
    if request.method not in ("GET","HEAD","OPTIONS"):
        write_guard(request)

@session_router.get("")
def status(request:Request):
    return {"username":session_user(request)}

@session_router.post("/login",dependencies=[Depends(write_guard)])
def login(body:Credentials,request:Request,response:Response):
    now=int(time.time())
    client=hashlib.sha256((request.client.host if request.client else "unknown").encode()).hexdigest()
    username=body.username.lower().strip()
    with connect() as con:
<<<<<<< HEAD
        con.execute("DELETE FROM login_attempts WHERE attempted_at<%s",(now-WINDOW,))
        attempts=con.execute("SELECT COUNT(*) AS count FROM login_attempts WHERE client=%s",(client,)).fetchone()["count"]
=======
        con.execute("DELETE FROM login_attempts WHERE attempted_at<?",(now-WINDOW,))
        attempts=con.execute("SELECT COUNT(*) AS count FROM login_attempts WHERE client=?",(client,)).fetchone()
        attempts=attempts["count"] if isinstance(attempts, dict) else attempts[0]
>>>>>>> 156db46ec4d52e7ee6573ddc544b188a3154229e
        if attempts>=20:
            raise HTTPException(429,"Too many attempts. Try again later.")
        con.execute("INSERT INTO login_attempts VALUES(%s,%s)",(client,now))
        row=con.execute("SELECT salt,password_hash FROM accounts WHERE username=%s",(username,)).fetchone()
    pw=digest(body.password,row["salt"] if row else b"\x00"*16)
    if not hmac.compare_digest(pw,row["password_hash"] if row else b"\x00"*32) or not row:
        raise HTTPException(401,"Incorrect username or password.")
    token=secrets.token_urlsafe(32)
    with connect() as con:
        con.execute("DELETE FROM account_sessions WHERE expires<=%s",(now,))
        old=request.cookies.get(COOKIE,"")
        if old:
            con.execute("DELETE FROM account_sessions WHERE token_hash=%s",(token_digest(old),))
        con.execute("INSERT INTO account_sessions VALUES(%s,%s,%s)",(token_digest(token),username,now+LIFETIME))
        con.execute("DELETE FROM login_attempts WHERE client=%s",(client,))
    response.set_cookie(COOKIE,token,httponly=True,samesite="strict",max_age=LIFETIME,path="/",
        secure=request.url.scheme=="https" or request.url.hostname not in LOOPBACK)
    return {"username":username}

@session_router.post("/logout",dependencies=[Depends(write_guard)])
def logout(request:Request,response:Response):
    token=request.cookies.get(COOKIE,"")
    if token:
        with connect() as con:
            con.execute("DELETE FROM account_sessions WHERE token_hash=%s",(token_digest(token),))
    response.delete_cookie(COOKIE,path="/",httponly=True,samesite="strict",
        secure=request.url.scheme=="https" or request.url.hostname not in LOOPBACK)
    return {"username":None}

if __name__=="__main__":
    parser=argparse.ArgumentParser(description="Create a private OpsMemory account.")
    parser.add_argument("username")
    args=parser.parse_args()
    load_dotenv(Path(__file__).resolve().parents[1]/".env")
    password=getpass.getpass("Password (at least 16 characters): ")
    if password!=getpass.getpass("Confirm password: "):
        raise SystemExit("Passwords do not match.")
    init_accounts()
    if not create_account(args.username,password):raise SystemExit("That account already exists.")
    print(f"Account created: {args.username}")
