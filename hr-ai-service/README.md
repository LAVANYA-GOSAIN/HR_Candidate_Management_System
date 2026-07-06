# HR Recruitment AI Service

Standalone Python FastAPI microservice for face matching verification.

---

## Getting Started

### Prerequisites
- Python 3.8 or higher

### Installation & Environment Setup

This project uses the shared Python virtual environment located at the root of the workspace (`../.venv/`).

1. **Activate the root virtual environment (from the `hr-ai-service` directory context):**
   *   **macOS / Linux:**
       ```bash
       source ../.venv/bin/activate
       ```
   *   **Windows:**
       ```cmd
       ..\.venv\Scripts\activate
       ```

2. **Install dependencies:**
   Ensure your system has build tools installed (such as GCC/build-essential on Linux/Ubuntu or Xcode Command Line Tools on macOS) since `insightface` compiles native extensions:
   ```bash
   pip install -r requirements.txt
   ```

---

## Running the Service

Start the FastAPI application server locally on port `5005` using Uvicorn:

```bash
uvicorn app:app --port 5005 --reload
```

The server will start running at `http://localhost:5005`.

---

## Endpoints

### 1. Root Status Endpoint
*   **Path:** `GET /`
*   **Response:**
    ```json
    {
      "status": "AI Service Running"
    }
    ```

### 2. Interactive Documentation (Swagger UI)
*   **Path:** `GET /docs`
*   **Description:** Open this URL in your web browser to access interactive OpenAPI documentation and test the endpoints directly.

### 3. Face Match Verification Endpoint (Placeholder)
*   **Path:** `POST /face-match`
*   **Request Body (JSON):**
    ```json
    {
      "profilePhotoUrl": "https://example.com/profile.jpg",
      "documentUrl": "https://example.com/passport.jpg"
    }
    ```
*   **Response:**
    ```json
    {
      "success": true,
      "message": "Face matching endpoint created."
    }
    ```
