require('dotenv').config();

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

/**
 * Sends passport and selfie images to the AI verification service.
 * @param {Buffer} passportBuffer
 * @param {Buffer} selfieBuffer
 * @param {string} passportFilename
 * @param {string} selfieFilename
 * @returns {Promise<object>} OrchestratorResponse
 */
async function verifyCandidate(passportBuffer, selfieBuffer, passportFilename = 'passport.jpg', selfieFilename = 'selfie.jpg') {
  if (!passportBuffer || passportBuffer.length === 0) {
    throw new Error('Passport image buffer is missing or empty.');
  }
  if (!selfieBuffer || selfieBuffer.length === 0) {
    throw new Error('Selfie image buffer is missing or empty.');
  }

  const formData = new FormData();
  
  // Wrap buffers in Blobs
  const passportBlob = new Blob([passportBuffer], { type: 'image/jpeg' });
  const selfieBlob = new Blob([selfieBuffer], { type: 'image/jpeg' });
  
  formData.append('passport', passportBlob, passportFilename);
  formData.append('selfie', selfieBlob, selfieFilename);

  console.log(`>>> [DEBUG SERVICE] AI_SERVICE_URL: ${AI_SERVICE_URL}`);
  console.log(`>>> [DEBUG SERVICE] Multipart passport filename: ${passportFilename}, size: ${passportBlob.size} bytes`);
  console.log(`>>> [DEBUG SERVICE] Multipart selfie filename: ${selfieFilename}, size: ${selfieBlob.size} bytes`);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, 30000);

  try {
    const url = `${AI_SERVICE_URL}/verify-candidate`;
    console.log(`>>> [AI VERIFICATION SERVICE] Sending POST request to: ${url}`);
    const response = await fetch(url, {
      method: 'POST',
      body: formData,
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    const responseText = await response.text();
    let responseData;
    try {
      responseData = JSON.parse(responseText);
    } catch (parseErr) {
      const jsonErr = new Error(`Invalid JSON response from AI service. Raw body: ${responseText}`);
      jsonErr.statusCode = response.status;
      jsonErr.rawResponse = responseText;
      throw jsonErr;
    }

    if (!response.ok) {
      const httpErr = new Error(responseData.detail || `AI service returned status ${response.status}`);
      httpErr.statusCode = response.status;
      httpErr.detail = responseData.detail;
      throw httpErr;
    }

    return responseData;

  } catch (err) {
    clearTimeout(timeoutId);

    // If it's already an error we constructed and threw (like JSON parsing or non-OK response)
    if (err.statusCode) {
      throw err;
    }

    if (err.name === 'AbortError') {
      const timeoutErr = new Error('AI verification request timed out after 30 seconds.');
      timeoutErr.statusCode = 408;
      throw timeoutErr;
    }

    // Handle connection failures (like ECONNREFUSED)
    const url = `${AI_SERVICE_URL}/verify-candidate`;
    if (err.code === 'ECONNREFUSED' || err.message.includes('fetch failed')) {
      const connErr = new Error(`Could not connect to the AI verification service at ${url}. Underlying error: ${err.message} (${err.code || 'NO_CODE'})`);
      connErr.statusCode = 503;
      connErr.originalError = err;
      throw connErr;
    }

    throw err;
  }
}

module.exports = {
  verifyCandidate
};
