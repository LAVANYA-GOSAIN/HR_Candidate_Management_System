import logging
import re
import numpy as np
from paddleocr import PaddleOCR

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Configurable vertical position threshold for MRZ detection
# MRZ lines are expected to be located in the lower portion of the passport
MRZ_REGION_THRESHOLD = 0.70

OCR_MODEL = None

def get_ocr_model():
    """
    Retrieves the initialized PaddleOCR singleton instance.
    Loads it lazily on the first request and caches it.
    """
    global OCR_MODEL
    if OCR_MODEL is None:
        logger.info("Initializing language-agnostic PaddleOCR model singleton...")
        # PaddleOCR 3.7.0 compatible configuration
        OCR_MODEL = PaddleOCR(use_textline_orientation=True)
        logger.info("PaddleOCR model initialized successfully.")
    return OCR_MODEL

def is_mrz_line(text: str, box: list, img_height: int) -> bool:
    """
    Determines if a text line is a likely MRZ candidate using multiple heuristics:
    - Text is located in the lower portion of the passport (average y > img_height * MRZ_REGION_THRESHOLD).
    - Line is sufficiently long (length >= 20 characters after stripping spaces).
    - Line contains multiple '<' characters, or consists mostly of uppercase alphanumeric letters and '<'.
    """
    clean_text = text.replace(" ", "")
    
    if not box or len(box) < 4:
        return False
        
    y_coords = [pt[1] for pt in box]
    avg_y = sum(y_coords) / len(y_coords)
    
    # 1. Bounding box position: MRZ must be in the lower portion of the passport
    is_at_bottom = avg_y > (img_height * MRZ_REGION_THRESHOLD)
    if not is_at_bottom:
        return False
        
    # 2. Length check: MRZ lines in passports are typically 30, 36, or 44 characters.
    is_long_enough = len(clean_text) >= 20
    
    # 3. Filler '<' count
    lt_count = clean_text.count('<')
    
    # 4. Character set check: MRZ lines consist of uppercase letters, numbers, and '<'
    is_mrz_chars = re.match(r'^[A-Z0-9<]+$', clean_text) is not None
    
    # Combine heuristics
    if lt_count >= 2:
        return True
    if is_long_enough and (lt_count >= 1 or is_mrz_chars):
        return True
        
    # Check for potential OCR noise: if mostly alphanumeric/filler, long enough, and at the bottom
    if is_long_enough:
        mrz_like_chars = sum(c.isalnum() or c == '<' for c in clean_text)
        if mrz_like_chars / len(clean_text) > 0.8:
            uppercase_ratio = sum(c.isupper() or c.isdigit() or c == '<' for c in clean_text) / len(clean_text)
            if uppercase_ratio > 0.9:
                return True
                
    return False

def extract_passport_details(image: np.ndarray) -> dict:
    """
    Accepts a Passport image (NumPy image), runs PaddleOCR (singleton model),
    extracts raw text and bounding boxes, and returns MRZ candidates.
    """
    try:
        # Validate image is a valid NumPy array
        if not isinstance(image, np.ndarray):
            logger.error("Provided image is not a NumPy array.")
            return {
                "success": False,
                "error": "Passport OCR failed."
            }
            
        img_height = image.shape[0]
        
        ocr_model = get_ocr_model()
        # Run OCR inference using predict() instead of deprecated ocr()
        result = ocr_model.predict(image)
        
        raw_text = []
        bounding_boxes = []
        mrz_text = []
        
        if result and len(result) > 0:
            res = result[0]
            texts = res.get("rec_texts", [])
            polys = res.get("rec_polys", [])
            
            for i in range(min(len(texts), len(polys))):
                text = texts[i]
                box = polys[i]
                
                # If box is a numpy array, convert to list
                if isinstance(box, np.ndarray):
                    box_list = box.tolist()
                else:
                    box_list = box
                    
                raw_text.append(text)
                bounding_boxes.append(box_list)
                
                # Run MRZ heuristics check
                if is_mrz_line(text, box_list, img_height):
                    mrz_text.append(text)
                            
        return {
            "success": True,
            "rawText": raw_text,
            "boundingBoxes": bounding_boxes,
            "mrzText": mrz_text
        }
        
    except Exception as e:
        logger.error(f"Error during passport OCR extraction: {e}", exc_info=True)
        return {
            "success": False,
            "error": "Passport OCR failed."
        }
