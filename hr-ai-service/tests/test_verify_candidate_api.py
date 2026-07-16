import sys
import os
import unittest
from unittest.mock import patch
import numpy as np
import cv2
from fastapi.testclient import TestClient

# Ensure the parent directory is in sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import app

class TestVerifyCandidateAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        # Create a valid 100x100 white image and encode to JPEG bytes
        img = np.ones((100, 100, 3), dtype=np.uint8) * 255
        success, encoded_img = cv2.imencode('.jpg', img)
        cls.valid_image_bytes = encoded_img.tobytes()

    @patch("app.verify_candidate_documents")
    def test_01_complete_verification_success(self, mock_verify):
        print("--- API Test: Complete Verification Success ---")
        mock_response = {
            "success": True,
            "status": "VERIFIED",
            "overallConfidence": "HIGH",
            "summary": {
                "ocrPassed": True,
                "mrzPassed": True,
                "faceMatched": True
            },
            "ocr": {
                "success": True,
                "error": None
            },
            "mrz": {
                "success": True,
                "passportNumber": "Z9999999",
                "surname": "SPECIMEN",
                "givenNames": "KUMAR G",
                "nationality": "IND",
                "dateOfBirth": "1985-05-24",
                "gender": "M",
                "expiryDate": "2023-01-01",
                "validation": {
                    "documentNumberChecksum": True,
                    "birthDateChecksum": True,
                    "expiryDateChecksum": True,
                    "finalChecksum": True
                },
                "error": None
            },
            "faceVerification": {
                "success": True,
                "match": True,
                "similarity": 0.85,
                "confidence": "HIGH",
                "error": None
            },
            "errors": []
        }
        mock_verify.return_value = mock_response

        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.jpg", self.valid_image_bytes, "image/jpeg"),
                "selfie": ("selfie.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )

        self.assertEqual(response.status_code, 200)
        json_data = response.json()
        self.assertTrue(json_data["success"])
        self.assertEqual(json_data["status"], "VERIFIED")
        self.assertTrue(json_data["summary"]["ocrPassed"])
        self.assertTrue(json_data["summary"]["mrzPassed"])
        self.assertTrue(json_data["summary"]["faceMatched"])
        mock_verify.assert_called_once()
        print("Test passed.\n")

    def test_02_missing_passport(self):
        print("--- API Test: Missing Passport ---")
        response = self.client.post(
            "/verify-candidate",
            files={
                "selfie": ("selfie.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Passport image is missing.", response.json()["detail"])
        print("Test passed.\n")

    def test_03_missing_selfie(self):
        print("--- API Test: Missing Selfie ---")
        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Selfie image is missing.", response.json()["detail"])
        print("Test passed.\n")

    @patch("app.verify_candidate_documents")
    def test_04_ocr_failure(self, mock_verify):
        print("--- API Test: OCR Failure ---")
        mock_response = {
            "success": True,
            "status": "VERIFIED_WITH_WARNINGS",
            "overallConfidence": "LOW",
            "summary": {
                "ocrPassed": False,
                "mrzPassed": False,
                "faceMatched": True
            },
            "ocr": {
                "success": False,
                "error": "OCR extraction failed"
            },
            "mrz": {
                "success": False,
                "error": "Skipped because Passport OCR failed"
            },
            "faceVerification": {
                "success": True,
                "match": True,
                "similarity": 0.85,
                "confidence": "HIGH",
                "error": None
            },
            "errors": ["Passport OCR failed: OCR extraction failed"]
        }
        mock_verify.return_value = mock_response

        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.jpg", self.valid_image_bytes, "image/jpeg"),
                "selfie": ("selfie.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )

        self.assertEqual(response.status_code, 200)
        json_data = response.json()
        self.assertTrue(json_data["success"])
        self.assertEqual(json_data["status"], "VERIFIED_WITH_WARNINGS")
        self.assertFalse(json_data["summary"]["ocrPassed"])
        self.assertTrue(json_data["summary"]["faceMatched"])
        print("Test passed.\n")

    @patch("app.verify_candidate_documents")
    def test_05_face_mismatch(self, mock_verify):
        print("--- API Test: Face Mismatch ---")
        mock_response = {
            "success": True,
            "status": "FAILED",
            "overallConfidence": "NONE",
            "summary": {
                "ocrPassed": True,
                "mrzPassed": True,
                "faceMatched": False
            },
            "ocr": {
                "success": True,
                "error": None
            },
            "mrz": {
                "success": True,
                "passportNumber": "Z9999999",
                "error": None
            },
            "faceVerification": {
                "success": True,
                "match": False,
                "similarity": 0.30,
                "confidence": "LOW",
                "error": None
            },
            "errors": []
        }
        mock_verify.return_value = mock_response

        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.jpg", self.valid_image_bytes, "image/jpeg"),
                "selfie": ("selfie.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )

        self.assertEqual(response.status_code, 200)
        json_data = response.json()
        self.assertTrue(json_data["success"])
        self.assertEqual(json_data["status"], "FAILED")
        self.assertFalse(json_data["summary"]["faceMatched"])
        print("Test passed.\n")

    def test_06_corrupted_passport(self):
        print("--- API Test: Corrupted Passport ---")
        corrupted_bytes = b"not a valid image format"
        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.jpg", corrupted_bytes, "image/jpeg"),
                "selfie": ("selfie.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Invalid passport image", response.json()["detail"])
        print("Test passed.\n")

    def test_07_corrupted_selfie(self):
        print("--- API Test: Corrupted Selfie ---")
        corrupted_bytes = b"not a valid image format"
        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.jpg", self.valid_image_bytes, "image/jpeg"),
                "selfie": ("selfie.jpg", corrupted_bytes, "image/jpeg")
            }
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Invalid selfie image", response.json()["detail"])
        print("Test passed.\n")

    def test_08_unsupported_file_type(self):
        print("--- API Test: Unsupported File Type ---")
        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.txt", b"plain text content", "text/plain"),
                "selfie": ("selfie.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Unsupported passport file type", response.json()["detail"])
        print("Test passed.\n")

    @patch("app.verify_candidate_documents")
    def test_09_internal_server_error(self, mock_verify):
        print("--- API Test: Internal Server Error ---")
        mock_verify.side_effect = Exception("Unexpected orchestrator fail")
        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.jpg", self.valid_image_bytes, "image/jpeg"),
                "selfie": ("selfie.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )
        self.assertEqual(response.status_code, 500)
        self.assertIn("Unexpected internal server error", response.json()["detail"])
        print("Test passed.\n")

    def test_10_unknown_signature(self):
        print("--- API Test: Unknown Signature ---")
        unknown_bytes = b"GIF89a; this is actually text disguised as a GIF or raw unsupported bin"
        response = self.client.post(
            "/verify-candidate",
            files={
                "passport": ("passport.gif", unknown_bytes, "image/gif"),
                "selfie": ("selfie.jpg", self.valid_image_bytes, "image/jpeg")
            }
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Unsupported passport file type", response.json()["detail"])
        print("Test passed.\n")

if __name__ == "__main__":
    unittest.main()
