import logging
from typing import Optional, List
import numpy as np

from passport_face_verification import verify_face_match

logger = logging.getLogger(__name__)


def verify_pan_face(
    pan_image: Optional[np.ndarray],
    selfie_image: Optional[np.ndarray]
) -> dict:
    """
    PAN card face verification orchestrator.

    Accepts a PAN card image (candidate holding/showing the card) and the candidate's
    profile photo. Compares the faces using the same InsightFace pipeline used for
    Passport verification.

    Returns:
    {
        "success": True | False,
        "status": "VERIFIED" | "FAILED",
        "confidence": "HIGH" | "MEDIUM" | "LOW" | "NONE",
        "faceMatched": True | False,
        "similarity": float,
        "errors": [str]
    }
    """
    errors: List[str] = []

    # 1. Validate PAN card image
    if pan_image is None or not isinstance(pan_image, np.ndarray) or pan_image.size == 0:
        return {
            "success": False,
            "status": "FAILED",
            "confidence": "NONE",
            "faceMatched": False,
            "similarity": 0.0,
            "threshold": 0.45,
            "errors": ["PAN card image is missing or invalid."]
        }

    # 2. Validate profile photo image
    if selfie_image is None or not isinstance(selfie_image, np.ndarray) or selfie_image.size == 0:
        return {
            "success": False,
            "status": "FAILED",
            "confidence": "NONE",
            "faceMatched": False,
            "similarity": 0.0,
            "threshold": 0.45,
            "errors": ["Profile photo image is missing or invalid."]
        }

    try:
        logger.info(">>> [PAN VERIFICATION] Starting PAN card face verification.")

        # 3. Delegate to the existing face-match pipeline (same as passport verification)
        result = verify_face_match(pan_image, selfie_image)

        face_matched = result.success and result.match

        logger.info(f">>> [PAN VERIFICATION] Face match result: success={result.success}, match={result.match}, similarity={result.similarity:.4f}")

        if face_matched:
            status = "VERIFIED"
            # Reuse the confidence level computed by the existing pipeline
            confidence = result.confidence  # "HIGH" | "MEDIUM" | "LOW"
        else:
            status = "FAILED"
            confidence = "NONE"
            if result.error:
                errors.append(result.error)
            elif not result.success:
                errors.append("Face verification pipeline did not complete successfully.")
            else:
                errors.append("Face match failed: the faces do not appear to be the same person.")

        return {
            "success": True,
            "status": status,
            "confidence": confidence,
            "faceMatched": face_matched,
            "similarity": float(result.similarity),
            "threshold": result.thresholds.get("match", 0.45),
            "errors": errors
        }

    except Exception as e:
        logger.error(f"PAN face verification unexpected exception: {e}", exc_info=True)
        return {
            "success": False,
            "status": "FAILED",
            "confidence": "NONE",
            "faceMatched": False,
            "similarity": 0.0,
            "threshold": 0.45,
            "errors": [f"PAN face verification pipeline error: {e}"]
        }
