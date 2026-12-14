import { useEffect, useRef, useState } from 'react';
import { Mic, Square, X } from 'lucide-react';
import { formatRecordingDuration } from '../utils/zikoLogic';

interface VoiceRecorderControlsProps {
  disabled: boolean;
  label?: string;
  onTranscribed: (text: string) => void;
  onVoiceError: (message: string | null) => void;
  onRecordingStateChange?: (isRecording: boolean) => void;
}

export function VoiceRecorderControls({
  disabled,
  label = 'تحدث',
  onTranscribed,
  onVoiceError,
  onRecordingStateChange,
}: VoiceRecorderControlsProps) {
  const [status, setStatus] = useState<'idle' | 'recording'>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<number | null>(null);
  const transcriptRef = useRef<string>('');
  const cancelledRef = useRef<boolean>(false);

  const cleanup = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    onRecordingStateChange?.(false);
  };

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      cleanup();
    };
  }, []);

  const startRecording = () => {
    if (disabled || status !== 'idle') return;
    onVoiceError(null);

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      onVoiceError('المتصفح الحالي لا يدعم تحويل الصوت لنص. جرب متصفح Chrome.');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'ar-EG';
      recognition.continuous = true;
      recognition.interimResults = true;

      transcriptRef.current = '';
      cancelledRef.current = false;
      recognitionRef.current = recognition;

      recognition.onresult = (event: any) => {
        let fullText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          fullText += event.results[i][0].transcript;
        }
        transcriptRef.current = fullText;
      };

      recognition.onerror = (event: any) => {
        if (event.error === 'not-allowed') {
          onVoiceError('يرجى السماح للموقع باستخدام المايكروفون من إعدادات المتصفح.');
        } else if (event.error === 'no-speech') {
          onVoiceError('لم يتم التقاط أي صوت، حاول التحدث بوضوح.');
        } else if (event.error !== 'aborted') {
          onVoiceError('حدث خطأ في المايكروفون: ' + event.error);
        }
        cleanup();
        setStatus('idle');
        setElapsedSeconds(0);
      };

      recognition.onend = () => {
        const finalText = transcriptRef.current.trim();
        cleanup();
        setStatus('idle');
        setElapsedSeconds(0);

        if (!cancelledRef.current && finalText) {
          onTranscribed(finalText);
        }
      };

      recognition.start();
      setElapsedSeconds(0);
      setStatus('recording');
      onRecordingStateChange?.(true);

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      cleanup();
      setStatus('idle');
      onVoiceError('تعذر تشغيل المايكروفون حالياً.');
    }
  };

  const stopAndSend = () => {
    cancelledRef.current = false;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    transcriptRef.current = '';
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    } else {
      cleanup();
      setStatus('idle');
      setElapsedSeconds(0);
    }
  };

  if (status === 'recording') {
    return (
      <div className="flex items-center gap-2 rounded-full border border-[#1a73e8]/30 bg-[#d3e3fd] px-3 py-1 dark:border-[#8ab4f8]/30 dark:bg-[#283347]">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />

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
