from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import torch
from transformers import AutoModel, AutoProcessor
from PIL import Image, ImageOps
import os
import numpy as np
from insightface.app import FaceAnalysis

app = FastAPI()

MODEL_NAME = "google/siglip2-base-patch16-224"
model = AutoModel.from_pretrained(MODEL_NAME).eval()
processor = AutoProcessor.from_pretrained(MODEL_NAME)

class TextRequest(BaseModel):
    text: str

class ImageRequest(BaseModel):
    path: str

class BatchImageRequest(BaseModel):
    paths: list[str]

@app.post("/embed/text")
def embed_text(req: TextRequest):
    inputs = processor(text=[req.text.strip().lower()], padding="max_length", max_length=64, return_tensors="pt")
    with torch.no_grad():
        vector = model.get_text_features(**inputs)
    vector = vector / vector.norm(dim=-1, keepdim=True)
    return {"embeddings": vector[0].tolist()}


@app.post("/embed/image")
def embed_images(req: ImageRequest):
    if not os.path.exists(req.path):
        raise HTTPException(status_code=404, detail='Item not found')
    image = Image.open(req.path).convert("RGB")
    image = ImageOps.exif_transpose(image)
    inputs = processor(images=image, return_tensors="pt")
    with torch.no_grad():
        vectors = model.get_image_features(**inputs)
    vectors = vectors / vectors.norm(dim=-1, keepdim=True)
    return {"embeddings": vectors[0].tolist()}


@app.post("/embed/images")
def embed_images_batch(req: BatchImageRequest):
    if not req.paths:
        return {"embeddings": []}
    for path in req.paths:
        if not os.path.exists(path):
            raise HTTPException(status_code=404, detail=f'Frame not found: {path}')
    images = [Image.open(path).convert("RGB") for path in req.paths]
    inputs = processor(images=images, return_tensors="pt")
    with torch.no_grad():
        vectors = model.get_image_features(**inputs)
    vectors = vectors / vectors.norm(dim=-1, keepdim=True)
    return {"embeddings": vectors.tolist()}


face_app = FaceAnalysis(name="buffalo_l", allowed_modules=["detection", "recognition"], providers=["CPUExecutionProvider"])
face_app.prepare(ctx_id=-1, det_size=(640, 640))

@app.post("/embed/faces")
def detect_faces(req: BatchImageRequest):
    for path in req.paths:
        if not os.path.exists(path):
            raise HTTPException(status_code=404, detail=f'Image not found: {path}')
    results = []
    for path in req.paths:
        image = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
        # cnvert RGB to BGR as requested by OpenCV
        bgr = np.ascontiguousarray(np.array(image)[:, :, ::-1])
        faces = face_app.get(bgr)
        results.append([{
            "bbox": f.bbox.tolist(),
            "kps": f.kps.flatten().tolist(),
            "detScore": float(f.det_score),
            "embedding": f.normed_embedding.tolist(),
        } for f in faces])
    return {"faces": results}