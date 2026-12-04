export interface Recording {
  readonly startedAt: number;
  /** Stops and resolves with the recorded audio (webm/opus). */
  stop(): Promise<Blob>;
  /** Stops and discards the audio. */
  cancel(): void;
  /** Current input level, 0..1. */
  level(): number;
}

export async function startRecording(maxMs: number, onAutoStop?: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);

  let autoTimer: ReturnType<typeof setTimeout> | undefined;
  const cleanup = () => {
    clearTimeout(autoTimer);
    stream.getTracks().forEach((track) => track.stop());
    void ctx.close().catch(() => {});
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      cleanup();
      resolve(new Blob(chunks, { type: 'audio/webm' }));
    };
  });

  recorder.start(250);
  autoTimer = setTimeout(() => {
    if (recorder.state === 'recording') {
      recorder.stop();
      onAutoStop?.();
    }
  }, maxMs);

  return {
    startedAt: Date.now(),
    stop() {
      if (recorder.state === 'recording') recorder.stop();
      return stopped;
    },
    cancel() {
      recorder.onstop = () => cleanup();
      if (recorder.state === 'recording') recorder.stop();
      else cleanup();
    },
    level() {
      analyser.getByteTimeDomainData(samples);
      let peak = 0;
      for (const v of samples) peak = Math.max(peak, Math.abs(v - 128));
      return peak / 128;
    },
  };
}
