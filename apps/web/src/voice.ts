import { useCallback, useEffect, useRef, useState } from "react";

export type SpeechRecognitionEventLike = Event & {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence: number } }>;
};

export type SpeechRecognitionErrorLike = Event & { error: string; message?: string };

export type RecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

declare global {
  interface Window {
    SpeechRecognition?: new () => RecognitionLike;
    webkitSpeechRecognition?: new () => RecognitionLike;
  }
}

export type VoiceLanguage = "en-IN" | "hi-IN";

export function useNeoVoice(options: {
  language: VoiceLanguage;
  continuous: boolean;
  onFinalTranscript: (text: string) => void;
}) {
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const shouldRestartRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const [supported] = useState(() => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");

  const stopMeter = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    analyserRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    setLevel(0);
  }, []);

  const startMeter = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      streamRef.current = stream;
      audioContextRef.current = context;
      analyserRef.current = analyser;
      const values = new Uint8Array(analyser.frequencyBinCount);

      const draw = () => {
        analyser.getByteFrequencyData(values);
        const average = values.reduce((sum, value) => sum + value, 0) / values.length;
        setLevel(Math.min(1, average / 80));
        rafRef.current = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      setError("Microphone permission was denied or no microphone is available.");
    }
  }, []);

  const stopListening = useCallback(() => {
    shouldRestartRef.current = false;
    recognitionRef.current?.stop();
    setListening(false);
    setInterimTranscript("");
    stopMeter();
  }, [stopMeter]);

  const beginRecognition = useCallback(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Speech recognition is not supported in this browser. Use Chrome or Edge.");
      return;
    }

    const recognition = new Recognition();
    recognition.continuous = options.continuous;
    recognition.interimResults = true;
    recognition.lang = options.language;

    recognition.onresult = (event) => {
      let interim = "";
      let finalText = "";
      let finalConfidence = 0;

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const alternative = result[0];
        if (result.isFinal) {
          finalText += alternative.transcript;
          finalConfidence = alternative.confidence || 0;
        } else {
          interim += alternative.transcript;
        }
      }

      setInterimTranscript(interim);
      if (finalText.trim()) {
        setConfidence(finalConfidence || null);
        options.onFinalTranscript(finalText.trim());
        setInterimTranscript("");
      }
    };

    recognition.onerror = (event) => {
      if (event.error !== "aborted" && event.error !== "no-speech") {
        setError(`Voice recognition error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      if (shouldRestartRef.current && options.continuous) {
        window.setTimeout(() => {
          try { recognition.start(); } catch { /* browser may already be starting */ }
        }, 250);
      } else {
        setListening(false);
        stopMeter();
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setError("");
      void startMeter();
    } catch {
      setError("Microphone listener could not be started.");
    }
  }, [options, startMeter, stopMeter]);

  const startListening = useCallback(() => {
    window.speechSynthesis.cancel();
    setSpeaking(false);
    shouldRestartRef.current = true;
    recognitionRef.current?.abort();
    beginRecognition();
  }, [beginRecognition]);

  const stopSpeaking = useCallback(() => {
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback((text: string) => {
    if (!("speechSynthesis" in window) || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = options.language;
    utterance.rate = 1;
    utterance.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((voice) => voice.lang === options.language)
      || voices.find((voice) => voice.lang.startsWith(options.language.split("-")[0]));
    if (preferred) utterance.voice = preferred;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, [options.language]);

  useEffect(() => () => {
    shouldRestartRef.current = false;
    recognitionRef.current?.abort();
    stopMeter();
    window.speechSynthesis.cancel();
  }, [stopMeter]);

  return {
    supported,
    listening,
    speaking,
    interimTranscript,
    confidence,
    level,
    error,
    startListening,
    stopListening,
    speak,
    stopSpeaking
  };
}
