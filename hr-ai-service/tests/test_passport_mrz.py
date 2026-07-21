import sys
import os
import json

# Ensure the parent directory is in sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from passport_mrz_parser import parse_passport_mrz

def test_passport_mrz_parser():
    print(">>> Beginning MRZ Parser production test suite...")

    # Case 1: Valid 44-character MRZ (no recovery needed)
    print("\nCase 1: Valid 44-character MRZ (no recovery)...")
    valid_mrz = [
        "P<INDSPECIMEN<<KUMAR<G<<<<<<<<<<<<<<<<<<<<<<",
        "Z9999999<0IND8505246M2301011<<<<<<<<<<<<<<00"
    ]
    res1 = parse_passport_mrz(valid_mrz)
    print(json.dumps(res1, indent=2))
    assert res1["success"] is True, "Case 1 should succeed!"
    assert res1["recovered"] is False, "Should not be marked as recovered!"
    assert res1["recoveryMethod"] is None, "recoveryMethod should be None!"
    assert res1["rawMrz"] == valid_mrz, "rawMrz must preserve original OCR output exactly!"

    # Case 2: Valid 43-character MRZ (succeeds after recovery)
    print("\nCase 2: Valid 43-character MRZ (succeeds after recovery)...")
    truncated_mrz = [
        "P<INDSPECIMEN<<KUMAR<G<<<<<<<<<<<<<<<<<<<<<",  # 43 chars (missing last '<')
        "Z9999999<0IND8505246M2301011<<<<<<<<<<<<<<00"   # 44 chars
    ]
    res2 = parse_passport_mrz(truncated_mrz)
    print(json.dumps(res2, indent=2))
    assert res2["success"] is True, "Case 2 should succeed after recovery!"
    assert res2["recovered"] is True, "Should be marked as recovered!"
    assert res2["recoveryMethod"] == "paddedTrailingFiller", "recoveryMethod mismatch!"
    assert res2["rawMrz"] == truncated_mrz, "rawMrz must preserve original OCR output exactly!"

    # Case 3: 43-character MRZ (fails after recovery)
    print("\nCase 3: 43-character MRZ (fails after recovery)...")
    invalid_43_mrz = [
        "P<INDSPECIMEN<<KUMAR<G<<<<<<<<<<<<<<<<<<<<<",  # 43 chars
        "Z9999999<0IND8505240M2301011<<<<<<<<<<<<<<00"   # 44 chars (incorrect DOB checksum)
    ]
    res3 = parse_passport_mrz(invalid_43_mrz)
    print(json.dumps(res3, indent=2))
    assert res3["success"] is False, "Case 3 should fail!"
    assert res3["recovered"] is True, "Should be marked as recovered!"
    assert res3["recoveryMethod"] == "paddedTrailingFiller", "recoveryMethod mismatch!"
    assert res3["error"] == "Unable to parse MRZ after recovery attempt.", "Error mismatch!"
    assert res3["rawMrz"] == invalid_43_mrz, "rawMrz must preserve original OCR output exactly!"

    # Case 4: 42-character MRZ (must fail without recovery attempt)
    print("\nCase 4: 42-character MRZ (must fail without recovery)...")
    invalid_42_mrz = [
        "P<INDSPECIMEN<<KUMAR<G<<<<<<<<<<<<<<<<<<<<",   # 42 chars
        "Z9999999<0IND8505246M2301011<<<<<<<<<<<<<<00"   # 44 chars
    ]
    res4 = parse_passport_mrz(invalid_42_mrz)
    print(json.dumps(res4, indent=2))
    assert res4["success"] is False, "Case 4 should fail!"
    assert res4["recovered"] is False, "Should not attempt recovery for 42 chars!"
    assert res4["recoveryMethod"] is None, "recoveryMethod should be None!"
    assert res4["rawMrz"] == invalid_42_mrz, "rawMrz must preserve original OCR output exactly!"

    # Case 5: 45-character MRZ (must fail without recovery)
    print("\nCase 5: 45-character MRZ (must fail)...")
    invalid_45_mrz = [
        "P<INDSPECIMEN<<KUMAR<G<<<<<<<<<<<<<<<<<<<<<<<",  # 45 chars
        "Z9999999<0IND8505246M2301011<<<<<<<<<<<<<<00"    # 44 chars
    ]
    res5 = parse_passport_mrz(invalid_45_mrz)
    print(json.dumps(res5, indent=2))
    assert res5["success"] is False, "Case 5 should fail!"
    assert res5["recovered"] is False, "Should not attempt recovery for 45 chars!"
    assert res5["rawMrz"] == invalid_45_mrz, "rawMrz must preserve original OCR output exactly!"

    # Case 6: Actual OCR Output generated in Milestone 5.1
    print("\nCase 6: Testing actual OCR Output generated in Milestone 5.1...")
    real_ocr_output = [
        "<<SPECIMEN<<KUMAR<G<<<<<<<<<<<<<<<<<<<<<<<<", # 43 chars
        "Z9999999<0ND8505246M2300000<<<<<<<<<<<<<<<4"  # 43 chars
    ]
    res6 = parse_passport_mrz(real_ocr_output)
    print(json.dumps(res6, indent=2))
    # This should fail because of OCR noise ('ND' instead of 'IND' nationality etc.)
    # but it must attempt recovery since both lines are 43 characters
    assert res6["success"] is False
    assert res6["recovered"] is True, "Should attempt recovery!"
    assert res6["recoveryMethod"] == "paddedTrailingFiller"
    assert res6["error"] == "Unable to parse MRZ after recovery attempt."
    assert res6["rawMrz"] == real_ocr_output, "rawMrz must preserve original OCR output exactly!"

    print("\n>>> All production-ready MRZ Parser tests completed successfully!")

if __name__ == "__main__":
    test_passport_mrz_parser()
