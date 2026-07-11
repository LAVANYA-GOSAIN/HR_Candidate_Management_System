import sys
import os
import cv2
import numpy as np

# Ensure the parent directory is in sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from passport_ocr import extract_passport_details

def run_test():
    print(">>> Creating a blank image for OCR testing...")
    # Create a 1000x1000 white image
    img = np.ones((1000, 1000, 3), dtype=np.uint8) * 255
    
    # Write some standard text and MRZ-like text
    cv2.putText(img, "PASSPORT", (100, 100), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2)
    cv2.putText(img, "SURNAME: SMITH", (100, 200), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2)
    cv2.putText(img, "GIVEN NAMES: JOHN", (100, 300), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2)
    
    # Write MRZ candidate in the lower portion (y = 800 and y = 900)
    # Since 800 and 900 are > 1000 * 0.70 (700), they should be parsed as MRZ candidates
    cv2.putText(img, "P<USASMITH<<JOHN<<<<<<<<<<<<<<<<<<<<<<<<<<<<", (100, 800), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
    cv2.putText(img, "A123456789USA8708151M2708154<<<<<<<<<<<<<<00", (100, 900), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)
    
    print(">>> Running extract_passport_details helper...")
    result = extract_passport_details(img)
    
    print("\n=== OCR Result ===")
    print("Success:", result.get("success"))
    print("Raw Text lines count:", len(result.get("rawText", [])))
    print("Raw Text lines:", result.get("rawText"))
    print("Bounding Boxes count:", len(result.get("boundingBoxes", [])))
    print("MRZ Candidates found:", result.get("mrzText"))
    print("==================\n")
    
    # Assert successful status and format
    assert result.get("success") is True, "OCR execution failed!"
    assert "rawText" in result, "rawText key missing!"
    assert "boundingBoxes" in result, "boundingBoxes key missing!"
    assert "mrzText" in result, "mrzText key missing!"
    
    print(">>> All checks passed! OCR test executed successfully.")

if __name__ == "__main__":
    run_test()
