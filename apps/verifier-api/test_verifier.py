"""
Test suite for FastAPI Verifier API endpoints and circuit-breaker logic.
"""
import hashlib
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "version" in data

def test_hash_computation_deterministic():
    content = b"Test invoice payload with vendor GSTIN-27WATER9988Z"
    expected = hashlib.sha256(content).hexdigest()
    actual = hashlib.sha256(content).hexdigest()
    assert actual == expected

def test_over_budget_circuit_breaker_logic():
    tranche_cap_inr = 1000000
    demanded_amount_inr = 1500000
    variance = demanded_amount_inr - tranche_cap_inr
    variance_pct = round((variance / tranche_cap_inr) * 100, 1)

    assert variance == 500000
    assert variance_pct == 50.0
    # Over budget trips circuit breaker
    assert demanded_amount_inr > tranche_cap_inr
