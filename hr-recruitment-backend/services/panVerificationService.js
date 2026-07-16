require('dotenv').config();

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

/**
 * Sends a PAN card image and profile photo to the AI verification service.
 * Compares faces using the same InsightFace pipeline as Passport verification.
 *
 * @param {Buffer} panBuffer      - PAN card image buffer
 * @param {Buffer} selfieBuffer   - Profile photo buffer
 * @param {string} panFilename    - Original filename for PAN card
 * @param {string} selfieFilename - Original filename for selfie
 * @returns {Promise<object>} PAN face verification result
 */
async function verifyPanFace(panBuffer, selfieBuffer, panFilename = 'pan_card.jpg', selfieFilename = 'selfie.jpg') {
  if (!panBuffer || panBuffer.length === 0) {
    throw new Error('PAN card image buffer is missing or empty.');
  }
  if (!selfieBuffer || selfieBuffer.length === 0) {
    throw new Error('Profile photo buffer is missing or empty.');
  }

  const formData = new FormData();

  const panBlob    = new Blob([panBuffer],    { type: 'image/jpeg' });
  const selfieBlob = new Blob([selfieBuffer], { type: 'image/jpeg' });

  formData.append('pan_card', panBlob,    panFilename);
  formData.append('selfie',   selfieBlob, selfieFilename);

  console.log(`>>> [PAN SERVICE] AI_SERVICE_URL: ${AI_SERVICE_URL}`);
  console.log(`>>> [PAN SERVICE] PAN card: ${panFilename}, size: ${panBlob.size} bytes`);
  console.log(`>>> [PAN SERVICE] Selfie: ${selfieFilename}, size: ${selfieBlob.size} bytes`);

  const controller = new AbortController();
  const timeoutId  = setTimeout(() => controller.abort(), 30000);

  try {
    const url      = `${AI_SERVICE_URL}/verify-pan`;
    console.log(`>>> [PAN SERVICE] Sending POST request to: ${url}`);

    const response = await fetch(url, {
      method: 'POST',
      body:   formData,
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    const responseText = await response.text();
    let responseData;
    try {
      responseData = JSON.parse(responseText);
    } catch (parseErr) {
      const jsonErr = new Error(`Invalid JSON response from AI service. Raw body: ${responseText}`);
      jsonErr.statusCode  = response.status;
      jsonErr.rawResponse = responseText;
      throw jsonErr;
    }

    if (!response.ok) {
      const httpErr = new Error(responseData.detail || `AI service returned status ${response.status}`);
      httpErr.statusCode = response.status;
      httpErr.detail     = responseData.detail;
      throw httpErr;
    }

    return responseData;

  } catch (err) {
    clearTimeout(timeoutId);

    if (err.statusCode) throw err;

    if (err.name === 'AbortError') {
      const timeoutErr = new Error('PAN verification request timed out after 30 seconds.');
      timeoutErr.statusCode = 408;
      throw timeoutErr;
    }

    const url = `${AI_SERVICE_URL}/verify-pan`;
    if (err.code === 'ECONNREFUSED' || err.message?.includes('fetch failed')) {
      const connErr = new Error(`Could not connect to the AI verification service at ${url}. Underlying error: ${err.message} (${err.code || 'NO_CODE'})`);
      connErr.statusCode   = 503;
      connErr.originalError = err;
      throw connErr;
    }

    throw err;
  }
}

module.exports = { verifyPanFace };
