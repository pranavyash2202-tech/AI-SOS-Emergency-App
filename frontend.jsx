import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import { getFirestore, addDoc, collection, serverTimestamp } from "firebase/firestore";
import {
  Siren,
  MapPin,
  Users,
  Settings,
  Mic,
  Video,
  X,
  Check,
  ChevronRight,
  Bell,
  Plus,
  Building2,
  ShieldPlus,
  PhoneCall,
  MessageSquareText,
  Navigation2,
  Clock,
  Home as HomeIcon,
  Trash2,
  Cpu,
  Zap,
  Activity,
  AlertTriangle,
  Volume2,
  Eye,
  ShieldAlert,
  Sliders,
  BatteryCharging,
  Radio,
  Lock,
  HeartPulse,
  Timer,
  Sparkles,
  ShieldCheck,
  Compass,
  FileText,
  Layers,
  Wifi,
} from "lucide-react";

// --- Design Palette ---
const INK = "#070A0E";
const CARD = "#111720";
const CARD_2 = "#17202B";
const HAIR = "#222D39";
const RED = "#FF3B30";
const RED_DIM = "#3D1412";
const AMBER = "#FF9500";
const AMBER_DIM = "#3D270A";
const GREEN = "#34C759";
const GREEN_DIM = "#0F3318";
const CYAN = "#00E5FF";
const CYAN_DIM = "#053B47";
const PURPLE = "#AF52DE";
const PURPLE_DIM = "#2A1238";
const TXT = "#F2F5F8";
const MUTE = "#8E99A6";
const FAINT = "#4B5563";

// --- Local Demo Data + Firebase ---
// Keep personal contacts local for the college prototype.
// Emergency incident records are saved to Firestore when Firebase env values are present.
const contactsSeed = [
  { id: 2, name: "Atraiu", rel: "Family", phone: "8436925418", priority: "High" },
  { id: 3, name: "Srishti", rel: "Partner", phone: "8017403441", priority: "High" },
  { id: 4, name: "Jiya Patel", rel: "Friend", phone: "9687958984", priority: "Standard" },
];

// Official India emergency helplines used by the prototype.
const helplines = [
  { id: 1, name: "Integrated Emergency", number: "112", description: "Police, fire, medical and other emergency response", tone: RED },
  { id: 2, name: "Police", number: "100", description: "Police emergency helpline", tone: CYAN },
  { id: 3, name: "Ambulance", number: "102", description: "National Ambulance Service", tone: GREEN },
  { id: 4, name: "Fire & Rescue", number: "101", description: "Fire emergency helpline", tone: AMBER },
  { id: 5, name: "Women Helpline", number: "181", description: "Women support helpline", tone: PURPLE },
  { id: 6, name: "Child Helpline", number: "1098", description: "Child emergency support", tone: CYAN },
  { id: 7, name: "Cyber Crime", number: "1930", description: "National cyber crime helpline", tone: AMBER },
  { id: 8, name: "Road Accident", number: "1073", description: "Road accident assistance", tone: RED },
];

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const firebaseConfigured = Object.values(firebaseConfig).every(Boolean);
const firebaseApp = firebaseConfigured ? initializeApp(firebaseConfig) : null;
const firebaseAuth = firebaseApp ? getAuth(firebaseApp) : null;
const db = firebaseApp ? getFirestore(firebaseApp) : null;

async function saveEmergencyEvent({ triggerSource, threatScore, audioLevel, maxG, bpm, loc }) {
  if (!db || !firebaseAuth) return { saved: false, reason: "Firebase is not configured" };

  const currentUser = firebaseAuth.currentUser;
  if (!currentUser || currentUser.isAnonymous) {
    return { saved: false, reason: "A signed-in account is required" };
  }

  try {
    const docRef = await addDoc(collection(db, "emergency_events"), {
      userId: currentUser.uid,
      userEmail: currentUser.email || null,
      eventType: "SOS",
      triggerSource: triggerSource || "Manual SOS",
      status: "active",
      threatScore,
      audioLevel,
      maxG,
      bpm,
      latitude: loc?.lat ?? null,
      longitude: loc?.lng ?? null,
      locationAccuracy: loc?.accuracy ?? null,
      createdAt: serverTimestamp(),
    });
    console.log("Firebase emergency event saved:", docRef.id);
    return { saved: true, id: docRef.id };
  } catch (error) {
    console.error("Firebase emergency event save failed:", error);
    return { saved: false, reason: error?.message || "Firestore error" };
  }
}

// --- Custom AI / Sensor Hooks ---

// 1. Live GPS Hook with Adaptive Frequency
function useLiveLocation(powerSaveMode = false) {
  const [loc, setLoc] = useState(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("error");
      setError("GPS not supported");
      return;
    }
    setStatus("locating");
    const options = {
      enableHighAccuracy: !powerSaveMode,
      maximumAge: powerSaveMode ? 10000 : 2000,
      timeout: 15000,
    };
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setLoc({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed || 0,
          ts: Date.now(),
        });
        setStatus("active");
        setError("");
      },
      (err) => {
        setStatus("error");
        setError(err.message || "Location permission denied");
      },
      options
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [powerSaveMode]);

  return { loc, status, error };
}

// 2. AI Audio Screaming, Keyword NLP & Spectrum Monitor
function useAIAudioMonitor(enabled, onTriggerTriggered) {
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [keywordDetected, setKeywordDetected] = useState(null);
  const [audioStatus, setAudioStatus] = useState("idle");
  const [audioError, setAudioError] = useState("");
  const [audioRequest, setAudioRequest] = useState(0);

  // Keep the latest trigger callback without restarting the microphone
  // whenever the app changes screens.
  const triggerRef = useRef(onTriggerTriggered);

  useEffect(() => {
    triggerRef.current = onTriggerTriggered;
  }, [onTriggerTriggered]);

  useEffect(() => {
    if (!enabled) {
      setAudioStatus("disabled");
      setAudioLevel(0);
      return;
    }

    let audioCtx = null;
    let analyser = null;
    let microphone = null;
    let stream = null;
    let animId = null;
    let recognition = null;
    let stopped = false;

    const stopEverything = () => {
      stopped = true;

      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }

      if (recognition) {
        try {
          recognition.onend = null;
          recognition.abort();
        } catch (e) {}
        recognition = null;
      }

      if (microphone) {
        try { microphone.disconnect(); } catch (e) {}
        microphone = null;
      }

      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }

      if (audioCtx) {
        try { audioCtx.close(); } catch (e) {}
        audioCtx = null;
      }
    };

    async function initAudio() {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("Microphone access is not available in this browser or context.");
        }

        setAudioStatus("requesting");
        setAudioError("");

        // Request microphone permission explicitly.
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });

        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) {
          throw new Error("Web Audio API is not supported in this browser.");
        }

        audioCtx = new AudioContextClass();
        if (audioCtx.state === "suspended") {
          try { await audioCtx.resume(); } catch (e) {
            console.warn("AudioContext resume was blocked:", e);
          }
        }

        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.75;
        microphone = audioCtx.createMediaStreamSource(stream);
        microphone.connect(analyser);

        // Time-domain RMS is more reliable for a live microphone meter than
        // averaging FFT bins, which can look almost flat for speech.
        const dataArray = new Uint8Array(analyser.fftSize);

        const checkVolume = () => {
          if (stopped || !analyser) return;

          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;

          for (let i = 0; i < dataArray.length; i++) {
            const sample = (dataArray[i] - 128) / 128;
            sumSquares += sample * sample;
          }

          const rms = Math.sqrt(sumSquares / dataArray.length);
          const normalized = Math.min(100, Math.round(rms * 260));

          setAudioLevel(normalized);
          setAudioStatus("active");

          if (normalized > 88) {
            triggerRef.current("Acoustic Anomaly: High Decibel Scream");
          }

          animId = requestAnimationFrame(checkVolume);
        };

        checkVolume();
      } catch (e) {
        const name = e?.name || "UnknownError";
        let message = e?.message || "Microphone access failed.";

        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          message = "Microphone permission was denied. Allow microphone access for this site and press Enable Microphone again.";
        } else if (name === "NotFoundError") {
          message = "No microphone was found. Connect a microphone and try again.";
        } else if (name === "NotReadableError") {
          message = "The microphone is already being used by another application.";
        } else if (name === "SecurityError") {
          message = "The browser blocked microphone access for security reasons.";
        }

        setAudioStatus("error");
        setAudioError(message);
        setAudioLevel(0);
        console.error("AEGIS microphone initialization failed:", { name, message, error: e });
      }
    }

    initAudio();

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onresult = (event) => {
        let currentText = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentText += event.results[i][0].transcript;
        }
        setTranscript(currentText);

        const dangerKeywords = ["help me", "help", "stop", "emergency", "police", "back off", "code red"];
        const lower = currentText.toLowerCase();

        for (const word of dangerKeywords) {
          if (lower.includes(word)) {
            setKeywordDetected(word);
            triggerRef.current(`NLP Voice Trigger: "${word}"`);
            break;
          }
        }
      };

      recognition.onerror = (event) => {
        console.warn("Speech recognition error:", event.error);
      };

      recognition.onend = () => {
        if (!stopped && enabled && recognition) {
          try { recognition.start(); } catch (e) {}
        }
      };

      try {
        recognition.start();
      } catch (err) {
        console.warn("Speech recognition could not start:", err);
      }
    } else {
      console.warn("SpeechRecognition is not supported in this browser. Microphone level monitoring still works.");
    }

    return stopEverything;
  }, [enabled, audioRequest]);

  // This is called from a real button click so the user can retry the
  // permission request if Chrome/Edge previously blocked it.
  const requestAudioAccess = useCallback(() => {
    if (!enabled) {
      setAudioError("Turn on AI monitoring first.");
      return;
    }
    setAudioError("");
    setAudioRequest((value) => value + 1);
  }, [enabled]);

  return {
    audioLevel,
    transcript,
    keywordDetected,
    audioStatus,
    audioError,
    requestAudioAccess,
  };
}

// 3. Sensor Acceleration & Fall/Crash Classifier
function useAISensorAnomaly(enabled, onTriggerTriggered) {
  const [maxG, setMaxG] = useState(1.0);
  const [lastPattern, setLastPattern] = useState("Nominal motion");

  useEffect(() => {
    if (!enabled) return;
    let freeFallDetected = false;
    let freeFallTimer = null;

    const handleMotion = (event) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;

      const x = acc.x || 0;
      const y = acc.y || 0;
      const z = acc.z || 0;

      const gVector = Math.sqrt(x * x + y * y + z * z) / 9.81;
      if (gVector > maxG) setMaxG(parseFloat(gVector.toFixed(2)));

      if (gVector < 0.25) {
        freeFallDetected = true;
        clearTimeout(freeFallTimer);
        freeFallTimer = setTimeout(() => {
          freeFallDetected = false;
        }, 1200);
      }

      if (freeFallDetected && gVector > 2.8) {
        freeFallDetected = false;
        setLastPattern("High-G Impact after Free Fall");
        onTriggerTriggered("IMU Classifier: Hard Fall/Impact Detected");
      }
    };

    if (window.DeviceMotionEvent) {
      window.addEventListener("devicemotion", handleMotion);
    }
    return () => {
      if (window.DeviceMotionEvent) window.removeEventListener("devicemotion", handleMotion);
      clearTimeout(freeFallTimer);
    };
  }, [enabled, maxG, onTriggerTriggered]);

  const simulateImpact = () => {
    setLastPattern("Simulated High-G Collision");
    onTriggerTriggered("SIMULATED: Hard Impact Vector");
  };

  return { maxG, lastPattern, simulateImpact };
}

// 4. Biometric PPG Stress & Pulse Monitor Hook
function useAIPulseMonitor(enabled, onTriggerTriggered) {
  const [bpm, setBpm] = useState(72);
  const [stressLevel, setStressLevel] = useState("Normal");

  useEffect(() => {
    if (!enabled) return;
    const interval = setInterval(() => {
      setBpm((prev) => {
        const variation = Math.floor(Math.random() * 5) - 2;
        const next = Math.max(60, Math.min(160, prev + variation));
        if (next > 135) {
          setStressLevel("Extreme Panic");
          onTriggerTriggered("Biometric ML: Severe Tachycardia / Panic Pulse Spike");
        } else if (next > 105) {
          setStressLevel("Elevated Stress");
        } else {
          setStressLevel("Normal");
        }
        return next;
      });
    }, 3000);

    return () => clearInterval(interval);
  }, [enabled, onTriggerTriggered]);

  const triggerPanicPulse = () => {
    setBpm(142);
    setStressLevel("Extreme Panic");
    onTriggerTriggered("BIOMETRIC SIMULATION: Cardiac Panic Anomaly");
  };

  return { bpm, stressLevel, triggerPanicPulse };
}

// 5. Predictive AI Dead-Man's Walk Switch Hook
function useAIDeadManSwitch(onTriggerTriggered) {
  const [active, setActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    if (!active || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setActive(false);
          onTriggerTriggered("Dead-Man's Switch: Check-in Expiry");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [active, timeLeft, onTriggerTriggered]);

  const startSwitch = (minutes) => {
    setTimeLeft(minutes * 60);
    setActive(true);
  };

  const checkIn = () => {
    setActive(false);
    setTimeLeft(0);
  };

  return { active, timeLeft, startSwitch, checkIn };
}

// --- Helper Functions ---
function formatCoords(lat, lng) {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}°${ns}, ${Math.abs(lng).toFixed(4)}°${ew}`;
}

function formatTimer(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// --- Reusable Modern UI Components ---

function StatusPill({ tone, children }) {
  const map = {
    red: { bg: RED_DIM, fg: "#FF8079", brd: "#6B221D" },
    amber: { bg: AMBER_DIM, fg: "#FFCB70", brd: "#6B4910" },
    green: { bg: GREEN_DIM, fg: "#6EE7B7", brd: "#16593A" },
    cyan: { bg: CYAN_DIM, fg: "#70F3FF", brd: "#0B6B7C" },
    purple: { bg: PURPLE_DIM, fg: "#E1A6FF", brd: "#51216B" },
    mute: { bg: CARD_2, fg: MUTE, brd: HAIR },
  };
  const s = map[tone] || map.mute;
  return (
    <span
      style={{
        background: s.bg,
        color: s.fg,
        border: `0.5px solid ${s.brd}`,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: "0.05em",
        textTransform: "uppercase",
        padding: "3px 10px",
        borderRadius: 999,
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
      }}
    >
      {children}
    </span>
  );
}

function TopBar({ title, tone = "mute", statusLabel }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px 8px" }}>
      <div>
        <div style={{ fontSize: 10, color: CYAN, letterSpacing: "0.15em", textTransform: "uppercase", fontWeight: 800, display: "flex", alignItems: "center", gap: 5 }}>
          <Cpu size={13} color={CYAN} /> AI SOS EMERGENCY APP
        </div>
        <div style={{ fontSize: 19, fontWeight: 800, color: TXT, letterSpacing: "-0.02em" }}>{title}</div>
      </div>
      {statusLabel && <StatusPill tone={tone}>{statusLabel}</StatusPill>}
    </div>
  );
}

function AudioWaveform({ level }) {
  const bars = [20, 40, 70, 90, 60, 30, 80, 100, 50, 20];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 2, height: 16 }}>
      {bars.map((heightFactor, idx) => {
        const activeHeight = Math.max(3, (level / 100) * heightFactor * 0.16);
        return (
          <div
            key={idx}
            style={{
              width: 3,
              height: `${activeHeight}px`,
              borderRadius: 2,
              background: level > 75 ? RED : level > 40 ? AMBER : CYAN,
              transition: "height 0.1s ease",
            }}
          />
        );
      })}
    </div>
  );
}

function RadarButton({ onTrigger, threatScore }) {
  return (
    <div style={{ position: "relative", width: 220, height: 220, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <span className="ring ring-a" />
      <span className="ring ring-b" />
      <span className="ring ring-c" />
      <button
        onClick={onTrigger}
        aria-label="Trigger SOS Emergency"
        style={{
          position: "relative",
          zIndex: 2,
          width: 145,
          height: 145,
          borderRadius: "50%",
          background: `radial-gradient(circle at 35% 30%, #FF6B60 0%, ${RED} 60%, #991B12 100%)`,
          border: "none",
          color: "#fff",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          cursor: "pointer",
          boxShadow: `0 0 ${25 + threatScore / 2}px rgba(255,59,48,${0.3 + threatScore / 150})`,
          transition: "transform 0.15s ease",
        }}
      >
        <Siren size={36} strokeWidth={2.2} />
        <span style={{ fontSize: 17, fontWeight: 900, letterSpacing: "0.06em" }}>SOS</span>
        <span style={{ fontSize: 9, opacity: 0.85, textTransform: "uppercase", letterSpacing: "0.1em" }}>Press / Trigger</span>
      </button>
      <style>{`
        .ring { position: absolute; border-radius: 50%; border: 1px solid rgba(255,59,48,0.4); animation: pulseRing 3s cubic-bezier(0.2,0.6,0.4,1) infinite; }
        .ring-a { width: 145px; height: 145px; animation-delay: 0s; }
        .ring-b { width: 145px; height: 145px; animation-delay: 1s; }
        .ring-c { width: 145px; height: 145px; animation-delay: 2s; }
        @keyframes pulseRing {
          0% { transform: scale(1); opacity: 0.7; }
          100% { transform: scale(1.65); opacity: 0; }
        }
      `}</style>
    </div>
  );
}

// --- Location Card (No Google Maps dependency) ---
function LocationCard({ powerSave }) {
  const { loc, status, error } = useLiveLocation(powerSave);
  const [copied, setCopied] = useState(false);

  const coordinateText = loc ? `${loc.lat.toFixed(6)}, ${loc.lng.toFixed(6)}` : "Location unavailable";

  const copyLocation = async () => {
    if (!loc) return;
    try {
      await navigator.clipboard.writeText(coordinateText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch (e) {
      console.error("Copy location failed", e);
    }
  };

  const shareLocation = async () => {
    if (!loc) return;
    const text = `AEGIS emergency location: ${coordinateText} (accuracy ±${Math.round(loc.accuracy)}m)`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "AEGIS Emergency Location", text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }
    } catch (e) {
      // User cancelled native share; no action needed.
    }
  };

  return (
    <div style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 16, padding: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <MapPin size={16} color={status === "active" ? GREEN : AMBER} />
          <div>
            <div style={{ fontSize: 12, color: TXT, fontWeight: 800 }}>Current Location</div>
            <div style={{ fontSize: 9.5, color: MUTE }}>GPS coordinates only · no Google Maps</div>
          </div>
        </div>
        <span style={{ fontSize: 9, fontWeight: 800, color: status === "active" ? GREEN : AMBER, textTransform: "uppercase" }}>
          {status === "active" ? (powerSave ? "Eco GPS" : "GPS Active") : status}
        </span>
      </div>

      <div style={{ background: "#0B1017", border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "14px 12px", textAlign: "center" }}>
        <div style={{ fontFamily: "monospace", fontSize: 14, color: loc ? CYAN : FAINT, fontWeight: 800 }}>{coordinateText}</div>
        <div style={{ fontSize: 10, color: MUTE, marginTop: 5 }}>
          {loc ? `Accuracy ±${Math.round(loc.accuracy)}m` : error || "Requesting location permission..."}
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 9 }}>
        <button disabled={!loc} onClick={copyLocation} style={{ flex: 1, background: CARD_2, border: `0.5px solid ${HAIR}`, color: loc ? TXT : FAINT, borderRadius: 8, padding: "8px 6px", fontSize: 10.5, fontWeight: 700, cursor: loc ? "pointer" : "not-allowed" }}>
          {copied ? "Copied" : "Copy Coordinates"}
        </button>
        <button disabled={!loc} onClick={shareLocation} style={{ flex: 1, background: CYAN_DIM, border: `0.5px solid ${CYAN}`, color: loc ? CYAN : FAINT, borderRadius: 8, padding: "8px 6px", fontSize: 10.5, fontWeight: 700, cursor: loc ? "pointer" : "not-allowed" }}>
          Share Location
        </button>
      </div>
    </div>
  );
}

// --- Interactive Modals ---

// 1. Optical Computer Vision Modal
function VisionDetectorModal({ onClose, onTrigger }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [motionDetected, setMotionDetected] = useState(false);
  const [lensOccluded, setLensOccluded] = useState(false);

  useEffect(() => {
    let stream;
    let animId;
    let prevFrame = null;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch (err) {
        console.warn("Camera restricted");
      }
    }
    startCamera();

    const processFrame = () => {
      if (videoRef.current && canvasRef.current && videoRef.current.readyState === 4) {
        const ctx = canvasRef.current.getContext("2d");
        ctx.drawImage(videoRef.current, 0, 0, 80, 60);
        const imgData = ctx.getImageData(0, 0, 80, 60);
        const data = imgData.data;

        let totalBrightness = 0;
        let diff = 0;

        for (let i = 0; i < data.length; i += 4) {
          const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
          totalBrightness += avg;
          if (prevFrame) {
            diff += Math.abs(avg - prevFrame[i]);
          }
        }

        const avgBrightness = totalBrightness / (data.length / 4);
        setLensOccluded(avgBrightness < 10);

        if (prevFrame && diff > 170000) {
          setMotionDetected(true);
        } else {
          setMotionDetected(false);
        }
        prevFrame = new Uint8ClampedArray(data);
      }
      animId = requestAnimationFrame(processFrame);
    };

    animId = requestAnimationFrame(processFrame);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 30, background: "rgba(5,7,10,0.96)", padding: 20, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: CYAN, display: "flex", alignItems: "center", gap: 6 }}>
          <Eye size={16} /> Computer Vision Optical Matrix
        </span>
        <button onClick={onClose} style={{ background: "transparent", border: "none", color: TXT, cursor: "pointer" }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ position: "relative", width: "100%", height: 230, borderRadius: 16, overflow: "hidden", border: `1px solid ${HAIR}`, background: "#000" }}>
        <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        <canvas ref={canvasRef} width="80" height="60" style={{ display: "none" }} />
        <div style={{ position: "absolute", inset: 0, border: motionDetected ? `2px solid ${RED}` : `1px solid ${CYAN}`, transition: "border 0.2s" }} />

        <div style={{ position: "absolute", bottom: 10, left: 10, background: "rgba(0,0,0,0.75)", padding: "5px 10px", borderRadius: 8, fontSize: 11, color: TXT }}>
          {motionDetected ? "⚠️ Rapid Optical Shift / Intruder Detection" : lensOccluded ? "🙈 Lens Occlusion / Pocket Mode" : "Scanning optical depth..."}
        </div>
      </div>

      <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8, fontSize: 12, color: MUTE }}>
        <div style={{ display: "flex", justifyContent: "space-between", background: CARD, padding: 12, borderRadius: 10 }}>
          <span>Optical Frame Variance:</span>
          <span style={{ color: motionDetected ? RED : GREEN, fontWeight: 700 }}>{motionDetected ? "ANOMALOUS" : "STABLE"}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", background: CARD, padding: 12, borderRadius: 10 }}>
          <span>Lens Line of Sight:</span>
          <span style={{ color: lensOccluded ? AMBER : GREEN, fontWeight: 700 }}>{lensOccluded ? "OBSTRUCTED" : "CLEAR"}</span>
        </div>
      </div>

      <button
        onClick={() => {
          onTrigger("Optical Spatial Threat Detected");
          onClose();
        }}
        style={{ marginTop: "auto", background: RED, color: "#fff", border: "none", padding: "13px 0", borderRadius: 12, fontWeight: 800, cursor: "pointer" }}
      >
        Simulate Optical Threat Trigger
      </button>
    </div>
  );
}

// 2. AI Voice Escort Fake Call Modal
function AIFakeCallModal({ onClose }) {
  const [callState, setCallState] = useState("ringing");
  const aiSpeech = "Hey! I am just 1 minute away with 2 guys. Stay where you are, I can see you now.";

  const speakText = (text) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = 1.0;
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  const acceptCall = () => {
    setCallState("connected");
    speakText(aiSpeech);
  };

  const rejectCall = () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    onClose();
  };

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 40, background: "#070A0E", padding: 24, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ textAlign: "center", marginTop: 40 }}>
        <div style={{ width: 84, height: 84, borderRadius: "50%", background: CARD_2, border: `1px solid ${CYAN}`, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
          <Users size={38} color={CYAN} />
        </div>
        <div style={{ fontSize: 22, fontWeight: 800, color: TXT }}>Marcus (Guardian Escort)</div>
        <div style={{ fontSize: 13, color: CYAN, marginTop: 4 }}>{callState === "ringing" ? "Incoming Security Deterrent Call..." : "00:18 · Dynamic AI Audio Line"}</div>
      </div>

      {callState === "connected" && (
        <div style={{ background: CARD, border: `0.5px solid ${CYAN_DIM}`, padding: 16, borderRadius: 14, textAlign: "center", maxWidth: 290 }}>
          <div style={{ fontSize: 10, color: CYAN, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>AI Audio Deterrent Stream</div>
          <div style={{ fontSize: 13, color: TXT, fontStyle: "italic" }}>&ldquo;{aiSpeech}&rdquo;</div>
        </div>
      )}

      {callState === "ringing" ? (
        <div style={{ display: "flex", gap: 40, marginBottom: 40 }}>
          <button onClick={rejectCall} style={{ width: 64, height: 64, borderRadius: "50%", background: RED, border: "none", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
            <X size={28} />
          </button>
          <button onClick={acceptCall} style={{ width: 64, height: 64, borderRadius: "50%", background: GREEN, border: "none", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
            <PhoneCall size={28} />
          </button>
        </div>
      ) : (
        <button onClick={rejectCall} style={{ width: "100%", background: RED, color: "#fff", border: "none", padding: "14px 0", borderRadius: 14, fontWeight: 800, cursor: "pointer", marginBottom: 20 }}>
          End Call
        </button>
      )}
    </div>
  );
}

// 3. Duress PIN Disarm Modal
function DuressPinModal({ onConfirmDuress, onCancelReal }) {
  const [pin, setPin] = useState("");

  const handleNum = (num) => {
    if (pin.length < 4) {
      const next = pin + num;
      setPin(next);
      if (next.length === 4) {
        if (next === "0000") {
          onConfirmDuress();
        } else {
          onCancelReal();
        }
      }
    }
  };

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 50, background: "rgba(7,10,14,0.98)", padding: 24, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      <div style={{ textAlign: "center", marginBottom: 20 }}>
        <Lock size={34} color={AMBER} />
        <div style={{ fontSize: 17, fontWeight: 800, color: TXT, marginTop: 10 }}>Disarm Safety System</div>
        <div style={{ fontSize: 12, color: MUTE, marginTop: 4, maxWidth: 230 }}>Enter 4-digit PIN. Coercion Duress Code ('0000') dispatches covert help.</div>
      </div>

      <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} style={{ width: 14, height: 14, borderRadius: "50%", border: `1px solid ${HAIR}`, background: pin.length > idx ? CYAN : "transparent" }} />
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, width: 220 }}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, "C", 0, "⌫"].map((btn) => (
          <button
            key={btn}
            onClick={() => {
              if (btn === "C") setPin("");
              else if (btn === "⌫") setPin(pin.slice(0, -1));
              else handleNum(String(btn));
            }}
            style={{ height: 50, borderRadius: 12, background: CARD, border: `0.5px solid ${HAIR}`, color: TXT, fontSize: 18, fontWeight: 700, cursor: "pointer" }}
          >
            {btn}
          </button>
        ))}
      </div>
    </div>
  );
}

// 4. Biometric PPG Pulse Scanner Modal
function PPGPulseModal({ bpm, stressLevel, onTriggerPanic, onClose }) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 30, background: "rgba(7,10,14,0.96)", padding: 20, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: RED, display: "flex", alignItems: "center", gap: 6 }}>
          <HeartPulse size={18} /> Biometric Panic PPG Monitor
        </span>
        <button onClick={onClose} style={{ background: "transparent", border: "none", color: TXT, cursor: "pointer" }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ background: CARD, border: `0.5px solid ${RED_DIM}`, borderRadius: 16, padding: 20, textAlign: "center", marginBottom: 16 }}>
        <div style={{ fontSize: 11, color: MUTE, textTransform: "uppercase", letterSpacing: "0.1em" }}>Optical Heart Rate (BPM)</div>
        <div style={{ fontSize: 52, fontWeight: 900, color: bpm > 120 ? RED : GREEN, margin: "8px 0" }}>
          {bpm} <span style={{ fontSize: 16, color: MUTE, fontWeight: 400 }}>bpm</span>
        </div>
        <StatusPill tone={bpm > 120 ? "red" : "green"}>{stressLevel}</StatusPill>
      </div>

      <div style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 14, padding: 14, fontSize: 12, color: MUTE, lineHeight: 1.5 }}>
        Uses camera/optical sensor photoplethysmography to measure heart rate jitter and panic tachycardia in real-time.
      </div>

      <button onClick={onTriggerPanic} style={{ marginTop: "auto", background: RED, color: "#fff", border: "none", padding: "14px 0", borderRadius: 12, fontWeight: 800, cursor: "pointer" }}>
        Simulate Severe Panic Pulse Trigger
      </button>
    </div>
  );
}

// 5. Dead-Man's Walk Switch Modal
function DeadManModal({ active, timeLeft, onStart, onCheckIn, onClose }) {
  const [mins, setMins] = useState(15);

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 30, background: "rgba(7,10,14,0.96)", padding: 20, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: PURPLE, display: "flex", alignItems: "center", gap: 6 }}>
          <Timer size={18} /> AI Dead-Man's Walk Escort Switch
        </span>
        <button onClick={onClose} style={{ background: "transparent", border: "none", color: TXT, cursor: "pointer" }}>
          <X size={18} />
        </button>
      </div>

      {active ? (
        <div style={{ textAlign: "center", margin: "auto 0" }}>
          <div style={{ fontSize: 11, color: PURPLE, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Check-in Required Before Expiry</div>
          <div style={{ fontSize: 60, fontFamily: "monospace", fontWeight: 900, color: PURPLE }}>{formatTimer(timeLeft)}</div>
          <p style={{ fontSize: 12, color: MUTE, marginTop: 12 }}>If you don't check in before the timer hits zero, an SOS dispatch is automatically sent.</p>
          <button onClick={onCheckIn} style={{ marginTop: 24, background: GREEN, color: "#fff", border: "none", padding: "14px 28px", borderRadius: 999, fontWeight: 800, cursor: "pointer" }}>
            I am Safe · Check In
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16, margin: "auto 0" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: TXT }}>Set Walk Duration</div>
            <div style={{ fontSize: 12, color: MUTE, marginTop: 4 }}>How long will you be walking alone?</div>
          </div>

          <div style={{ display: "flex", justifyContent: "center", gap: 12 }}>
            {[5, 15, 30, 45].map((m) => (
              <button
                key={m}
                onClick={() => setMins(m)}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  background: mins === m ? PURPLE : CARD,
                  color: mins === m ? "#fff" : MUTE,
                  border: `0.5px solid ${mins === m ? PURPLE : HAIR}`,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {m}m
              </button>
            ))}
          </div>

          <button onClick={() => onStart(mins)} style={{ background: PURPLE, color: "#fff", border: "none", padding: "14px 0", borderRadius: 12, fontWeight: 800, cursor: "pointer" }}>
            Arm Escort Timer ({mins} min)
          </button>
        </div>
      )}
    </div>
  );
}

// 6. Voice Assistant AI Overlay Modal
function VoiceAssistantModal({ onClose, onCommand }) {
  const [listening, setListening] = useState(true);
  const [spokenText, setSpokenText] = useState("Listening for command...");

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 45, background: "rgba(7,10,14,0.96)", padding: 24, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 70, height: 70, borderRadius: "50%", background: CYAN_DIM, border: `1.5px solid ${CYAN}`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
        <Sparkles size={32} color={CYAN} />
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color: TXT, textAlign: "center" }}>Aegis Voice Intent AI</div>
      <div style={{ fontSize: 12, color: MUTE, marginTop: 6, textAlign: "center", maxWidth: 240 }}>&ldquo;{spokenText}&rdquo;</div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", marginTop: 30 }}>
        <button onClick={() => onCommand("TRIGGER_SOS")} style={{ background: RED_DIM, border: `0.5px solid ${RED}`, color: "#FF8079", padding: 12, borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
          Command: "Trigger Emergency SOS"
        </button>
        <button onClick={() => onCommand("FAKE_CALL")} style={{ background: CARD, border: `0.5px solid ${HAIR}`, color: CYAN, padding: 12, borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
          Command: "Call Fake Friend"
        </button>
        <button onClick={() => onCommand("SAFE_ROUTE")} style={{ background: CARD, border: `0.5px solid ${HAIR}`, color: GREEN, padding: 12, borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
          Command: "Find Nearest Safe Haven"
        </button>
      </div>

      <button onClick={onClose} style={{ marginTop: 24, background: "transparent", border: "none", color: MUTE, fontSize: 12, cursor: "pointer" }}>
        Close Voice Overlay
      </button>
    </div>
  );
}

// --- Authentication Screen ---
function LoginScreen() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!firebaseAuth) {
      setError("Firebase is not configured. Check your VITE_FIREBASE_* values.");
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Enter your email and password.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "login") {
        await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      } else {
        await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      }
    } catch (err) {
      const messages = {
        "auth/invalid-credential": "Incorrect email or password.",
        "auth/invalid-login-credentials": "Incorrect email or password.",
        "auth/user-not-found": "No account was found with this email.",
        "auth/wrong-password": "Incorrect email or password.",
        "auth/email-already-in-use": "An account already exists with this email.",
        "auth/invalid-email": "Enter a valid email address.",
        "auth/weak-password": "Use a stronger password.",
        "auth/too-many-requests": "Too many attempts. Please try again later.",
        "auth/network-request-failed": "Network error. Check your internet connection.",
      };
      setError(messages[err?.code] || "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setError("");
    setMessage("");

    if (!firebaseAuth) {
      setError("Firebase is not configured.");
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Enter your email first, then tap Forgot password.");
      return;
    }

    try {
      await sendPasswordResetEmail(firebaseAuth, cleanEmail);
      setMessage("Password reset email sent. Check your inbox.");
    } catch (err) {
      const messages = {
        "auth/user-not-found": "No account was found with this email.",
        "auth/invalid-email": "Enter a valid email address.",
        "auth/network-request-failed": "Network error. Check your internet connection.",
      };
      setError(messages[err?.code] || "Could not send the reset email. Please check the address.");
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "radial-gradient(circle at top, #10212B 0%, #040608 45%, #020304 100%)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" }}>
      <form onSubmit={handleSubmit} style={{ width: 360, maxWidth: "100%", background: INK, border: `1px solid ${HAIR}`, borderRadius: 28, padding: 24, boxShadow: "0 30px 80px rgba(0,0,0,0.75)" }}>
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <div style={{ width: 64, height: 64, margin: "0 auto 14px", borderRadius: 20, background: RED_DIM, border: `1px solid ${RED}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <ShieldCheck size={34} color={RED} />
          </div>
          <div style={{ fontSize: 10, color: CYAN, letterSpacing: "0.18em", fontWeight: 900 }}>AEGIS SECURITY SYSTEM</div>
          <div style={{ fontSize: 25, color: TXT, fontWeight: 900, marginTop: 5 }}>{mode === "login" ? "Welcome Back" : "Create Account"}</div>
          <div style={{ fontSize: 11, color: MUTE, marginTop: 6 }}>{mode === "login" ? "Sign in to access your emergency dashboard." : "Create a secure account for your AEGIS profile."}</div>
        </div>

        <label style={{ display: "block", fontSize: 10.5, color: MUTE, fontWeight: 700, marginBottom: 6 }}>EMAIL</label>
        <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={{ width: "100%", boxSizing: "border-box", background: CARD, border: `1px solid ${HAIR}`, color: TXT, borderRadius: 10, padding: "12px 11px", outline: "none", marginBottom: 12 }} />

        <label style={{ display: "block", fontSize: 10.5, color: MUTE, fontWeight: 700, marginBottom: 6 }}>PASSWORD</label>
        <input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" style={{ width: "100%", boxSizing: "border-box", background: CARD, border: `1px solid ${HAIR}`, color: TXT, borderRadius: 10, padding: "12px 11px", outline: "none" }} />

        {error && <div style={{ marginTop: 12, background: RED_DIM, border: `0.5px solid ${RED}`, color: "#FFB3AE", borderRadius: 9, padding: "9px 10px", fontSize: 10.5, lineHeight: 1.4 }}>{error}</div>}
        {message && <div style={{ marginTop: 12, background: GREEN_DIM, border: `0.5px solid ${GREEN}`, color: "#9AF0C2", borderRadius: 9, padding: "9px 10px", fontSize: 10.5, lineHeight: 1.4 }}>{message}</div>}

        <button type="submit" disabled={busy} style={{ width: "100%", marginTop: 16, background: busy ? CARD_2 : RED, color: "#fff", border: "none", borderRadius: 11, padding: "12px 0", fontWeight: 900, cursor: busy ? "wait" : "pointer" }}>{busy ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}</button>

        {mode === "login" && <button type="button" onClick={handleReset} style={{ width: "100%", marginTop: 9, background: "transparent", color: CYAN, border: "none", padding: "8px 0", fontSize: 10.5, fontWeight: 700, cursor: "pointer" }}>Forgot password?</button>}

        <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "16px 0", color: FAINT, fontSize: 9 }}>
          <div style={{ height: 1, flex: 1, background: HAIR }} />
          <span>FIREBASE EMAIL AUTH</span>
          <div style={{ height: 1, flex: 1, background: HAIR }} />
        </div>

        <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); setMessage(""); }} style={{ width: "100%", background: CARD, border: `0.5px solid ${HAIR}`, color: TXT, borderRadius: 11, padding: "11px 0", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>{mode === "login" ? "Create a new account" : "I already have an account"}</button>
      </form>
    </div>
  );
}

// --- Primary Screens ---

function HomeScreen({ setScreen, threatScore, audioLevel, maxG, bpm, onSimulateFall, openVision, openFakeCall, openPPG, openDeadMan, openVoice }) {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      <TopBar title="AI as Guardian" tone={threatScore > 50 ? "red" : "cyan"} statusLabel={`Threat: ${threatScore}%`} />

      {/* AI Intelligence Live Scoreboard */}
      <div style={{ padding: "0 20px", marginBottom: 6 }}>
        <div style={{ background: CARD, border: `0.5px solid ${CYAN_DIM}`, borderRadius: 14, padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Activity size={18} color={CYAN} />
            <div>
              <div style={{ fontSize: 11, color: TXT, fontWeight: 700 }}>Multi-Factor Sensor Matrix</div>
              <div style={{ fontSize: 10, color: MUTE, marginTop: 1 }}>
                Acoustic: {audioLevel}% · G-Force: {maxG}g · Pulse: {bpm} bpm
              </div>
            </div>
          </div>
          <AudioWaveform level={audioLevel} />
        </div>
      </div>

      {/* Central Radar SOS Button */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "8px 20px 4px" }}>
        <RadarButton onTrigger={() => setScreen("countdown")} threatScore={threatScore} />
        <p style={{ fontSize: 11.5, color: MUTE, marginTop: 10, textAlign: "center", maxWidth: 270, lineHeight: 1.4 }}>
          Say <span style={{ color: TXT, fontWeight: 700 }}>&ldquo;help me&rdquo;</span>, scream, or hold SOS to alert emergency contacts.
        </p>
      </div>

      {/* Security AI Tools Grid */}
      <div style={{ padding: "8px 20px 4px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          <button onClick={openFakeCall} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, cursor: "pointer" }}>
            <PhoneCall size={16} color={CYAN} />
            <span style={{ fontSize: 10, color: MUTE, fontWeight: 600 }}>Fake Call</span>
          </button>
          <button onClick={openVision} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, cursor: "pointer" }}>
            <Eye size={16} color={CYAN} />
            <span style={{ fontSize: 10, color: MUTE, fontWeight: 600 }}>Vision AI</span>
          </button>
          <button onClick={openPPG} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, cursor: "pointer" }}>
            <HeartPulse size={16} color={RED} />
            <span style={{ fontSize: 10, color: MUTE, fontWeight: 600 }}>PPG Pulse</span>
          </button>
          <button onClick={openDeadMan} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, cursor: "pointer" }}>
            <Timer size={16} color={PURPLE} />
            <span style={{ fontSize: 10, color: MUTE, fontWeight: 600 }}>Escort Switch</span>
          </button>
          <button onClick={openVoice} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, cursor: "pointer" }}>
            <Sparkles size={16} color={AMBER} />
            <span style={{ fontSize: 10, color: MUTE, fontWeight: 600 }}>Voice AI</span>
          </button>
          <button onClick={onSimulateFall} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, cursor: "pointer" }}>
            <AlertTriangle size={16} color={AMBER} />
            <span style={{ fontSize: 10, color: MUTE, fontWeight: 600 }}>Test Impact</span>
          </button>
        </div>
      </div>

      {/* On-Device Neural Status Card */}
      <div style={{ padding: "8px 20px" }}>
        <div style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 30, height: 30, borderRadius: 8, background: GREEN_DIM, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <ShieldPlus size={16} color={GREEN} />
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: TXT, fontWeight: 700 }}>On-Device Zero-Latency Engine</div>
              <div style={{ fontSize: 9.5, color: MUTE }}>NLP, Decibel, Heart Rate & Motion ML active</div>
            </div>
          </div>
          <ChevronRight size={14} color={FAINT} />
        </div>
      </div>
    </div>
  );
}

function CountdownScreen({ setScreen, triggerReason, openDuress }) {
  const [n, setN] = useState(5);
  const firedRef = useRef(false);

  useEffect(() => {
    if (n <= 0) {
      if (!firedRef.current) {
        firedRef.current = true;
        setScreen("active");
      }
      return;
    }
    const t = setTimeout(() => setN((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [n, setScreen]);

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
      <StatusPill tone="amber">AI Emergency Alert Triggered</StatusPill>
      {triggerReason && <div style={{ fontSize: 11, color: AMBER, marginTop: 8, fontWeight: 700 }}>Cause: {triggerReason}</div>}

      <div style={{ fontFamily: "monospace", fontSize: 84, fontWeight: 900, color: AMBER, margin: "14px 0 2px", lineHeight: 1 }}>{n}</div>

      <p style={{ fontSize: 12.5, color: MUTE, maxWidth: 260, lineHeight: 1.5, marginBottom: 24 }}>
        Dispatching telemetry report & location to {contactsSeed.length} emergency contacts in {n}s.
      </p>

      <button
        onClick={openDuress}
        style={{ background: "transparent", border: `1.5px solid ${HAIR}`, color: TXT, fontSize: 13, fontWeight: 700, padding: "12px 28px", borderRadius: 999, cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}
      >
        <X size={16} /> Disarm / Cancel Alert
      </button>
    </div>
  );
}

function ActiveScreen({ setScreen, elapsed, aiSummary, duressActive, powerSave, threatScore, audioLevel, maxG, bpm, triggerReason }) {
  const mins = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const secs = String(elapsed % 60).padStart(2, "0");
  const { loc } = useLiveLocation(powerSave);
  const [sent, setSent] = useState({});
  const [firebaseState, setFirebaseState] = useState("saving");
  const saveAttempted = useRef(false);

  const fullPayload = `${aiSummary} Location: ${loc ? `${loc.lat.toFixed(6)}, ${loc.lng.toFixed(6)}` : "Acquiring..."}`;

  useEffect(() => {
    if (saveAttempted.current) return;

    const persist = () => {
      if (saveAttempted.current) return;
      saveAttempted.current = true;
      saveEmergencyEvent({ triggerSource: triggerReason, threatScore, audioLevel, maxG, bpm, loc }).then((result) => {
        setFirebaseState(result.saved ? "saved" : "local");
      });
    };

    // Give the browser a few seconds to obtain GPS before saving the incident.
    if (loc) {
      persist();
      return;
    }

    const timer = setTimeout(persist, 5000);
    return () => clearTimeout(timer);
  }, [loc, triggerReason, threatScore, audioLevel, maxG, bpm]);

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      <TopBar title={duressActive ? "Covert Alert Active" : "SOS Broadcast Dispatched"} tone="red" statusLabel={duressActive ? "Silent Mode" : "Live Emergency"} />

      <div style={{ padding: "0 20px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: RED_DIM, border: "0.5px solid #6B221D", borderRadius: 12, padding: "10px 14px", marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Clock size={14} color="#FF8079" />
            <span style={{ fontSize: 12, color: "#FF8079", fontWeight: 700 }}>Distress Duration</span>
          </div>
          <span style={{ fontFamily: "monospace", fontSize: 15, color: "#FFD3D0", fontWeight: 800 }}>
            {mins}:{secs}
          </span>
        </div>

        {/* Encrypted Telemetry Report */}
        <div style={{ background: CARD, border: `0.5px solid ${CYAN_DIM}`, borderRadius: 12, padding: "10px 12px", marginBottom: 10 }}>
          <div style={{ fontSize: 10, color: CYAN, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4, display: "flex", alignItems: "center", gap: 4 }}>
            <Cpu size={12} /> AI Telemetry Incident Snapshot
          </div>
          <div style={{ fontSize: 11, color: TXT, lineHeight: 1.4 }}>{aiSummary}</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, fontSize: 9.5, color: firebaseState === "saved" ? GREEN : MUTE }}>
          <Wifi size={12} />
          {firebaseState === "saved" ? "Incident record saved to Firebase Firestore" : firebaseState === "local" ? "Demo mode: Firebase not configured" : "Saving incident record..."}
        </div>

        <LocationCard powerSave={powerSave} />

        <div style={{ marginTop: 10, marginBottom: 6, fontSize: 10, color: FAINT, letterSpacing: "0.08em", textTransform: "uppercase" }}>One-Tap Emergency SMS Dispatch</div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 140, overflowY: "auto" }}>
          {contactsSeed.map((c) => (
            <div key={c.id} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 10, padding: "8px 12px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 12.5, color: TXT, fontWeight: 700 }}>{c.name}</div>
                <div style={{ fontSize: 10.5, color: MUTE }}>{c.rel}</div>
              </div>
              <a
                href={`sms:${c.phone}?body=${encodeURIComponent(fullPayload)}`}
                onClick={() => setSent((s) => ({ ...s, [c.id]: true }))}
                style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "#fff", background: RED, padding: "6px 10px", borderRadius: 6, textDecoration: "none" }}
              >
                {sent[c.id] ? <Check size={12} /> : <MessageSquareText size={12} />} Text SMS
              </a>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: "auto", padding: "10px 20px 6px" }}>
        <button onClick={() => setScreen("home")} style={{ width: "100%", background: TXT, color: INK, fontSize: 14, fontWeight: 800, border: "none", borderRadius: 12, padding: "12px 0", cursor: "pointer" }}>
          I am Safe · End Emergency
        </button>
      </div>
    </div>
  );
}

// 7. Emergency Resources Screen
function NearbyScreen() {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", overflowY: "auto" }}>
      <TopBar title="Emergency Resources" />
      <div style={{ padding: "0 20px 16px" }}>
        <LocationCard powerSave={false} />

        <div style={{ marginTop: 12, fontSize: 11, color: RED, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", display: "flex", alignItems: "center", gap: 5 }}>
          <Siren size={14} color={RED} /> Official Emergency Helplines
        </div>

        <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 7 }}>
          {helplines.map((h) => (
            <div key={h.id} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 11, padding: "9px 10px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: `${h.tone}18`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <PhoneCall size={15} color={h.tone} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: TXT, fontWeight: 800 }}>{h.name}</div>
                  <div style={{ fontSize: 9.5, color: MUTE, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{h.description}</div>
                </div>
              </div>
              <a href={`tel:${h.number}`} style={{ flexShrink: 0, marginLeft: 8, background: h.tone, color: "#fff", textDecoration: "none", borderRadius: 7, padding: "6px 9px", fontSize: 11, fontWeight: 900 }}>
                {h.number}
              </a>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 10, background: AMBER_DIM, border: `0.5px solid ${AMBER}`, borderRadius: 10, padding: "9px 10px", fontSize: 9.5, color: "#FFD69A", lineHeight: 1.4 }}>
          In a real emergency, use the appropriate official emergency service directly. AEGIS is a college-project prototype.
        </div>
      </div>
    </div>
  );
}

function ContactsScreen() {
  const [list, setList] = useState(contactsSeed);
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      <TopBar title="Emergency Contacts" />
      <div style={{ padding: "0 20px", flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
          {list.map((c) => (
            <div key={c.id} style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "10px 12px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: "50%", background: CARD_2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: CYAN }}>{c.name[0]}</div>
                <div>
                  <div style={{ fontSize: 13, color: TXT, fontWeight: 700 }}>{c.name}</div>
                  <div style={{ fontSize: 11, color: MUTE }}>
                    {c.rel} · {c.phone}
                  </div>
                </div>
              </div>
              <button onClick={() => setList(list.filter((x) => x.id !== c.id))} style={{ background: "transparent", border: "none", cursor: "pointer" }}>
                <Trash2 size={16} color={FAINT} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SettingsScreen({ powerSave, setPowerSave, aiArmed, setAiArmed, audioStatus, audioError, requestAudioAccess, user, onLogout }) {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      <TopBar title="AI Core Engine Settings" />
      <div style={{ padding: "0 20px", display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
        <div style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Mic size={16} color={CYAN} />
            <div>
              <div style={{ fontSize: 12.5, color: TXT, fontWeight: 700 }}>NLP Voice Keyword Detection</div>
              <div style={{ fontSize: 10.5, color: MUTE }}>Triggers on "help me", "police", "code red"</div>
            </div>
          </div>
          <input type="checkbox" checked={aiArmed} onChange={(e) => setAiArmed(e.target.checked)} />
        </div>

        <div style={{ background: CARD, border: `0.5px solid ${audioStatus === "active" ? GREEN : audioStatus === "error" ? RED : HAIR}`, borderRadius: 12, padding: "12px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <Volume2 size={16} color={audioStatus === "active" ? GREEN : audioStatus === "error" ? RED : AMBER} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, color: TXT, fontWeight: 700 }}>Microphone Access</div>
                <div style={{ fontSize: 10.5, color: MUTE }}>
                  {audioStatus === "active" ? "Microphone is live · audio level monitoring active" : audioStatus === "requesting" ? "Requesting microphone permission..." : audioStatus === "error" ? audioError : "Microphone is not active"}
                </div>
              </div>
            </div>
            {audioStatus !== "active" && aiArmed && (
              <button onClick={requestAudioAccess} style={{ flexShrink: 0, background: CYAN, color: INK, border: "none", borderRadius: 8, padding: "7px 9px", fontSize: 10, fontWeight: 900, cursor: "pointer" }}>
                Enable Mic
              </button>
            )}
          </div>
        </div>

        <div style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BatteryCharging size={16} color={GREEN} />
            <div>
              <div style={{ fontSize: 12.5, color: TXT, fontWeight: 700 }}>Adaptive Eco-Power Mode</div>
              <div style={{ fontSize: 10.5, color: MUTE }}>Throttles GPS polling when battery low</div>
            </div>
          </div>
          <input type="checkbox" checked={powerSave} onChange={(e) => setPowerSave(e.target.checked)} />
        </div>

        <div style={{ background: CARD, border: `0.5px solid ${HAIR}`, borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Lock size={16} color={AMBER} />
            <div>
              <div style={{ fontSize: 12.5, color: TXT, fontWeight: 700 }}>Coercion Duress PIN</div>
              <div style={{ fontSize: 10.5, color: MUTE }}>Silent Disarm Code active ('0000')</div>
            </div>
          </div>
          <span style={{ fontSize: 11, color: AMBER, fontWeight: 700 }}>Active</span>
        </div>

        <div style={{ background: CARD, border: `0.5px solid ${CYAN_DIM}`, borderRadius: 12, padding: "12px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, color: TXT, fontWeight: 800 }}>Signed-in Account</div>
              <div style={{ fontSize: 10.5, color: MUTE, marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user?.email || "Authenticated user"}</div>
            </div>
            <ShieldCheck size={18} color={GREEN} />
          </div>
          <button onClick={onLogout} style={{ width: "100%", marginTop: 10, background: RED_DIM, border: `0.5px solid ${RED}`, color: "#FFB3AE", borderRadius: 9, padding: "9px 0", fontSize: 10.5, fontWeight: 800, cursor: "pointer" }}>Sign Out</button>
        </div>

        <div style={{ background: CARD, border: `0.5px solid ${firebaseConfigured ? GREEN_DIM : HAIR}`, borderRadius: 12, padding: "11px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <Wifi size={15} color={firebaseConfigured ? GREEN : AMBER} />
            <div>
              <div style={{ fontSize: 12, color: TXT, fontWeight: 800 }}>Firebase Data Layer</div>
              <div style={{ fontSize: 10, color: MUTE }}>{firebaseConfigured ? "Firestore connected · SOS incident logging enabled" : "Add VITE_FIREBASE_* values to enable Firestore logging"}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TabBar({ screen, setScreen }) {
  const tabs = [
    { id: "home", icon: HomeIcon, label: "SOS" },
    { id: "contacts", icon: Users, label: "Contacts" },
    { id: "nearby", icon: Navigation2, label: "Emergency" },
    { id: "settings", icon: Settings, label: "AI Config" },
  ];
  return (
    <div style={{ display: "flex", borderTop: `0.5px solid ${HAIR}`, background: INK, padding: "8px 6px 12px" }}>
      {tabs.map((t) => {
        const active = screen === t.id || (screen === "countdown" && t.id === "home") || (screen === "active" && t.id === "home");
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            onClick={() => setScreen(t.id)}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 3,
              background: "transparent",
              border: "none",
              padding: "4px 0",
              cursor: "pointer",
            }}
          >
            <Icon size={18} color={active ? CYAN : FAINT} strokeWidth={active ? 2.2 : 1.7} />
            <span style={{ fontSize: 9.5, color: active ? TXT : FAINT, fontWeight: active ? 700 : 400 }}>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// --- Main Application Root ---
export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [screen, setScreen] = useState("home");

  useEffect(() => {
    if (!firebaseAuth) {
      setAuthLoading(false);
      return undefined;
    }

    const unsubscribe = onAuthStateChanged(firebaseAuth, (nextUser) => {
      // Clear any anonymous session left behind by the older build.
      if (nextUser?.isAnonymous) {
        signOut(firebaseAuth).catch((error) => console.warn("Could not clear legacy anonymous session:", error));
        setUser(null);
      } else {
        setUser(nextUser || null);
      }
      setAuthLoading(false);
    });

    return unsubscribe;
  }, []);

  const handleLogout = async () => {
    if (!firebaseAuth) return;
    try {
      await signOut(firebaseAuth);
      setScreen("home");
    } catch (error) {
      console.error("Sign out failed:", error);
    }
  };
  const [elapsed, setElapsed] = useState(0);
  const [powerSave, setPowerSave] = useState(false);
  const [aiArmed, setAiArmed] = useState(true);
  const [triggerReason, setTriggerReason] = useState("");

  // Modal States
  const [showVision, setShowVision] = useState(false);
  const [showFakeCall, setShowFakeCall] = useState(false);
  const [showDuress, setShowDuress] = useState(false);
  const [showPPG, setShowPPG] = useState(false);
  const [showDeadMan, setShowDeadMan] = useState(false);
  const [showVoice, setShowVoice] = useState(false);
  const [duressActive, setDuressActive] = useState(false);

  // Trigger Callback for AI Models
  const handleAITrigger = useCallback(
    (reason) => {
      if (screen === "home") {
        setTriggerReason(reason);
        setScreen("countdown");
      }
    },
    [screen]
  );

  // Sensor Hooks
  const { audioLevel, transcript, audioStatus, audioError, requestAudioAccess } = useAIAudioMonitor(aiArmed, handleAITrigger);
  const { maxG, lastPattern, simulateImpact } = useAISensorAnomaly(aiArmed, handleAITrigger);
  const { bpm, stressLevel, triggerPanicPulse } = useAIPulseMonitor(aiArmed, handleAITrigger);
  const deadMan = useAIDeadManSwitch(handleAITrigger);

  // Multi-Factor Threat Score Matrix
  const threatScore = useMemo(() => {
    let score = 12;
    if (audioLevel > 60) score += 30;
    if (maxG > 2.0) score += 35;
    if (bpm > 110) score += 20;
    const hour = new Date().getHours();
    if (hour >= 22 || hour <= 5) score += 15;
    return Math.min(100, score);
  }, [audioLevel, maxG, bpm]);

  // Generative Telemetry Incident Report Summary
  const aiSummary = useMemo(() => {
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return `AEGIS ALERT (${timeStr}): Distress. Threat Index: ${threatScore}%. Cause: ${triggerReason || "Manual SOS"}. Peak Accel: ${maxG}g. Acoustic Peak: ${audioLevel}%. Pulse: ${bpm} bpm (${stressLevel}).`;
  }, [threatScore, triggerReason, maxG, audioLevel, bpm, stressLevel]);

  // Active Emergency Timer
  useEffect(() => {
    if (screen !== "active") {
      setElapsed(0);
      return;
    }
    const id = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(id);
  }, [screen]);

  if (authLoading) {
    return (
      <div style={{ minHeight: "100vh", background: "#040608", color: TXT, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" }}>
        <div style={{ textAlign: "center" }}>
          <ShieldCheck size={34} color={CYAN} />
          <div style={{ marginTop: 10, fontSize: 12, color: MUTE }}>Checking secure sign-in...</div>
        </div>
      </div>
    );
  }

  if (!firebaseConfigured || !user) {
    return <LoginScreen />;
  }

  let body;
  if (screen === "home") {
    body = (
      <HomeScreen
        setScreen={setScreen}
        threatScore={threatScore}
        audioLevel={audioLevel}
        maxG={maxG}
        bpm={bpm}
        onSimulateFall={simulateImpact}
        openVision={() => setShowVision(true)}
        openFakeCall={() => setShowFakeCall(true)}
        openPPG={() => setShowPPG(true)}
        openDeadMan={() => setShowDeadMan(true)}
        openVoice={() => setShowVoice(true)}
      />
    );
  } else if (screen === "countdown") {
    body = <CountdownScreen setScreen={setScreen} triggerReason={triggerReason} openDuress={() => setShowDuress(true)} />;
  } else if (screen === "active") {
    body = (
      <ActiveScreen
        setScreen={setScreen}
        elapsed={elapsed}
        aiSummary={aiSummary}
        duressActive={duressActive}
        powerSave={powerSave}
        threatScore={threatScore}
        audioLevel={audioLevel}
        maxG={maxG}
        bpm={bpm}
        triggerReason={triggerReason}
      />
    );
  } else if (screen === "contacts") {
    body = <ContactsScreen />;
  } else if (screen === "nearby") {
    body = <NearbyScreen />;
  } else if (screen === "settings") {
    body = <SettingsScreen powerSave={powerSave} setPowerSave={setPowerSave} aiArmed={aiArmed} setAiArmed={setAiArmed} audioStatus={audioStatus} audioError={audioError} requestAudioAccess={requestAudioAccess} user={user} onLogout={handleLogout} />;
  }

  return (
    <div style={{ minHeight: "100vh", background: "#040608", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px 12px" }}>
      <div
        style={{
          position: "relative",
          width: 360,
          height: 720,
          background: INK,
          borderRadius: 42,
          border: "8px solid #0E1319",
          boxShadow: "0 30px 80px rgba(0,0,0,0.85)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif",
        }}
      >
        {/* Mobile Top HUD */}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 24px 0", fontSize: 11, color: TXT, fontWeight: 700 }}>
          <span>9:41</span>
          <span style={{ color: CYAN, display: "flex", alignItems: "center", gap: 5 }}>
            <Radio size={12} /> AI-ONLINE 100%
          </span>
        </div>

        {body}

        {/* Interactive Modals */}
        {showVision && <VisionDetectorModal onClose={() => setShowVision(false)} onTrigger={handleAITrigger} />}
        {showFakeCall && <AIFakeCallModal onClose={() => setShowFakeCall(false)} />}
        {showDuress && (
          <DuressPinModal
            onConfirmDuress={() => {
              setShowDuress(false);
              setDuressActive(true);
              setScreen("active");
            }}
            onCancelReal={() => {
              setShowDuress(false);
              setScreen("home");
            }}
          />
        )}
        {showPPG && (
          <PPGPulseModal
            bpm={bpm}
            stressLevel={stressLevel}
            onTriggerPanic={() => {
              triggerPanicPulse();
              setShowPPG(false);
            }}
            onClose={() => setShowPPG(false)}
          />
        )}
        {showDeadMan && (
          <DeadManModal
            active={deadMan.active}
            timeLeft={deadMan.timeLeft}
            onStart={(m) => deadMan.startSwitch(m)}
            onCheckIn={() => deadMan.checkIn()}
            onClose={() => setShowDeadMan(false)}
          />
        )}
        {showVoice && (
          <VoiceAssistantModal
            onClose={() => setShowVoice(false)}
            onCommand={(cmd) => {
              setShowVoice(false);
              if (cmd === "TRIGGER_SOS") handleAITrigger("Voice Assistant Trigger");
              else if (cmd === "FAKE_CALL") setShowFakeCall(true);
              else if (cmd === "SAFE_ROUTE") setScreen("nearby");
            }}
          />
        )}

        <TabBar screen={screen} setScreen={setScreen} />
      </div>
    </div>
  );
}
