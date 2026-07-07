from fastapi import FastAPI
from pydantic import BaseModel
from face_match import (
    download_image,
    detect_single_face,
    extract_face_embedding,
    calculate_cosine_similarity
)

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
