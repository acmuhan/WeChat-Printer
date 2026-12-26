import { MAX_IMAGE_SIZE } from './constants.js';
import { clamp } from './ids.js';

export function applyToneAdjustments(value, gamma, contrast) {
  const gammaAdjusted = 255 * Math.pow(clamp(value, 0, 255) / 255, 1 / gamma);
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  return clamp(factor * (gammaAdjusted - 128) + 128, 0, 255);
}

export function applyFloydSteinberg(canvas, gamma = 1, contrast = 0, alphaBackground = 'white') {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const width = canvas.width;
  const height = canvas.height;
  const gray = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const alpha = pixels.data[index + 3] / 255;
      const background = alphaBackground === 'black' ? 0 : 255;
      const luminance = (pixels.data[index] * 0.299 + pixels.data[index + 1] * 0.587 + pixels.data[index + 2] * 0.114) * alpha + background * (1 - alpha);
      gray[y * width + x] = applyToneAdjustments(luminance, gamma, contrast);
    }
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const position = y * width + x;
      const oldValue = gray[position];
      const newValue = oldValue < 128 ? 0 : 255;
      const error = oldValue - newValue;
      gray[position] = newValue;
      if (x + 1 < width) gray[position + 1] += error * 7 / 16;
      if (y + 1 < height) {
        if (x > 0) gray[position + width - 1] += error * 3 / 16;
        gray[position + width] += error * 5 / 16;
        if (x + 1 < width) gray[position + width + 1] += error / 16;
      }
    }
  }
  for (let index = 0; index < gray.length; index += 1) {
    const value = gray[index] < 128 ? 0 : 255;
    const pixel = index * 4;
    pixels.data[pixel] = value;
    pixels.data[pixel + 1] = value;
    pixels.data[pixel + 2] = value;
    pixels.data[pixel + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
}

export function createProcessedCropCanvas(cropState) {
  if (!cropState) return null;
  const { image, crop, offsetX, offsetY, displayWidth, gamma, contrast, alphaBackground } = cropState;
  const output = document.createElement('canvas');
  output.width = MAX_IMAGE_SIZE;
  output.height = MAX_IMAGE_SIZE;
  const context = output.getContext('2d', { willReadFrequently: true });
  context.clearRect(0, 0, MAX_IMAGE_SIZE, MAX_IMAGE_SIZE);
  const sourceX = ((crop.x - offsetX) / displayWidth) * image.width;
  const sourceY = ((crop.y - offsetY) / cropState.displayHeight) * image.height;
  const sourceSize = (crop.size / displayWidth) * image.width;
  context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, MAX_IMAGE_SIZE, MAX_IMAGE_SIZE);
  applyFloydSteinberg(output, gamma, contrast, alphaBackground);
  return output;
}

export function drawBinaryPreview(source, canvas) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = source.width;
  canvas.height = source.height;
  const pixels = context.createImageData(source.width, source.height);
  pixels.data.set(source.data);
  for (let index = 0; index < pixels.data.length; index += 4) {
    const value = pixels.data[index] < 128 ? 0 : 255;
    pixels.data[index] = value;
    pixels.data[index + 1] = value;
    pixels.data[index + 2] = value;
  }
  context.putImageData(pixels, 0, 0);
}

export async function loadImageFromUrl(url) {
  const response = await fetch(`/api/image?url=${encodeURIComponent(url)}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return createImageBitmap(await response.blob());
}

export async function processRemoteImage(imageUrl) {
  const bitmap = await loadImageFromUrl(imageUrl);
  const scale = Math.min(1, MAX_IMAGE_SIZE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = width;
  sourceCanvas.height = height;
  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });
  sourceContext.fillStyle = '#fff';
  sourceContext.fillRect(0, 0, width, height);
  sourceContext.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const pixels = sourceContext.getImageData(0, 0, width, height);
  for (let pixel = 0; pixel < pixels.data.length; pixel += 4) {
    const alpha = pixels.data[pixel + 3] / 255;
    const luminance = (pixels.data[pixel] * 0.299 + pixels.data[pixel + 1] * 0.587 + pixels.data[pixel + 2] * 0.114) * alpha + 255 * (1 - alpha);
    pixels.data[pixel] = luminance;
    pixels.data[pixel + 1] = luminance;
    pixels.data[pixel + 2] = luminance;
    pixels.data[pixel + 3] = 255;
  }
  applyFloydSteinberg(sourceCanvas);
  const processed = sourceContext.getImageData(0, 0, width, height);
  return { width, height, data: processed.data.slice() };
}
