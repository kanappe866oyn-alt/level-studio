import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';

const MAX_WIDTH = 1024;
const nextFrames = (count = 3, timeoutMs = 600) => new Promise(resolve => {
  let left = count;
  const timer = setTimeout(resolve, timeoutMs);
  const step = () => { if (--left <= 0) { clearTimeout(timer); resolve(); } else requestAnimationFrame(step); };
  requestAnimationFrame(step);
});

// A picture that is one flat colour (the context was lost, nothing was drawn) tells the model nothing and must not be sent.
function looksBlank(context, width, height) {
  const columns = 12, rows = 8;
  let min = 255, max = 0;
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    const [r, g, b] = context.getImageData(Math.floor((i + .5) * width / columns), Math.floor((j + .5) * height / rows), 1, 1).data;
    const value = (r + g + b) / 3;
    min = Math.min(min, value); max = Math.max(max, value);
  }
  return max - min < 6;
}

// Lives inside the Canvas and hands the app a function that photographs the 3D view as it is on screen right now (the same render the
// person sees, after the view buttons' camera move). Registers itself in `captureRef`; nothing is drawn or kept.
export default function StageCaptureBridge({ captureRef }) {
  const { gl, scene, camera, size } = useThree();
  useEffect(() => {
    captureRef.current = async () => {
      await nextFrames();
      gl.render(scene, camera);
      const source = gl.domElement;
      if (!source.width || !source.height) return null;
      const scale = Math.min(1, MAX_WIDTH / source.width);
      const width = Math.round(source.width * scale), height = Math.round(source.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(source, 0, 0, width, height);
      if (looksBlank(context, width, height)) return null;
      const url = canvas.toDataURL('image/jpeg', .82);
      return { mimeType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1), aspect: width / height };
    };
    return () => { captureRef.current = null; };
  }, [captureRef, gl, scene, camera, size.width, size.height]);
  return null;
}
