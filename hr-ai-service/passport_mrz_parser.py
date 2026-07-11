import logging
import re
import datetime
from typing import TypedDict, Optional
from mrz.checker.td3 import TD3CodeChecker

class PassportMRZResponse(TypedDict):
    success: bool
    recovered: bool
    recoveryMethod: Optional[str]
    error: Optional[str]
    validation: dict[str, bool]
    rawMrz: list[str]
    passportNumber: Optional[str]
    surname: Optional[str]
    givenNames: Optional[str]
    nationality: Optional[str]
    dateOfBirth: Optional[str]
    gender: Optional[str]
    expiryDate: Optional[str]

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def parse_mrz_date(date_str: str, is_birth_date: bool = False) -> str:
    """
    Converts raw MRZ date string (YYMMDD) to ISO format (YYYY-MM-DD).
    Uses standard ICAO conventions:
    - For DOB: if YY is in the future relative to the current year, it belongs to the 1900s.
    - For Expiry Date: if YY is >= 50, it is 19YY; otherwise, it is 20YY.
    """
    if not date_str or not re.match(r'^\d{6}$', date_str):
        return date_str
        
    yy_str, mm, dd = date_str[0:2], date_str[2:4], date_str[4:6]
    yy = int(yy_str)
    
    current_year = datetime.datetime.now().year
    current_yy = current_year % 100
    
    if is_birth_date:
        if yy > current_yy:
            year = 1900 + yy
        else:
            year = 2000 + yy
    else:
        if yy >= 50:
            year = 1900 + yy
        else:
            year = 2000 + yy
            
    return f"{year}-{mm}-{dd}"

def preprocess_mrz_line(line: str) -> str:
    r"""
    Cleans OCR-generated lines:
    - Convert to uppercase.
    - Strip all whitespaces.
    - Clean common OCR brackets and symbol misreads ((, [, {, ), ], }, |, \, / to <).
    - Extract longest consecutive string containing valid MRZ characters (A-Z0-9<) to trim external noise.
    """
    if not line:
        return ""
        
    line = line.upper()
    
    # Bracket and filler replacements
    replacements = {
        '(': '<', ')': '<',
        '[': '<', ']': '<',
        '{': '<', '}': '<',
        '|': '<', '\\': '<', '/': '<'
    }
    for old, new in replacements.items():
        line = line.replace(old, new)
        
    # Strip all whitespaces
    line = "".join(line.split())
    
    # Trim leading/trailing garbage by finding the longest sequence of A-Z0-9<
    m = re.findall(r'[A-Z0-9<]{20,}', line)
    if m:
        line = max(m, key=len)
        
    return line

def parse_passport_mrz(mrz_lines: list[str]) -> PassportMRZResponse:
    """
    Accepts list of raw MRZ candidate lines.
    Finds the best matching pair, validates their check digits, and returns structured data.
    """
    # Initialize response structure defaults with all required TypedDict keys
    result: PassportMRZResponse = {
        "success": False,
        "recovered": False,
        "recoveryMethod": None,
        "error": None,
        "validation": {
            "documentNumberChecksum": False,
            "birthDateChecksum": False,
            "expiryDateChecksum": False,
            "finalChecksum": False
        },
        "rawMrz": mrz_lines if mrz_lines is not None else [],
        "passportNumber": None,
        "surname": None,
        "givenNames": None,
        "nationality": None,
        "dateOfBirth": None,
        "gender": None,
        "expiryDate": None
    }
    
    if not mrz_lines:
        result["error"] = "No MRZ lines found."
        return result
        
    # Preprocess all candidate lines
    cleaned_lines = []
    for line in mrz_lines:
        if line:
            cleaned = preprocess_mrz_line(line)
            # Keep anything >= 30 for pairing tests (standard is 44)
            if len(cleaned) >= 30:
                cleaned_lines.append(cleaned)
                
    if len(cleaned_lines) < 2:
        result["error"] = "Insufficient MRZ candidate lines to construct a pair."
        return result
        
    # Evaluate all pairs (permutations)
    pairs = []
    for i in range(len(cleaned_lines)):
        for j in range(len(cleaned_lines)):
            if i != j:
                pairs.append((cleaned_lines[i], cleaned_lines[j]))
                
    best_checker = None
    best_score = -1
    best_pair = None
    best_pair_recovered = False
    best_pair_recovery_method = None
    
    for line_1, line_2 in pairs:
        # Check if recovery attempt is needed (i.e. length is exactly 43)
        # Treating any line shorter than 44 characters as potentially incomplete OCR output.
        # We perform one recovery attempt only by appending a single trailing <.
        # Do not attempt recovery for any other line length.
        recovered_l1 = (len(line_1) == 43)
        recovered_l2 = (len(line_2) == 43)
        
        l1 = line_1 + '<' if recovered_l1 else line_1
        l2 = line_2 + '<' if recovered_l2 else line_2
        
        # Both lines must be exactly 44 characters after recovery/validation
        if len(l1) != 44 or len(l2) != 44:
            continue
            
        try:
            mrz_text = f"{l1}\n{l2}"
            checker = TD3CodeChecker(mrz_text)
            
            # Calculate validation score: number of valid checksums
            # We also give a slight bonus if the document type parses as expected ('P' for passport)
            score = sum([
                1 if checker.document_number_hash else 0,
                1 if checker.birth_date_hash else 0,
                1 if checker.expiry_date_hash else 0,
                1 if checker.final_hash else 0
            ])
            
            pair_recovered = (recovered_l1 or recovered_l2)
            pair_recovery_method = "paddedTrailingFiller" if pair_recovered else None
            
            # If 100% valid (score == 4) and document type starts with 'P', pick it and stop
            if score == 4 and getattr(checker.fields(), 'document_type', '').startswith('P'):
                best_checker = checker
                best_pair = (l1, l2)
                best_score = score
                best_pair_recovered = pair_recovered
                best_pair_recovery_method = pair_recovery_method
                break
                
            # Otherwise, track the one with the highest score
            if score > best_score:
                best_score = score
                best_checker = checker
                best_pair = (l1, l2)
                best_pair_recovered = pair_recovered
                best_pair_recovery_method = pair_recovery_method
                
        except Exception:
            continue
            
    # If no valid pair could be parsed by the checker
    if best_checker is None:
        result["error"] = "No valid MRZ pair could be constructed or parsed."
        return result
        
    # Populate check-digits validation
    result["validation"] = {
        "documentNumberChecksum": bool(best_checker.document_number_hash),
        "birthDateChecksum": bool(best_checker.birth_date_hash),
        "expiryDateChecksum": bool(best_checker.expiry_date_hash),
        "finalChecksum": bool(best_checker.final_hash)
    }
    
    # Populate recovery metadata
    result["recovered"] = best_pair_recovered
    result["recoveryMethod"] = best_pair_recovery_method
    
    # If check-digits failed, we return success: False with validation flags
    if best_score < 4:
        result["success"] = False
        if best_pair_recovered:
            result["error"] = "Unable to parse MRZ after recovery attempt."
        else:
            result["error"] = "MRZ checksum validation failed."
        return result
        
    # If successful, extract fields
    try:
        fields = best_checker.fields()
        
        # Convert dates
        formatted_dob = parse_mrz_date(fields.birth_date, is_birth_date=True)
        formatted_expiry = parse_mrz_date(fields.expiry_date, is_birth_date=False)
        
        result["success"] = True
        result["passportNumber"] = fields.document_number
        result["surname"] = fields.surname
        result["givenNames"] = fields.name
        result["nationality"] = fields.nationality
        result["dateOfBirth"] = formatted_dob
        result["gender"] = fields.sex
        result["expiryDate"] = formatted_expiry
        
    except Exception as e:
        logger.error(f"Error extracting fields from checker: {e}", exc_info=True)
        result["success"] = False
        result["error"] = "Failed to extract structured passport fields."
        
    return result
