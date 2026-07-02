import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  Trash2,
  MessageSquare,
  Clock,
  Calendar,
  Sparkles,
  ChevronDown,
  Info,
  Layers,
  HelpCircle
} from "lucide-react";

// Types
type AssistantState = "IDLE" | "ACTIVATING" | "LISTENING" | "THINKING" | "SPEAKING";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: Date;
  isCustomCard?: "time" | "date" | "help" | "none";
}

export default function App() {
  const [state, setState] = useState<AssistantState>("IDLE");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hello boss! I am Navneet AI, your Siri-like assistant. Tap the glowing orb or say 'hello' to start.",
      timestamp: new Date(),
    },
  ]);
  const [textInput, setTextInput] = useState("");
  const [isSpeechEnabled, setIsSpeechEnabled] = useState(true);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>("");
  const [showHistory, setShowHistory] = useState(true);
  const [activeSpeechText, setActiveSpeechText] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const recognitionRef = useRef<any>(null);
  const synthesisRef = useRef<SpeechSynthesis | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const isTransitioningRef = useRef(false);

  // Initialize Speech Synthesis and populate voices
  useEffect(() => {
    if (typeof window !== "undefined") {
      synthesisRef.current = window.speechSynthesis;
      const loadVoices = () => {
        if (synthesisRef.current) {
          const allVoices = synthesisRef.current.getVoices();
          // Filter to English voices for best Siri-like experience
          const englishVoices = allVoices.filter(v => v.lang.startsWith("en"));
          setVoices(englishVoices.length > 0 ? englishVoices : allVoices);

          // Default to a premium sounding English voice if possible
          const preferred = englishVoices.find(v => 
            v.name.includes("Google") || v.name.includes("Natural") || v.name.includes("Apple")
          ) || englishVoices[0] || allVoices[0];
          
          if (preferred) {
            setSelectedVoiceName(preferred.name);
          }
        }
      };

      loadVoices();
      if (window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = loadVoices;
      }
    }
  }, []);

  // Initialize Web Speech Recognition
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = "en-US";

        rec.onstart = () => {
          setState("LISTENING");
          setSpeechError(null);
        };

        rec.onresult = (event: any) => {
          const resultText = event.results[0][0].transcript;
          if (resultText && resultText.trim()) {
            handleUserCommand(resultText);
          }
        };

        rec.onerror = (event: any) => {
          console.error("Speech recognition error:", event.error);
          if (event.error === "not-allowed") {
            setSpeechError("Microphone permission denied. Please enable microphone or type below.");
          } else if (event.error === "no-speech") {
            setSpeechError("No speech detected. Try again, boss!");
          } else {
            setSpeechError(`Speech error: ${event.error}`);
          }
          setState("IDLE");
        };

        rec.onend = () => {
          // If we are still in listening state and haven't transitioned, go back to IDLE
          setState(prev => (prev === "LISTENING" ? "IDLE" : prev));
        };

        recognitionRef.current = rec;
      } else {
        console.warn("SpeechRecognition is not supported in this browser.");
      }
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {
          console.error(e);
        }
      }
      if (synthesisRef.current) {
        synthesisRef.current.cancel();
      }
    };
  }, [selectedVoiceName, isSpeechEnabled]);

  // Scroll to bottom on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Handle Speech Output helper
  const speakText = (text: string, onEndCallback?: () => void) => {
    setActiveSpeechText(text);
    if (!isSpeechEnabled || !synthesisRef.current) {
      if (onEndCallback) setTimeout(onEndCallback, 1000);
      return;
    }

    synthesisRef.current.cancel(); // Stop any current speech
    const utterance = new SpeechSynthesisUtterance(text);
    
    if (selectedVoiceName) {
      const voice = voices.find(v => v.name === selectedVoiceName);
      if (voice) utterance.voice = voice;
    }

    utterance.onend = () => {
      setActiveSpeechText("");
      if (onEndCallback) onEndCallback();
    };

    utterance.onerror = (e) => {
      console.error("SpeechSynthesis error:", e);
      setActiveSpeechText("");
      if (onEndCallback) onEndCallback();
    };

    synthesisRef.current.speak(utterance);
  };

  // Toggle/Activate Assistant from the Orb
  const handleOrbClick = () => {
    if (isTransitioningRef.current) return;

    if (state === "IDLE") {
      isTransitioningRef.current = true;
      setState("ACTIVATING");
      setSpeechError(null);

      // Play/Speak activation text: "Yes boss, I am listening"
      const activationText = "Yes boss, I am listening";
      
      // Instantly show the activation text in the subtitle
      setActiveSpeechText(activationText);

      speakText(activationText, () => {
        isTransitioningRef.current = false;
        // Start listening
        if (recognitionRef.current) {
          try {
            recognitionRef.current.start();
          } catch (e) {
            console.error("Error starting recognition:", e);
            setState("IDLE");
          }
        } else {
          setSpeechError("Speech recognition is not supported on this browser. Please type below, boss!");
          setState("IDLE");
        }
      });
    } else if (state === "LISTENING") {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          console.error(e);
        }
      }
      setState("IDLE");
    } else if (state === "SPEAKING" || state === "ACTIVATING") {
      if (synthesisRef.current) {
        synthesisRef.current.cancel();
      }
      setActiveSpeechText("");
      setState("IDLE");
    } else if (state === "THINKING") {
      setState("IDLE");
    }
  };

  // Central Command handler
  const handleUserCommand = async (command: string) => {
    if (!command.trim()) return;

    // Save user message to log
    const userMessageId = `user-${Date.now()}`;
    const userMsg: Message = {
      id: userMessageId,
      role: "user",
      text: command,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setState("THINKING");
    setSpeechError(null);

    const lowerCommand = command.toLowerCase().trim();

    // Siri-like instant offline/local actions
    if (lowerCommand.includes("what time") || lowerCommand === "time" || lowerCommand.includes("current time")) {
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const reply = `The current time is ${timeStr}, boss.`;
      
      setTimeout(() => {
        setMessages(prev => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            text: reply,
            timestamp: new Date(),
            isCustomCard: "time",
          },
        ]);
        setState("SPEAKING");
        speakText(reply, () => setState("IDLE"));
      }, 600);
      return;
    }

    if (lowerCommand.includes("date") || lowerCommand.includes("today's date") || lowerCommand === "date today") {
      const now = new Date();
      const dateStr = now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const reply = `Today is ${dateStr}, boss.`;

      setTimeout(() => {
        setMessages(prev => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            text: reply,
            timestamp: new Date(),
            isCustomCard: "date",
          },
        ]);
        setState("SPEAKING");
        speakText(reply, () => setState("IDLE"));
      }, 600);
      return;
    }

    if (lowerCommand === "help" || lowerCommand === "what can you do" || lowerCommand === "features") {
      const reply = "I can assist you with answers, local date/time, tell stories, and speak directly to you, boss!";
      setTimeout(() => {
        setMessages(prev => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            text: reply,
            timestamp: new Date(),
            isCustomCard: "help",
          },
        ]);
        setState("SPEAKING");
        speakText(reply, () => setState("IDLE"));
      }, 600);
      return;
    }

    if (lowerCommand === "who are you" || lowerCommand.includes("your name")) {
      const reply = "I am Navneet AI, your personal Siri-style voice assistant. Powered by Gemini, boss!";
      setTimeout(() => {
        setMessages(prev => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            text: reply,
            timestamp: new Date(),
          },
        ]);
        setState("SPEAKING");
        speakText(reply, () => setState("IDLE"));
      }, 600);
      return;
    }

    if (lowerCommand.includes("better than siri") || lowerCommand.includes("vs siri")) {
      const reply = "Siri is wonderful, but does she greet you with 'Yes boss, I am listening'? I think I win this one!";
      setTimeout(() => {
        setMessages(prev => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            text: reply,
            timestamp: new Date(),
          },
        ]);
        setState("SPEAKING");
        speakText(reply, () => setState("IDLE"));
      }, 600);
      return;
    }

    // Default: forward to the secure Gemini API backend
    try {
      // Map current messages to lightweight history (limit to last 8 messages to prevent token limits)
      const lightHistory = messages
        .slice(-8)
        .map(m => ({ role: m.role, text: m.text }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: command,
          history: lightHistory,
        }),
      });

      if (!res.ok) {
        throw new Error("Server responded with error status");
      }

      const data = await res.json();
      const reply = data.text;

      setMessages(prev => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: reply,
          timestamp: new Date(),
        },
      ]);

      setState("SPEAKING");
      speakText(reply, () => {
        setState("IDLE");
      });
    } catch (err: any) {
      console.error("Error communicating with Gemini backend:", err);
      const errorReply = "Sorry boss, my database link fluctuated. Please try again.";
      setMessages(prev => [
        ...prev,
        {
          id: `assistant-err-${Date.now()}`,
          role: "assistant",
          text: errorReply,
          timestamp: new Date(),
        },
      ]);
      setState("SPEAKING");
      speakText(errorReply, () => setState("IDLE"));
    }
  };

  // Submit typed query
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const query = textInput;
    setTextInput("");
    handleUserCommand(query);
  };

  // Trigger quick suggestions
  const triggerSuggestion = (text: string) => {
    handleUserCommand(text);
  };

  const clearChat = () => {
    setMessages([
      {
        id: "cleared-welcome",
        role: "assistant",
        text: "Inbox cleared, boss! Ready for your commands.",
        timestamp: new Date(),
      },
    ]);
  };

  // State-specific styles/colors for the interactive Orb
  const getOrbGradient = () => {
    switch (state) {
      case "ACTIVATING":
        return "from-purple-500 via-violet-600 to-indigo-700";
      case "LISTENING":
        return "from-cyan-400 via-teal-500 to-emerald-600";
      case "THINKING":
        return "from-fuchsia-500 via-pink-600 to-orange-500";
      case "SPEAKING":
        return "from-blue-500 via-indigo-600 to-purple-600";
      case "IDLE":
      default:
        return "from-indigo-600 via-violet-600 to-purple-700";
    }
  };

  const getOrbShadow = () => {
    switch (state) {
      case "ACTIVATING":
        return "shadow-purple-500/50";
      case "LISTENING":
        return "shadow-cyan-500/50";
      case "THINKING":
        return "shadow-pink-500/50";
      case "SPEAKING":
        return "shadow-indigo-500/50";
      case "IDLE":
      default:
        return "shadow-violet-500/30";
    }
  };

  return (
    <div id="main-root" className="min-h-screen bg-zinc-950 text-white flex flex-col relative overflow-hidden select-none font-sans">
      
      {/* Glow Effect Background from Elegant Dark Theme */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-0">
        <div className="w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[120px]"></div>
        <div className="w-[300px] h-[300px] bg-purple-600/15 rounded-full blur-[100px] -mt-24 -ml-24"></div>
      </div>

      {/* Elegant Dark - Status Bar / Header */}
      <header id="header" className="w-full border-b border-zinc-900 bg-zinc-950/60 backdrop-blur-md px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-4 text-xs tracking-widest text-zinc-400">
          <span className="font-semibold text-white">NAVNEET AI v2.4</span>
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse"></span>
          <span>SECURE LINK ACTIVE</span>
          <span className="hidden sm:inline opacity-30">|</span>
          <span className="hidden sm:inline font-mono text-[11px] text-zinc-500">EMAIL: aawaraengineer09@gmail.com</span>
        </div>

        {/* Header Right Controls */}
        <div className="flex items-center space-x-3">
          {/* Live digital status clock from Elegant Dark */}
          <div className="font-mono text-xs tracking-wider text-zinc-400 bg-zinc-900 px-3 py-1.5 rounded-full border border-zinc-800/80 mr-1">
            {currentTime || "10:42:15 AM"}
          </div>

          {/* Voices Selection Dropdown */}
          {voices.length > 0 && (
            <div className="relative flex items-center">
              <select
                id="voice-select"
                value={selectedVoiceName}
                onChange={(e) => setSelectedVoiceName(e.target.value)}
                className="appearance-none bg-zinc-900 hover:bg-zinc-800 text-[11px] text-zinc-300 px-3 py-1.5 pr-8 rounded-full border border-zinc-800 focus:outline-none cursor-pointer transition-all"
              >
                {voices.map((voice) => (
                  <option key={voice.name} value={voice.name} className="bg-zinc-950 text-zinc-200">
                    {voice.name.replace("Microsoft", "").replace("Google", "").trim()} ({voice.lang})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-zinc-500 absolute right-3 pointer-events-none" />
            </div>
          )}

          {/* Sound toggle button */}
          <button
            id="sound-toggle"
            onClick={() => setIsSpeechEnabled(!isSpeechEnabled)}
            className={`p-2 rounded-full border transition-all ${
              isSpeechEnabled
                ? "bg-blue-600/15 border-blue-500/20 text-blue-400 hover:bg-blue-600/25"
                : "bg-zinc-900 border-zinc-850 text-zinc-500 hover:bg-zinc-800"
            }`}
            title={isSpeechEnabled ? "Mute Voice Response" : "Unmute Voice Response"}
          >
            {isSpeechEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Body Content - Two Column Layout */}
      <main id="main-content" className="flex-1 flex flex-col lg:flex-row max-w-7xl w-full mx-auto p-4 md:p-8 gap-8 z-10 relative overflow-hidden">
        
        {/* Left Side: Siri Orbital Interface & Bento suggestions */}
        <div className="flex-1 flex flex-col justify-between p-2 relative min-h-[500px]">
          
          {/* Main AI Hub with Central Orb */}
          <div className="flex-1 flex flex-col items-center justify-center py-6">
            
            {/* Elegant Ringed Orb Visualization */}
            <div className="relative w-72 h-72 flex items-center justify-center my-6">
              {/* Outer static borders from Elegant Design mockup */}
              <div className="absolute inset-0 border border-white/10 rounded-full scale-110"></div>
              <div className="absolute inset-0 border border-white/5 rounded-full scale-125"></div>
              
              {/* Concentric pulsating rings when listening/speaking */}
              {state === "LISTENING" && (
                <>
                  <div className="absolute w-80 h-80 rounded-full bg-cyan-500/5 animate-ripple-1" />
                  <div className="absolute w-80 h-80 rounded-full bg-cyan-500/10 animate-ripple-2" />
                </>
              )}
              {state === "SPEAKING" && (
                <>
                  <div className="absolute w-76 h-76 rounded-full bg-blue-500/5 animate-ripple-1" />
                  <div className="absolute w-76 h-76 rounded-full bg-purple-500/5 animate-ripple-2" />
                </>
              )}

              {/* Glowing Orb Main Core with Gradient Crossbeams */}
              <button
                id="assistant-orb"
                onClick={handleOrbClick}
                className={`w-52 h-52 rounded-full bg-gradient-to-tr ${getOrbGradient()} ${getOrbShadow()} shadow-[0_0_50px_rgba(37,99,235,0.4)] flex items-center justify-center overflow-hidden transition-all duration-700 transform hover:scale-105 active:scale-95 cursor-pointer relative ${
                  state === "LISTENING" ? "animate-orb-listening" :
                  state === "THINKING" ? "animate-orb-thinking" :
                  state === "SPEAKING" ? "animate-pulse" : "animate-orb-breathing"
                }`}
              >
                {/* Light beam crossing shine lines from Elegant Dark Design */}
                <div className="w-full h-1 bg-white/20 blur-[2px] absolute rotate-45 pointer-events-none"></div>
                <div className="w-full h-1 bg-white/20 blur-[2px] absolute -rotate-45 pointer-events-none"></div>
                
                {/* Center Core Indicator Symbol */}
                <div className="text-white drop-shadow relative z-10">
                  {state === "LISTENING" ? (
                    <Mic className="w-14 h-14 animate-bounce text-white" />
                  ) : state === "THINKING" ? (
                    <Sparkles className="w-14 h-14 animate-pulse text-white" />
                  ) : state === "SPEAKING" ? (
                    <Volume2 className="w-14 h-14 animate-pulse text-white" />
                  ) : (
                    <Mic className="w-14 h-14 opacity-95 hover:opacity-100 text-white" />
                  )}
                </div>
              </button>
            </div>

            {/* Response Caption Text styled like "Yes boss, I am listening" in Elegant Dark */}
            <div className="mt-8 text-center space-y-3 max-w-xl px-4 min-h-[100px] flex flex-col items-center justify-center">
              <AnimatePresence mode="wait">
                {activeSpeechText ? (
                  <motion.h1
                    key="caption"
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -15 }}
                    transition={{ duration: 0.3 }}
                    className="text-3xl md:text-4xl font-light tracking-tight text-white leading-tight"
                  >
                    &ldquo;{activeSpeechText}&rdquo;
                  </motion.h1>
                ) : state === "LISTENING" ? (
                  <motion.h1
                    key="listening-status"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-4xl font-light tracking-tight text-cyan-400"
                  >
                    "I am listening, boss..."
                  </motion.h1>
                ) : state === "THINKING" ? (
                  <motion.div
                    key="thinking-status"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center space-y-3"
                  >
                    <h1 className="text-3xl font-light tracking-tight text-purple-400">Consulting Gemini Node...</h1>
                    <div className="flex space-x-2 items-center justify-center">
                      <div className="w-2 h-2 rounded-full bg-blue-500 animate-bounce" style={{ animationDelay: "0ms" }} />
                      <div className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: "150ms" }} />
                      <div className="w-2 h-2 rounded-full bg-purple-500 animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle-status"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="space-y-2"
                  >
                    <h1 className="text-4xl font-light tracking-tight text-white">
                      "Yes boss, I am listening"
                    </h1>
                    <p className="text-zinc-500 text-base">
                      Your personal assistant is ready for instructions. Tap orb or say Hello.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Custom micro errors */}
              {speechError && (
                <div className="mt-2 px-3 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
                  {speechError}
                </div>
              )}
            </div>

          </div>

          {/* Bento-Style Suggestion Interface Cards from Elegant Dark */}
          <div className="w-full max-w-3xl mx-auto mb-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              {/* Productivity Card => schedule (Date) */}
              <div
                onClick={() => triggerSuggestion("What is today's date?")}
                className="bg-zinc-900/40 border border-zinc-900 hover:border-zinc-800 p-5 rounded-3xl hover:bg-zinc-900/80 transition-all cursor-pointer group flex items-center gap-4"
              >
                <div className="w-10 h-10 rounded-full bg-blue-900/20 flex items-center justify-center text-blue-400 font-bold group-hover:scale-105 transition-transform">
                  📅
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-zinc-500 mb-0.5">PRODUCTIVITY</p>
                  <p className="text-sm text-zinc-200 font-medium">"Review my schedule today"</p>
                </div>
              </div>

              {/* Utility Card => time */}
              <div
                onClick={() => triggerSuggestion("What is the current time?")}
                className="bg-zinc-900/40 border border-zinc-900 hover:border-zinc-800 p-5 rounded-3xl hover:bg-zinc-900/80 transition-all cursor-pointer group flex items-center gap-4"
              >
                <div className="w-10 h-10 rounded-full bg-indigo-900/20 flex items-center justify-center text-indigo-400 font-bold group-hover:scale-105 transition-transform">
                  🕒
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-zinc-500 mb-0.5">SYSTEM TIMER</p>
                  <p className="text-sm text-zinc-200 font-medium">"What time is it?"</p>
                </div>
              </div>

              {/* Entertainment Card => joke */}
              <div
                onClick={() => triggerSuggestion("Tell me a clever joke")}
                className="bg-zinc-900/40 border border-zinc-900 hover:border-zinc-800 p-5 rounded-3xl hover:bg-zinc-900/80 transition-all cursor-pointer group flex items-center gap-4"
              >
                <div className="w-10 h-10 rounded-full bg-purple-900/20 flex items-center justify-center text-purple-400 font-bold group-hover:scale-105 transition-transform">
                  🎭
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-zinc-500 mb-0.5">MEDIA & FUN</p>
                  <p className="text-sm text-zinc-200 font-medium">"Tell me a clever joke"</p>
                </div>
              </div>

              {/* Smart home or bio info card => identity */}
              <div
                onClick={() => triggerSuggestion("Who are you?")}
                className="bg-zinc-900/40 border border-zinc-900 hover:border-zinc-800 p-5 rounded-3xl hover:bg-zinc-900/80 transition-all cursor-pointer group flex items-center gap-4"
              >
                <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-400 font-bold group-hover:scale-105 transition-transform">
                  🤖
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-zinc-500 mb-0.5">CORE AGENT</p>
                  <p className="text-sm text-zinc-200 font-medium">"Who is Navneet AI?"</p>
                </div>
              </div>

            </div>
          </div>

        </div>

        {/* Right Side: Elegant Dark Siri Transcript log panel */}
        <div className="w-full lg:w-[420px] bg-zinc-900/45 border border-zinc-900 backdrop-blur-md rounded-3xl flex flex-col z-10 overflow-hidden shadow-2xl">
          
          {/* Header */}
          <div className="p-4 border-b border-zinc-900/80 flex items-center justify-between bg-zinc-950/80">
            <div className="flex items-center space-x-2.5">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
              <span className="text-xs font-mono font-semibold tracking-wider uppercase text-zinc-300">Transcript Node</span>
            </div>
            <button
              id="clear-log"
              onClick={clearChat}
              className="p-1.5 text-zinc-500 hover:text-white transition-colors rounded hover:bg-zinc-800"
              title="Reset Conversation Logs"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Messages list */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-zinc-950/20">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                <span className="text-[10px] font-mono text-zinc-600 mb-1 px-1">
                  {msg.role === "user" ? "YOU (BOSS)" : "NAVNEET AI"}
                </span>

                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                  msg.role === "user"
                    ? "bg-blue-600 text-white rounded-tr-none"
                    : "bg-zinc-900/80 border border-zinc-800 text-zinc-100 rounded-tl-none"
                }`}>
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                </div>

                {/* Micro custom interactive widgets inside logs */}
                {msg.isCustomCard && msg.isCustomCard !== "none" && (
                  <div className="mt-2 w-full max-w-[85%]">
                    {msg.isCustomCard === "time" && (
                      <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 flex items-center space-x-4 shadow-sm">
                        <Clock className="w-6 h-6 text-blue-400" />
                        <div>
                          <div className="text-xl font-bold font-mono tracking-tight text-white">
                            {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-zinc-500 font-mono">System clock</div>
                        </div>
                      </div>
                    )}

                    {msg.isCustomCard === "date" && (
                      <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 flex items-center space-x-4 shadow-sm">
                        <Calendar className="w-6 h-6 text-purple-400" />
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-zinc-500 font-mono">Gregorian Node</div>
                        </div>
                      </div>
                    )}

                    {msg.isCustomCard === "help" && (
                      <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-2 shadow-sm text-xs text-zinc-300">
                        <div className="font-semibold text-white flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 text-blue-400" /> Commands you can test:
                        </div>
                        <ul className="space-y-1 list-disc pl-4 font-mono text-[10px] text-zinc-400">
                          <li>"Review today's date"</li>
                          <li>"What is the system time?"</li>
                          <li>"Tell me a clever joke"</li>
                          <li>"Who are you?"</li>
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <span className="text-[9px] text-zinc-600 mt-1 px-1">
                  {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Form manual query search input matching the Elegant Dark Input structure */}
          <form onSubmit={handleManualSubmit} className="p-4 border-t border-zinc-900 bg-zinc-950 flex items-center gap-3">
            <div className="relative flex-1">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                </svg>
              </div>
              <input
                id="manual-input"
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type a command or ask me anything..."
                disabled={state === "THINKING" || state === "ACTIVATING"}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-full py-3.5 pl-11 pr-20 text-sm focus:outline-none focus:border-blue-500/50 placeholder-zinc-600 text-white disabled:opacity-50 transition-all"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 hidden sm:flex items-center gap-1.5 px-2 py-1 bg-zinc-800 rounded-full text-[10px] font-medium text-zinc-500 pointer-events-none">
                <span>Enter</span>
              </div>
            </div>

            <button
              id="submit-query"
              type="submit"
              disabled={!textInput.trim() || state === "THINKING" || state === "ACTIVATING"}
              className="p-3.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:hover:bg-blue-600 transition-colors flex items-center justify-center cursor-pointer shadow-md"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

        </div>

      </main>

      {/* Elegant Dark - Footer */}
      <footer className="w-full text-center py-4 border-t border-zinc-900 bg-zinc-950 text-zinc-600 text-[11px] font-mono z-20">
        Navneet AI Voice Hub &bull; Activated by &ldquo;Yes boss, I am listening&rdquo; &bull; Powered by Gemini
      </footer>
    </div>
  );
}
