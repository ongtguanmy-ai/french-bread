// Local memory-only microphone echo-repeat helper.
// Recordings stay strictly in RAM (never uploaded or persisted) and auto-stop after 8s.

const MAX_RECORD_MS = 8000;

let activeRecorder = null;
let activeStream = null;
let stopTimer = null;
let lastBlobUrl = null;
let lastAudioEl = null;
let visibilityBound = false;

export function isMicSupported() {
  return Boolean(
    typeof globalThis.MediaRecorder === 'function' &&
    globalThis.navigator?.mediaDevices?.getUserMedia,
  );
}

function releaseStream() {
  if (stopTimer) {
    clearTimeout(stopTimer);
    stopTimer = null;
  }
  if (activeStream) {
    for (const track of activeStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore stop error.
      }
    }
    activeStream = null;
  }
  activeRecorder = null;
}

function bindVisibilityStop() {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAll();
  });
}

export async function startRecording(onStateChange) {
  if (!isMicSupported()) {
    onStateChange?.('error', 'Microphone recording is not supported on this browser.');
    return null;
  }

  bindVisibilityStop();
  stopAll();

  try {
    if (globalThis.navigator?.audioSession) {
      globalThis.navigator.audioSession.type = 'play-and-record';
    }
  } catch {
    // Unsupported audioSession API.
  }

  let stream;
  try {
    stream = await globalThis.navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    onStateChange?.('error', 'Microphone access was declined.');
    return null;
  }

  activeStream = stream;
  const chunks = [];
  let recorder;
  try {
    recorder = new MediaRecorder(stream);
  } catch {
    releaseStream();
    onStateChange?.('error', 'Could not start microphone recorder.');
    return null;
  }

  activeRecorder = recorder;
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  recorder.onstop = () => {
    if (chunks.length > 0 && typeof URL?.createObjectURL === 'function') {
      if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      lastBlobUrl = URL.createObjectURL(blob);
    }
    releaseStream();
    try {
      if (globalThis.navigator?.audioSession) {
        globalThis.navigator.audioSession.type = 'playback';
      }
    } catch {
      // Ignore.
    }
    onStateChange?.('stopped');
  };

  const stop = () => {
    if (recorder.state === 'recording') {
      try {
        recorder.stop();
      } catch {
        releaseStream();
        onStateChange?.('stopped');
      }
    }
  };

  recorder.start();
  onStateChange?.('recording');
  stopTimer = setTimeout(stop, MAX_RECORD_MS);
  return { stop };
}

export async function playLastEcho() {
  if (!lastBlobUrl || typeof globalThis.Audio !== 'function') return false;
  if (lastAudioEl) {
    try {
      lastAudioEl.pause();
    } catch {
      // Ignore.
    }
  }
  const el = new Audio(lastBlobUrl);
  lastAudioEl = el;
  try {
    await el.play();
    return true;
  } catch {
    return false;
  }
}

export function hasLastEcho() {
  return Boolean(lastBlobUrl);
}

export function clearEcho() {
  if (lastAudioEl) {
    try {
      lastAudioEl.pause();
    } catch {
      // Ignore.
    }
    lastAudioEl = null;
  }
  if (lastBlobUrl && typeof URL?.revokeObjectURL === 'function') {
    URL.revokeObjectURL(lastBlobUrl);
  }
  lastBlobUrl = null;
}

export function stopAll() {
  if (activeRecorder && activeRecorder.state === 'recording') {
    try {
      activeRecorder.stop();
    } catch {
      releaseStream();
    }
  } else {
    releaseStream();
  }
  if (lastAudioEl) {
    try {
      lastAudioEl.pause();
    } catch {
      // Ignore.
    }
    lastAudioEl = null;
  }
}
