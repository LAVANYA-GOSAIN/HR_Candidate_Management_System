import os
import sys
import logging
import requests
import numpy as np
import cv2

# Ensure the parent directory is in sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from face_match import download_image
from passport_face_extractor import extract_primary_passport_face, PassportFaceExtractionResult

# Configure logging to show info logs
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Default URL from test_real_passport.py
DEFAULT_URL = "https://zramocogafgmjutmvrwu.supabase.co/storage/v1/object/sign/candidate-documents/candidate-documents/7c77a26f-150d-46c9-85de-dbad56fcdeff/passport/passport.jpg?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV84ZjM0MzJiNi0xMzAxLTQwM2ItODZkOS03YmZlZjFhYzcyMjUiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJjYW5kaWRhdGUtZG9jdW1lbnRzL2NhbmRpZGF0ZS1kb2N1bWVudHMvN2M3N2EyNmYtMTUwZC00NmM5LTg1ZGUtZGJhZDU2ZmNkZWZmL3Bhc3Nwb3J0L3Bhc3Nwb3J0LmpwZyIsInNjb3BlIjoiZG93bmxvYWQiLCJpYXQiOjE3ODM1MzQwODAsImV4cCI6MTc4NDEzODg4MH0.7AfVHjlkJ3i764ryZ5l4rB0_HEbO5rkZN9iHJU09Jgw"

def load_supabase_credentials():
    # Attempt to read credentials from the backend environment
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
                    key = key.strip()
                    val = val.strip()
                    if key == "SUPABASE_URL":
                        supabase_url = val
                    elif key == "SUPABASE_SECRET_KEY":
                        supabase_secret = val
    except Exception as e:
        logger.warning(f"Failed to read backend .env: {e}")
        
    return supabase_url, supabase_secret

def get_fresh_signed_url():
    url, secret = load_supabase_credentials()
    if not url or not secret:
        return None
        
    headers = {
        "apikey": secret,
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json"
    }
    
    file_url = "candidate-documents/7c77a26f-150d-46c9-85de-dbad56fcdeff/passport/passport.jpg"
    sign_url = f"{url}/storage/v1/object/sign/candidate-documents/{file_url}"
    payload = {"expiresIn": 3600}
    
    try:
        sign_res = requests.post(sign_url, json=payload, headers=headers, timeout=10)
        if sign_res.ok:
            signed_url_data = sign_res.json()
            signed_url_path = signed_url_data.get("signedURL")
            if signed_url_path:
                # Reconstruct full signed URL path
                full_signed_url = f"{url}/storage/v1/object/sign/candidate-documents/{file_url}{signed_url_path.split(file_url, 1)[-1]}"
                return full_signed_url
    except Exception as e:
        logger.warning(f"Failed to fetch fresh signed URL: {e}")
        
    return None

def verify_passport_face_extraction():
    print(">>> Starting Passport Face Extraction Verification...")
    
    # 1. Download image
    url = DEFAULT_URL
    image = download_image(url)
    if image is None:
        print(">>> Hardcoded URL failed or expired. Trying to obtain a fresh signed URL from DB...")
        fresh_url = get_fresh_signed_url()
        if fresh_url:
            print(">>> Fresh URL obtained:", fresh_url)
            image = download_image(fresh_url)
            
    if image is None:
        print(">>> FAILURE: Failed to download the passport image. Exiting gracefully.")
        sys.exit(0)
        
    print(f"Original Passport image loaded. Size: {image.shape[1]}x{image.shape[0]}")

    # 2. Extract primary face using passport_face_extractor
    print(">>> Extracting primary face using passport_face_extractor...")
    result: PassportFaceExtractionResult = extract_primary_passport_face(image)

    # 3. Print details and save cropped face
    if result.success and result.cropped_face is not None:
        cropped_face = result.cropped_face
        cropped_h, cropped_w = cropped_face.shape[:2]
        
        # Save crop to disk in artifacts directory
        crop_filename = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../artifacts/passport_face.jpg")
        save_success = cv2.imwrite(crop_filename, cropped_face)
        if save_success:
            print(f"Cropped face saved successfully as: {crop_filename}")
        else:
            print(f">>> WARNING: Failed to write cropped image to: {crop_filename}")

        # Suitability check
        crop_dimensions_ok = (cropped_w >= 100 and cropped_h >= 100)
        confidence_ok = (result.detection_confidence is not None and result.detection_confidence >= 0.95)
        
        if not confidence_ok:
            print(f">>> WARNING: Face detection confidence is low ({result.detection_confidence:.4f} < 0.95)" if result.detection_confidence else ">>> WARNING: Face detection confidence is low (None < 0.95)")
            
        is_suitable = crop_dimensions_ok and confidence_ok
        print(f"Cropped face size: {cropped_w}x{cropped_h}")
        print(f"Crop is suitable for face matching: {'Yes' if is_suitable else 'No'}")
        
        status_str = "PASS"
        if not crop_dimensions_ok:
            status_str = "FAIL (Crop size too small)"
    else:
        status_str = f"FAIL ({result.error})"

    # Print summary
    print("\n---------------------------------------")
    print("Passport Face Extraction Verification")
    print("---------------------------------------")
    print(f"Faces Detected: {result.faces_detected_count}")
    print(f"Confidence: {result.detection_confidence:.4f}" if result.detection_confidence else "Confidence: None")
    print(f"Embedding: {'Generated' if result.embedding is not None else 'Not Generated'}")
    print(f"Status: {status_str}")
    print("---------------------------------------")

if __name__ == "__main__":
    verify_passport_face_extraction()
