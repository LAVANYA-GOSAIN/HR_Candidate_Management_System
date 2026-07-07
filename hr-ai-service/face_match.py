import logging
import cv2
import numpy as np
import requests
from insightface.app import FaceAnalysis

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

FACE_MODEL = None

def get_face_model():
    """
    Retrieves the initialized InsightFace FaceAnalysis singleton model.
    The model is loaded once and cached for reuse.
    """
    global FACE_MODEL
    if FACE_MODEL is None:
        logger.info("Initializing InsightFace FaceAnalysis singleton model...")
        FACE_MODEL = FaceAnalysis(
            name='buffalo_l',
            providers=['CPUExecutionProvider']
        )
        # Prepare model with CPU execution (ctx_id=-1) and detection size (640, 640)
        FACE_MODEL.prepare(ctx_id=-1, det_size=(640, 640))
        logger.info("InsightFace FaceAnalysis model initialized successfully.")
    return FACE_MODEL

def download_image(url: str):
    """
    Downloads an image from a URL, validates it, and decodes it into an OpenCV image format (NumPy array).
    Returns the OpenCV image on success, or None on failure.
    """
    try:
        logger.info(f"Downloading image from URL: {url}")
        response = requests.get(url, timeout=10)
        response.raise_for_status()

        # Validate that content-type indicates an image
        content_type = response.headers.get("Content-Type", "")
        if not content_type.startswith("image/"):
            logger.warning(f"Downloaded content from {url} might not be a valid image. Content-Type: {content_type}")

        # Ensure response contains data
        if not response.content:
            logger.error("Downloaded response content is empty.")
            return None

        # Convert bytes to numpy array and decode using OpenCV
        image_data = np.frombuffer(response.content, dtype=np.uint8)
        image = cv2.imdecode(image_data, cv2.IMREAD_COLOR)

        if image is None:
            logger.error("Failed to decode downloaded bytes into an OpenCV image.")
            return None

        logger.info("Image downloaded and decoded successfully.")
        return image

    except requests.exceptions.Timeout:
        logger.error(f"Timeout occurred while downloading image from: {url}")
    except requests.exceptions.ConnectionError:
        logger.error(f"Connection error occurred while downloading image from: {url}")
    except requests.exceptions.HTTPError as e:
        logger.error(f"HTTP error occurred while downloading image from: {url}. Detail: {e}")
    except Exception as e:
        logger.error(f"Unexpected error occurred while downloading image from: {url}. Detail: {e}")

    return None

def detect_single_face(image, image_type="image") -> dict:
    """
    Detects faces in the given image using InsightFace and validates that exactly one face is present.
    """
    logger.info(f"Detecting faces in {image_type}...")
    model = get_face_model()
    faces = model.get(image)
    
    num_faces = len(faces)
    if num_faces == 0:
        logger.warning(f"No face detected in {image_type}.")
        return {
            "success": False,
            "error": f"No face detected in {image_type}."
        }
    elif num_faces > 1:
        logger.warning(f"Multiple faces detected in {image_type}: {num_faces} faces found.")
        return {
            "success": False,
            "error": f"Multiple faces detected in {image_type}."
        }
    
    logger.info(f"Exactly one face detected in {image_type}.")
    return {
        "success": True,
        "face": faces[0]
    }

def extract_face_embedding(face) -> dict:
    """
    Extracts the face embedding from the Face object returned by detect_single_face().
    """
    embedding = getattr(face, "embedding", None)
    if embedding is None:
        logger.warning("Face embedding is missing or None.")
        return {
            "success": False,
            "error": "Face embedding could not be extracted."
        }
    
    return {
        "success": True,
        "embedding": embedding
    }

def match_faces(profile_photo_url: str, document_url: str) -> dict:
    """
    Placeholder function for face matching.
    """
    return {
        "success": True,
        "message": "Face matching logic placeholder executed."
    }


