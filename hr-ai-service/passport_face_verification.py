import logging
from dataclasses import dataclass
from typing import Optional, Tuple, Dict, Any, List
import numpy as np
from face_match import get_face_model
from passport_face_extractor import extract_primary_passport_face, PassportFaceExtractionResult

logger = logging.getLogger(__name__)

# Configurable verification thresholds
MATCH_THRESHOLD = 0.45
STRONG_MATCH_THRESHOLD = 0.60

@dataclass
class FaceVerificationResult:
    success: bool
    passportFaceDetected: bool
    selfieFaceDetected: bool
    similarity: float
    match: bool
    confidence: str  # "HIGH" | "MEDIUM" | "LOW"
    thresholds: Dict[str, float]
    passportFaceBBox: Optional[Tuple[int, int, int, int]]
    selfieFaceBBox: Optional[Tuple[int, int, int, int]]
    passportDetectionConfidence: Optional[float]
    selfieDetectionConfidence: Optional[float]
    embeddingLength: Optional[int]
    error: Optional[str]

def compute_l2_normalized_cosine_similarity(emb1: np.ndarray, emb2: np.ndarray) -> float:
    """
    Computes cosine similarity between two face embeddings by first
    L2-normalizing the vectors to avoid numerical inconsistencies.
    """
    norm1 = np.linalg.norm(emb1)
    norm2 = np.linalg.norm(emb2)
    if norm1 == 0.0 or norm2 == 0.0:
        logger.warning("One or both face embeddings have a zero norm.")
        return 0.0
    emb1_norm = emb1 / norm1
    emb2_norm = emb2 / norm2
    return float(np.dot(emb1_norm, emb2_norm))

def verify_face_match(passport_image: Optional[np.ndarray], selfie_image: Optional[np.ndarray]) -> FaceVerificationResult:
    """
    Performs face matching between a passport image and a selfie image.
    Uses the extractor to locate the primary passport face and checks the selfie face.
    """
    print(">>> [DEBUG FACE VERIFICATION] Starting Face Verification")
    print(f">>> [DEBUG FACE VERIFICATION] Similarity match configuration: MATCH_THRESHOLD={MATCH_THRESHOLD}, STRONG_MATCH_THRESHOLD={STRONG_MATCH_THRESHOLD}")
    # 1. Base response templates and threshold dict
    thresholds_dict = {
        "match": MATCH_THRESHOLD,
        "strongMatch": STRONG_MATCH_THRESHOLD
    }

    # Helper function to create failure results
    def fail_result(error_msg: str, passport_detected: bool = False, selfie_detected: bool = False,
                    passport_bbox: Optional[Tuple[int, int, int, int]] = None,
                    selfie_bbox: Optional[Tuple[int, int, int, int]] = None,
                    passport_conf: Optional[float] = None,
                    selfie_conf: Optional[float] = None) -> FaceVerificationResult:
        return FaceVerificationResult(
            success=False,
            passportFaceDetected=passport_detected,
            selfieFaceDetected=selfie_detected,
            similarity=0.0,
            match=False,
            confidence="LOW",
            thresholds=thresholds_dict,
            passportFaceBBox=passport_bbox,
            selfieFaceBBox=selfie_bbox,
            passportDetectionConfidence=passport_conf,
            selfieDetectionConfidence=selfie_conf,
            embeddingLength=None,
            error=error_msg
        )

    # 2. Validate input image arrays
    if passport_image is None or not isinstance(passport_image, np.ndarray) or passport_image.size == 0:
        return fail_result("Invalid passport image provided.")
        
    if selfie_image is None or not isinstance(selfie_image, np.ndarray) or selfie_image.size == 0:
        return fail_result("Invalid selfie image provided.")

    # 3. Extract primary passport face using single source of truth
    passport_res: PassportFaceExtractionResult = extract_primary_passport_face(passport_image)
    if not passport_res.success:
        return fail_result(
            error_msg=passport_res.error or "Failed to extract primary face from passport.",
            passport_detected=passport_res.face_detected,
            passport_bbox=passport_res.bbox,
            passport_conf=passport_res.detection_confidence
        )

    # Validate that embedding exists for passport face
    passport_emb = passport_res.embedding
    print(f">>> [DEBUG FACE VERIFICATION] Passport face detected: {passport_res.face_detected}")
    print(f">>> [DEBUG FACE VERIFICATION] Passport total faces found: {passport_res.faces_detected_count}")
    if passport_res.success and passport_emb is not None:
        print(f">>> [DEBUG FACE VERIFICATION] Passport embedding shape: {passport_emb.shape}")
    if passport_emb is None:
        return fail_result(
            error_msg="Embedding is missing for the extracted passport face.",
            passport_detected=True,
            passport_bbox=passport_res.bbox,
            passport_conf=passport_res.detection_confidence
        )

    # 4. Detect faces in selfie image
    try:
        model = get_face_model()
        selfie_faces = model.get(selfie_image)
    except Exception as e:
        logger.error(f"InsightFace face detection failed for selfie: {e}")
        return fail_result(
            error_msg=f"Face detection library error on selfie: {e}",
            passport_detected=True,
            passport_bbox=passport_res.bbox,
            passport_conf=passport_res.detection_confidence
        )

    num_selfie_faces = len(selfie_faces) if selfie_faces is not None else 0
    print(f">>> [DEBUG FACE VERIFICATION] Selfie face detected: {num_selfie_faces > 0}")
    print(f">>> [DEBUG FACE VERIFICATION] Selfie total faces found: {num_selfie_faces}")
    if num_selfie_faces == 0:
        return fail_result(
            error_msg="No face detected in selfie image.",
            passport_detected=True,
            selfie_detected=False,
            passport_bbox=passport_res.bbox,
            passport_conf=passport_res.detection_confidence
        )

    # Process all detected selfie faces to find the highest confidence one
    selfie_details: List[Dict[str, Any]] = []
    h_selfie, w_selfie = selfie_image.shape[:2]

    for face in selfie_faces:
        bbox_attr = getattr(face, "bbox", None)
        det_score_attr = getattr(face, "det_score", None)
        
        if bbox_attr is None or det_score_attr is None:
            continue
            
        x1, y1, x2, y2 = bbox_attr
        # Clamp selfie bounding box coordinates to image boundaries
        cx1 = max(0, min(int(x1), w_selfie))
        cy1 = max(0, min(int(y1), h_selfie))
        cx2 = max(0, min(int(x2), w_selfie))
        cy2 = max(0, min(int(y2), h_selfie))
        
        selfie_details.append({
            "face": face,
            "conf": float(det_score_attr),
            "bbox": (cx1, cy1, cx2, cy2)
        })

    if not selfie_details:
        return fail_result(
            error_msg="No valid face bounding box attributes found in selfie.",
            passport_detected=True,
            selfie_detected=True,
            passport_bbox=passport_res.bbox,
            passport_conf=passport_res.detection_confidence
        )

    # Detect the highest-confidence selfie face
    best_selfie = max(selfie_details, key=lambda d: d["conf"])
    selfie_bbox = best_selfie["bbox"]
    selfie_conf = best_selfie["conf"]
    selfie_emb = getattr(best_selfie["face"], "embedding", None)

    # Check if there are multiple faces in the selfie (validation warning/failure)
    if num_selfie_faces > 1:
        return fail_result(
            error_msg="Multiple faces detected in selfie image.",
            passport_detected=True,
            selfie_detected=True,
            passport_bbox=passport_res.bbox,
            selfie_bbox=selfie_bbox,
            passport_conf=passport_res.detection_confidence,
            selfie_conf=selfie_conf
        )

    # Validate that embedding exists for selfie face
    if selfie_emb is None or not isinstance(selfie_emb, np.ndarray):
        return fail_result(
            error_msg="Embedding extraction failed for the selfie face.",
            passport_detected=True,
            selfie_detected=True,
            passport_bbox=passport_res.bbox,
            selfie_bbox=selfie_bbox,
            passport_conf=passport_res.detection_confidence,
            selfie_conf=selfie_conf
        )

    print(f">>> [DEBUG FACE VERIFICATION] Selfie embedding shape: {selfie_emb.shape}")

    # 5. Compute cosine similarity using L2-normalized embeddings
    similarity = compute_l2_normalized_cosine_similarity(passport_emb, selfie_emb)

    # 6. Determine match result and confidence level
    match = similarity >= MATCH_THRESHOLD
    print(f">>> [DEBUG FACE VERIFICATION] Similarity score: {similarity}")
    print(f">>> [DEBUG FACE VERIFICATION] Matching threshold used: {MATCH_THRESHOLD}")
    print(f">>> [DEBUG FACE VERIFICATION] Final faceMatched decision: {match}")
    if similarity >= STRONG_MATCH_THRESHOLD:
        confidence = "HIGH"
    elif similarity >= MATCH_THRESHOLD:
        confidence = "MEDIUM"
    else:
        confidence = "LOW"

    return FaceVerificationResult(
        success=True,
        passportFaceDetected=True,
        selfieFaceDetected=True,
        similarity=similarity,
        match=match,
        confidence=confidence,
        thresholds=thresholds_dict,
        passportFaceBBox=passport_res.bbox,
        selfieFaceBBox=selfie_bbox,
        passportDetectionConfidence=passport_res.detection_confidence,
        selfieDetectionConfidence=selfie_conf,
        embeddingLength=len(passport_emb),
        error=None
    )
