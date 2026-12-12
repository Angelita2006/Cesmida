from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import jwt
from fastapi import HTTPException

from app import auth
from app.main import app


class SupabaseAuthTests(unittest.TestCase):
    def setUp(self):
        self.settings = (
            patch.object(auth, "AUTH_REQUIRED", True),
            patch.object(auth, "SUPABASE_URL", "https://cesmida-test.supabase.co"),
            patch.object(auth, "SUPABASE_JWT_SECRET", "test-signing-secret-with-32-bytes-minimum"),
        )
        for setting in self.settings:
            setting.start()
            self.addCleanup(setting.stop)

    def token(self, **overrides):
        now = datetime.now(timezone.utc)
        claims = {
            "sub": "03b9aaca-8fd1-4f37-9ed1-2db43521b48d",
            "aud": "authenticated",
            "iss": "https://cesmida-test.supabase.co/auth/v1",
            "iat": now,
            "exp": now + timedelta(minutes=5),
        }
        claims.update(overrides)
        return jwt.encode(claims, "test-signing-secret-with-32-bytes-minimum", algorithm="HS256")

    def test_requires_bearer_token(self):
        with self.assertRaises(HTTPException) as error:
            auth.authenticated_user(None)
        self.assertEqual(error.exception.status_code, 401)

    def test_rejects_token_with_wrong_audience(self):
        with self.assertRaises(HTTPException) as error:
            auth.authenticated_user(f"Bearer {self.token(aud='anon')}")
        self.assertEqual(error.exception.status_code, 401)

    def test_returns_verified_account_id(self):
        user_id = auth.authenticated_user(f"Bearer {self.token()}")
        self.assertEqual(user_id, "03b9aaca-8fd1-4f37-9ed1-2db43521b48d")

    def test_api_data_routes_require_authentication(self):
        routes = [route for route in app.routes if getattr(route, "path", "").startswith("/api/")]
        protected_routes = [route for route in routes if route.path != "/api/health"]
        self.assertTrue(protected_routes)
        for route in protected_routes:
            dependencies = [dependency.call for dependency in route.dependant.dependencies]
            self.assertIn(auth.authenticated_user, dependencies, route.path)


if __name__ == "__main__":
    unittest.main()
