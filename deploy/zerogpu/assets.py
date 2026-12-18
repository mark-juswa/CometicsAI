"""Fetch only the two pinned public MediaPipe subject-validation assets."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

ASSETS = {
    "blaze_face_short_range.tflite": (
        "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
        "b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f"),
    "hand_landmarker.task": (
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"),
}

if __name__ == "__main__":
    destination = Path("/app/vision")
    destination.mkdir(parents=True, exist_ok=True)
    for name, (url, expected) in ASSETS.items():
        with urlopen(url, timeout=60) as response:
            data = response.read(16 * 1024 * 1024)
        if sha256(data).hexdigest() != expected:
            raise RuntimeError("Subject-validation model integrity failed")
        (destination / name).write_bytes(data)
