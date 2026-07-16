import cv2
import numpy as np
import io
from typing import Optional
from fastapi import HTTPException
from PIL import Image

def detect_image_format(data: bytes) -> Optional[str]:
    if len(data) < 12:
        return None
    # Check JPEG
    if data.startswith(b'\xff\xd8\xff'):
        return "JPEG"
    # Check PNG
    if data.startswith(b'\x89PNG\r\n\x1a\n') or data.startswith(b'\x89\x50\x4e\x47'):
        return "PNG"
    
    # Check ISO base media file formats (AVIF, HEIC)
    # They usually contain 'ftypavif' or 'ftypheic' in the ftyp box header (first 32 bytes)
    header_chunk = data[:32]
    if b'ftypavif' in header_chunk:
        return "AVIF"
    if any(brand in header_chunk for brand in [b'ftypheic', b'ftypheix', b'ftyphems', b'ftypmif1', b'ftypmsf1', b'ftyphevc']):
        return "HEIC"
        
    return None

def decode_uploaded_image(image_bytes: bytes, field_name: str, content_type: Optional[str] = "") -> np.ndarray:
    if not image_bytes:
        raise HTTPException(status_code=400, detail=f"{field_name.capitalize()} image is empty.")

    detected_format = detect_image_format(image_bytes)
    print(f"DEBUG: {field_name.capitalize()} size = {len(image_bytes)} bytes. Detected Format = {detected_format} (MIME: {content_type or ''})")

    SUPPORTED_FORMATS = {"JPEG", "PNG", "AVIF", "HEIC"}
    ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png"}

    if detected_format not in SUPPORTED_FORMATS:
        if (content_type or "").lower() in ALLOWED_MIME_TYPES:
            raise HTTPException(status_code=400, detail=f"Invalid {field_name} image.")
        else:
            raise HTTPException(status_code=400, detail=f"Unsupported {field_name} file type (detected: {detected_format or 'UNKNOWN'}).")

    # Decode image
    try:
        if detected_format in {"JPEG", "PNG"}:
            arr = np.frombuffer(image_bytes, np.uint8)
            image_bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        else:
            image_bgr = None

        if image_bgr is None or image_bgr.size == 0:
            print(f"DEBUG: cv2.imdecode returned None for {field_name} ({detected_format}). Attempting PIL fallback...")
            try:
                pil_img = Image.open(io.BytesIO(image_bytes))
                image_bgr = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
                print(f"DEBUG: PIL fallback successful for {field_name}. Image shape = {image_bgr.shape}")
            except Exception as pil_err:
                print(f"DEBUG: PIL fallback failed for {field_name}: {pil_err}")
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid {field_name} image. OpenCV and PIL decoding failed. Underlying error: {pil_err}"
                )
        else:
            print(f"DEBUG: OpenCV decode successful for {field_name}. Image shape = {image_bgr.shape}")

        return image_bgr

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid {field_name} image: {str(e)}")
