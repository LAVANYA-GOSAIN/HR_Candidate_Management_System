from fastapi import FastAPI
from pydantic import BaseModel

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
    return {
        "success": True,
        "message": "Face matching endpoint created."
    }
