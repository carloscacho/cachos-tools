/**
 * Image Hash & Plagiarism Detection (Perceptual Hashing)
 * ─────────────────────────────────────────────────────────────
 * Uses dHash (difference hash) via Canvas API for fast,
 * client-side perceptual image comparison.
 *
 * dHash is robust against:
 *  - Slight color changes / compression artifacts
 *  - Small resizing differences
 *  - Minor cropping
 */

/**
 * Loads an image from a data URL and returns an HTMLImageElement.
 * @param {string} dataUrl
 * @returns {Promise<HTMLImageElement>}
 */
function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

/**
 * Computes a dHash (difference hash) for an image.
 *
 * Algorithm:
 *  1. Resize to (hashSize+1) × hashSize (default 9×8 = 72 pixels)
 *  2. Convert to grayscale
 *  3. Compare each pixel with its right neighbor
 *  4. Produce a 64-bit hash string (binary)
 *
 * @param {string} dataUrl - Image as data URL
 * @param {number} hashSize - Hash dimension (default 8 → 64-bit hash)
 * @returns {Promise<string>} - Binary hash string of length hashSize²
 */
export async function computeDHash(dataUrl, hashSize = 8) {
  const img = await loadImage(dataUrl);

  const canvas = document.createElement('canvas');
  const w = hashSize + 1;
  const h = hashSize;
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const pixels = imageData.data; // RGBA flat array

  // Convert to grayscale row-by-row, compare adjacent pixels
  let hash = '';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < hashSize; x++) {
      const idxLeft = (y * w + x) * 4;
      const idxRight = (y * w + x + 1) * 4;

      // Luminance: 0.299R + 0.587G + 0.114B
      const grayLeft = pixels[idxLeft] * 0.299 + pixels[idxLeft + 1] * 0.587 + pixels[idxLeft + 2] * 0.114;
      const grayRight = pixels[idxRight] * 0.299 + pixels[idxRight + 1] * 0.587 + pixels[idxRight + 2] * 0.114;

      hash += grayLeft > grayRight ? '1' : '0';
    }
  }

  return hash;
}

/**
 * Computes the Hamming distance between two binary hash strings.
 * (Number of bits that differ)
 *
 * @param {string} hashA
 * @param {string} hashB
 * @returns {number} - Distance (0 = identical, max = hash length)
 */
export function hammingDistance(hashA, hashB) {
  const len = Math.min(hashA.length, hashB.length);
  let dist = 0;
  for (let i = 0; i < len; i++) {
    if (hashA[i] !== hashB[i]) dist++;
  }
  return dist;
}

/**
 * Computes similarity percentage between two dHash values.
 *
 * @param {string} hashA
 * @param {string} hashB
 * @returns {number} - Similarity 0-100
 */
export function imageSimilarity(hashA, hashB) {
  if (!hashA || !hashB) return 0;
  const dist = hammingDistance(hashA, hashB);
  const maxBits = Math.max(hashA.length, hashB.length);
  return Math.round((1 - dist / maxBits) * 100);
}

/**
 * Computes the best similarity between two students' image sets.
 * Compares each pair of images between the two students and
 * returns the maximum similarity found.
 *
 * @param {Array<{hash: string}>} imagesA
 * @param {Array<{hash: string}>} imagesB
 * @returns {{similarity: number, pairMatches: Array<{imgA: number, imgB: number, similarity: number}>}}
 */
export function bestImageSimilarity(imagesA, imagesB) {
  const pairMatches = [];
  let maxSim = 0;

  for (let i = 0; i < imagesA.length; i++) {
    for (let j = 0; j < imagesB.length; j++) {
      const sim = imageSimilarity(imagesA[i].hash, imagesB[j].hash);
      if (sim >= 70) {
        pairMatches.push({ imgA: i, imgB: j, similarity: sim });
      }
      if (sim > maxSim) maxSim = sim;
    }
  }

  pairMatches.sort((a, b) => b.similarity - a.similarity);
  return { similarity: maxSim, pairMatches };
}

/**
 * Detects plagiarism across all print students by comparing their image hashes.
 *
 * @param {Array<{name: string, images: Array<{hash: string}>}>} students
 * @param {number} threshold - Similarity threshold (0-100), default 85
 * @returns {Array<{studentA, studentB, indexA, indexB, similarity, pairMatches, isSuspect}>}
 */
export function detectPrintPlagiarism(students, threshold = 85) {
  const results = [];

  for (let i = 0; i < students.length; i++) {
    for (let j = i + 1; j < students.length; j++) {
      const { similarity, pairMatches } = bestImageSimilarity(
        students[i].images,
        students[j].images
      );

      const isSuspect = similarity >= threshold;

      // Only report pairs with meaningful similarity
      if (similarity >= threshold - 10) {
        results.push({
          studentA: students[i].name,
          studentB: students[j].name,
          indexA: i,
          indexB: j,
          similarity,
          pairMatches,
          isSuspect,
        });
      }
    }
  }

  results.sort((a, b) => b.similarity - a.similarity);
  return results;
}

/**
 * Resizes an image data URL to a maximum width, preserving aspect ratio.
 * Used to reduce image size before sending to AI API.
 *
 * @param {string} dataUrl
 * @param {number} maxWidth - Maximum width in pixels (default 1024)
 * @returns {Promise<string>} - Resized image as data URL (JPEG, quality 0.85)
 */
export async function resizeImageForAI(dataUrl, maxWidth = 1024) {
  const img = await loadImage(dataUrl);

  if (img.width <= maxWidth) return dataUrl;

  const ratio = maxWidth / img.width;
  const newW = maxWidth;
  const newH = Math.round(img.height * ratio);

  const canvas = document.createElement('canvas');
  canvas.width = newW;
  canvas.height = newH;

  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, newW, newH);

  return canvas.toDataURL('image/jpeg', 0.85);
}
