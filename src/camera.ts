// The camera, shared by the Lab page and the buttons beside each lesson's picture.
// One stream at most; the Lab stops it when you leave.
import { ref, shallowRef } from 'vue';

export const stream = shallowRef<MediaStream | null>(null);
/** The browser refused the camera, or there is none */
export const failed = ref(false);
export const CAMERA_ERROR = 'Could not open the camera. Allow camera access in the browser, then try again.';

export async function toggleCamera() {
  failed.value = false;
  if (stream.value) return stopCamera();
  try {
    // 640 × 480 gives the models enough detail; the pixel lessons scale it down
    stream.value = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  } catch {
    failed.value = true;
  }
}

export function stopCamera() {
  stream.value?.getTracks().forEach(t => t.stop());
  stream.value = null;
}
