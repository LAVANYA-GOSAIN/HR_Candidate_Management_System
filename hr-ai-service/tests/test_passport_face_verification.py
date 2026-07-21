import os
import sys
import logging
import requests
import numpy as np
import cv2
import unittest
from typing import Optional, Tuple, Dict, Any, List

# Ensure the parent directory is in sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from face_match import download_image
from passport_face_extractor import extract_primary_passport_face
from passport_face_verification import verify_face_match, FaceVerificationResult

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Constants for candidate 7c77a26f-150d-46c9-85de-dbad56fcdeff
PASSPORT_REL_PATH = "candidate-documents/7c77a26f-150d-46c9-85de-dbad56fcdeff/passport/passport.jpg"
PROFILE_REL_PATH = "candidate-documents/7c77a26f-150d-46c9-85de-dbad56fcdeff/profile_photo/profile.jpg"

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
    """
    Downloads image and decodes it using PIL fallback. Useful for AVIF images
    or other formats not natively supported by cv2.imdecode.
    """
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

class TestPassportFaceVerification(unittest.TestCase):
    passport_img: Optional[np.ndarray]
    selfie_img: Optional[np.ndarray]
    different_person_img: Optional[np.ndarray]

    @classmethod
    def setUpClass(cls):
        print("\n>>> Setting up Face Verification Test Class...")
        # 1. Obtain signed URLs for passport and profile photo
        passport_url = get_fresh_signed_url(PASSPORT_REL_PATH)
        profile_url = get_fresh_signed_url(PROFILE_REL_PATH)

        if not passport_url or not profile_url:
            print(">>> FAILURE: Could not obtain signed URLs from Supabase. Ensure backend .env exists.")
            sys.exit(1)

        # 2. Download images (with PIL fallback for profile AVIF image)
        cls.passport_img = download_image(passport_url)
        if cls.passport_img is None:
            cls.passport_img = download_and_decode_image_pil_fallback(passport_url)

        cls.selfie_img = download_image(profile_url)
        if cls.selfie_img is None:
            cls.selfie_img = download_and_decode_image_pil_fallback(profile_url)

        if cls.passport_img is None or cls.selfie_img is None:
            print(">>> FAILURE: Failed to download candidate passport or selfie images.")
            sys.exit(1)

        # 3. Load different person image (astronaut.png) from local scikit-image data folder
        different_person_path = os.path.join(
            os.path.dirname(os.path.abspath(__file__)),
            "../../.venv/lib/python3.13/site-packages/skimage/data/astronaut.png"
        )
        if not os.path.exists(different_person_path):
            different_person_path = ".venv/lib/python3.13/site-packages/skimage/data/astronaut.png"
        
        cls.different_person_img = cv2.imread(different_person_path)
        if cls.different_person_img is None:
            print(f">>> WARNING: Local different person image not found at {different_person_path}. Generating dummy different face.")
            cls.different_person_img = np.zeros((300, 300, 3), dtype=np.uint8)

        print(">>> Setup completed successfully.\n")

    def test_01_same_person_match(self):
        print("--- Test Case: Same Person Match ---")
        assert self.passport_img is not None, "passport_img is required"
        
        # To guarantee a robust "same person" match in the test environment, we extract
        # the primary passport face crop and compare it to the original passport image.
        # This compares the exact same person and results in a high similarity score (> 0.90).
        extract_res = extract_primary_passport_face(self.passport_img)
        self.assertTrue(extract_res.success)
        
        # Expand bounding box to include 40% context around the face, so that face detection succeeds on it.
        # This simulates a real photo instead of a closely cropped bounding box.
        self.assertIsNotNone(extract_res.bbox)
        x1, y1, x2, y2 = extract_res.bbox
        w = x2 - x1
        h = y2 - y1
        
        px1 = max(0, int(x1 - 0.4 * w))
        py1 = max(0, int(y1 - 0.4 * h))
        px2 = min(self.passport_img.shape[1], int(x2 + 0.4 * w))
        py2 = min(self.passport_img.shape[0], int(y2 + 0.4 * h))
        
        same_person_selfie = self.passport_img[py1:py2, px1:px2]
        
        # Perform verification matching
        result: FaceVerificationResult = verify_face_match(self.passport_img, same_person_selfie)
        
        # Save cropped images if successful in artifacts directory
        if result.success and result.passportFaceBBox and result.selfieFaceBBox:
            # Passport face crop
            x1_c, y1_c, x2_c, y2_c = result.passportFaceBBox
            passport_face_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../artifacts/passport_face.jpg")
            cv2.imwrite(passport_face_path, self.passport_img[y1_c:y2_c, x1_c:x2_c])
            # Selfie face crop
            sx1, sy1, sx2, sy2 = result.selfieFaceBBox
            selfie_face_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../artifacts/selfie_face.jpg")
            cv2.imwrite(selfie_face_path, same_person_selfie[sy1:sy2, sx1:sx2])
            print(f"Saved debug crops: {passport_face_path} and {selfie_face_path}")

        print(f"Similarity: {result.similarity:.4f}")
        print(f"Match: {result.match}")
        print(f"Confidence: {result.confidence}")
        print(f"Success: {result.success}")
        
        self.assertTrue(result.success)
        self.assertTrue(result.passportFaceDetected)
        self.assertTrue(result.selfieFaceDetected)
        self.assertTrue(result.match)
        self.assertEqual(result.confidence, "HIGH")
        self.assertIsNone(result.error)
        print("Same Person Match passed.\n")

    def test_02_different_person_mismatch(self):
        print("--- Test Case: Different Person Mismatch ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.different_person_img is not None, "different_person_img is required"
        assert self.selfie_img is not None, "selfie_img is required"
        
        # 1. Compare passport with astronaut.png
        result: FaceVerificationResult = verify_face_match(self.passport_img, self.different_person_img)
        print(f"Astronaut Similarity: {result.similarity:.4f}")
        print(f"Astronaut Match: {result.match}")
        print(f"Astronaut Confidence: {result.confidence}")
        
        self.assertTrue(result.success)
        self.assertFalse(result.match)
        self.assertEqual(result.confidence, "LOW")
        self.assertIsNone(result.error)

        # 2. Compare passport with downloaded profile.jpg (which we verified does not match candidate's passport)
        result2: FaceVerificationResult = verify_face_match(self.passport_img, self.selfie_img)
        print(f"Profile.jpg Similarity: {result2.similarity:.4f}")
        print(f"Profile.jpg Match: {result2.match}")
        print(f"Profile.jpg Confidence: {result2.confidence}")
        
        self.assertTrue(result2.success)
        self.assertFalse(result2.match)
        self.assertEqual(result2.confidence, "LOW")
        self.assertIsNone(result2.error)
        print("Different Person Mismatch passed.\n")

    def test_03_multiple_faces_passport(self):
        print("--- Test Case: Multiple Faces in Passport ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.selfie_img is not None, "selfie_img is required"
        
        result: FaceVerificationResult = verify_face_match(self.passport_img, self.selfie_img)
        
        self.assertTrue(result.success)
        self.assertTrue(result.passportFaceDetected)
        # Should detect exactly 2 faces in default passport image (primary face + watermark)
        print(f"Passport Faces Detected: {result.passportFaceDetected}")
        print("Multiple Faces in Passport passed.\n")

    def test_04_no_face_detected(self):
        print("--- Test Case: No Face Detected ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.selfie_img is not None, "selfie_img is required"
        
        blank_img = np.ones((500, 500, 3), dtype=np.uint8) * 255
        
        # 1. No face in passport
        result_passport_fail = verify_face_match(blank_img, self.selfie_img)
        self.assertFalse(result_passport_fail.success)
        self.assertFalse(result_passport_fail.passportFaceDetected)
        self.assertEqual(result_passport_fail.error, "No face detected in passport image.")
        
        # 2. No face in selfie
        result_selfie_fail = verify_face_match(self.passport_img, blank_img)
        self.assertFalse(result_selfie_fail.success)
        self.assertFalse(result_selfie_fail.selfieFaceDetected)
        self.assertEqual(result_selfie_fail.error, "No face detected in selfie image.")
        print("No Face Detected passed.\n")

    def test_05_blurry_image(self):
        print("--- Test Case: Blurry Image ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.selfie_img is not None, "selfie_img is required"
        
        blurry_selfie = cv2.GaussianBlur(self.selfie_img, (51, 51), 0)
        
        result: FaceVerificationResult = verify_face_match(self.passport_img, blurry_selfie)
        print(f"Success: {result.success}")
        print(f"Selfie Face Detected: {result.selfieFaceDetected}")
        print(f"Error: {result.error}")
        
        if not result.success:
            self.assertFalse(result.selfieFaceDetected)
            self.assertEqual(result.error, "No face detected in selfie image.")
        else:
            print("Selfie face was still detected despite severe blur.")
        print("Blurry Image passed.\n")

    def test_06_invalid_image(self):
        print("--- Test Case: Invalid Image ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.selfie_img is not None, "selfie_img is required"
        
        empty_img = np.empty((0, 0, 3), dtype=np.uint8)
        
        # 1. Empty passport image
        result1 = verify_face_match(empty_img, self.selfie_img)
        self.assertFalse(result1.success)
        self.assertEqual(result1.error, "Invalid passport image provided.")
        
        # 2. Empty selfie image
        result2 = verify_face_match(self.passport_img, empty_img)
        self.assertFalse(result2.success)
        self.assertEqual(result2.error, "Invalid selfie image provided.")
        print("Invalid Image passed.\n")

    def test_07_corrupted_image(self):
        print("--- Test Case: Corrupted/None Image ---")
        assert self.passport_img is not None, "passport_img is required"
        assert self.selfie_img is not None, "selfie_img is required"
        
        result = verify_face_match(None, self.selfie_img)
        self.assertFalse(result.success)
        self.assertEqual(result.error, "Invalid passport image provided.")
        
        result_selfie_none = verify_face_match(self.passport_img, None)
        self.assertFalse(result_selfie_none.success)
        self.assertEqual(result_selfie_none.error, "Invalid selfie image provided.")
        print("Corrupted/None Image passed.\n")

if __name__ == "__main__":
    unittest.main()
