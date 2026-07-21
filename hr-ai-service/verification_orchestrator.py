import logging
from typing import TypedDict, Optional, List, Dict, Any
import numpy as np

from passport_ocr import extract_passport_details
from passport_mrz_parser import parse_passport_mrz
from passport_face_verification import verify_face_match

logger = logging.getLogger(__name__)

class PassportOCRDict(TypedDict):
    success: bool
    error: Optional[str]

class MRZValidationDict(TypedDict):
    documentNumberChecksum: bool
    birthDateChecksum: bool
    expiryDateChecksum: bool
    finalChecksum: bool

class MRZDict(TypedDict):
    success: bool
    passportNumber: Optional[str]
    surname: Optional[str]
    givenNames: Optional[str]
    nationality: Optional[str]
    dateOfBirth: Optional[str]
    gender: Optional[str]
    expiryDate: Optional[str]
    validation: Optional[MRZValidationDict]
    error: Optional[str]

class FaceVerificationDict(TypedDict):
    success: bool
    match: bool
    similarity: float
    confidence: str
    threshold: float
    error: Optional[str]

class SummaryDict(TypedDict):
    ocrPassed: bool
    mrzPassed: bool
    faceMatched: bool

class OrchestratorResponse(TypedDict):
    success: bool
    status: str  # "VERIFIED" | "VERIFIED_WITH_WARNINGS" | "FAILED"
    overallConfidence: str  # "HIGH" | "MEDIUM" | "LOW"
    summary: SummaryDict
    ocr: PassportOCRDict
    mrz: MRZDict
    faceVerification: FaceVerificationDict
    faceThreshold: float
    errors: List[str]

def verify_candidate_documents(
    passport_image: Optional[np.ndarray],
    selfie_image: Optional[np.ndarray]
) -> OrchestratorResponse:
    """
    Internal AI verification orchestrator coordinating Passport OCR, MRZ parsing, 
    and Face Verification.
    
    Executes stages independently where possible (e.g. Face Verification is independent 
    of OCR success/failure). Always returns a structured, non-aborted response.
    """
    errors_list: List[str] = []
    
    ocr_success = False
    mrz_success = False
    face_success = False
    face_match = False
    
    ocr_res: PassportOCRDict = {
        "success": False,
        "error": None
    }
    
    mrz_res: MRZDict = {
        "success": False,
        "passportNumber": None,
        "surname": None,
        "givenNames": None,
        "nationality": None,
        "dateOfBirth": None,
        "gender": None,
        "expiryDate": None,
        "validation": None,
        "error": None
    }
    
    face_res: FaceVerificationDict = {
        "success": False,
        "match": False,
        "similarity": 0.0,
        "confidence": "LOW",
        "threshold": 0.45,
        "error": None
    }

    try:
        # 1. Passport OCR Stage
        if passport_image is None or not isinstance(passport_image, np.ndarray) or passport_image.size == 0:
            ocr_res["error"] = "Passport image is missing or invalid."
            errors_list.append("Passport OCR failed: Passport image is missing or invalid.")
            ocr_out = {}
        else:
            try:
                ocr_out = extract_passport_details(passport_image)
                ocr_success = bool(ocr_out.get("success", False))
                ocr_res["success"] = ocr_success
                if not ocr_success:
                    ocr_res["error"] = ocr_out.get("error", "Passport OCR extraction failed.")
                    errors_list.append(f"Passport OCR failed: {ocr_res['error']}")
            except Exception as e:
                ocr_res["error"] = f"OCR processing exception: {e}"
                errors_list.append(f"Passport OCR failed with unexpected error: {e}")
                ocr_out = {}

        # 2. MRZ Parsing Stage (runs only if OCR succeeded)
        if ocr_success:
            try:
                mrz_lines = ocr_out.get("mrzText", [])
                mrz_out = parse_passport_mrz(mrz_lines)
                mrz_success = bool(mrz_out.get("success", False))
                mrz_res["success"] = mrz_success
                mrz_res["passportNumber"] = mrz_out.get("passportNumber")
                mrz_res["surname"] = mrz_out.get("surname")
                mrz_res["givenNames"] = mrz_out.get("givenNames")
                mrz_res["nationality"] = mrz_out.get("nationality")
                mrz_res["dateOfBirth"] = mrz_out.get("dateOfBirth")
                mrz_res["gender"] = mrz_out.get("gender")
                mrz_res["expiryDate"] = mrz_out.get("expiryDate")
                
                # Retrieve checksum validation dictionary
                val_raw = mrz_out.get("validation")
                if val_raw:
                    mrz_res["validation"] = {
                        "documentNumberChecksum": bool(val_raw.get("documentNumberChecksum", False)),
                        "birthDateChecksum": bool(val_raw.get("birthDateChecksum", False)),
                        "expiryDateChecksum": bool(val_raw.get("expiryDateChecksum", False)),
                        "finalChecksum": bool(val_raw.get("finalChecksum", False))
                    }
                
                if not mrz_success:
                    mrz_res["error"] = mrz_out.get("error", "MRZ parsing validation failed.")
                    errors_list.append(f"MRZ Parsing failed: {mrz_res['error']}")
            except Exception as e:
                mrz_res["error"] = f"MRZ parsing exception: {e}"
                errors_list.append(f"MRZ Parsing failed with unexpected error: {e}")
        else:
            mrz_res["error"] = "Skipped because Passport OCR failed."
            errors_list.append("MRZ Parsing skipped because Passport OCR failed.")

        # 3. Face Verification Stage (Independent of OCR success/failure)
        if passport_image is None or passport_image.size == 0:
            face_res["error"] = "Passport image is missing or invalid."
            errors_list.append("Face Verification failed: Passport image is missing or invalid.")
        elif selfie_image is None or not isinstance(selfie_image, np.ndarray) or selfie_image.size == 0:
            face_res["error"] = "Selfie image is missing or invalid."
            errors_list.append("Face Verification failed: Selfie image is missing or invalid.")
        else:
            try:
                logger.info(">>> [DEBUG ORCHESTRATOR] Face Verification function is being invoked.")
                logger.info(f">>> [DEBUG ORCHESTRATOR] Checking if MRZ validation failed prior to Face Verification: MRZ validation passed = {mrz_success}")

                face_out = verify_face_match(passport_image, selfie_image)
                face_success = bool(face_out.success)
                face_match = bool(face_out.match)

                logger.info(f">>> [DEBUG ORCHESTRATOR] Face verification execution status: success={face_success}")
                logger.info(f">>> [DEBUG ORCHESTRATOR] Passport face detected: {face_out.passportFaceDetected}")
                logger.info(f">>> [DEBUG ORCHESTRATOR] Selfie face detected: {face_out.selfieFaceDetected}")
                logger.info(f">>> [DEBUG ORCHESTRATOR] InsightFace similarity score: {face_out.similarity}")
                logger.info(f">>> [DEBUG ORCHESTRATOR] Face match decision: {face_match}")

                face_res["success"] = face_success
                face_res["match"] = face_match
                face_res["similarity"] = face_out.similarity
                face_res["confidence"] = face_out.confidence
                face_res["threshold"] = face_out.thresholds.get("match", 0.45)
                face_res["error"] = face_out.error
                
                if not face_success:
                    errors_list.append(f"Face Verification failed: {face_out.error}")
            except Exception as e:
                face_res["error"] = f"Face verification exception: {e}"
                errors_list.append(f"Face Verification failed with unexpected error: {e}")

        # 4. Determine Verification Status & Confidence
        # Face verification is the primary determinant:
        # - VERIFIED: Face matched, and both OCR and MRZ succeeded.
        # - VERIFIED_WITH_WARNINGS: Face matched, but OCR and/or MRZ failed.
        # - FAILED: Face mismatched or face verification failed/not executed.
        face_matched_successfully = face_success and face_match
        
        if face_matched_successfully:
            if ocr_success and mrz_success:
                status = "VERIFIED"
                overall_confidence = "HIGH"
            elif not ocr_success and not mrz_success:
                status = "VERIFIED_WITH_WARNINGS"
                overall_confidence = "LOW"
            else:
                status = "VERIFIED_WITH_WARNINGS"
                overall_confidence = "MEDIUM"
        else:
            status = "FAILED"
            overall_confidence = "NONE"

        summary_res: SummaryDict = {
            "ocrPassed": ocr_success,
            "mrzPassed": mrz_success,
            "faceMatched": face_match
        }

        return {
            "success": True,
            "status": status,
            "overallConfidence": overall_confidence,
            "summary": summary_res,
            "ocr": ocr_res,
            "mrz": mrz_res,
            "faceVerification": face_res,
            "faceThreshold": face_res.get("threshold", 0.45),
            "errors": errors_list
        }

    except Exception as outer_err:
        logger.error(f"Unexpected candidate verification orchestrator exception: {outer_err}", exc_info=True)
        
        summary_res = {
            "ocrPassed": False,
            "mrzPassed": False,
            "faceMatched": False
        }
        
        ocr_res["error"] = f"Pipeline execution error: {outer_err}"
        mrz_res["error"] = f"Pipeline execution error: {outer_err}"
        face_res["error"] = f"Pipeline execution error: {outer_err}"
        
        return {
            "success": False,
            "status": "FAILED",
            "overallConfidence": "LOW",
            "summary": summary_res,
            "ocr": ocr_res,
            "mrz": mrz_res,
            "faceVerification": face_res,
            "errors": [f"Orchestrator pipeline exception: {outer_err}"]
        }
