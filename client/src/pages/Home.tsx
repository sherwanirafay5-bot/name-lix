import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Streamdown } from "streamdown";
import {
  ArrowUp,
  Check,
  CornerDownLeft,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "name-lix-conversation";
const VOICE_PREF_KEY = "name-lix-voice-enabled";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type ChatInputMessage = Pick<ChatMessage, "role" | "content">;
type LivePhase = "off" | "listening" | "thinking" | "speaking";
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

const initialMessage: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "I’m name.lix. A clear place to think, plan, write, and ask anything. What are you working on?",
};

const suggestions = [
  "Help me plan my day",
  "Explain a difficult idea simply",
  "Rewrite this more clearly",
];

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getStoredMessages(): ChatMessage[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [initialMessage];
    const parsed = JSON.parse(stored) as ChatMessage[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [initialMessage];
    const valid = parsed.filter(
      message =>
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string" &&
        message.content.length > 0
    );
    return valid.length > 0 ? valid : [initialMessage];
  } catch {
    return [initialMessage];
  }
}

function getStoredVoicePreference() {
  try {
    return localStorage.getItem(VOICE_PREF_KEY) !== "false";
  } catch {
    return true;
  }
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage]);
  const [draft, setDraft] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryPayload, setRetryPayload] = useState<ChatInputMessage[] | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [listenError, setListenError] = useState<string | null>(null);
  const [livePhase, setLivePhase] = useState<LivePhase>("off");
  const [liveError, setLiveError] = useState<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([initialMessage]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const liveRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const liveModeRef = useRef(false);
  const livePhaseRef = useRef<LivePhase>("off");
  const liveRestartTimerRef = useRef<number | null>(null);

  messagesRef.current = messages;

  const setLivePhaseValue = (phase: LivePhase) => {
    livePhaseRef.current = phase;
    setLivePhase(phase);
  };

  const stopSpeaking = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = null;
    setSpeakingId(null);
  };

  const speakText = async (text: string, messageId: string, onFinished?: () => void) => {
    stopSpeaking();
    setSpeechError(null);
    setSpeakingId(messageId);

    try {
      const response = await fetch("/api/speech/synthesize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) throw new Error("Voice service unavailable");

      const url = URL.createObjectURL(await response.blob());
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        stopSpeaking();
        onFinished?.();
      };
      audio.onerror = () => {
        setSpeechError("I couldn't play that voice response.");
        stopSpeaking();
        onFinished?.();
      };
      await audio.play();
    } catch {
      setSpeechError("Voice response unavailable. You can still read the message.");
      stopSpeaking();
      onFinished?.();
    }
  };

  const stopLiveVoice = () => {
    liveModeRef.current = false;
    if (liveRestartTimerRef.current !== null) window.clearTimeout(liveRestartTimerRef.current);
    liveRestartTimerRef.current = null;
    liveRecognitionRef.current?.stop();
    liveRecognitionRef.current = null;
    setLivePhaseValue("off");
    stopSpeaking();
  };

  const toggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    localStorage.setItem(VOICE_PREF_KEY, String(next));
    if (!next) {
      stopSpeaking();
      if (liveModeRef.current) stopLiveVoice();
    }
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
  };

  const startListening = () => {
    if (isListening) {
      stopListening();
      return;
    }

    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setListenError("Microphone dictation is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    setListenError(null);
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = event => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript;
      }
      setDraft(transcript);
    };
    recognition.onerror = event => {
      setListenError(event.error === "not-allowed" ? "Microphone permission was blocked." : "I couldn't hear that. Please try again.");
      setIsListening(false);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setIsListening(false);
    };
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const startLiveListening = () => {
    if (!liveModeRef.current || livePhaseRef.current !== "listening") return;

    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setLiveError("Live voice is not supported in this browser. Try Chrome or Edge.");
      stopLiveVoice();
      return;
    }

    const recognition = new Recognition();
    let submitted = false;
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = event => {
      let transcript = "";
      let finalTranscript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const phrase = event.results[index][0].transcript;
        transcript += phrase;
        if (event.results[index].isFinal) finalTranscript += phrase;
      }
      if (transcript.trim()) setDraft(transcript);
      if (finalTranscript.trim() && !submitted) {
        submitted = true;
        setLivePhaseValue("thinking");
        window.setTimeout(() => sendMessage(finalTranscript), 0);
        recognition.stop();
      }
    };
    recognition.onerror = event => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setLiveError("Microphone permission was blocked.");
        stopLiveVoice();
        return;
      }
      if (liveModeRef.current && !submitted) {
        scheduleLiveListening(350);
      }
    };
    recognition.onend = () => {
      liveRecognitionRef.current = null;
      if (liveModeRef.current && !submitted && livePhaseRef.current === "listening") {
        scheduleLiveListening(250);
      }
    };
    liveRecognitionRef.current = recognition;
    setLiveError(null);
    recognition.start();
  };

  const scheduleLiveListening = (delay: number) => {
    if (!liveModeRef.current || livePhaseRef.current !== "listening") return;
    if (liveRestartTimerRef.current !== null) window.clearTimeout(liveRestartTimerRef.current);
    liveRestartTimerRef.current = window.setTimeout(() => {
      liveRestartTimerRef.current = null;
      startLiveListening();
    }, delay);
  };

  const startLiveVoice = () => {
    if (liveModeRef.current) {
      stopLiveVoice();
      return;
    }
    if (isListening) stopListening();
    if (!voiceEnabled) {
      setVoiceEnabled(true);
      localStorage.setItem(VOICE_PREF_KEY, "true");
    }
    liveModeRef.current = true;
    setLiveError(null);
    setLivePhaseValue("listening");
    startLiveListening();
  };

  const completion = trpc.chat.complete.useMutation({
    onSuccess: result => {
      const nextId = makeId();
      setMessages(current => [
        ...current,
        { id: nextId, role: "assistant", content: result.content },
      ]);
      setRetryPayload(null);
      setErrorMessage(null);
      if (voiceEnabled || liveModeRef.current) {
        if (liveModeRef.current) setLivePhaseValue("speaking");
        window.setTimeout(() => void speakText(result.content, nextId, () => {
          if (liveModeRef.current) {
            setLivePhaseValue("listening");
            scheduleLiveListening(220);
          }
        }), 80);
      }
    },
    onError: error => {
      setErrorMessage(error.message || "Something went wrong. Please retry.");
      if (liveModeRef.current) {
        setLivePhaseValue("listening");
        scheduleLiveListening(900);
      }
    },
  });

  useEffect(() => {
    setMessages(getStoredMessages());
    setVoiceEnabled(getStoredVoicePreference());
    setHydrated(true);
    return () => {
      liveModeRef.current = false;
      recognitionRef.current?.stop();
      liveRecognitionRef.current?.stop();
      audioRef.current?.pause();
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  }, [hydrated, messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, completion.isPending, errorMessage]);

  const userMessageCount = useMemo(
    () => messages.filter(message => message.role === "user").length,
    [messages]
  );

  const submitMessages = (payload: ChatInputMessage[]) => {
    if (completion.isPending || payload.length === 0) return;
    setErrorMessage(null);
    completion.mutate({ messages: payload });
  };

  const sendMessage = (content = draft) => {
    const trimmed = content.trim();
    if (!trimmed || completion.isPending) return;

    const nextMessages = [
      ...messagesRef.current,
      { id: makeId(), role: "user" as const, content: trimmed },
    ];
    const payload = nextMessages
      .filter(message => message.id !== "welcome")
      .map(({ role, content: messageContent }) => ({ role, content: messageContent }));

    setMessages(nextMessages);
    setDraft("");
    setRetryPayload(payload);
    submitMessages(payload);
  };

  const clearChat = () => {
    if (completion.isPending) return;
    if (liveModeRef.current) stopLiveVoice();
    stopSpeaking();
    setMessages([initialMessage]);
    setDraft("");
    setErrorMessage(null);
    setSpeechError(null);
    setLiveError(null);
    setRetryPayload(null);
    localStorage.removeItem(STORAGE_KEY);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  return (
    <main className="paper-shell">
      <aside className="brand-rail">
        <div>
          <div className="wordmark" aria-label="name.lix"><span>name</span><b>.</b><span>lix</span></div>
          <p className="rail-kicker">Personal AI workspace</p>
        </div>
        <div className="rail-bottom">
          <div className="rail-rule" />
          <div className="rail-status"><span className="status-dot" /><span>Ready for a thought</span></div>
          <p className="rail-note">Your conversation stays in this browser.</p>
        </div>
      </aside>

      <section className="chat-workspace" aria-label="name.lix chat">
        <header className="workspace-header">
          <div className="mobile-wordmark wordmark" aria-label="name.lix"><span>name</span><b>.</b><span>lix</span></div>
          <div className="header-copy">
            <p className="eyebrow">Conversation {userMessageCount > 0 ? `/${String(userMessageCount).padStart(2, "0")}` : "/new"}</p>
            <h1>A clear place to think.</h1>
          </div>
          <div className="header-actions">
            <Button
              variant="ghost"
              size="sm"
              className={`voice-toggle ${voiceEnabled ? "active" : ""}`}
              onClick={toggleVoice}
              aria-pressed={voiceEnabled}
              aria-label={voiceEnabled ? "Turn spoken responses off" : "Turn spoken responses on"}
            >
              {voiceEnabled ? <Volume2 /> : <VolumeX />}
              <span>{voiceEnabled ? "Voice on" : "Voice off"}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={`live-voice-toggle ${livePhase !== "off" ? "active" : ""}`}
              onClick={startLiveVoice}
              aria-pressed={livePhase !== "off"}
              aria-label={livePhase !== "off" ? "Stop live voice conversation" : "Start live voice conversation"}
            >
              <Headphones />
              <span>{livePhase === "listening" ? "Listening" : livePhase === "thinking" ? "Thinking" : livePhase === "speaking" ? "Speaking" : "Live voice"}</span>
            </Button>
            <Button variant="ghost" size="sm" className="clear-button" onClick={clearChat} disabled={completion.isPending || messages.length <= 1} aria-label="Clear conversation">
              <Trash2 /><span>Clear</span>
            </Button>
          </div>
        </header>

        <div className="conversation-scroll">
          <div className="conversation-column">
            {messages.length === 1 && (
              <section className="welcome-card" aria-label="Welcome to name.lix">
                <div className="welcome-mark"><Sparkles /></div>
                <div>
                  <p className="eyebrow">name.lix / ready</p>
                  <h2>Ask anything. Keep the useful parts.</h2>
                  <p className="welcome-copy">Start with a question, a rough idea, or a blank page. I’ll help you find the next clear step.</p>
                </div>
                <div className="suggestion-list">
                  {suggestions.map(suggestion => (
                    <button type="button" className="suggestion-chip" key={suggestion} onClick={() => { setDraft(suggestion); requestAnimationFrame(() => textareaRef.current?.focus()); }}>
                      {suggestion}<ArrowUp />
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div className="message-list">
              {messages.map(message => (
                <article className={`message-row ${message.role}`} key={message.id}>
                  <div className="message-meta">
                    <span className={`message-avatar ${message.role}`}>{message.role === "assistant" ? <Sparkles /> : "You"}</span>
                    <span>{message.role === "assistant" ? "name.lix" : "You"}</span>
                  </div>
                  <div className="message-bubble">
                    {message.role === "assistant" ? <Streamdown>{message.content}</Streamdown> : <p>{message.content}</p>}
                    {message.role === "assistant" && message.id !== "welcome" && (
                      <button type="button" className={`message-speak ${speakingId === message.id ? "speaking" : ""}`} onClick={() => speakingId === message.id ? stopSpeaking() : void speakText(message.content, message.id)} aria-label={speakingId === message.id ? "Stop speaking" : "Speak this response"}>
                        {speakingId === message.id ? <Square /> : <Volume2 />}
                        <span>{speakingId === message.id ? "Stop" : "Listen"}</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}

              {completion.isPending && (
                <article className="message-row assistant pending-row" aria-live="polite">
                  <div className="message-meta"><span className="message-avatar assistant"><Sparkles /></span><span>name.lix</span></div>
                  <div className="message-bubble thinking-bubble"><span className="thinking-label">Thinking</span><span className="thinking-dots" aria-hidden="true"><i /><i /><i /></span></div>
                </article>
              )}

              {errorMessage && !completion.isPending && (
                <div className="error-card" role="alert">
                  <div><p className="error-title">That turn didn’t land.</p><p className="error-copy">{errorMessage}</p></div>
                  <Button variant="outline" size="sm" onClick={() => retryPayload && submitMessages(retryPayload)} disabled={!retryPayload}><RotateCcw /> Retry</Button>
                </div>
              )}
              {speechError && <p className="voice-error" role="status">{speechError}</p>}
              <div ref={bottomRef} />
            </div>
          </div>
        </div>

        <div className="composer-wrap">
          <div className="composer-card">
            <Textarea ref={textareaRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={handleKeyDown} placeholder={isListening ? "Listening… speak now" : "Write or speak a message…"} aria-label="Message name.lix" disabled={completion.isPending} rows={1} className="composer-input" />
            <div className="composer-footer">
              <div className="composer-hint"><CornerDownLeft /><span>Enter to send</span><span className="hint-divider">•</span><span>Shift + Enter for a new line</span></div>
              <div className="composer-actions">
                <Button variant="ghost" size="icon" className={`mic-button ${isListening ? "listening" : ""}`} onClick={startListening} disabled={completion.isPending || livePhase !== "off"} aria-pressed={isListening} aria-label={isListening ? "Stop listening" : "Speak your message"}>
                  {isListening ? <MicOff /> : <Mic />}
                </Button>
                <Button className="send-button" size="icon" onClick={() => sendMessage()} disabled={!draft.trim() || completion.isPending} aria-label="Send message">
                  {completion.isPending ? <Loader2 className="send-loader" /> : <ArrowUp />}
                </Button>
              </div>
            </div>
          </div>
          {livePhase !== "off" && (
            <div className={`live-voice-status ${livePhase}`} role="status" aria-live="polite">
              <span className="live-voice-dot" />
              <span>{livePhase === "listening" ? "Lix sun raha hai — bolo" : livePhase === "thinking" ? "Lix soch raha hai…" : "Lix jawab de raha hai…"}</span>
              <button type="button" onClick={stopLiveVoice}>Stop live voice</button>
            </div>
          )}
          <div className="privacy-note"><ShieldCheck /><span>Voice uses ElevenLabs. Mic input stays in your browser.</span></div>
          {listenError && <div className="listen-error" role="status">{listenError}</div>}
          {liveError && <div className="listen-error" role="status">{liveError}</div>}
        </div>
      </section>
    </main>
  );
}
