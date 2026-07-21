"""
Unit tests for pan_face_verification.py

Tests the PAN card face verification orchestrator by mocking
verify_face_match to avoid requiring actual model inference.
"""
import sys
import os
import types
import numpy as np

# ---------------------------------------------------------------------------
# Minimal stubs for heavy dependencies so tests run without GPU/model
# ---------------------------------------------------------------------------

# Stub passport_face_verification module
mock_pfv = types.ModuleType("passport_face_verification")

class FaceVerificationResult:
    def __init__(self, success, match, similarity, confidence, error=None,
                 passportFaceDetected=False, selfieFaceDetected=False, thresholds=None):
        self.success = success
        self.match = match
        self.similarity = similarity
        self.confidence = confidence
        self.error = error
        self.passportFaceDetected = passportFaceDetected
        self.selfieFaceDetected = selfieFaceDetected
        self.thresholds = thresholds or {"match": 0.45, "strongMatch": 0.60}

mock_pfv.FaceVerificationResult = FaceVerificationResult

# Default mock: returns a successful face match
_mock_result = None

def _mock_verify(pan_image, selfie_image):
    return _mock_result

mock_pfv.verify_face_match = _mock_verify
sys.modules["passport_face_verification"] = mock_pfv

# Now import the module under test
from pan_face_verification import verify_pan_face


def make_image(h=100, w=100):
    """Create a simple valid NumPy image array."""
    return np.zeros((h, w, 3), dtype=np.uint8)


def set_mock(result: FaceVerificationResult):
    global _mock_result
    _mock_result = result
    mock_pfv.verify_face_match = lambda p, s: _mock_result


def run_tests():
    print(">>> Starting pan_face_verification unit tests...")
    passed = 0
    failed = 0

    # -----------------------------------------------------------------------
    # Test 1: Missing PAN card image (None)
    # -----------------------------------------------------------------------
    try:
        result = verify_pan_face(None, make_image())
        assert result["success"] is False
        assert result["status"] == "FAILED"
        assert result["confidence"] == "NONE"
        assert result["faceMatched"] is False
        assert any("PAN card" in e for e in result["errors"])
        print("✔ Test 1 passed: Missing PAN card image → FAILED")
        passed += 1
    except AssertionError as e:
        print(f"❌ Test 1 failed: {e}")
        failed += 1

    # -----------------------------------------------------------------------
    # Test 2: Missing selfie image (None)
    # -----------------------------------------------------------------------
    try:
        result = verify_pan_face(make_image(), None)
        assert result["success"] is False
        assert result["status"] == "FAILED"
        assert result["faceMatched"] is False
        assert any("Profile photo" in e for e in result["errors"])
        print("✔ Test 2 passed: Missing selfie image → FAILED")
        passed += 1
    except AssertionError as e:
        print(f"❌ Test 2 failed: {e}")
        failed += 1

    # -----------------------------------------------------------------------
    # Test 3: Empty numpy array for PAN card
    # -----------------------------------------------------------------------
    try:
        result = verify_pan_face(np.array([]), make_image())
        assert result["success"] is False
        assert result["status"] == "FAILED"
        print("✔ Test 3 passed: Empty PAN card array → FAILED")
        passed += 1
    except AssertionError as e:
        print(f"❌ Test 3 failed: {e}")
        failed += 1

    # -----------------------------------------------------------------------
    # Test 4: Successful face match → VERIFIED
    # -----------------------------------------------------------------------
    try:
        set_mock(FaceVerificationResult(
            success=True, match=True, similarity=0.82, confidence="HIGH"
        ))
        result = verify_pan_face(make_image(), make_image())
        assert result["success"] is True
        assert result["status"] == "VERIFIED"
        assert result["confidence"] == "HIGH"
        assert result["faceMatched"] is True
        assert result["similarity"] == 0.82
        assert result["errors"] == []
        print("✔ Test 4 passed: Face match success → VERIFIED, HIGH confidence")
        passed += 1
    except AssertionError as e:
        print(f"❌ Test 4 failed: {e}")
        failed += 1

    # -----------------------------------------------------------------------
    # Test 5: Successful face match with MEDIUM confidence
    # -----------------------------------------------------------------------
    try:
        set_mock(FaceVerificationResult(
            success=True, match=True, similarity=0.51, confidence="MEDIUM"
        ))
        result = verify_pan_face(make_image(), make_image())
        assert result["status"] == "VERIFIED"
        assert result["confidence"] == "MEDIUM"
        assert result["faceMatched"] is True
        print("✔ Test 5 passed: Face match → VERIFIED, MEDIUM confidence")
        passed += 1
    except AssertionError as e:
        print(f"❌ Test 5 failed: {e}")
        failed += 1

    # -----------------------------------------------------------------------
    # Test 6: Face mismatch → FAILED
    # -----------------------------------------------------------------------
    try:
        set_mock(FaceVerificationResult(
            success=True, match=False, similarity=0.21, confidence="LOW"
        ))
        result = verify_pan_face(make_image(), make_image())
        assert result["success"] is True
        assert result["status"] == "FAILED"
        assert result["confidence"] == "NONE"
        assert result["faceMatched"] is False
        assert len(result["errors"]) > 0
        print("✔ Test 6 passed: Face mismatch → FAILED, errors populated")
        passed += 1
    except AssertionError as e:
        print(f"❌ Test 6 failed: {e}")
        failed += 1

    # -----------------------------------------------------------------------
    # Test 7: Pipeline internal failure (success=False from verify_face_match)
    # -----------------------------------------------------------------------
    try:
        set_mock(FaceVerificationResult(
            success=False, match=False, similarity=0.0, confidence="LOW",
            error="No face detected in PAN card image."
        ))
        result = verify_pan_face(make_image(), make_image())
        assert result["status"] == "FAILED"
        assert result["faceMatched"] is False
        assert any("No face detected" in e for e in result["errors"])
        print("✔ Test 7 passed: Pipeline failure → FAILED with error message")
        passed += 1
    except AssertionError as e:
        print(f"❌ Test 7 failed: {e}")
        failed += 1

    # -----------------------------------------------------------------------
    # Test 8: verify_face_match raises an unexpected exception
    # -----------------------------------------------------------------------
    try:
        import pan_face_verification as _pfv_module

        def raise_exc(p, s):
            raise RuntimeError("Unexpected GPU crash")

        original_fn = _pfv_module.verify_face_match
        _pfv_module.verify_face_match = raise_exc

        try:
            result = verify_pan_face(make_image(), make_image())
            assert result["success"] is False
            assert result["status"] == "FAILED"
            assert result["confidence"] == "NONE"
            assert any("pipeline error" in e.lower() for e in result["errors"])
            print("✔ Test 8 passed: Unexpected exception → FAILED gracefully")
            passed += 1
        except AssertionError as e:
            print(f"❌ Test 8 failed: {e}")
            failed += 1
        finally:
            _pfv_module.verify_face_match = original_fn
    except Exception as e:
        print(f"❌ Test 8 failed with unexpected error: {e}")
        failed += 1

    # -----------------------------------------------------------------------
    # Summary
    # -----------------------------------------------------------------------
    print(f"\n>>> Results: {passed} passed, {failed} failed")
    if failed > 0:
        sys.exit(1)
    print(">>> All pan_face_verification tests passed! 🚀")


if __name__ == "__main__":
    run_tests()
