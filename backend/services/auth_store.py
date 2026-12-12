import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Iterator, List, Optional, Tuple


PBKDF2_ITERATIONS = 200_000
TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days
MAX_SHORTLIST_ITEMS = 60
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _b64u_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64u_decode(data: str) -> bytes:
    pad = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode((data + pad).encode("ascii"))


def _shortlist_key(item: Dict[str, Any]) -> str:
    link = str(item.get("link") or "").split("?")[0].strip().lower()
    name = str(item.get("name") or "").strip().lower()
    rent = str(item.get("rent") or "").strip().lower()
    return f"{link}|{name}|{rent}"


def _hash_password(password: str, salt_hex: Optional[str] = None) -> str:
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def _verify_password(password: str, encoded: str) -> bool:
    try:
        scheme, iter_s, salt_hex, hash_hex = encoded.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iters = int(iter_s)
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), iters
        )
        return hmac.compare_digest(digest.hex(), hash_hex)
    except Exception:
        return False


def _normalize_pg_dsn(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url


class AuthStore:
    """Thread-safe store supporting PostgreSQL (via DATABASE_URL) and SQLite fallback."""

    def __init__(
        self,
        db_path: str,
        database_url: Optional[str] = None,
        secret_path: Optional[str] = None,
    ) -> None:
        self.db_path = db_path
        raw_url = (database_url if database_url is not None else os.getenv("DATABASE_URL", "")).strip()
        if raw_url.startswith(("postgres://", "postgresql://")):
            self.backend_name = "postgres"
            self.database_url = _normalize_pg_dsn(raw_url)
        else:
            self.backend_name = "sqlite"
            if raw_url.startswith("sqlite:///"):
                self.db_path = raw_url[len("sqlite:///"):]
            os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)
            self.database_url = ""

        self._lock = threading.Lock()
        self._secret = self._load_or_create_secret(secret_path)
        self._init_schema()

    def _load_or_create_secret(self, secret_path: Optional[str]) -> bytes:
        env_secret = os.getenv("AUTH_SECRET", "").strip()
        if env_secret:
            return env_secret.encode("utf-8")
        default_dir = os.path.dirname(os.path.abspath(self.db_path))
        os.makedirs(default_dir, exist_ok=True)
        path = secret_path or os.path.join(default_dir, ".auth_secret")
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    raw = f.read().strip()
                if raw:
                    return raw.encode("utf-8")
            except OSError:
                pass
        generated = secrets.token_urlsafe(32)
        try:
            with open(path, "w", encoding="utf-8") as f:
                f.write(generated)
        except OSError:
            pass
        return generated.encode("utf-8")

    @contextmanager
    def _connection(self) -> Iterator[Any]:
        if self.backend_name == "postgres":
            try:
                import psycopg
                from psycopg.rows import dict_row

                conn = psycopg.connect(
                    self.database_url,
                    row_factory=dict_row,
                    prepare_threshold=None,
                )
            except ImportError:
                import psycopg2
                import psycopg2.extras

                conn = psycopg2.connect(self.database_url, cursor_factory=psycopg2.extras.RealDictCursor)
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()
        else:
            conn = sqlite3.connect(self.db_path, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def _format_sql(self, sql: str) -> str:
        return sql.replace("?", "%s") if self.backend_name == "postgres" else sql

    def _execute(self, conn: Any, sql: str, params: Tuple[Any, ...] = ()) -> Any:
        q = self._format_sql(sql)
        if self.backend_name == "postgres":
            cur = conn.cursor()
            cur.execute(q, params)
            return cur
        return conn.execute(q, params)

    def _init_schema(self) -> None:
        statements = [
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS revoked_tokens (
                jti TEXT PRIMARY KEY,
                expires_at BIGINT NOT NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS user_shortlists (
                user_id TEXT NOT NULL,
                item_key TEXT NOT NULL,
                position INTEGER NOT NULL,
                payload_json TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (user_id, item_key)
            )
            """,
        ]
        with self._lock, self._connection() as conn:
            for stmt in statements:
                self._execute(conn, stmt)

    def _sign_token(self, user: Dict[str, Any]) -> str:
        now = int(time.time())
        payload = {
            "sub": user["id"],
            "email": user["email"],
            "name": user["name"],
            "jti": str(uuid.uuid4()),
            "iat": now,
            "exp": now + TOKEN_TTL_SECONDS,
        }
        payload_b64 = _b64u_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
        sig = hmac.new(self._secret, payload_b64.encode("ascii"), hashlib.sha256).digest()
        return f"{payload_b64}.{_b64u_encode(sig)}"

    def _decode_token_payload(self, token: str) -> Optional[Dict[str, Any]]:
        try:
            if not token or "." not in token:
                return None
            payload_b64, sig_b64 = token.strip().split(".", 1)
            expected_sig = hmac.new(self._secret, payload_b64.encode("ascii"), hashlib.sha256).digest()
            if not hmac.compare_digest(_b64u_encode(expected_sig), sig_b64):
                return None
            payload = json.loads(_b64u_decode(payload_b64).decode("utf-8"))
            if int(payload.get("exp", 0)) <= int(time.time()):
                return None
            return payload
        except Exception:
            return None

    def register_user(self, name: str, email: str, password: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        clean_name = (name or "").strip()
        clean_email = (email or "").strip().lower()
        if len(clean_name) < 2:
            return None, "Name must be at least 2 characters"
        if not EMAIL_RE.match(clean_email):
            return None, "Please enter a valid email address"
        if len(password or "") < 6:
            return None, "Password must be at least 6 characters"

        user_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        pw_hash = _hash_password(password)

        with self._lock, self._connection() as conn:
            existing = self._execute(conn, "SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
            if existing:
                return None, "An account with this email already exists"
            self._execute(
                conn,
                "INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
                (user_id, clean_name, clean_email, pw_hash, created_at),
            )

        user = {"id": user_id, "name": clean_name, "email": clean_email, "created_at": created_at}
        return {"token": self._sign_token(user), "user": user}, None

    def login_user(self, email: str, password: str) -> Optional[Dict[str, Any]]:
        clean_email = (email or "").strip().lower()
        with self._lock, self._connection() as conn:
            row = self._execute(
                conn,
                "SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?",
                (clean_email,),
            ).fetchone()
        if not row or not _verify_password(password or "", row["password_hash"]):
            return None
        user = {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "created_at": row["created_at"],
        }
        return {"token": self._sign_token(user), "user": user}

    def verify_token(self, token: Optional[str]) -> Optional[Dict[str, Any]]:
        if not token:
            return None
        payload = self._decode_token_payload(token)
        if not payload:
            return None
        jti = payload.get("jti")
        sub = payload.get("sub")
        now = int(time.time())
        with self._lock, self._connection() as conn:
            self._execute(conn, "DELETE FROM revoked_tokens WHERE expires_at <= ?", (now,))
            revoked = self._execute(conn, "SELECT jti FROM revoked_tokens WHERE jti = ?", (jti,)).fetchone()
            if revoked:
                return None
            row = self._execute(
                conn,
                "SELECT id, name, email, created_at FROM users WHERE id = ?",
                (sub,),
            ).fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "created_at": row["created_at"],
        }

    def revoke_token(self, token: Optional[str]) -> None:
        if not token:
            return
        payload = self._decode_token_payload(token)
        if not payload:
            return
        jti = payload.get("jti")
        exp = int(payload.get("exp", int(time.time()) + TOKEN_TTL_SECONDS))
        if not jti:
            return
        with self._lock, self._connection() as conn:
            self._execute(
                conn,
                "INSERT INTO revoked_tokens (jti, expires_at) VALUES (?, ?) ON CONFLICT (jti) DO NOTHING",
                (jti, exp),
            )

    def get_shortlist(self, user_id: str) -> List[Dict[str, Any]]:
        with self._lock, self._connection() as conn:
            rows = self._execute(
                conn,
                "SELECT payload_json FROM user_shortlists WHERE user_id = ? ORDER BY position ASC",
                (user_id,),
            ).fetchall()
        items: List[Dict[str, Any]] = []
        for row in rows:
            try:
                items.append(json.loads(row["payload_json"]))
            except Exception:
                continue
        return items

    def replace_shortlist(self, user_id: str, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        now = datetime.now(timezone.utc).isoformat()
        deduped: List[Tuple[str, Dict[str, Any]]] = []
        seen = set()
        for raw in items[:MAX_SHORTLIST_ITEMS]:
            if not isinstance(raw, dict) or not raw.get("name"):
                continue
            key = _shortlist_key(raw)
            if key in seen:
                continue
            seen.add(key)
            deduped.append((key, raw))

        with self._lock, self._connection() as conn:
            self._execute(conn, "DELETE FROM user_shortlists WHERE user_id = ?", (user_id,))
            for pos, (key, item) in enumerate(deduped):
                self._execute(
                    conn,
                    """
                    INSERT INTO user_shortlists (user_id, item_key, position, payload_json, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (user_id, key, pos, json.dumps(item, ensure_ascii=False), now),
                )
        return [item for _, item in deduped]

    def merge_shortlist(self, user_id: str, guest_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        existing = self.get_shortlist(user_id)
        combined = list(guest_items or []) + existing
        return self.replace_shortlist(user_id, combined)
