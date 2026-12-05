"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { useLedger } from "@/context/ledger-context";
import {
  answerFromLedgerOnly,
  buildRoleAndSystemToolData,
  buildTranchesAndHashesToolData,
  buildWatchlistToolData,
} from "@/lib/voice-ledger-grounding";
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
  Send,
  Sparkles,
  Bot,
  ShieldCheck,
  Radio,
} from "lucide-react";

const ELEVENLABS_AGENT_ID = (process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID || "").trim();

interface TranscriptMessage {
  id: string;
  sender: "user" | "assistant" | "system";
  text: string;
  timestamp: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function nowTimeLabel() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function VoiceAssistantInner() {
  const pathname = usePathname() || "/";
  const ledger = useLedger();

  const [isOpen, setIsOpen] = useState(false);
  const [fallbackForced, setFallbackForced] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isListeningFallback, setIsListeningFallback] = useState(false);
  const [isSpeakingFallback, setIsSpeakingFallback] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);

  const ledgerRef = useRef(ledger);
  ledgerRef.current = ledger;
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const isElevenLabsPrimary = Boolean(ELEVENLABS_AGENT_ID) && !fallbackForced;

  const appendMessage = useCallback(
    (sender: TranscriptMessage["sender"], text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sender,
          text: clean,
          timestamp: nowTimeLabel(),
        },
      ]);
    },
    []
  );

  const speakWithBrowser = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || isMuted || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.02;
        utter.pitch = 1.0;
        utter.onstart = () => setIsSpeakingFallback(true);
        utter.onend = () => setIsSpeakingFallback(false);
        utter.onerror = () => setIsSpeakingFallback(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeakingFallback(false);
      }
    },
    [isMuted]
  );

  const conversation = useConversation({
    micMuted: isMuted,
    clientTools: {
      getWatchlist: () => JSON.stringify(buildWatchlistToolData(ledgerRef.current)),
      getTranchesAndHashes: () => JSON.stringify(buildTranchesAndHashesToolData(ledgerRef.current)),
      getRoleAndSystemStatus: () =>
        JSON.stringify(buildRoleAndSystemToolData(ledgerRef.current, pathnameRef.current)),
    },
    onConnect: () => {
      appendMessage("system", "Connected to ElevenLabs Live voice session.");
      try {
        conversation.sendContextualUpdate(
          `Active session context: ${JSON.stringify(
            buildRoleAndSystemToolData(ledgerRef.current, pathnameRef.current)
          )}. Strictly answer only from clientTools (getWatchlist, getTranchesAndHashes, getRoleAndSystemStatus); if unavailable or out of scope, reply: "I only have access to The Black Hole Ledger records and workflows, and that information is not in your ledger."`
        );
      } catch {}
    },
    onDisconnect: (details) => {
      if (details && details.reason === "error") {
        setFallbackForced(true);
        appendMessage(
          "system",
          "ElevenLabs session interrupted or quota reached — switched to Web Speech Free."
        );
      }
    },
    onError: (errMsg) => {
      setFallbackForced(true);
      appendMessage(
        "system",
        `ElevenLabs error (${errMsg || "connection failed"}) — switched to Web Speech Free.`
      );
    },
    onMessage: (payload) => {
      if (payload?.message) {
        appendMessage(payload.role === "user" ? "user" : "assistant", payload.message);
      }
    },
  });

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOpen]);

  // Seed a clean grounded greeting the first time the drawer opens
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const roleLabel = ledger.isNgoView ? "NGO" : "DONOR";
      appendMessage(
        "assistant",
        `Ledger Assistant ready (${roleLabel} view). Ask about your watchlist, escrow tranches & hashes, duplicate-invoice protection, or MongoDB Atlas status.`
      );
    }
  }, [isOpen, messages.length, ledger.isNgoView, appendMessage]);

  // Clean up mic / speech synthesis on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {}
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
  }, []);

  const handleFallbackQuery = useCallback(
    (rawText: string) => {
      const query = rawText.trim();
      if (!query) return;
      appendMessage("user", query);
      const reply = answerFromLedgerOnly(query, ledgerRef.current, pathnameRef.current);
      appendMessage("assistant", reply);
      speakWithBrowser(reply);
    },
    [appendMessage, speakWithBrowser]
  );

  const startWebSpeechMic = useCallback(() => {
    const Recognition = getSpeechRecognitionCtor();
    if (!Recognition) {
      appendMessage(
        "system",
        "Browser SpeechRecognition unavailable on this browser. Use quick-ask chips or type below."
      );
      return;
    }

    if (isListeningFallback && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsListeningFallback(false);
      return;
    }

    try {
      const rec = new Recognition();
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript.trim()) {
          handleFallbackQuery(transcript);
        }
      };
      rec.onerror = (event) => {
        setIsListeningFallback(false);
        if (event?.error && event.error !== "aborted" && event.error !== "no-speech") {
          appendMessage(
            "system",
            `Mic error (${event.error}). You can type or tap a quick-ask chip below.`
          );
        }
      };
      rec.onend = () => {
        setIsListeningFallback(false);
      };

      recognitionRef.current = rec;
      setIsListeningFallback(true);
      rec.start();
    } catch {
      setIsListeningFallback(false);
      appendMessage(
        "system",
        "Could not start microphone capture. Tap a quick-ask chip or type your question."
      );
    }
  }, [appendMessage, handleFallbackQuery, isListeningFallback]);

  const handleToggleVoiceSession = async () => {
    if (isElevenLabsPrimary) {
      if (conversation.status === "connected" || conversation.status === "connecting") {
        conversation.endSession();
        return;
      }
      try {
        await conversation.startSession({
          agentId: ELEVENLABS_AGENT_ID,
          connectionType: "webrtc",
          clientTools: {
            getWatchlist: () => JSON.stringify(buildWatchlistToolData(ledgerRef.current)),
            getTranchesAndHashes: () => JSON.stringify(buildTranchesAndHashesToolData(ledgerRef.current)),
            getRoleAndSystemStatus: () =>
              JSON.stringify(buildRoleAndSystemToolData(ledgerRef.current, pathnameRef.current)),
          },
        });
      } catch {
        setFallbackForced(true);
        appendMessage(
          "system",
          "ElevenLabs session unavailable or out of credits — switched to Web Speech Free."
        );
        startWebSpeechMic();
      }
      return;
    }

    startWebSpeechMic();
  };

  const handleSendQuery = async (queryText: string) => {
    const clean = queryText.trim();
    if (!clean) return;

    if (isElevenLabsPrimary && conversation.status === "connected") {
      appendMessage("user", clean);
      try {
        conversation.sendUserMessage(clean);
      } catch {
        setFallbackForced(true);
        const reply = answerFromLedgerOnly(clean, ledgerRef.current, pathnameRef.current);
        appendMessage("assistant", reply);
        speakWithBrowser(reply);
      }
      return;
    }

    handleFallbackQuery(clean);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (conversation.status === "connected") {
      try {
        conversation.setMuted(nextMuted);
      } catch {}
    }
    if (nextMuted && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        setIsSpeakingFallback(false);
      } catch {}
    }
  };

  const roleQuickPrompts = [
    "Check my watchlist",
    "Status of escrow tranches & hashes",
    "How does duplicate invoice protection work?",
  ];

  const isActiveVoice =
    (isElevenLabsPrimary &&
      (conversation.status === "connected" || conversation.status === "connecting")) ||
    isListeningFallback ||
    isSpeakingFallback;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5 font-mono">
      {/* Expanded Voice Assistant Drawer */}
      {isOpen && (
        <div className="w-[calc(100vw-2rem)] sm:w-96 max-h-[75vh] flex flex-col bg-white border-2 border-black rounded-2xl shadow-brutal overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150">
          {/* Header */}
          <div className="bg-primary border-b-2 border-black px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg border-2 border-black bg-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-black" />
              </div>
              <div className="min-w-0">
                <div className="font-heading font-black text-xs uppercase text-black truncate">
                  LEDGER VOICE ASSISTANT
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`px-1.5 py-0.2 rounded border border-black text-[9px] font-black uppercase ${
                      isElevenLabsPrimary
                        ? "bg-emerald-200 text-emerald-950"
                        : "bg-sky-200 text-sky-950"
                    }`}
                  >
                    {isElevenLabsPrimary ? "ElevenLabs Live" : "Web Speech Free"}
                  </span>
                  <span className="px-1.5 py-0.2 rounded border border-black bg-white text-[9px] font-black uppercase text-black">
                    {ledger.isNgoView ? "NGO" : "DONOR"}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? "Unmute audio" : "Mute audio"}
                title={isMuted ? "Unmute audio" : "Mute audio"}
                className="p-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-700" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close voice assistant"
                title="Close"
                className="p-1.5 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-black cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Grounded Context Strip */}
          <div className="px-3 py-1.5 bg-neutral-100 border-b-2 border-black text-[10px] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 font-bold text-black/80 truncate">
              <ShieldCheck className="w-3 h-3 text-emerald-700 shrink-0" />
              <span>Grounded in live ledger &amp; MongoDB</span>
            </span>
            <span className="font-black text-black/70 uppercase shrink-0">
              {ledger.backendHealth?.mongodbConnected ? "Atlas Live" : "Local State"}
            </span>
          </div>

          {/* Live Transcript */}
          <div className="flex-1 min-h-[180px] max-h-[260px] overflow-y-auto p-3 flex flex-col gap-2 bg-dot-pattern">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-0.5 max-w-[90%] ${
                  msg.sender === "user"
                    ? "self-end items-end"
                    : msg.sender === "system"
                    ? "self-center items-center max-w-full"
                    : "self-start items-start"
                }`}
              >
                <div
                  className={`px-2.5 py-2 rounded-xl border-2 border-black text-[11px] leading-snug break-words ${
                    msg.sender === "user"
                      ? "bg-black text-white font-semibold"
                      : msg.sender === "system"
                      ? "bg-amber-100 text-amber-950 font-bold text-[10px] text-center"
                      : "bg-white text-black shadow-brutal-2xs"
                  }`}
                >
                  {msg.text}
                </div>
                {msg.sender !== "system" && (
                  <span className="text-[9px] text-black/50 px-1">
                    {msg.sender === "user" ? "You" : "Ledger"} • {msg.timestamp}
                  </span>
                )}
              </div>
            ))}
            <div ref={transcriptEndRef} />
          </div>

          {/* One-Tap Grounded Prompt Chips */}
          <div className="px-3 py-2 bg-neutral-50 border-t-2 border-black flex flex-col gap-1.5">
            <span className="text-[9px] font-black uppercase text-black/60 flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5" />
              <span>QUICK LEDGER QUERIES ({ledger.isNgoView ? "NGO" : "DONOR"}):</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {roleQuickPrompts.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleSendQuery(chip)}
                  className="px-2 py-1 rounded-lg border border-black bg-white hover:bg-primary/50 text-[10px] font-bold text-black text-left transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Voice Mic + Typed Input Controls */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!textInput.trim()) return;
              const q = textInput;
              setTextInput("");
              void handleSendQuery(q);
            }}
            className="p-2.5 bg-white border-t-2 border-black flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={handleToggleVoiceSession}
              aria-label={isActiveVoice ? "Stop voice input" : "Start voice input"}
              title={
                isElevenLabsPrimary
                  ? conversation.status === "connected"
                    ? "End ElevenLabs Voice Session"
                    : "Start ElevenLabs Voice Session"
                  : isListeningFallback
                  ? "Stop Listening"
                  : "Speak Question (Web Speech API)"
              }
              className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg border-2 border-black flex items-center justify-center gap-1 font-heading font-black text-[10px] uppercase cursor-pointer shrink-0 transition-all ${
                isActiveVoice
                  ? "bg-brutal-red text-white animate-pulse"
                  : "bg-primary hover:bg-yellow-400 text-black"
              }`}
            >
              {isActiveVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Ask about watchlist, tranches..."
              className="flex-1 min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border-2 border-black bg-white text-xs text-black focus:outline-none focus:ring-2 focus:ring-primary"
            />

            <button
              type="submit"
              disabled={!textInput.trim()}
              aria-label="Send question"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg border-2 border-black bg-black text-white hover:bg-neutral-800 disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Neo-Brutalist Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="btn-brutal min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-black bg-primary hover:bg-yellow-400 text-black shadow-brutal flex items-center gap-2 font-heading font-black text-xs uppercase cursor-pointer"
      >
        <span
          className={`w-2.5 h-2.5 rounded-full border border-black shrink-0 ${
            isActiveVoice
              ? "bg-red-500 animate-ping"
              : isElevenLabsPrimary
              ? "bg-emerald-500"
              : "bg-sky-500"
          }`}
        />
        <Radio className="w-4 h-4 text-black shrink-0" />
        <span>{isOpen ? "HIDE VOICE" : "VOICE LEDGER"}</span>
      </button>
    </div>
  );
}

export function VoiceAssistant() {
  const pathname = usePathname();

  // Never render on /auth or /login
  if (pathname === "/auth" || pathname === "/login") {
    return null;
  }

  return (
    <ConversationProvider>
      <VoiceAssistantInner />
    </ConversationProvider>
  );
}
