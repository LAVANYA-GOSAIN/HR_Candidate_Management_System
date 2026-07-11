import logging
from dataclasses import dataclass
from typing import Optional, Tuple, List, Dict, Any
import numpy as np
import cv2
from face_match import get_face_model

logger = logging.getLogger(__name__)

# Configurable regional constants for the passport photo region
PHOTO_X_MIN_RATIO = 0.0
PHOTO_X_MAX_RATIO = 0.5
PHOTO_Y_MIN_RATIO = 0.1
PHOTO_Y_MAX_RATIO = 0.9

@dataclass
class PassportFaceExtractionResult:
    success: bool
    face_detected: bool
    faces_detected_count: int
    bbox: Optional[Tuple[int, int, int, int]]
    detection_confidence: Optional[float]
    embedding: Optional[np.ndarray]
    cropped_face: Optional[np.ndarray]
    error: Optional[str]

def is_inside_photo_region(bbox: Tuple[float, float, float, float] | np.ndarray, img_width: int, img_height: int) -> bool:
    """
    Checks if the center of a face bounding box falls within the typical
    left-hand side photo region of a passport document.
    """
    x1, y1, x2, y2 = bbox
    cx = (x1 + x2) / 2.0
    cy = (y1 + y2) / 2.0
    
    x_ratio = cx / img_width
    y_ratio = cy / img_height
    
    return (PHOTO_X_MIN_RATIO <= x_ratio <= PHOTO_X_MAX_RATIO and
            PHOTO_Y_MIN_RATIO <= y_ratio <= PHOTO_Y_MAX_RATIO)

def extract_primary_passport_face(passport_image: Optional[np.ndarray]) -> PassportFaceExtractionResult:
    """
    Detects faces in a passport image and extracts the primary portrait face
    based on regional and confidence-based heuristics.
    """
    if passport_image is None or not isinstance(passport_image, np.ndarray) or passport_image.size == 0:
        return PassportFaceExtractionResult(
            success=False,
            face_detected=False,
            faces_detected_count=0,
            bbox=None,
            detection_confidence=None,
            embedding=None,
            cropped_face=None,
            error="Invalid passport image provided."
        )

    try:
        model = get_face_model()
        faces = model.get(passport_image)
    except Exception as e:
        logger.error(f"InsightFace face detection failed: {e}")
        return PassportFaceExtractionResult(
            success=False,
            face_detected=False,
            faces_detected_count=0,
            bbox=None,
            detection_confidence=None,
            embedding=None,
            cropped_face=None,
            error=f"Face detection library error: {e}"
        )

    num_faces = len(faces) if faces is not None else 0
    if num_faces == 0:
        return PassportFaceExtractionResult(
            success=False,
            face_detected=False,
            faces_detected_count=0,
            bbox=None,
            detection_confidence=None,
            embedding=None,
            cropped_face=None,
            error="No face detected in passport image."
        )

    face_details: List[Dict[str, Any]] = []
    h_orig, w_orig = passport_image.shape[:2]

    for face in faces:
        bbox_attr = getattr(face, "bbox", None)
        det_score_attr = getattr(face, "det_score", None)
        
        if bbox_attr is None or det_score_attr is None:
            continue
            
        x1, y1, x2, y2 = bbox_attr
        cx = (x1 + x2) / 2.0
        cy = (y1 + y2) / 2.0
        area = (x2 - x1) * (y2 - y1)
        conf = float(det_score_attr)
        inside = is_inside_photo_region(bbox_attr, w_orig, h_orig)
        
        face_details.append({
            "face": face,
            "area": area,
            "conf": conf,
            "bbox": (int(x1), int(y1), int(x2), int(y2)),
            "inside": inside
        })

    if not face_details:
        return PassportFaceExtractionResult(
            success=False,
            face_detected=False,
            faces_detected_count=0,
            bbox=None,
            detection_confidence=None,
            embedding=None,
            cropped_face=None,
            error="No valid face bounding box attributes found."
        )

    # Heuristic selection priority:
    # 1. Prefer faces inside the passport photo region (inside=True -> -1, inside=False -> 0)
    # 2. Highest detection confidence
    # 3. Largest bounding-box area as a tie-breaker
    best_detail = min(face_details, key=lambda d: (
        -1 if d["inside"] else 0,
        -d["conf"],
        -d["area"]
    ))

    best_bbox = best_detail["bbox"]
    x1, y1, x2, y2 = best_bbox

    # Clamp bounding box coordinates to image boundaries before cropping
    cx1 = max(0, min(x1, w_orig))
    cy1 = max(0, min(y1, h_orig))
    cx2 = max(0, min(x2, w_orig))
    cy2 = max(0, min(y2, h_orig))

    if cx2 <= cx1 or cy2 <= cy1:
        return PassportFaceExtractionResult(
            success=False,
            face_detected=True,
            faces_detected_count=num_faces,
            bbox=(cx1, cy1, cx2, cy2),
            detection_confidence=best_detail["conf"],
            embedding=None,
            cropped_face=None,
            error="Clamped cropped face dimensions are invalid."
        )

    cropped_face = passport_image[cy1:cy2, cx1:cx2]
    embedding = getattr(best_detail["face"], "embedding", None)

    if embedding is None or not isinstance(embedding, np.ndarray):
        return PassportFaceExtractionResult(
            success=False,
            face_detected=True,
            faces_detected_count=num_faces,
            bbox=(cx1, cy1, cx2, cy2),
            detection_confidence=best_detail["conf"],
            embedding=None,
            cropped_face=cropped_face,
            error="Embedding extraction failed for the selected passport face."
        )

    return PassportFaceExtractionResult(
        success=True,
        face_detected=True,
        faces_detected_count=num_faces,
        bbox=(cx1, cy1, cx2, cy2),
        detection_confidence=best_detail["conf"],
        embedding=embedding,
        cropped_face=cropped_face,
        error=None
    )
