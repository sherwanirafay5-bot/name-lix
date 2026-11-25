import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Streamdown } from "streamdown";
import {
  ArrowUp,
  Check,
  CornerDownLeft,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "name-lix-conversation";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type ChatInputMessage = Pick<ChatMessage, "role" | "content">;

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
    return parsed.filter(
      message =>
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string" &&
        message.content.length > 0
    );
  } catch {
    return [initialMessage];
  }
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage]);
  const [draft, setDraft] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryPayload, setRetryPayload] = useState<ChatInputMessage[] | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const completion = trpc.chat.complete.useMutation({
    onSuccess: result => {
      setMessages(current => [
        ...current,
        { id: makeId(), role: "assistant", content: result.content },
      ]);
      setRetryPayload(null);
      setErrorMessage(null);
    },
    onError: error => {
      setErrorMessage(error.message || "Something went wrong. Please retry.");
    },
  });

  useEffect(() => {
    setMessages(getStoredMessages());
    setHydrated(true);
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
      ...messages,
      { id: makeId(), role: "user" as const, content: trimmed },
    ];
    const payload = nextMessages
      .filter(message => message.id !== "welcome")
      .map(({ role, content: messageContent }) => ({
        role,
        content: messageContent,
      }));

    setMessages(nextMessages);
    setDraft("");
    setRetryPayload(payload);
    submitMessages(payload);
  };

  const clearChat = () => {
    if (completion.isPending) return;
    setMessages([initialMessage]);
    setDraft("");
    setErrorMessage(null);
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
          <div className="wordmark" aria-label="name.lix">
            <span>name</span><b>.</b><span>lix</span>
          </div>
          <p className="rail-kicker">Personal AI workspace</p>
        </div>

        <div className="rail-bottom">
          <div className="rail-rule" />
          <div className="rail-status">
            <span className="status-dot" />
            <span>Ready for a thought</span>
          </div>
          <p className="rail-note">Your conversation stays in this browser.</p>
        </div>
      </aside>

      <section className="chat-workspace" aria-label="name.lix chat">
        <header className="workspace-header">
          <div className="mobile-wordmark wordmark" aria-label="name.lix">
            <span>name</span><b>.</b><span>lix</span>
          </div>
          <div className="header-copy">
            <p className="eyebrow">Conversation {userMessageCount > 0 ? `/${String(userMessageCount).padStart(2, "0")}` : "/new"}</p>
            <h1>A clear place to think.</h1>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="clear-button"
            onClick={clearChat}
            disabled={completion.isPending || messages.length <= 1}
            aria-label="Clear conversation"
          >
            <Trash2 />
            <span>Clear</span>
          </Button>
        </header>

        <div className="conversation-scroll">
          <div className="conversation-column">
            {messages.length === 1 && (
              <section className="welcome-card" aria-label="Welcome to name.lix">
                <div className="welcome-mark"><Sparkles /></div>
                <div>
                  <p className="eyebrow">name.lix / ready</p>
                  <h2>Ask anything. Keep the useful parts.</h2>
                  <p className="welcome-copy">
                    Start with a question, a rough idea, or a blank page. I’ll help you find the next clear step.
                  </p>
                </div>
                <div className="suggestion-list">
                  {suggestions.map(suggestion => (
                    <button
                      type="button"
                      className="suggestion-chip"
                      key={suggestion}
                      onClick={() => {
                        setDraft(suggestion);
                        requestAnimationFrame(() => textareaRef.current?.focus());
                      }}
                    >
                      {suggestion}
                      <ArrowUp />
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div className="message-list">
              {messages.map(message => (
                <article className={`message-row ${message.role}`} key={message.id}>
                  <div className="message-meta">
                    <span className={`message-avatar ${message.role}`}>
                      {message.role === "assistant" ? <Sparkles /> : "You"}
                    </span>
                    <span>{message.role === "assistant" ? "name.lix" : "You"}</span>
                  </div>
                  <div className="message-bubble">
                    {message.role === "assistant" ? (
                      <Streamdown>{message.content}</Streamdown>
                    ) : (
                      <p>{message.content}</p>
                    )}
                  </div>
                </article>
              ))}

              {completion.isPending && (
                <article className="message-row assistant pending-row" aria-live="polite">
                  <div className="message-meta">
                    <span className="message-avatar assistant"><Sparkles /></span>
                    <span>name.lix</span>
                  </div>
                  <div className="message-bubble thinking-bubble">
                    <span className="thinking-label">Thinking</span>
                    <span className="thinking-dots" aria-hidden="true"><i /><i /><i /></span>
                  </div>
                </article>
              )}

              {errorMessage && !completion.isPending && (
                <div className="error-card" role="alert">
                  <div>
                    <p className="error-title">That turn didn’t land.</p>
                    <p className="error-copy">{errorMessage}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => retryPayload && submitMessages(retryPayload)}
                    disabled={!retryPayload}
                  >
                    <RotateCcw /> Retry
                  </Button>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>
        </div>

        <div className="composer-wrap">
          <div className="composer-card">
            <Textarea
              ref={textareaRef}
              value={draft}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Write a message…"
              aria-label="Message name.lix"
              disabled={completion.isPending}
              rows={1}
              className="composer-input"
            />
            <div className="composer-footer">
              <div className="composer-hint">
                <CornerDownLeft />
                <span>Enter to send</span>
                <span className="hint-divider">•</span>
                <span>Shift + Enter for a new line</span>
              </div>
              <Button
                className="send-button"
                size="icon"
                onClick={() => sendMessage()}
                disabled={!draft.trim() || completion.isPending}
                aria-label="Send message"
              >
                {completion.isPending ? <Check className="send-check" /> : <ArrowUp />}
              </Button>
            </div>
          </div>
          <div className="privacy-note">
            <ShieldCheck /> <span>Private by default. Saved locally in your browser.</span>
          </div>
        </div>
      </section>
    </main>
  );
}
