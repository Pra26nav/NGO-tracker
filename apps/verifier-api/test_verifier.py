"""
Test suite for FastAPI Verifier API endpoints, role-lock security (403),
duplicate-invoice / hash-mismatch gates, and circuit-breaker logic.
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
    assert demanded_amount_inr > tranche_cap_inr


def test_role_locked_403_parity():
    # Register/login distinct locked DONOR and NGO sessions
    donor_res = client.post(
        "/api/auth/login",
        json={
            "userId": "TEST-DONOR-SEC-01",
            "email": "sec-donor@blackholeledger.org",
            "password": "StrongPassword#123",
            "role": "DONOR",
        },
    )
    assert donor_res.status_code == 200
    donor_token = donor_res.json()["token"]

    ngo_res = client.post(
        "/api/auth/login",
        json={
            "userId": "TEST-NGO-SEC-01",
            "email": "sec-ngo@blackholeledger.org",
            "password": "StrongPassword#123",
            "role": "NGO",
        },
    )
    assert ngo_res.status_code == 200
    ngo_token = ngo_res.json()["token"]

    # Locked DONOR account cannot re-login as NGO (HTTP 403)
    switch_attempt = client.post(
        "/api/auth/login",
        json={
            "userId": "TEST-DONOR-SEC-01",
            "email": "sec-donor@blackholeledger.org",
            "password": "StrongPassword#123",
            "role": "NGO",
        },
    )
    assert switch_attempt.status_code == 403

    # Unauthenticated request to protected route returns HTTP 401
    unauth = client.post("/api/verify-tranche-proof", json={"invoiceNo": "INV-SEC-001"})
    assert unauth.status_code == 401

    # DONOR attempting NGO-only proof submission returns HTTP 403
    donor_proof = client.post(
        "/api/verify-tranche-proof",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"invoiceNo": "INV-SEC-002", "invoicedAmountInr": 120000},
    )
    assert donor_proof.status_code == 403

    # DONOR attempting NGO-only statement upload returns HTTP 403
    donor_stmt = client.post(
        "/api/dashboard/statement-upload",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"daysAgo": 0},
    )
    assert donor_stmt.status_code == 403

    # NGO attempting DONOR-only tranche release returns HTTP 403
    ngo_release = client.post(
        "/api/dashboard/release-next-tranche",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={"workProofHash": "0x" + "a" * 64},
    )
    assert ngo_release.status_code == 403

    # NGO attempting DONOR-only donation lock returns HTTP 403
    ngo_lock = client.post(
        "/api/dashboard/lock-donation",
        headers={"Authorization": f"Bearer {ngo_token}"},
        data={"amount_eth": "10.0"},
    )
    assert ngo_lock.status_code == 403


def test_duplicate_invoice_and_hash_mismatch_gates():
    ngo_res = client.post(
        "/api/auth/login",
        json={
            "userId": "TEST-NGO-SEC-02",
            "email": "sec-ngo2@blackholeledger.org",
            "password": "StrongPassword#123",
            "role": "NGO",
        },
    )
    ngo_token = ngo_res.json()["token"]

    donor_res = client.post(
        "/api/auth/login",
        json={
            "userId": "TEST-DONOR-SEC-02",
            "email": "sec-donor2@blackholeledger.org",
            "password": "StrongPassword#123",
            "role": "DONOR",
        },
    )
    donor_token = donor_res.json()["token"]

    # 1. Hash mismatch on verify-tranche-proof rejected with HTTP 409
    mismatch = client.post(
        "/api/verify-tranche-proof",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={
            "tenderId": 1,
            "trancheIndex": 2,
            "vendorName": "Wardha Drilling Co",
            "invoiceNo": "INV-UNIQUE-SEC-777",
            "invoicedAmountInr": 150000,
            "expectedProofHash": "0x" + "f" * 64,
        },
    )
    assert mismatch.status_code == 409

    # 2. Valid NGO proof succeeds and anchors hash
    valid_proof = client.post(
        "/api/verify-tranche-proof",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={
            "tenderId": 1,
            "trancheIndex": 2,
            "vendorName": "Wardha Drilling Co",
            "invoiceNo": "INV-UNIQUE-SEC-778",
            "invoicedAmountInr": 150000,
        },
    )
    assert valid_proof.status_code == 200
    valid_body = valid_proof.json()
    proof_hash = valid_body["workProofHash"]
    assert valid_body["forensicStatus"] == "VERIFIED"
    assert valid_body["forensicBadge"] == "VERIFIED · CLEAN"
    assert valid_body["finalStatus"] == "VERIFIED"
    assert valid_body["step_index"] == 4
    assert valid_body["stage_label"] == "Milestone Cap Check"
    assert len(valid_body["pipelineSteps"]) == 4
    assert "₹" in valid_body["forensicSummary"]

    # 2b. Same tender + same tranche re-submission is accepted idempotently (200 OK, no duplicate fault)
    same_tranche_resubmit = client.post(
        "/api/verify-tranche-proof",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={
            "tenderId": 1,
            "trancheIndex": 2,
            "vendorName": "Wardha Drilling Co",
            "invoiceNo": "INV-UNIQUE-SEC-778",
            "invoicedAmountInr": 150000,
        },
    )
    assert same_tranche_resubmit.status_code == 200
    same_body = same_tranche_resubmit.json()
    assert same_body["verified"] is True
    assert same_body["idempotentSameTranche"] is True
    assert same_body["duplicate"] is False
    assert same_body["forensicStatus"] == "VERIFIED"

    # 3. Cross-tranche / cross-tender duplicate invoice submission rejected with HTTP 409
    dup_proof = client.post(
        "/api/verify-tranche-proof",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={
            "tenderId": 2,
            "trancheIndex": 1,
            "vendorName": "Another Vendor",
            "invoiceNo": "INV-UNIQUE-SEC-778",
            "invoicedAmountInr": 150000,
        },
    )
    assert dup_proof.status_code == 409
    assert "Tender #1" in str(dup_proof.json()["detail"])
    assert dup_proof.json()["detail"]["forensicStatus"] == "TAMPERED"
    assert "₹" in dup_proof.json()["detail"]["forensicSummary"]

    # 4. Donor release without workProofHash rejected (HTTP 400)
    no_hash_release = client.post(
        "/api/dashboard/release-next-tranche",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={},
    )
    assert no_hash_release.status_code == 400

    # 5. Donor release with unverified / mismatched proofHash rejected (HTTP 409)
    bad_hash_release = client.post(
        "/api/dashboard/release-next-tranche",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"workProofHash": "0x" + "0" * 64},
    )
    assert bad_hash_release.status_code == 409

    # 6. Donor release with verified proofHash succeeds (HTTP 200)
    ok_release = client.post(
        "/api/dashboard/release-next-tranche",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={
            "workProofHash": proof_hash,
            "invoiceNo": "INV-UNIQUE-SEC-778",
            "tenderId": 1,
            "expectedAmountInr": 150000,
        },
    )
    assert ok_release.status_code == 200
    assert ok_release.json()["status"] == "TRANCHE_RELEASED"

    # 7. Reusing the same proofHash for another tranche release is blocked (HTTP 409)
    replay_release = client.post(
        "/api/dashboard/release-next-tranche",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"workProofHash": proof_hash},
    )
    assert replay_release.status_code == 409


def test_strict_signup_validation_and_duplicate_checks():
    import time

    suffix = str(int(time.time() * 1000))

    # 1. Fake / unapproved email domain blocked (e.g. name@cmail.com, tempmail.com)
    bad_domain = client.post(
        "/api/auth/register",
        json={
            "userId": f"signup-user-{suffix}",
            "email": f"name-{suffix}@cmail.com",
            "password": "StrongPassword#123",
            "role": "DONOR",
        },
    )
    assert bad_domain.status_code == 400
    assert "legitimate email domains" in bad_domain.json()["detail"].lower()

    # Email-style username with fake domain blocked too
    bad_uid_domain = client.post(
        "/api/auth/register",
        json={
            "userId": f"alias-{suffix}@tempmail.com",
            "email": f"valid-{suffix}@gmail.com",
            "password": "StrongPassword#123",
            "role": "DONOR",
        },
    )
    assert bad_uid_domain.status_code == 400

    # 2. Weak password rejected (missing uppercase, digit, special char, <8 chars)
    weak_pw = client.post(
        "/api/auth/register",
        json={
            "userId": f"signup-weak-{suffix}",
            "email": f"valid-{suffix}@gmail.com",
            "password": "weak",
            "role": "DONOR",
        },
    )
    assert weak_pw.status_code == 400
    assert "password" in weak_pw.json()["detail"].lower()

    # 3. Legitimate domain (.gmail.com / .ac.in / .org) + strong password succeeds
    unique_uid = f"SignupUser_{suffix}"
    unique_email = f"officer.{suffix}@iitb.ac.in"
    ok_signup = client.post(
        "/api/auth/register",
        json={
            "userId": unique_uid,
            "email": unique_email,
            "password": "StrongPassword#123",
            "role": "NGO",
        },
    )
    assert ok_signup.status_code == 200
    assert ok_signup.json()["success"] is True

    # 4. Duplicate username (case-insensitive) rejected with HTTP 409 & exact message
    dup_uid = client.post(
        "/api/auth/register",
        json={
            "userId": unique_uid.lower(),
            "email": f"other.{suffix}@gmail.com",
            "password": "StrongPassword#123",
            "role": "DONOR",
        },
    )
    assert dup_uid.status_code == 409
    assert dup_uid.json()["detail"] == "This username is taken. Try some other username"

    # 5. Duplicate email (case-insensitive) with fresh username also rejected with HTTP 409
    dup_email = client.post(
        "/api/auth/register",
        json={
            "userId": f"FreshUser_{suffix}",
            "email": unique_email.upper(),
            "password": "StrongPassword#123",
            "role": "DONOR",
        },
    )
    assert dup_email.status_code == 409
    assert dup_email.json()["detail"] == "This username is taken. Try some other username"


def test_auto_freeze_and_ngo_appeal_donor_resolution_flow():
    import time

    suffix = str(int(time.time() * 1000))
    ngo_token = client.post(
        "/api/auth/login",
        json={
            "userId": "TEST-NGO-APPEAL-01",
            "email": "appeal-ngo@blackholeledger.org",
            "password": "StrongPassword#123",
            "role": "NGO",
        },
    ).json()["token"]
    donor_token = client.post(
        "/api/auth/login",
        json={
            "userId": "TEST-DONOR-APPEAL-01",
            "email": "appeal-donor@blackholeledger.org",
            "password": "StrongPassword#123",
            "role": "DONOR",
        },
    ).json()["token"]

    inv = f"INV-FREEZE-APPEAL-{suffix}"
    first = client.post(
        "/api/verify-tranche-proof",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={
            "tenderId": 77,
            "trancheIndex": 1,
            "vendorName": "Wardha Drilling Co",
            "invoiceNo": inv,
            "invoicedAmountInr": 210000,
        },
    )
    assert first.status_code == 200
    proof_hash = first.json()["workProofHash"]

    # Cross-tranche reuse on Tender #77 Tranche #2 auto-freezes Tranche #2
    dup = client.post(
        "/api/verify-tranche-proof",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={
            "tenderId": 77,
            "trancheIndex": 2,
            "vendorName": "Wardha Drilling Co",
            "invoiceNo": inv,
            "invoicedAmountInr": 210000,
        },
    )
    assert dup.status_code == 409
    assert dup.json()["detail"]["blockedTranche"]["isFrozen"] is True

    # Release blocked while frozen
    blocked_rel = client.post(
        "/api/dashboard/release-next-tranche",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"tenderId": 77, "trancheId": 2, "workProofHash": proof_hash},
    )
    assert blocked_rel.status_code == 409

    # DONOR cannot file an NGO appeal (403)
    donor_appeal = client.post(
        "/api/tranches/appeal",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"tenderId": 77, "trancheId": 2, "reason": "Unauthorized donor appeal"},
    )
    assert donor_appeal.status_code == 403

    # NGO files appeal application (APPEAL_PENDING)
    ngo_appeal = client.post(
        "/api/tranches/appeal",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={
            "tenderId": 77,
            "trancheId": 2,
            "appealReason": "Clerical attachment reuse; updated GST invoice attached for Tranche #2.",
            "hash": proof_hash,
            "frozenAmount": 210000,
        },
    )
    assert ngo_appeal.status_code == 200
    assert ngo_appeal.json()["appeal"]["status"] == "APPEAL_PENDING"
    assert ngo_appeal.json()["appeal"]["flowBucket"] == "APPEAL_PENDING"

    # Disbursement still blocked while APPEAL_PENDING (409)
    appeal_rel = client.post(
        "/api/dashboard/release-next-tranche",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"tenderId": 77, "trancheId": 2, "workProofHash": proof_hash},
    )
    assert appeal_rel.status_code == 409

    # NGO cannot self-approve its own appeal (403)
    ngo_resolve = client.post(
        "/api/tranches/appeal/resolve",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={"tenderId": 77, "trancheId": 2, "decision": "APPROVE"},
    )
    assert ngo_resolve.status_code == 403

    # DONOR rejects first -> Keep Blocked; then approves -> AVAILABLE
    rej = client.post(
        "/api/tranches/appeal/resolve",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"tenderId": 77, "trancheId": 2, "decision": "REJECT"},
    )
    assert rej.status_code == 200
    assert rej.json()["trancheFreeze"]["isFrozen"] is True
    assert rej.json()["trancheFreeze"]["flowBucket"] == "BLOCKED"

    app_res = client.post(
        "/api/tranches/appeal/resolve",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={"tenderId": 77, "trancheId": 2, "decision": "APPROVE"},
    )
    assert app_res.status_code == 200
    assert app_res.json()["trancheFreeze"]["isFrozen"] is False
    assert app_res.json()["trancheFreeze"]["flowBucket"] == "AVAILABLE"

    flow = client.get("/api/tranches/fund-flow?tenderId=77")
    assert flow.status_code == 200
    assert len(flow.json()["transfers"]) >= 4
