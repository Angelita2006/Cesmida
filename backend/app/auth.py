from __future__ import annotations

import os
from uuid import UUID

import jwt
from fastapi import Header, HTTPException
from dotenv import load_dotenv
from jwt import InvalidTokenError, PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError, PyJWKClientError

load_dotenv()

AUTH_REQUIRED = os.getenv("AUTH_REQUIRED", "true").strip().lower() not in {"0", "false", "no"}
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET", "")
_jwks_client: PyJWKClient | None = None


def _client() -> PyJWKClient:
    global _jwks_client
    if not SUPABASE_URL:
        raise HTTPException(503, "La API no tiene configurado SUPABASE_URL.")
    if _jwks_client is None:
        _jwks_client = PyJWKClient(
            f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json",
            cache_keys=True,
            timeout=5,
        )
    return _jwks_client


def _user_id(token: str) -> str:
    issuer = f"{SUPABASE_URL}/auth/v1"
    try:
        algorithm = jwt.get_unverified_header(token).get("alg")
        if algorithm == "HS256" and SUPABASE_JWT_SECRET:
            payload = jwt.decode(
                token,
                SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                audience="authenticated",
                issuer=issuer,
            )
        elif algorithm in {"ES256", "RS256", "EdDSA"}:
            signing_key = _client().get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[algorithm],
                audience="authenticated",
                issuer=issuer,
            )
        else:
            raise InvalidTokenError("Unsupported signing algorithm")
        return str(UUID(payload["sub"]))
    except PyJWKClientConnectionError as exc:
        raise HTTPException(503, "No se pudo contactar con Supabase para validar la sesión.") from exc
    except (InvalidTokenError, PyJWKClientError, KeyError, TypeError, ValueError) as exc:
        raise HTTPException(401, "La sesión no es válida o ha caducado.") from exc


def authenticated_user(authorization: str | None = Header(default=None)) -> str | None:
    if not AUTH_REQUIRED:
        return None
    if not SUPABASE_URL:
        raise HTTPException(503, "La API no tiene configurado SUPABASE_URL.")
    if not authorization:
        raise HTTPException(401, "Inicia sesión para usar Cesmida.")
    scheme, separator, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not separator or not token.strip():
        raise HTTPException(401, "Se requiere un token de acceso válido.")
    return _user_id(token.strip())
