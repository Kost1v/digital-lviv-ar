// Доступ до камери пристрою (WebRTC / getUserMedia).
export class CameraError extends Error {
  constructor(kind, cause) { super(kind); this.kind = kind; this.cause = cause; }
}

const kindOf = e => e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'denied'
  : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'nocamera' : 'busy';

const live = stream => !!stream && stream.getVideoTracks().some(t => t.readyState === 'live');

export async function openCamera(video) {
  if (!window.isSecureContext) throw new CameraError('insecure');
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('unsupported');
  if (live(video.srcObject)) { video.play().catch(() => {}); return; }

  const ask = constraints => navigator.mediaDevices.getUserMedia({ audio: false, video: constraints });
  let stream;
  try {
    stream = await ask({ facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } });
  } catch (e) {
    if (kindOf(e) === 'denied') throw new CameraError('denied', e);
    try { stream = await ask(true); } catch (e2) { throw new CameraError(kindOf(e2), e2); }
  }
  video.muted = true;
  video.srcObject = stream;
  video.play().catch(() => {});

  const until = performance.now() + 12000;
  while (!video.videoWidth) {
    if (performance.now() > until) { closeCamera(video); throw new CameraError('nosignal'); }
    await new Promise(r => setTimeout(r, 60));
  }
}

export function closeCamera(video) {
  video.srcObject?.getTracks().forEach(t => t.stop());
  video.srcObject = null;
}
