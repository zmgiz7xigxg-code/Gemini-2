import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square, X } from 'lucide-react';
import { formatRecordingDuration, normalizeAudioMimeType } from '../utils/zikoLogic';

interface VoiceRecorderControlsProps {
  disabled: boolean;
  label?: string;
  onTranscribed: (text: string) => void;
  onVoiceError: (message: string | null) => void;
  onRecordingStateChange?: (isRecording: boolean) => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الملف الصوتي.'));
    reader.readAsDataURL(blob);
  });
}

export function VoiceRecorderControls({
  disabled,
  label = 'تحدث',
  onTranscribed,
  onVoiceError,
  onRecordingStateChange,
}: VoiceRecorderControlsProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0.2);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const cancelledRef = useRef(false);

  const cleanupMedia = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    onRecordingStateChange?.(false);
  };

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      cleanupMedia();
    };
  }, []);

  const startRecording = async () => {
    if (disabled || status !== 'idle') return;
    onVoiceError(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onVoiceError('المتصفح الحالي لا يدعم التسجيل الصوتي عبر المايكروفون.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      cancelledRef.current = false;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      try {
        const ctx = new AudioContext();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tickMeter = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            sum += data[i];
          }
          const avg = sum / Math.max(1, data.length) / 255;
          setAudioLevel(Math.min(1, Math.max(0.15, avg * 2.2)));
          rafRef.current = window.requestAnimationFrame(tickMeter);
        };
        rafRef.current = window.requestAnimationFrame(tickMeter);
      } catch {
        // Level meter optional
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const mimeType = normalizeAudioMimeType(recorder.mimeType || 'audio/webm');
        const chunks = [...audioChunksRef.current];
        cleanupMedia();

        if (cancelledRef.current || chunks.length === 0) {
          setStatus('idle');
          setElapsedSeconds(0);
          return;
        }

        setStatus('transcribing');
        try {
          const audioBlob = new Blob(chunks, { type: mimeType });
          const audioBase64 = await blobToBase64(audioBlob);
          const response = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType }),
          });
          const payload = (await response.json()) as { text?: string; error?: string };
          if (!response.ok || !payload.text) {
            throw new Error(payload.error || 'تعذر تحويل الصوت إلى نص.');
          }
          onTranscribed(payload.text);
        } catch (err) {
          onVoiceError(
            err instanceof Error ? err.message : 'حدث خطأ أثناء تحويل التسجيل الصوتي.',
          );
        } finally {
          setStatus('idle');
          setElapsedSeconds(0);
        }
      };

      recorder.start(250);
      setElapsedSeconds(0);
      setStatus('recording');
      onRecordingStateChange?.(true);

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      cleanupMedia();
      setStatus('idle');
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        onVoiceError('يرجى السماح للموقع باستخدام المايكروفون من إعدادات المتصفح.');
      } else if (errName === 'NotFoundError') {
        onVoiceError('لم يتم العثور على مايكروفون متصل بهذا الجهاز.');
      } else {
        onVoiceError('تعذر تشغيل المايكروفون حالياً. تأكد من صلاحية المايكروفون.');
      }
    }
  };

  const stopAndSend = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelledRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupMedia();
      setStatus('idle');
      setElapsedSeconds(0);
    }
  };

  if (status === 'recording') {
    return (
      <div className="flex items-center gap-2 rounded-full border border-[#1a73e8]/30 bg-[#d3e3fd] px-3 py-1 dark:border-[#8ab4f8]/30 dark:bg-[#283347]">
        <div className="flex h-4 items-end gap-0.5" aria-hidden="true">
          {[0.55, 0.9, 0.7, 1, 0.6].map((factor, idx) => (
            <span
              key={idx}
              className="w-0.5 rounded-full bg-[#1a73e8] transition-transform duration-75 dark:bg-[#8ab4f8]"
              style={{
                height: '14px',
                transform: `scaleY(${Math.max(0.25, Math.min(1, audioLevel * factor))})`,
              }}
            />
          ))}
        </div>

        <span className="text-xs font-semibold text-[#041e49] tabular-nums dark:text-[#d3e3fd]">
          {formatRecordingDuration(elapsedSeconds)}
        </span>

        <button
          type="button"
          onClick={cancelRecording}
          aria-label="إلغاء التسجيل الصوتي"
          className="rounded-full p-1 text-[#041e49] transition-colors hover:bg-black/10 dark:text-[#d3e3fd] dark:hover:bg-white/10"
        >
          <X className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={stopAndSend}
          aria-label="إيقاف التسجيل وإرسال الصوت"
          className="inline-flex items-center gap-1 rounded-full bg-[#1a73e8] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#041e49]"
        >
          <Square className="h-3 w-3 fill-current" />
          <span>إرسال</span>
        </button>
      </div>
    );
  }

  if (status === 'transcribing') {
    return (
      <div
        role="status"
        className="inline-flex items-center gap-1.5 rounded-full bg-[#e7ecf2] px-3 py-1.5 text-xs font-semibold text-[#1f1f1f] dark:bg-[#282a2c] dark:text-[#e3e3e3]"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1a73e8] dark:text-[#8ab4f8]" />
        <span>جارٍ تحويل الصوت...</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={startRecording}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d0d5dd] bg-white px-3 text-xs font-semibold text-[#1f1f1f] transition-colors hover:bg-[#e8eef6] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-[#3c4043] dark:bg-[#282a2c] dark:text-[#e3e3e3] dark:hover:bg-[#333537]"
    >
      <Mic className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
      <span>{label}</span>
    </button>
  );
}
