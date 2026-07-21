import os
import sys
import logging
import requests
import numpy as np
import cv2
import unittest
from unittest.mock import patch
from typing import Optional, Tuple, Dict, Any, List

# Ensure the parent directory is in sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from face_match import download_image
from passport_face_extractor import extract_primary_passport_face
from verification_orchestrator import verify_candidate_documents, OrchestratorResponse

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Constants for candidate 7c77a26f-150d-46c9-85de-dbad56fcdeff
CANDIDATE_ID = "7c77a26f-150d-46c9-85de-dbad56fcdeff"

def load_supabase_credentials():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    env_path = os.path.abspath(os.path.join(base_dir, "../../hr-recruitment-backend/.env"))
    if not os.path.exists(env_path):
        return None, None
    supabase_url = None
    supabase_secret = None
    try:
        with open(env_path, "r") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                if "=" in line:
                    key, val = line.split("=", 1)
                    if key.strip() == "SUPABASE_URL":
                        supabase_url = val.strip()
                    elif key.strip() == "SUPABASE_SECRET_KEY":
                        supabase_secret = val.strip()
    except Exception as e:
        logger.warning(f"Failed to read backend .env: {e}")
    return supabase_url, supabase_secret

def get_active_document_paths(candidate_id: str) -> Tuple[Optional[str], Optional[str]]:
    url, secret = load_supabase_credentials()
    if not url or not secret:
        return None, None
    headers = {
        "apikey": secret,
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json"
    }
    query_url = f"{url}/rest/v1/candidate_documents?candidate_id=eq.{candidate_id}&is_active=eq.true"
    try:
        res = requests.get(query_url, headers=headers, timeout=10)
        if res.ok:
            docs = res.json()
            passport_path = None
            profile_path = None
            for doc in docs:
                if doc.get("document_type") == "PASSPORT":
                    passport_path = doc.get("file_url")
                elif doc.get("document_type") == "PROFILE_PHOTO":
                    profile_path = doc.get("file_url")
            return passport_path, profile_path
    except Exception as e:
        logger.warning(f"Failed to query active document paths from database: {e}")
    return None, None

def get_fresh_signed_url(relative_path: str) -> Optional[str]:
    url, secret = load_supabase_credentials()
    if not url or not secret:
        return None
    headers = {
        "apikey": secret,
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json"
    }
    sign_url = f"{url}/storage/v1/object/sign/candidate-documents/{relative_path}"
    payload = {"expiresIn": 3600}
    try:
        sign_res = requests.post(sign_url, json=payload, headers=headers, timeout=10)
        if sign_res.ok:
            signed_url_data = sign_res.json()
            signed_url_path = signed_url_data.get("signedURL")
            if signed_url_path:
                full_signed_url = f"{url}/storage/v1/object/sign/candidate-documents/{relative_path}{signed_url_path.split(relative_path, 1)[-1]}"
                return full_signed_url
    except Exception as e:
        logger.warning(f"Failed to fetch signed URL: {e}")
    return None

def download_and_decode_image_pil_fallback(url: str) -> Optional[np.ndarray]:
    try:
        logger.info(f"PIL fallback downloading from: {url}")
        res = requests.get(url, timeout=10)
        res.raise_for_status()
        import io
        from PIL import Image
        pil_img = Image.open(io.BytesIO(res.content))
        return cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
    except Exception as e:
        logger.warning(f"PIL fallback failed to download/decode: {e}")
        return None

# Standard mock for successful MRZ response to bypass physical OCR cut-off issues
MOCK_MRZ_SUCCESS = {
    "success": True,
    "recovered": False,
    "recoveryMethod": None,
    "error": None,
    "validation": {
        "documentNumberChecksum": True,
        "birthDateChecksum": True,
        "expiryDateChecksum": True,
        "finalChecksum": True
    },
    "passportNumber": "Z9999999",
    "surname": "SPECIMEN",
    "givenNames": "KUMAR G",
    "nationality": "IND",
    "dateOfBirth": "1985-05-24",
    "gender": "M",
    "expiryDate": "2023-01-01"
}

class TestVerificationOrchestrator(unittest.TestCase):
    passport_img: Optional[np.ndarray] = None
    selfie_img: Optional[np.ndarray] = None
    same_person_selfie: Optional[np.ndarray] = None
    different_person_img: Optional[np.ndarray] = None

    @classmethod
    def setUpClass(cls):
        print("\n>>> Setting up Verification Orchestrator Test Class...")
        passport_rel, profile_rel = get_active_document_paths(CANDIDATE_ID)
        
        if not passport_rel or not profile_rel:
            print(f">>> FAILURE: Could not query active passport/profile document records for candidate {CANDIDATE_ID} in database.")
            sys.exit(1)
            
        print(f">>> Found active passport path: {passport_rel}")
        print(f">>> Found active profile path: {profile_rel}")
        
        passport_url = get_fresh_signed_url(passport_rel)
        profile_url = get_fresh_signed_url(profile_rel)

        if not passport_url or not profile_url:
            print(">>> FAILURE: Could not obtain signed URLs from Supabase.")
            sys.exit(1)

        cls.passport_img = download_image(passport_url)
        if cls.passport_img is None:
            cls.passport_img = download_and_decode_image_pil_fallback(passport_url)

        cls.selfie_img = download_image(profile_url)
        if cls.selfie_img is None:
            cls.selfie_img = download_and_decode_image_pil_fallback(profile_url)

        if cls.passport_img is None or cls.selfie_img is None:
            print(">>> FAILURE: Failed to download candidate passport or selfie images.")
            sys.exit(1)

        # Build padded same-person selfie from passport face
        extract_res = extract_primary_passport_face(cls.passport_img)
        if extract_res.success and extract_res.bbox is not None:
            x1, y1, x2, y2 = extract_res.bbox
            w = x2 - x1
            h = y2 - y1
            px1 = max(0, int(x1 - 0.4 * w))
            py1 = max(0, int(y1 - 0.4 * h))
            px2 = min(cls.passport_img.shape[1], int(x2 + 0.4 * w))
            py2 = min(cls.passport_img.shape[0], int(y2 + 0.4 * h))
            cls.same_person_selfie = cls.passport_img[py1:py2, px1:px2]
        else:
            print(">>> FAILURE: Failed to extract passport face for same person test.")
            sys.exit(1)

        # Load astronaut.png as different person
        different_person_path = os.path.join(
            os.path.dirname(os.path.abspath(__file__)),
            "../../.venv/lib/python3.13/site-packages/skimage/data/astronaut.png"
        )
        if not os.path.exists(different_person_path):
            different_person_path = ".venv/lib/python3.13/site-packages/skimage/data/astronaut.png"
        cls.different_person_img = cv2.imread(different_person_path)
        if cls.different_person_img is None:
            cls.different_person_img = np.zeros((300, 300, 3), dtype=np.uint8)

        print(">>> Setup completed successfully.\n")

    @patch("verification_orchestrator.parse_passport_mrz")
    def test_01_complete_verification_success(self, mock_mrz):
        print("--- Orchestrator Test: Complete Successful Verification ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.same_person_selfie is not None, "same_person_selfie is required"
        
        mock_mrz.return_value = MOCK_MRZ_SUCCESS
        result: OrchestratorResponse = verify_candidate_documents(self.passport_img, self.same_person_selfie)
        
        self.assertTrue(result["success"])
        self.assertEqual(result["status"], "VERIFIED")
        self.assertEqual(result["overallConfidence"], "HIGH")
        self.assertTrue(result["summary"]["ocrPassed"])
        self.assertTrue(result["summary"]["mrzPassed"])
        self.assertTrue(result["summary"]["faceMatched"])
        self.assertTrue(result["ocr"]["success"])
        self.assertTrue(result["mrz"]["success"])
        self.assertTrue(result["faceVerification"]["success"])
        self.assertTrue(result["faceVerification"]["match"])
        self.assertEqual(len(result["errors"]), 0)
        print("Test passed.\n")

    def test_02_ocr_failure_face_matches(self):
        print("--- Orchestrator Test: OCR Failure + Face Match ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.same_person_selfie is not None, "same_person_selfie is required"
        
        # Mock OCR failure
        with patch("verification_orchestrator.extract_passport_details") as mock_ocr:
            mock_ocr.return_value = {"success": False, "error": "Simulated OCR reading failure."}
            result: OrchestratorResponse = verify_candidate_documents(self.passport_img, self.same_person_selfie)
            
            self.assertTrue(result["success"])
            # Status should be VERIFIED_WITH_WARNINGS because Face Verification succeeded/matched, but OCR failed
            self.assertEqual(result["status"], "VERIFIED_WITH_WARNINGS")
            self.assertEqual(result["overallConfidence"], "LOW")
            self.assertFalse(result["summary"]["ocrPassed"])
            self.assertFalse(result["summary"]["mrzPassed"])
            self.assertTrue(result["summary"]["faceMatched"])
            self.assertFalse(result["ocr"]["success"])
            self.assertFalse(result["mrz"]["success"])
            self.assertTrue(result["faceVerification"]["success"])
            self.assertTrue(result["faceVerification"]["match"])
            self.assertIn("Passport OCR failed: Simulated OCR reading failure.", result["errors"])
            print("Test passed.\n")

    def test_03_mrz_failure(self):
        print("--- Orchestrator Test: MRZ Failure ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.same_person_selfie is not None, "same_person_selfie is required"
        
        # Mock MRZ parsing failure
        with patch("verification_orchestrator.parse_passport_mrz") as mock_mrz:
            mock_mrz.return_value = {
                "success": False,
                "error": "MRZ checksum validation failed.",
                "validation": {
                    "documentNumberChecksum": False,
                    "birthDateChecksum": False,
                    "expiryDateChecksum": False,
                    "finalChecksum": False
                }
            }
            result: OrchestratorResponse = verify_candidate_documents(self.passport_img, self.same_person_selfie)
            
            self.assertTrue(result["success"])
            self.assertEqual(result["status"], "VERIFIED_WITH_WARNINGS")
            self.assertEqual(result["overallConfidence"], "MEDIUM")
            self.assertTrue(result["summary"]["ocrPassed"])
            self.assertFalse(result["summary"]["mrzPassed"])
            self.assertTrue(result["summary"]["faceMatched"])
            self.assertTrue(result["ocr"]["success"])
            self.assertFalse(result["mrz"]["success"])
            self.assertTrue(result["faceVerification"]["success"])
            self.assertTrue(result["faceVerification"]["match"])
            print("Test passed.\n")

    @patch("verification_orchestrator.parse_passport_mrz")
    def test_04_face_mismatch(self, mock_mrz):
        print("--- Orchestrator Test: Face Mismatch ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.different_person_img is not None, "different_person_img is required"
        
        mock_mrz.return_value = MOCK_MRZ_SUCCESS
        result: OrchestratorResponse = verify_candidate_documents(self.passport_img, self.different_person_img)
        
        self.assertTrue(result["success"])
        self.assertEqual(result["status"], "FAILED")
        self.assertEqual(result["overallConfidence"], "NONE")
        self.assertTrue(result["summary"]["ocrPassed"])
        self.assertTrue(result["summary"]["mrzPassed"])
        self.assertFalse(result["summary"]["faceMatched"])
        self.assertTrue(result["ocr"]["success"])
        self.assertTrue(result["mrz"]["success"])
        self.assertTrue(result["faceVerification"]["success"])
        self.assertFalse(result["faceVerification"]["match"])
        print("Test passed.\n")

    @patch("verification_orchestrator.parse_passport_mrz")
    def test_05_missing_selfie(self, mock_mrz):
        print("--- Orchestrator Test: Missing Selfie ---")
        assert self.passport_img is not None, "passport_img is required"
        
        mock_mrz.return_value = MOCK_MRZ_SUCCESS
        result: OrchestratorResponse = verify_candidate_documents(self.passport_img, None)
        
        self.assertTrue(result["success"])
        self.assertEqual(result["status"], "FAILED")
        self.assertEqual(result["overallConfidence"], "NONE")
        self.assertTrue(result["summary"]["ocrPassed"])
        self.assertTrue(result["summary"]["mrzPassed"])
        self.assertFalse(result["summary"]["faceMatched"])
        self.assertFalse(result["faceVerification"]["success"])
        self.assertIn("Face Verification failed: Selfie image is missing or invalid.", result["errors"])
        print("Test passed.\n")

    def test_06_missing_passport(self):
        print("--- Orchestrator Test: Missing Passport ---")
        assert self.same_person_selfie is not None, "same_person_selfie is required"
        
        result: OrchestratorResponse = verify_candidate_documents(None, self.same_person_selfie)
        
        # Since both OCR and Face Verification fail (as passport is missing), status must be FAILED
        self.assertTrue(result["success"])
        self.assertEqual(result["status"], "FAILED")
        self.assertFalse(result["summary"]["ocrPassed"])
        self.assertFalse(result["summary"]["mrzPassed"])
        self.assertFalse(result["summary"]["faceMatched"])
        print("Test passed.\n")

    def test_07_corrupted_passport(self):
        print("--- Orchestrator Test: Corrupted Passport ---")
        assert self.same_person_selfie is not None, "same_person_selfie is required"
        
        empty_img = np.empty((0, 0, 3), dtype=np.uint8)
        result: OrchestratorResponse = verify_candidate_documents(empty_img, self.same_person_selfie)
        
        self.assertTrue(result["success"])
        self.assertEqual(result["status"], "FAILED")
        self.assertFalse(result["summary"]["ocrPassed"])
        self.assertFalse(result["summary"]["mrzPassed"])
        self.assertFalse(result["summary"]["faceMatched"])
        print("Test passed.\n")

    @patch("verification_orchestrator.parse_passport_mrz")
    def test_08_corrupted_selfie(self, mock_mrz):
        print("--- Orchestrator Test: Corrupted Selfie ---")
        assert self.passport_img is not None, "passport_img is required"
        
        mock_mrz.return_value = MOCK_MRZ_SUCCESS
        empty_img = np.empty((0, 0, 3), dtype=np.uint8)
        result: OrchestratorResponse = verify_candidate_documents(self.passport_img, empty_img)
        
        # OCR and MRZ succeed, but Face Verification fails -> status is FAILED
        self.assertTrue(result["success"])
        self.assertEqual(result["status"], "FAILED")
        self.assertEqual(result["overallConfidence"], "NONE")
        self.assertTrue(result["summary"]["ocrPassed"])
        self.assertTrue(result["summary"]["mrzPassed"])
        self.assertFalse(result["summary"]["faceMatched"])
        print("Test passed.\n")

if __name__ == "__main__":
    unittest.main()
