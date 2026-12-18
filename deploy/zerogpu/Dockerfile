FROM python:3.12.12-slim-bookworm
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libegl1 libgles2 libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY deploy/zerogpu/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt
COPY deploy/zerogpu/assets.py /app/assets.py
RUN python /app/assets.py
COPY backend/app /app/backend/app
COPY data/makeup/DATA-M001-corrective/inference_presets.json /app/data/makeup/DATA-M001-corrective/inference_presets.json
COPY deploy/zerogpu/facade.py /app/facade.py
ENV PYTHONPATH=/app/backend \
    PHOTO_FACE_MODEL_PATH=/app/vision/blaze_face_short_range.tflite \
    NAILS_HAND_LANDMARKER_PATH=/app/vision/hand_landmarker.task \
    HAIRCAPSTONE_STYLE_REGISTRY_PATH=/app/backend/app/style_registry_train002_smoke.json \
    CONSULTATION_PROVIDER=gemini
CMD ["sh", "-c", "exec uvicorn facade:app --host 0.0.0.0 --port ${PORT:-10000}"]
