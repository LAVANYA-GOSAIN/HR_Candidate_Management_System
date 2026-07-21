import sys
import os
import json

# Ensure parent directory is in sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from passport_ocr import extract_passport_details
from face_match import download_image

url = "https://zramocogafgmjutmvrwu.supabase.co/storage/v1/object/sign/candidate-documents/candidate-documents/7c77a26f-150d-46c9-85de-dbad56fcdeff/passport/passport.jpg?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV84ZjM0MzJiNi0xMzAxLTQwM2ItODZkOS03YmZlZjFhYzcyMjUiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJjYW5kaWRhdGUtZG9jdW1lbnRzL2NhbmRpZGF0ZS1kb2N1bWVudHMvN2M3N2EyNmYtMTUwZC00NmM5LTg1ZGUtZGJhZDU2ZmNkZWZmL3Bhc3Nwb3J0L3Bhc3Nwb3J0LmpwZyIsInNjb3BlIjoiZG93bmxvYWQiLCJpYXQiOjE3ODM1MzQwODAsImV4cCI6MTc4NDEzODg4MH0.7AfVHjlkJ3i764ryZ5l4rB0_HEbO5rkZN9iHJU09Jgw"

image = download_image(url)
assert image is not None, "Failed to download image"
result = extract_passport_details(image)

print(json.dumps(result, indent=2))
