from fastapi import FastAPI, UploadFile, File, HTTPException
from pydantic import BaseModel
from typing import Optional
import cv2
import numpy as np

from face_match import (
    download_image,
    detect_single_face,
    extract_face_embedding,
    calculate_cosine_similarity
)
from verification_orchestrator import verify_candidate_documents
from pan_face_verification import verify_pan_face
from image_utils import decode_uploaded_image

app = FastAPI(
    title="HR Recruitment AI Service",
    description="Standalone AI microservice for face matching verification.",
    version="1.0.0"
)

class FaceMatchRequest(BaseModel):
    profilePhotoUrl: str
    documentUrl: str

@app.get("/")
def read_root():
    return {"status": "AI Service Running"}

@app.post("/face-match")
def face_match(payload: FaceMatchRequest):
    # Step 1: Download profile image
    profile_image = download_image(payload.profilePhotoUrl)
    if profile_image is None:
        return {
            "success": False,
            "error": "Failed to download profile photo."
        }

    # Step 2: Download document image
    document_image = download_image(payload.documentUrl)
    if document_image is None:
        return {
            "success": False,
            "error": "Failed to download document image."
        }

    # Step 3: Detect profile face
    profile_res = detect_single_face(profile_image, "profile photo")
    if not profile_res["success"]:
        return profile_res

    # Step 4: Detect document face
    doc_res = detect_single_face(document_image, "document")
    if not doc_res["success"]:
        return doc_res

    # Step 5: Extract profile embedding
    profile_emb_res = extract_face_embedding(profile_res["face"])
    if not profile_emb_res["success"]:
        return profile_emb_res

    # Step 6: Extract document embedding
    doc_emb_res = extract_face_embedding(doc_res["face"])
    if not doc_emb_res["success"]:
        return doc_emb_res

    # Step 7: Calculate cosine similarity
    similarity_res = calculate_cosine_similarity(
        profile_emb_res["embedding"],
        doc_emb_res["embedding"]
    )
    if not similarity_res["success"]:
        return similarity_res

    # Step 8: Return raw similarity
    return {
        "success": True,
        "similarity": similarity_res["similarity"]
    }

@app.post("/verify-candidate")
async def verify_candidate(
    passport: Optional[UploadFile] = File(None),
    selfie: Optional[UploadFile] = File(None)
):
    # 1. Validation: check if missing
    if passport is None or not passport.filename:
        raise HTTPException(status_code=400, detail="Passport image is missing.")
    if selfie is None or not selfie.filename:
        raise HTTPException(status_code=400, detail="Selfie image is missing.")

    # 2. Read bytes
    try:
        passport_bytes = await passport.read()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read passport upload: {str(e)}")

    try:
        selfie_bytes = await selfie.read()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read selfie upload: {str(e)}")

    passport_image = decode_uploaded_image(passport_bytes, "passport", passport.content_type or "")
    selfie_image = decode_uploaded_image(selfie_bytes, "selfie", selfie.content_type or "")

    from image_utils import detect_image_format
    print(f">>> [DEBUG API] Passport detected format: {detect_image_format(passport_bytes)}")
    print(f">>> [DEBUG API] Selfie detected format: {detect_image_format(selfie_bytes)}")
    print(f">>> [DEBUG API] Passport image shape: {passport_image.shape if passport_image is not None else 'None'}")
    print(f">>> [DEBUG API] Selfie image shape: {selfie_image.shape if selfie_image is not None else 'None'}")

    # 4. Call the orchestrator
    try:
        result = verify_candidate_documents(passport_image, selfie_image)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Unexpected internal server error: {str(e)}")


@app.post("/verify-pan")
async def verify_pan(
    pan_card: Optional[UploadFile] = File(None),
    selfie: Optional[UploadFile] = File(None)
):
    # 1. Validate inputs
    if pan_card is None or not pan_card.filename:
        raise HTTPException(status_code=400, detail="PAN card image is missing.")
    if selfie is None or not selfie.filename:
        raise HTTPException(status_code=400, detail="Selfie image is missing.")

    # 2. Read bytes
    try:
        pan_bytes = await pan_card.read()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read PAN card upload: {str(e)}")

    try:
        selfie_bytes = await selfie.read()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read selfie upload: {str(e)}")

    # 3. Decode images
    pan_image = decode_uploaded_image(pan_bytes, "pan_card", pan_card.content_type or "")
    selfie_image = decode_uploaded_image(selfie_bytes, "selfie", selfie.content_type or "")

    print(f">>> [DEBUG PAN API] PAN card image shape: {pan_image.shape if pan_image is not None else 'None'}")
    print(f">>> [DEBUG PAN API] Selfie image shape: {selfie_image.shape if selfie_image is not None else 'None'}")

    # 4. Call the PAN face verification orchestrator
    try:
        result = verify_pan_face(pan_image, selfie_image)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Unexpected internal server error: {str(e)}")
