import { useCallback, useEffect, useRef, useState } from "react";
import type { RecognitionLike } from "./voice";

const DEFAULT_PHRASES = ["hey neo", "neo wake up", "hello neo"];

export function useWakeWord(options:{enabled:boolean; language:"en-IN"|"hi-IN"; paused?:boolean; onWake:()=>void}) {
  const recognitionRef = useRef<RecognitionLike|null>(null);
  const restartRef = useRef(false);
  const [status,setStatus] = useState<"off"|"starting"|"armed"|"detected"|"error">("off");
  const [lastHeard,setLastHeard] = useState("");
  const [error,setError] = useState("");
  const supported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const stop = useCallback(()=>{
    restartRef.current=false;
    recognitionRef.current?.abort();
    recognitionRef.current=null;
    setStatus("off");
  },[]);

  const start = useCallback(()=>{
    if (!options.enabled || options.paused) return;
    const Ctor=window.SpeechRecognition || window.webkitSpeechRecognition;
    if(!Ctor){ setStatus("error"); setError("Wake-word fallback needs Chrome or Edge speech recognition."); return; }
    recognitionRef.current?.abort();
    const recognition=new Ctor();
    recognition.continuous=true;
    recognition.interimResults=true;
    recognition.lang=options.language;
    restartRef.current=true;
    setStatus("starting");
    recognition.onresult=(event)=>{
      let heard="";
      for(let i=event.resultIndex;i<event.results.length;i++) heard += ` ${event.results[i][0].transcript}`;
      const normalized=heard.toLowerCase().replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim();
      if(normalized) setLastHeard(normalized.slice(-80));
      if(DEFAULT_PHRASES.some(p=>normalized.includes(p))){
        restartRef.current=false;
        setStatus("detected");
        recognition.stop();
        options.onWake();
      }
    };
    recognition.onerror=(event)=>{
      if(event.error!=="aborted" && event.error!=="no-speech"){
        setError(`Wake listener error: ${event.error}`);
        setStatus("error");
      }
    };
    recognition.onend=()=>{
      if(restartRef.current && options.enabled && !options.paused){
        window.setTimeout(()=>{ try{ recognition.start(); setStatus("armed"); }catch{} },350);
      }
    };
    recognitionRef.current=recognition;
    try{ recognition.start(); setStatus("armed"); setError(""); }
    catch{ setStatus("error"); setError("Wake listener could not start."); }
  },[options.enabled,options.language,options.paused,options.onWake]);

  useEffect(()=>{
    if(options.enabled && !options.paused) start(); else stop();
    return stop;
  },[options.enabled,options.paused,options.language]);

  return {supported,status,lastHeard,error,start,stop,phrases:DEFAULT_PHRASES};
}
