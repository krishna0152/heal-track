/* =========================================================
   Heal Track — Personal Health Tracker (V1 Device-Only Preview)
   - Local-only profiles (no passwords, no cloud server)
   - Honest empty states (zero fake starter data)
   - Real URL routing (/, /today, /records, /chat) + file:// fallback
   - Manual lab values with source notes & editable lab ranges
   - Daily browser notification reminders & backup nudges
   - Maya: rule-based wellness guide (not a doctor, no cloud AI yet)
   ========================================================= */

(() => {
  "use strict";

  const PROFILES_KEY = "heal_track_profiles_v1";
  const ACTIVE_PROFILE_KEY = "heal_track_active_profile_v1";
  const PROFILE_DATA_PREFIX = "heal_track_profile_data_";
  const INLINE_DISCLAIMER = "General info, not medical advice. Confirm with your doctor.";

  // Route map (real paths on http/https; hash fallback on file://)
  const ROUTES = {
    home: "/",
    today: "/today",
    records: "/records",
    chat: "/chat"
  };
  const IS_FILE_PROTOCOL = window.location.protocol === "file:";

  function viewFromLocation() {
    if (IS_FILE_PROTOCOL) {
      const h = (window.location.hash || "").replace(/^#\/?/, "").trim().toLowerCase();
      return ROUTES[h] ? h : "home";
    }
    const p = (window.location.pathname || "/").replace(/\/+$/, "").toLowerCase() || "/";
    if (p === "/today") return "today";
    if (p === "/records") return "records";
    if (p === "/chat") return "chat";
    return "home";
  }

  function pushRoute(viewName, replace = false) {
    const path = ROUTES[viewName] || "/";
    if (IS_FILE_PROTOCOL) {
      const targetHash = viewName === "home" ? "#/" : `#/${viewName}`;
      if (window.location.hash !== targetHash) {
        if (replace) window.history.replaceState({ view: viewName }, "", targetHash);
        else window.history.pushState({ view: viewName }, "", targetHash);
      }
      return;
    }
    try {
      if (window.location.pathname !== path) {
        if (replace) window.history.replaceState({ view: viewName }, "", path);
        else window.history.pushState({ view: viewName }, "", path);
      }
    } catch { /* ignore history restrictions */ }
  }

  // Local-Only Profiles (NO passwords — honest device-only storage)
  function getProfiles() {
    try {
      const raw = localStorage.getItem(PROFILES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
  function saveProfiles(list) {
    try { localStorage.setItem(PROFILES_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  }
  function getActiveProfileId() {
    try { return localStorage.getItem(ACTIVE_PROFILE_KEY) || null; } catch { return null; }
  }
  function setActiveProfileId(id) {
    try {
      if (id) localStorage.setItem(ACTIVE_PROFILE_KEY, id);
      else localStorage.removeItem(ACTIVE_PROFILE_KEY);
    } catch { /* ignore */ }
  }
  function profileDataKey(id) {
    return `${PROFILE_DATA_PREFIX}${id}`;
  }

  const PILLARS = {
    food: {
      id: "food",
      label: "Food",
      color: "#EA580C",
      soft: "#FFF4ED",
      desc: "Log simple meals and water to track your daily rhythm.",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`
    },
    movement: {
      id: "movement",
      label: "Movement",
      color: "#1463FF",
      soft: "#EFF6FF",
      desc: "Walks, stretching, workouts & steps — every bit counts.",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`
    },
    sleep: {
      id: "sleep",
      label: "Sleep",
      color: "#6366F1",
      soft: "#EEF2FF",
      desc: "Bedtime, wake time & how rested you felt.",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
    },
    supplements: {
      id: "supplements",
      label: "Supplements",
      color: "#10B981",
      soft: "#EBF9F4",
      desc: "Track what you take and note timing questions for your doctor.",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>`
    }
  };

  const QUICK_MOVE_PRESETS = [
    { name: "10 min walk", minutes: 10, intensity: "Easy", label: "10 min walk" },
    { name: "20 min walk", minutes: 20, intensity: "Moderate", label: "20 min walk" },
    { name: "15 min yoga", minutes: 15, intensity: "Easy", label: "15 min yoga" },
    { name: "5 min stretch", minutes: 5, intensity: "Easy", label: "5 min stretch" },
    { name: "30 min workout", minutes: 30, intensity: "Active", label: "30 min workout" }
  ];

  // Common Lab Markers with explicit public sources (always marked as GENERAL guides; editable by user)
  const MARKER_PRESETS = {
    vitamin_d: {
      key: "vitamin_d",
      name: "Vitamin D (25-OH)",
      unit: "ng/mL",
      low: 30,
      high: 100,
      refText: "30 – 100 ng/mL",
      source: "General adult guide (Endocrine Society / common labs — ranges vary by lab & doctor)",
      meanings: {
        low: "Below this reference range. Low Vitamin D is often discussed in relation to fatigue or bone health.",
        optimal: "Inside this reference range.",
        high: "Above this reference range — worth checking with your doctor if taking supplements."
      },
      routineLow: {
        time: "With meal",
        tag: "General Note",
        pillar: "supplements",
        title: "Discuss Vitamin D meal pairing with your doctor",
        why: "You entered a value below range. People commonly ask their doctor about taking Vitamin D3 with a meal containing healthy fat and brief morning daylight."
      },
      foodTipLow: "Common dietary sources include egg yolks, fatty fish, fortified milk, and mushrooms."
    },
    vitamin_b12: {
      key: "vitamin_b12",
      name: "Vitamin B12",
      unit: "pg/mL",
      low: 300,
      high: 900,
      refText: "300 – 900 pg/mL",
      source: "General adult guide (NIH ODS / common lab cutoffs — check your lab printout)",
      meanings: {
        low: "Below this reference range. Low B12 is commonly reviewed when energy feels low.",
        optimal: "Inside this reference range.",
        high: "Above this reference range — often seen after recent B12 supplements; mention to your doctor."
      },
      routineLow: {
        time: "Morning",
        tag: "General Note",
        pillar: "supplements",
        title: "Review B12 timing with your doctor or pharmacist",
        why: "You entered a value below range. If prescribed B12, many people prefer morning timing."
      },
      foodTipLow: "Common sources include dairy, curd, eggs, fish, paneer, or B12-fortified foods."
    },
    ferritin: {
      key: "ferritin",
      name: "Iron / Ferritin",
      unit: "ng/mL",
      low: 40,
      high: 150,
      refText: "40 – 150 ng/mL",
      source: "General adult guide (varies widely by sex, age & lab — use your lab's range)",
      meanings: {
        low: "Below this reference range. Low iron stores are commonly linked with reduced stamina.",
        optimal: "Inside this reference range.",
        high: "Above this reference range — avoid starting extra iron unless advised by your doctor."
      },
      routineLow: {
        time: "Mid-day",
        tag: "General Note",
        pillar: "food",
        title: "Note spacing between iron and tea/coffee",
        why: "You entered a value below range. Tea/coffee can reduce iron absorption — ask your doctor how to space meals or supplements."
      },
      foodTipLow: "Common sources: lentils/dal, spinach, chickpeas, beets, or lean meat alongside citrus."
    },
    hba1c: {
      key: "hba1c",
      name: "HbA1c (3-mo Sugar)",
      unit: "%",
      low: 4.0,
      high: 5.6,
      watchHigh: 6.4,
      refText: "< 5.7% typical",
      source: "General adult guide (ADA Standards of Care)",
      meanings: {
        low: "Below this reference range — check with your doctor if you feel dizzy or shaky.",
        optimal: "Inside this reference range.",
        watch: "In the general borderline zone (5.7%–6.4%). Good to discuss with your doctor.",
        high: "Above the general guide (>6.4%). Please review directly with your doctor."
      },
      routineHigh: {
        time: "After meal",
        tag: "General Note",
        pillar: "movement",
        title: "Consider a gentle 10–15 min walk after meals",
        why: "Light post-meal movement is a common everyday habit to discuss alongside blood sugar goals."
      },
      foodTipHigh: "Common strategies include eating fiber/veggies and protein before refined carbs."
    },
    fasting_glucose: {
      key: "fasting_glucose",
      name: "Fasting Blood Sugar",
      unit: "mg/dL",
      low: 70,
      high: 99,
      watchHigh: 125,
      refText: "70 – 99 mg/dL",
      source: "General adult guide (ADA Standards of Care)",
      meanings: {
        low: "Below this reference range — consult your doctor if symptomatic.",
        optimal: "Inside this reference range.",
        watch: "In the general borderline zone (100–125 mg/dL). Discuss with your doctor.",
        high: "Above this reference range — please review directly with your doctor."
      },
      routineHigh: {
        time: "Evening",
        tag: "General Note",
        pillar: "food",
        title: "Notice dinner timing & portion comfort",
        why: "Finishing dinner 2–3 hours before sleep is a general habit many people track alongside glucose."
      },
      foodTipHigh: "Common approach: balanced protein, vegetables, and moderate refined carbs at dinner."
    },
    tsh: {
      key: "tsh",
      name: "Thyroid (TSH)",
      unit: "mIU/L",
      low: 0.4,
      high: 4.0,
      refText: "0.4 – 4.0 mIU/L",
      source: "General adult guide (American Thyroid Association / common labs — verify lab range)",
      meanings: {
        low: "Below this reference range — confirm with your doctor.",
        optimal: "Inside this reference range.",
        high: "Above this reference range — follow up with your doctor to interpret with symptoms."
      },
      routineHigh: {
        time: "Morning",
        tag: "General Note",
        pillar: "supplements",
        title: "Ask your pharmacist about spacing thyroid meds",
        why: "If prescribed thyroid medicine, iron/calcium supplements are commonly spaced several hours apart."
      },
      foodTipHigh: "Focus on steady whole foods and regular protein; review dietary questions with your doctor."
    },
    cholesterol: {
      key: "cholesterol",
      name: "Total Cholesterol",
      unit: "mg/dL",
      low: 120,
      high: 199,
      watchHigh: 239,
      refText: "< 200 mg/dL",
      source: "General adult guide (AHA / NCEP ATP III)",
      meanings: {
        low: "Below this general guide — discuss with your doctor if part of ongoing care.",
        optimal: "Inside this general guide.",
        watch: "In the general borderline zone (200–239 mg/dL). Discuss with your doctor.",
        high: "Above the general guide (≥240 mg/dL). Please review with your doctor."
      },
      routineHigh: {
        time: "Afternoon",
        tag: "General Note",
        pillar: "movement",
        title: "Aim for a steady daily walk when comfortable",
        why: "Regular walking and soluble fiber are common heart-health topics to review with your doctor."
      },
      foodTipHigh: "Common food swaps include oats, beans, nuts, and vegetables in place of fried snacks."
    },
    hemoglobin: {
      key: "hemoglobin",
      name: "Hemoglobin",
      unit: "g/dL",
      low: 12.0,
      high: 17.5,
      refText: "12.0 – 17.5 g/dL",
      source: "General adult guide (WHO / varies by sex & altitude — enter your lab's range)",
      meanings: {
        low: "Below this reference range — discuss with your doctor, especially if tired or short of breath.",
        optimal: "Inside this reference range.",
        high: "Above this reference range — mention at your next doctor visit."
      },
      routineLow: {
        time: "Lunch",
        tag: "General Note",
        pillar: "food",
        title: "Track iron-rich meals alongside Vitamin C foods",
        why: "Common general nutrition pairing to discuss with your doctor alongside hemoglobin results."
      },
      foodTipLow: "Common sources include leafy greens, legumes, eggs, dates, and citrus fruits."
    },
    custom: {
      key: "custom",
      name: "Custom Marker",
      unit: "units",
      low: "",
      high: "",
      refText: "Enter your lab's range",
      source: "Custom entry — enter the exact unit and low/high range shown on your lab report.",
      meanings: {
        optimal: "Saved for personal tracking."
      }
    }
  };

  const EMERGENCY_REGEX = /\b(chest pain|chest tightness|heart attack|can'?t breathe|cannot breathe|shortness of breath|trouble breathing|difficulty breathing|hard to breathe|stroke|face droop\w*|slurred speech|one[- ]sided weakness|severe bleeding|heavy bleeding|unconscious|passed out|faint(?:ed|ing)?|overdose|poison\w*|anaphylaxis|swelling throat|throat swelling|tongue swelling|suicid\w*|kill myself|self[- ]harm|hurt myself|severe pain|worst headache)\b/i;

  function hasEmergencyRedFlag(text) {
    return EMERGENCY_REGEX.test(String(text || ""));
  }

  // Date & formatting helpers
  function todayISO() { return formatISO(new Date()); }
  function formatISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function shiftDate(iso, delta) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + delta);
    return formatISO(dt);
  }
  function shortDayLabel(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short" });
  }
  function prettyDate(iso) {
    if (iso === todayISO()) return "Today";
    if (iso === shiftDate(todayISO(), -1)) return "Yesterday";
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  function timeNow() {
    return new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  function inferMealTypeByHour() {
    const h = new Date().getHours();
    if (h < 11) return "Breakfast";
    if (h < 15) return "Lunch";
    if (h < 19) return "Snack";
    return "Dinner";
  }
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  function createId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function calcSleepHours(bedtime, wake) {
    if (!bedtime || !wake) return 0;
    const [bh, bm] = bedtime.split(":").map(Number);
    const [wh, wm] = wake.split(":").map(Number);
    let mins = (wh * 60 + wm) - (bh * 60 + bm);
    if (mins <= 0) mins += 24 * 60;
    return Math.round((mins / 60) * 10) / 10;
  }

  // Respects user's own lab range (refLow / refHigh) when entered!
  function evaluateMarker(marker) {
    const preset = MARKER_PRESETS[marker.presetKey] || MARKER_PRESETS.custom;
    const hasCustomLow = marker.refLow !== "" && marker.refLow !== undefined && marker.refLow !== null && !Number.isNaN(Number(marker.refLow));
    const hasCustomHigh = marker.refHigh !== "" && marker.refHigh !== undefined && marker.refHigh !== null && !Number.isNaN(Number(marker.refHigh));
    const usedCustom = hasCustomLow || hasCustomHigh;

    const effLow = hasCustomLow ? Number(marker.refLow) : (preset.low !== "" ? Number(preset.low) : null);
    const effHigh = hasCustomHigh ? Number(marker.refHigh) : (preset.high !== "" ? Number(preset.high) : null);
    const rangeLabel = usedCustom
      ? `Your lab range: ${effLow !== null ? effLow : "—"} – ${effHigh !== null ? effHigh : "—"} ${marker.unit}`
      : `General guide: ${preset.refText}`;
    const sourceText = usedCustom ? "Custom range entered from your lab report" : preset.source;

    if (effLow === null && effHigh === null) {
      return { status: "optimal", label: "Tracked", meaning: "Saved for personal tracking — add your lab's range anytime to compare.", preset, rangeLabel, sourceText, usedCustom };
    }

    const v = Number(marker.value);
    if (effLow !== null && v < effLow) {
      return {
        status: "low",
        label: "Below",
        meaning: usedCustom ? `Below your lab's lower limit (${effLow} ${marker.unit}).` : (preset.meanings.low || "Below this general guide."),
        preset, rangeLabel, sourceText, usedCustom
      };
    }
    if (!usedCustom && preset.watchHigh && effHigh !== null && v > effHigh && v <= preset.watchHigh) {
      return { status: "watch", label: "Borderline", meaning: preset.meanings.watch || "In the general borderline zone.", preset, rangeLabel, sourceText, usedCustom };
    }
    if (!usedCustom && preset.watchHigh && v > preset.watchHigh) {
      return { status: "high", label: "Above", meaning: preset.meanings.high || "Above this general guide.", preset, rangeLabel, sourceText, usedCustom };
    }
    if (effHigh !== null && v > effHigh) {
      return {
        status: "high",
        label: "Above",
        meaning: usedCustom ? `Above your lab's upper limit (${effHigh} ${marker.unit}).` : (preset.meanings.high || "Above this general guide."),
        preset, rangeLabel, sourceText, usedCustom
      };
    }
    return {
      status: "optimal",
      label: "In Range",
      meaning: usedCustom ? "Inside your lab's entered range." : (preset.meanings.optimal || "Inside this general guide."),
      preset, rangeLabel, sourceText, usedCustom
    };
  }

  function defaultReminders() {
    return {
      water: { enabled: false, time: "10:30", title: "Heal Track — Water Check-In", body: "Gentle reminder to sip a glass of water." },
      move: { enabled: false, time: "17:30", title: "Heal Track — Movement Break", body: "Time for a short walk or stretch if it fits your day." },
      supp: { enabled: false, time: "09:00", title: "Heal Track — Supplements Check", body: "Check your daily list (confirm timings with your doctor)." },
      sleep: { enabled: false, time: "22:00", title: "Heal Track — Wind-Down", body: "Consider dimming bright screens before sleep." }
    };
  }

  // Strictly EMPTY default state — ZERO fake numbers before the user logs!
  function buildEmptyState() {
    return {
      isSample: false,
      bannerDismissed: true,
      lastBackupAt: null,
      backupNudgeDismissedDate: null,
      profile: {
        name: "",
        weightKg: "",
        heightCm: "",
        age: "",
        activity: "Lightly Active",
        goal: "More Energy",
        diet: "Balanced / No restriction",
        waterGoal: 8,
        stepGoal: 7000,
        sleepGoal: 7.5
      },
      reminders: defaultReminders(),
      remindersFiredDate: {},
      supplements: [],
      markers: [],
      documents: [],
      logs: {},
      chat: [
        {
          role: "bot",
          time: timeNow(),
          text: "Hi! I'm Maya, your rule-based wellness guide (not a doctor, no cloud AI yet).\n\nNothing is pre-filled with fake data. Log your first glass of water, meal, or manually entered lab value — and ask me to summarize your day anytime."
        }
      ]
    };
  }

  // Opt-in example state ONLY (loaded only when user explicitly chooses it!)
  function buildExampleState() {
    const t = todayISO();
    const y1 = shiftDate(t, -1);
    const y2 = shiftDate(t, -2);
    return {
      ...buildEmptyState(),
      isSample: true,
      bannerDismissed: false,
      supplements: [
        { id: "sup_ex_d3", name: "Vitamin D3 (example)", dose: "As prescribed", timing: "With Breakfast" },
        { id: "sup_ex_b12", name: "Vitamin B12 (example)", dose: "As prescribed", timing: "With Breakfast" }
      ],
      markers: [
        { id: "mk_ex_1", presetKey: "vitamin_d", name: "Vitamin D (25-OH)", value: 21, unit: "ng/mL", refLow: 30, refHigh: 100, date: shiftDate(t, -10) },
        { id: "mk_ex_2", presetKey: "hba1c", name: "HbA1c (3-mo Sugar)", value: 5.8, unit: "%", refLow: 4.0, refHigh: 5.6, date: shiftDate(t, -10) }
      ],
      logs: {
        [t]: {
          water: 3,
          steps: 2400,
          food: [{ id: "fd_ex_1", name: "2 eggs & whole-wheat toast (example)", type: "Breakfast", feel: "Protein-rich", time: "8:30 AM" }],
          movement: [{ id: "mv_ex_1", name: "15 min walk (example)", minutes: 15, intensity: "Easy", time: "9:00 AM" }],
          sleep: { bedtime: "23:15", wake: "06:45", hours: 7.5, quality: "Okay", note: "Example entry" },
          suppsTaken: ["sup_ex_d3"],
          routineDone: []
        },
        [y1]: { water: 7, steps: 6200, food: [{ id: "f1_ex", name: "Dal rice & salad (example)", type: "Lunch", feel: "Balanced", time: "1:00 PM" }], movement: [], sleep: { bedtime: "23:00", wake: "06:30", hours: 7.5, quality: "Rested", note: "" }, suppsTaken: [], routineDone: [] },
        [y2]: { water: 8, steps: 7100, food: [], movement: [], sleep: null, suppsTaken: [], routineDone: [] }
      }
    };
  }

  function normalizeLoadedState(parsed) {
    const empty = buildEmptyState();
    return {
      ...empty,
      ...(parsed || {}),
      profile: { ...empty.profile, ...((parsed && parsed.profile) || {}) },
      reminders: { ...defaultReminders(), ...((parsed && parsed.reminders) || {}) },
      remindersFiredDate: (parsed && parsed.remindersFiredDate) || {},
      logs: (parsed && parsed.logs) || {},
      supplements: Array.isArray(parsed?.supplements) ? parsed.supplements : [],
      markers: Array.isArray(parsed?.markers) ? parsed.markers : [],
      documents: Array.isArray(parsed?.documents) ? parsed.documents : [],
      chat: Array.isArray(parsed?.chat) && parsed.chat.length ? parsed.chat : empty.chat
    };
  }

  function loadProfileState(profileId) {
    try {
      const raw = localStorage.getItem(profileDataKey(profileId));
      if (!raw) return buildEmptyState();
      return normalizeLoadedState(JSON.parse(raw));
    } catch {
      return buildEmptyState();
    }
  }

  function initActiveProfile() {
    const id = getActiveProfileId();
    if (!id) return { profile: null, data: buildEmptyState() };
    const list = getProfiles();
    const found = list.find((p) => p.id === id);
    if (!found) {
      setActiveProfileId(null);
      return { profile: null, data: buildEmptyState() };
    }
    return { profile: found, data: loadProfileState(id) };
  }

  const initial = initActiveProfile();
  let activeProfile = initial.profile;
  let state = initial.data;
  let unsavedDirty = false;
  let activeDate = todayISO();

  // Route initialization: respect direct URL (/today, /records, /chat) first!
  const urlView = viewFromLocation();
  let activeView = (urlView !== "home") ? urlView : (activeProfile ? "today" : "home");
  let floatingChatOpen = false;
  let emergencyAlertActive = false;
  let pendingUploadFile = null;
  let editingSuppId = null;
  let editingFoodId = null;
  let editingMoveId = null;
  let editingMarkerId = null;

  // Browser Speech API (free, built into browser)
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  let recognition = null;
  let isListening = false;
  let isSpeaking = false;
  let autoSpeak = false; // Default OFF so Maya never unexpectedly speaks out loud
  let voiceModeOpen = false;
  let voiceTarget = "chat";
  let selectedVoiceURI = "";
  let speakingMsgIndex = -1;
  let liveTranscriptBuffer = "";

  function toSpeakableText(raw) {
    return String(raw || "")
      .replace(/[•✓○→←—]/g, ", ")
      .replace(/\s*\|\s*/g, ", ")
      .replace(/\n+/g, ". ")
      .replace(/\.{2,}/g, ".")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function getAvailableVoices() {
    if (!canSpeak) return [];
    return (window.speechSynthesis.getVoices() || []).filter((v) => /^en/i.test(v.lang));
  }

  function pickDefaultVoice(voices) {
    if (!voices.length) return null;
    if (selectedVoiceURI) {
      const exact = voices.find((v) => v.voiceURI === selectedVoiceURI);
      if (exact) return exact;
    }
    return (
      voices.find((v) => /en-IN/i.test(v.lang) && /natural|google|neural|rishi|heera|neerja/i.test(v.name)) ||
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => /natural|neural|google/i.test(v.name) && /^en/i.test(v.lang)) ||
      voices.find((v) => /en-US|en-GB/i.test(v.lang)) ||
      voices[0]
    );
  }

  function populateVoicePicker() {
    const sel = document.getElementById("vcVoiceSelect");
    if (!sel) return;
    const voices = getAvailableVoices();
    if (!voices.length) {
      sel.innerHTML = `<option value="">Default browser voice</option>`;
      return;
    }
    const chosen = pickDefaultVoice(voices);
    if (!selectedVoiceURI && chosen) selectedVoiceURI = chosen.voiceURI;
    sel.innerHTML = voices.map((v) =>
      `<option value="${escapeHtml(v.voiceURI)}" ${v.voiceURI === selectedVoiceURI ? "selected" : ""}>${escapeHtml(v.name)} (${escapeHtml(v.lang)})</option>`
    ).join("");
  }

  function hasAnyUserActivity() {
    const hasLog = Object.values(state.logs).some((l) =>
      (l.food && l.food.length > 0) ||
      (l.movement && l.movement.length > 0) ||
      Number(l.water || 0) > 0 ||
      Number(l.steps || 0) > 0 ||
      Boolean(l.sleep) ||
      (l.suppsTaken && l.suppsTaken.length > 0)
    );
    return hasLog || state.markers.length > 0 || state.supplements.length > 0 || state.documents.length > 0;
  }

  function saveState() {
    if (!activeProfile) {
      unsavedDirty = true;
      renderProfileUI();
      return true;
    }
    try {
      localStorage.setItem(profileDataKey(activeProfile.id), JSON.stringify(state));
      return true;
    } catch {
      showToast("Browser storage is full — try a smaller file or export a backup.");
      return false;
    }
  }

  function syncEmergencyUI() {
    const mainAlert = document.getElementById("emergencyAlertBanner");
    const miniAlert = document.getElementById("todayEmergencyAlert");
    if (mainAlert) mainAlert.hidden = !emergencyAlertActive;
    if (miniAlert) miniAlert.hidden = !emergencyAlertActive;
  }

  function syncFloatingWidgetUI() {
    const wrap = document.getElementById("floatingMayaWrap");
    const drawer = document.getElementById("todayMayaCard");
    const fab = document.getElementById("floatingMayaFab");
    if (!wrap || !drawer || !fab) return;
    const showFab = activeView === "today" || activeView === "records";
    wrap.hidden = !showFab;
    if (!showFab) floatingChatOpen = false;
    drawer.hidden = !floatingChatOpen;
    fab.setAttribute("aria-expanded", String(floatingChatOpen));
  }

  function syncVoiceUI() {
    const mainToggle = document.getElementById("autoSpeakToggleBtn");
    const mainLabel = document.getElementById("autoSpeakLabel");
    if (mainToggle && mainLabel) {
      mainToggle.classList.toggle("active", autoSpeak);
      mainToggle.setAttribute("aria-pressed", String(autoSpeak));
      mainLabel.textContent = autoSpeak ? "Auto-Speak On" : "Auto-Speak Off";
    }
    const miniToggle = document.getElementById("todayAutoSpeakBtn");
    if (miniToggle) {
      miniToggle.classList.toggle("off", !autoSpeak);
      miniToggle.setAttribute("aria-pressed", String(autoSpeak));
      const lbl = miniToggle.querySelector(".vm-label");
      if (lbl) lbl.textContent = autoSpeak ? "Voice On" : "Voice Off";
    }
    const stopBtn = document.getElementById("stopSpeakingBtn");
    if (stopBtn) stopBtn.hidden = !isSpeaking;

    const chatMic = document.getElementById("chatMicBtn");
    if (chatMic) chatMic.classList.toggle("listening", isListening && voiceTarget === "chat");
    const todayMic = document.getElementById("todayMicBtn");
    if (todayMic) todayMic.classList.toggle("listening", isListening && voiceTarget === "today");

    const listenBanner = document.getElementById("voiceListenBanner");
    if (listenBanner) listenBanner.hidden = !(isListening && voiceTarget === "chat");
    const todayStatus = document.getElementById("todayVoiceStatus");
    if (todayStatus) {
      todayStatus.hidden = !(isListening && voiceTarget === "today");
      if (isListening && voiceTarget === "today") {
        todayStatus.textContent = liveTranscriptBuffer ? `Listening: "${liveTranscriptBuffer}"` : "Listening...";
      }
    }

    const card = document.querySelector(".voice-call-card");
    const stateLabel = document.getElementById("vcStateLabel");
    const micLabel = document.getElementById("vcMicLabel");
    if (card && stateLabel && micLabel) {
      card.classList.toggle("listening", isListening && voiceTarget === "call");
      card.classList.toggle("speaking", isSpeaking && voiceModeOpen);
      if (isListening && voiceTarget === "call") {
        stateLabel.textContent = "Listening to you...";
        micLabel.textContent = "Stop Listening";
      } else if (isSpeaking && voiceModeOpen) {
        stateLabel.textContent = "Reading reply aloud...";
        micLabel.textContent = "Stop & Speak";
      } else {
        stateLabel.textContent = "Tap the orb or microphone to speak";
        micLabel.textContent = "Tap to Speak";
      }
    }
    const statusText = document.getElementById("chatStatusText");
    if (statusText) {
      statusText.textContent = isListening
        ? "Listening to your voice..."
        : isSpeaking
          ? "Reading aloud..."
          : "Built-in browser rules • ready";
    }
  }

  function stopSpeaking() {
    if (canSpeak) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
    isSpeaking = false;
    speakingMsgIndex = -1;
    syncVoiceUI();
    renderSpeakButtons();
  }

  function renderSpeakButtons() {
    document.querySelectorAll("[data-speak-msg]").forEach((btn) => {
      const idx = Number(btn.dataset.speakMsg);
      const active = isSpeaking && speakingMsgIndex === idx;
      btn.classList.toggle("speaking", active);
      btn.textContent = active ? "■ Stop" : "🔊 Listen";
    });
  }

  function speakText(rawText, msgIndex = -1) {
    if (!canSpeak) {
      showToast("Voice playback isn't supported in this browser.");
      return;
    }
    stopSpeaking();
    const clean = toSpeakableText(rawText);
    if (!clean) return;
    const utter = new SpeechSynthesisUtterance(clean);
    const voice = pickDefaultVoice(getAvailableVoices());
    if (voice) utter.voice = voice;
    utter.rate = 0.98;
    utter.pitch = 1.0;

    isSpeaking = true;
    speakingMsgIndex = msgIndex;
    syncVoiceUI();
    renderSpeakButtons();

    utter.onend = () => { isSpeaking = false; speakingMsgIndex = -1; syncVoiceUI(); renderSpeakButtons(); };
    utter.onerror = () => { isSpeaking = false; speakingMsgIndex = -1; syncVoiceUI(); renderSpeakButtons(); };
    try { window.speechSynthesis.speak(utter); } catch { isSpeaking = false; speakingMsgIndex = -1; syncVoiceUI(); }
  }

  function stopListening() {
    if (recognition) {
      try { recognition.onresult = null; recognition.onend = null; recognition.onerror = null; recognition.stop(); } catch { /* ignore */ }
      recognition = null;
    }
    isListening = false;
    liveTranscriptBuffer = "";
    syncVoiceUI();
  }

  function startListening(target = "chat") {
    if (!SpeechRec) {
      showToast("Voice input works best in Chrome or Edge. You can type anytime!");
      return;
    }
    if (isSpeaking) stopSpeaking();
    if (isListening) { stopListening(); return; }

    voiceTarget = target;
    liveTranscriptBuffer = "";
    let finalText = "";
    try {
      recognition = new SpeechRec();
      recognition.lang = "en-IN";
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
    } catch {
      showToast("Couldn't start microphone in this browser.");
      return;
    }

    isListening = true;
    syncVoiceUI();
    if (target === "call") {
      document.getElementById("vcTranscriptLabel").textContent = "Listening...";
      document.getElementById("vcTranscriptText").textContent = "Go ahead — ask Maya anything...";
    }

    recognition.onresult = (event) => {
      let interim = "";
      finalText = "";
      for (let i = 0; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += t + " ";
        else interim += t;
      }
      liveTranscriptBuffer = (finalText + interim).trim();
      if (target === "chat") {
        document.getElementById("voiceListenText").textContent = liveTranscriptBuffer ? `"${liveTranscriptBuffer}"` : "Listening...";
      } else if (target === "today") {
        const ts = document.getElementById("todayVoiceStatus");
        if (ts) ts.textContent = liveTranscriptBuffer ? `Listening: "${liveTranscriptBuffer}"` : "Listening...";
      } else if (target === "call") {
        document.getElementById("vcTranscriptText").textContent = liveTranscriptBuffer || "Listening...";
      }
    };

    recognition.onerror = (event) => {
      const err = event?.error || "";
      stopListening();
      if (err === "not-allowed" || err === "service-not-allowed") {
        showToast("Please allow microphone access in your browser to use voice input.");
      } else if (err === "no-speech") {
        showToast("Didn't catch that — tap the mic and try again.");
      }
    };

    recognition.onend = () => {
      const spoken = (finalText || liveTranscriptBuffer).trim();
      recognition = null;
      isListening = false;
      liveTranscriptBuffer = "";
      syncVoiceUI();
      if (spoken) sendToMaya(spoken, { fromVoice: true, targetMode: target });
    };

    try { recognition.start(); } catch { stopListening(); showToast("Couldn't access microphone right now."); }
  }

  // Daily Browser Notification Reminders
  function getNotifPermissionLabel() {
    if (!("Notification" in window)) return "Not supported in this browser";
    if (Notification.permission === "granted") return "Allowed";
    if (Notification.permission === "denied") return "Blocked in browser settings";
    return "Not enabled yet";
  }

  function countEnabledReminders() {
    return Object.values(state.reminders || {}).filter((r) => r && r.enabled).length;
  }

  function checkDueReminders() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const today = todayISO();
    let changed = false;

    Object.entries(state.reminders || {}).forEach(([key, rem]) => {
      if (!rem || !rem.enabled || !rem.time) return;
      if (rem.time === hhmm && state.remindersFiredDate[key] !== today) {
        try {
          new Notification(rem.title, { body: `${rem.body} (General reminder — not medical advice.)` });
        } catch { /* ignore */ }
        state.remindersFiredDate[key] = today;
        changed = true;
      }
    });
    if (changed) saveState();
  }

  const SUPP_TIMINGS = ["With Breakfast", "Empty Stomach", "With Lunch", "Evening", "Before Bed"];

  function clearEditModes() {
    editingSuppId = null;
    editingFoodId = null;
    editingMoveId = null;
    editingMarkerId = null;
    syncEditFormUI();
  }

  function syncEditFormUI() {
    const foodForm = document.getElementById("foodForm");
    if (foodForm) {
      foodForm.classList.toggle("editing-mode", Boolean(editingFoodId));
      document.getElementById("foodSubmitBtn").textContent = editingFoodId ? "Save Changes" : "+ Add Meal";
      document.getElementById("foodCancelEditBtn").hidden = !editingFoodId;
    }
    const moveForm = document.getElementById("movementForm");
    if (moveForm) {
      moveForm.classList.toggle("editing-mode", Boolean(editingMoveId));
      document.getElementById("moveSubmitBtn").textContent = editingMoveId ? "Save Changes" : "+ Add Activity";
      document.getElementById("moveCancelEditBtn").hidden = !editingMoveId;
    }
    const markerForm = document.getElementById("markerForm");
    if (markerForm) {
      markerForm.classList.toggle("editing-mode", Boolean(editingMarkerId));
      document.getElementById("markerSubmitBtn").textContent = editingMarkerId ? "Save Value Changes" : "Save Value & Update Habit Notes";
      document.getElementById("markerCancelEditBtn").hidden = !editingMarkerId;
    }
  }

  function getDayLog(dateISO = activeDate) {
    if (!state.logs[dateISO]) {
      state.logs[dateISO] = { water: 0, steps: 0, food: [], movement: [], sleep: null, suppsTaken: [], routineDone: [] };
    }
    return state.logs[dateISO];
  }

  function dayHasAnyLog(dateISO) {
    const l = state.logs[dateISO];
    if (!l) return false;
    return (l.food?.length > 0) || (l.movement?.length > 0) || (l.water > 0) || (l.steps > 0) || Boolean(l.sleep) || (l.suppsTaken?.length > 0);
  }

  function calcDayScore(dateISO) {
    if (!dayHasAnyLog(dateISO)) return null;
    const log = state.logs[dateISO];
    const foodScore = Math.min(25, (log.food?.length || 0) * 8 + ((log.water || 0) / Math.max(1, state.profile.waterGoal)) * 9);
    const moveMins = (log.movement || []).reduce((s, m) => s + Number(m.minutes || 0), 0);
    const stepRatio = Math.min(1, (log.steps || 0) / Math.max(1, state.profile.stepGoal));
    const moveScore = Math.min(25, stepRatio * 15 + Math.min(1, moveMins / 25) * 10);
    const sleepScore = log.sleep ? Math.min(25, (log.sleep.hours / Math.max(1, state.profile.sleepGoal)) * 20 + (log.sleep.quality === "Rested" ? 5 : log.sleep.quality === "Okay" ? 3 : 1)) : 0;
    const totalSupps = state.supplements.length;
    const suppRatio = totalSupps > 0 ? Math.min(1, (log.suppsTaken?.length || 0) / totalSupps) : ((log.routineDone?.length || 0) > 0 ? 0.7 : 0);
    const suppScore = Math.min(25, suppRatio * 25);
    return Math.round(foodScore + moveScore + sleepScore + suppScore);
  }

  function calcBMI(weightKg, heightCm) {
    const w = Number(weightKg);
    const h = Number(heightCm) / 100;
    if (!w || !h || h <= 0) return null;
    const bmi = Math.round((w / (h * h)) * 10) / 10;
    let label = "General healthy range";
    let badge = "optimal";
    if (bmi < 18.5) { label = "Below general range"; badge = "watch"; }
    else if (bmi >= 25 && bmi < 30) { label = "Slightly above general range"; badge = "watch"; }
    else if (bmi >= 30) { label = "Above general range"; badge = "high"; }
    return { bmi, label, badge };
  }

  function cmToFeetIn(cm) {
    const n = Number(cm);
    if (!n) return "";
    const totalIn = Math.round(n / 2.54);
    return `${Math.floor(totalIn / 12)}'${totalIn % 12}"`;
  }

  function suggestGoalsFromProfile(weightKg, activity, age) {
    const w = Number(weightKg) || 70;
    const waterGlasses = Math.max(6, Math.min(14, Math.round((w * 33) / 250)));
    let stepGoal = 7000;
    if (activity === "Sedentary") stepGoal = 6000;
    else if (activity === "Lightly Active") stepGoal = 7500;
    else if (activity === "Moderately Active") stepGoal = 9000;
    else if (activity === "Very Active") stepGoal = 10500;
    const sleepGoal = (Number(age) || 30) < 18 ? 8.5 : 7.5;
    return { waterGoal: waterGlasses, stepGoal, sleepGoal };
  }

  function calcSingleStreak(predicate) {
    const today = todayISO();
    const hitToday = predicate(state.logs[today]);
    let current = 0;
    let cursor = hitToday ? today : shiftDate(today, -1);
    for (let i = 0; i < 365; i++) {
      if (predicate(state.logs[cursor])) { current++; cursor = shiftDate(cursor, -1); }
      else break;
    }
    const sorted = Object.keys(state.logs).sort();
    let best = 0;
    let running = 0;
    let prev = null;
    sorted.forEach((iso) => {
      if (predicate(state.logs[iso])) {
        running = (prev && shiftDate(prev, 1) === iso) ? running + 1 : 1;
        if (running > best) best = running;
        prev = iso;
      } else { running = 0; prev = null; }
    });
    return { current, best: Math.max(best, current), hitToday };
  }

  function calcStreaks() {
    const wg = Math.max(1, Number(state.profile.waterGoal) || 8);
    const sg = Math.max(500, Number(state.profile.stepGoal) || 7000);
    const slg = Math.max(4, Number(state.profile.sleepGoal) || 7.5);
    return {
      steps: calcSingleStreak((l) => Boolean(l && Number(l.steps || 0) >= sg)),
      water: calcSingleStreak((l) => Boolean(l && Number(l.water || 0) >= wg)),
      sleep: calcSingleStreak((l) => Boolean(l && l.sleep && Number(l.sleep.hours || 0) >= slg))
    };
  }

  function getQuickMealPresets() {
    const seen = new Set();
    const presets = [];
    const dates = Object.keys(state.logs).sort().reverse();
    for (const d of dates) {
      for (const m of (state.logs[d]?.food || [])) {
        const clean = String(m.name || "").trim();
        const key = clean.toLowerCase();
        if (clean && !seen.has(key)) {
          seen.add(key);
          presets.push({ name: clean, label: clean.length > 26 ? `${clean.slice(0, 24)}…` : clean, feel: m.feel || "Balanced" });
          if (presets.length >= 3) break;
        }
      }
      if (presets.length >= 3) break;
    }
    const diet = state.profile.diet || "Balanced / No restriction";
    const defaults = (diet === "Vegetarian" || diet === "Vegan")
      ? [
          { name: "Dal rice & salad", feel: "Balanced" },
          { name: "Oats with fruit & nuts", feel: "Balanced" },
          { name: "Sprouts chaat", feel: "Protein-rich" },
          { name: "Roasted chana & fruit", feel: "Light" }
        ]
      : [
          { name: "Dal rice & salad", feel: "Balanced" },
          { name: "2 eggs & toast", feel: "Protein-rich" },
          { name: "Oats & fruit", feel: "Balanced" },
          { name: "Curd & nuts", feel: "Light" }
        ];
    for (const item of defaults) {
      if (presets.length >= 5) break;
      const key = item.name.toLowerCase();
      if (!seen.has(key)) { seen.add(key); presets.push({ name: item.name, label: item.name, feel: item.feel }); }
    }
    return presets;
  }

  function buildCustomRoutine() {
    const p = state.profile;
    const items = [
      {
        id: "rt_water",
        time: "Morning",
        pillar: "food",
        tag: "General Habit",
        title: `Sip water across the day (${p.waterGoal} glasses target)`,
        why: "Hydration is a simple everyday anchor to adjust to your comfort and climate."
      }
    ];
    const seenIds = new Set(["rt_water"]);

    state.markers.forEach((m) => {
      const ev = evaluateMarker(m);
      const preset = ev.preset;
      if (ev.status === "low" && preset.routineLow) {
        const id = `rt_${preset.key}`;
        if (!seenIds.has(id)) { seenIds.add(id); items.push({ id, ...preset.routineLow }); }
      } else if ((ev.status === "high" || ev.status === "watch") && preset.routineHigh) {
        const id = `rt_${preset.key}`;
        if (!seenIds.has(id)) { seenIds.add(id); items.push({ id, ...preset.routineHigh }); }
      }
    });

    if (!seenIds.has("rt_hba1c") && !seenIds.has("rt_cholesterol")) {
      items.push({
        id: "rt_move",
        time: "Afternoon",
        pillar: "movement",
        tag: "General Habit",
        title: `Fit in an easy walk or stretch (${p.stepGoal.toLocaleString()} steps goal)`,
        why: "Short movement breaks help loosen stiff muscles during desk days."
      });
    }
    items.push({
      id: "rt_sleep",
      time: "Evening",
      pillar: "sleep",
      tag: "General Habit",
      title: `Aim to wind down for ~${p.sleepGoal} hrs of sleep`,
      why: "Consistent bedtimes often support steadier next-day focus."
    });
    return items;
  }

  function detectSupplementConflicts() {
    const names = state.supplements.map((s) => ({ name: s.name.toLowerCase(), timing: s.timing, raw: s.name }));
    const tips = [];
    const iron = names.find((s) => s.name.includes("iron"));
    const calcium = names.find((s) => s.name.includes("calcium"));
    if (iron && calcium && iron.timing === calcium.timing) {
      tips.push(`You listed ${iron.raw} and ${calcium.raw} at the same time — ask your doctor/pharmacist whether spacing them helps absorption.`);
    }
    const vitD = names.find((s) => s.name.includes("vitamin d") || s.name.includes("d3"));
    if (vitD && vitD.timing === "Empty Stomach") {
      tips.push(`Vitamin D is often taken with food — ask your doctor whether moving ${vitD.raw} to a meal fits your plan.`);
    }
    if (iron && iron.timing === "With Breakfast") {
      tips.push(`Tea/coffee can reduce iron absorption — ask your doctor about spacing ${iron.raw} away from hot drinks.`);
    }
    return tips;
  }

  // Maya: honest rule-based wellness guide (NOT a doctor, NO cloud AI yet)
  function generateMayaReply(question) {
    if (hasEmergencyRedFlag(question)) {
      return `Please get real medical help right away.\n\nWhat you mentioned may be an urgent symptom. I am Maya, a rule-based wellness guide (not a doctor), and cannot handle emergencies.\n\n• India: Call 112 or 108\n• US / Canada: Call 911\n• UK: Call 999\n• Or go to the nearest hospital / ask someone nearby to stay with you.`;
    }

    const q = question.toLowerCase();
    const p = state.profile;
    const userName = p.name ? ` ${p.name}` : "";
    const targetDate = activeView === "today" ? activeDate : todayISO();
    const dayLabel = prettyDate(targetDate);
    const hasLog = dayHasAnyLog(targetDate);
    const dayLog = getDayLog(targetDate);
    const score = calcDayScore(targetDate);
    const streaks = calcStreaks();
    const flagged = state.markers.map((m) => ({ m, ev: evaluateMarker(m) })).filter((x) => x.ev.status !== "optimal");
    const mealNames = (dayLog.food || []).map((f) => `${f.type}: "${f.name}"`);
    const moveNames = (dayLog.movement || []).map((m) => `"${m.name}" (${m.minutes} min)`);
    const takenSupps = state.supplements.filter((s) => (dayLog.suppsTaken || []).includes(s.id));
    const pendingSupps = state.supplements.filter((s) => !(dayLog.suppsTaken || []).includes(s.id));
    const conflicts = detectSupplementConflicts();

    if (/^(hi|hey|hello|namaste|good morning|good evening|good afternoon|yo)\b/.test(q.trim())) {
      return hasLog
        ? `Hi${userName}! I'm Maya (rule-based wellness guide, running locally in your browser).\n\nFor ${dayLabel}, you've logged ${mealNames.length} meal(s), ${dayLog.water}/${p.waterGoal} water glasses, and ${(dayLog.steps || 0).toLocaleString()} steps. Ask to summarize your day, supplements, or entered lab values.`
        : `Hi${userName}! I'm Maya (rule-based wellness guide, running locally in your browser).\n\nYou haven't logged anything for ${dayLabel} yet — try logging 1 glass of water or entering a lab value manually in Records.`;
    }

    if (/how am i doing|check[- ]?in|my day|summary|progress|score|status/.test(q)) {
      if (!hasLog && state.markers.length === 0) {
        return `No data logged for ${dayLabel} yet${userName}. Start with one easy step: log today's water, a meal, or one lab value manually in Records.`;
      }
      return `Here's your ${dayLabel} summary${userName}${score !== null ? ` (check-in score: ${score}%)` : ""}:\n\n• Food & Water: ${mealNames.length ? mealNames.join(", ") : "no meals logged"} | ${dayLog.water}/${p.waterGoal} water\n• Movement: ${(dayLog.steps || 0).toLocaleString()}/${p.stepGoal.toLocaleString()} steps${moveNames.length ? ` — ${moveNames.join(", ")}` : ""}\n• Sleep: ${dayLog.sleep ? `${dayLog.sleep.hours} hrs (${dayLog.sleep.quality})` : "not logged yet"}\n• Supplements checked: ${takenSupps.length}/${state.supplements.length}\n• Lab values entered: ${state.markers.length} (${flagged.length} outside range)`;
    }

    if (/supplement|pill|tablet|vitamin|dose|conflict|clash|spacing|timing/.test(q)) {
      if (state.supplements.length === 0) {
        return `No supplements listed yet${userName}. Add only supplements you actually take (or your doctor recommended) under Today → Supplements to keep track.`;
      }
      const list = state.supplements.map((s) => `${(dayLog.suppsTaken || []).includes(s.id) ? "✓" : "○"} ${s.name} (${s.dose}) — ${s.timing}`);
      const notes = conflicts.length ? `\n\nQuestions worth asking your doctor/pharmacist:\n• ${conflicts.join("\n• ")}` : `\n\nNo common spacing flags matched your list.`;
      return `Your ${dayLabel} supplements checklist (${takenSupps.length}/${state.supplements.length} checked):\n\n${list.join("\n")}${notes}`;
    }

    if (/lab|report|blood|marker|result|vitamin d|b12|iron|ferritin|hba1c|sugar|glucose|tsh|thyroid|cholesterol|hemoglobin/.test(q)) {
      if (state.markers.length === 0) {
        return `You haven't entered any lab values yet${userName}. Heal Track does not auto-read PDFs — go to Records and type in key numbers manually (with your lab's own units and range).`;
      }
      const lines = state.markers.map((m) => {
        const ev = evaluateMarker(m);
        return `• ${m.name}: ${m.value} ${m.unit} (${ev.label} vs ${ev.rangeLabel})`;
      });
      return `Here are the ${state.markers.length} lab value(s) you entered manually:\n\n${lines.join("\n")}\n\nBring these questions to your doctor — reference ranges vary by lab, age, and health history.`;
    }

    if (/eat|food|meal|diet|water|hydrat/.test(q)) {
      return `${mealNames.length ? `Meals logged for ${dayLabel}: ${mealNames.join(", ")}.` : `No meals logged for ${dayLabel} yet.`}\n\nWater: ${dayLog.water}/${p.waterGoal} glasses (streak: ${streaks.water.current}d).\nGeneral meal idea (${p.diet || "Balanced"}): aim for a comfortable mix of protein, vegetables/fiber, and whole carbs.`;
    }

    if (/walk|move|step|exercise|yoga|stretch|workout/.test(q)) {
      return `${moveNames.length ? `Logged today: ${moveNames.join(", ")}.` : `No activity logged for ${dayLabel} yet.`}\n\nSteps: ${(dayLog.steps || 0).toLocaleString()} / ${p.stepGoal.toLocaleString()} (streak: ${streaks.steps.current}d).\nEasy idea: a relaxed 10–15 min walk or 5-min stretch break.`;
    }

    if (/sleep|bed|tired|energy|wind down|rest/.test(q)) {
      return `${dayLog.sleep ? `Last logged sleep (${dayLabel}): ${dayLog.sleep.hours} hrs (${dayLog.sleep.quality}).` : `Sleep isn't logged for ${dayLabel} yet.`}\n\nGeneral wind-down idea: dimming screens 20–30 minutes before bed and keeping similar sleep/wake times often helps steady energy.`;
    }

    return `I'm Maya, a rule-based wellness guide running built-in scripts in this browser (no cloud AI yet).${hasLog ? ` I can see ${dayLabel}'s logs (${dayLog.water} water, ${(dayLog.steps || 0).toLocaleString()} steps, ${mealNames.length} meal(s)).` : " Start by logging a glass of water, meal, or lab value."}\n\nTry asking:\n• "How am I doing today?"\n• "Summarize my lab values"\n• "Check my supplement spacing"\n• "Tips for winding down tonight"`;
  }

  // Toast helper
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
  }

  // View switching with REAL routes
  function switchView(viewName, pillarFocus = null, options = {}) {
    const safeView = ROUTES[viewName] ? viewName : "home";
    if (safeView !== "chat" && voiceModeOpen) closeVoiceMode();
    if (isListening) stopListening();
    activeView = safeView;
    if (!options.skipRoutePush) pushRoute(safeView, Boolean(options.replaceRoute));

    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${safeView}`));
    document.querySelectorAll("[data-nav]").forEach((el) => {
      if (el.classList.contains("nav-link") || el.classList.contains("mobile-nav-btn") || el.id === "mayaNavBtn") {
        el.classList.toggle("active", el.dataset.nav === safeView);
      }
    });
    if (pillarFocus && safeView === "today") switchPillarTab(pillarFocus);
    syncFloatingWidgetUI();
    renderAll();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function switchPillarTab(pillar) {
    document.querySelectorAll(".pillar-tab").forEach((t) => t.classList.toggle("active", t.dataset.pillar === pillar));
    document.querySelectorAll(".pillar-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${pillar}`));
  }

  // ================= LOCAL PROFILE MODAL =================
  function renderProfileUI() {
    const navBtn = document.getElementById("profileNavBtn");
    const avatar = document.getElementById("profileNavAvatar");
    const label = document.getElementById("profileNavLabel");
    const chatPill = document.getElementById("chatModePill");
    const unsavedBanner = document.getElementById("unsavedBanner");
    const unsavedText = document.getElementById("unsavedBannerText");
    const backupBanner = document.getElementById("backupNudgeBanner");

    if (activeProfile) {
      const displayName = state.profile.name || activeProfile.name || "Profile";
      navBtn.classList.add("signed-in");
      avatar.hidden = false;
      avatar.textContent = displayName.charAt(0).toUpperCase();
      label.textContent = displayName.length > 12 ? displayName.slice(0, 12) : displayName;
      if (chatPill) {
        chatPill.textContent = "Saved on this device only";
        chatPill.classList.remove("guest");
      }
      if (unsavedBanner) unsavedBanner.hidden = true;

      // Calm Backup Nudge if user has local data and hasn't backed up in 7+ days
      if (backupBanner) {
        const hasData = hasAnyUserActivity();
        const today = todayISO();
        const daysSinceBackup = state.lastBackupAt
          ? Math.floor((Date.now() - new Date(state.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24))
          : 999;
        const shouldNudge = hasData && daysSinceBackup >= 7 && state.backupNudgeDismissedDate !== today;
        backupBanner.hidden = !shouldNudge;
      }
    } else {
      navBtn.classList.remove("signed-in");
      avatar.hidden = true;
      label.textContent = "Create Local Profile";
      if (chatPill) {
        chatPill.textContent = "Unsaved preview";
        chatPill.classList.add("guest");
      }
      if (backupBanner) backupBanner.hidden = true;
      if (unsavedBanner) {
        unsavedBanner.hidden = false;
        unsavedBanner.classList.toggle("has-unsaved", unsavedDirty);
        unsavedText.innerHTML = unsavedDirty
          ? `<strong>Unsaved changes:</strong> Refreshing clears this preview. Create a <strong>local-only profile (no password)</strong> to save in this browser.`
          : `<strong>Unsaved preview:</strong> Entries stay only until you refresh. Create a <strong>local-only profile (no password)</strong> to save in this browser.`;
      }
    }

    const acctCard = document.getElementById("accountStatusCard");
    if (acctCard) {
      if (activeProfile) {
        const displayName = state.profile.name || activeProfile.name;
        acctCard.className = "account-status-card signed-in";
        acctCard.innerHTML = `
          <div class="acct-meta">
            <strong>${escapeHtml(displayName)} (Local-Only Profile)</strong>
            <span>Saved on this device only &bull; No password &bull; No cloud sync</span>
          </div>
          <button class="btn btn-outline btn-sm" id="switchProfileBtn" type="button">Switch / Exit</button>
        `;
      } else {
        acctCard.className = "account-status-card guest";
        acctCard.innerHTML = `
          <div class="acct-meta">
            <strong>Unsaved preview</strong>
            <span>Create a local-only profile (no password) to save on this device</span>
          </div>
          <button class="btn btn-primary btn-sm" id="settingsCreateProfileBtn" type="button">Create Profile</button>
        `;
      }
    }

    const exportBtn = document.getElementById("exportDataBtn");
    if (exportBtn) exportBtn.disabled = !activeProfile;
    const legalExportBtn = document.getElementById("legalExportBtn");
    if (legalExportBtn) legalExportBtn.disabled = !activeProfile;
    const importInput = document.getElementById("importDataInput");
    if (importInput) importInput.disabled = !activeProfile;
    const lastBackupEl = document.getElementById("lastBackupStatus");
    if (lastBackupEl) {
      lastBackupEl.textContent = state.lastBackupAt
        ? `Last backup: ${new Date(state.lastBackupAt).toLocaleDateString()}`
        : "Last backup: Never exported (recommended weekly)";
    }
    const delBtn = document.getElementById("deleteProfileBtn");
    if (delBtn) delBtn.textContent = activeProfile ? "Delete Local Profile & Data" : "Clear Unsaved Preview";
  }

  function openLocalProfileModal() {
    const profiles = getProfiles();
    const wrap = document.getElementById("existingProfilesWrap");
    const listEl = document.getElementById("savedProfilesList");
    if (profiles.length > 0) {
      wrap.hidden = false;
      listEl.innerHTML = profiles.map((p) => `
        <button class="saved-profile-chip ${activeProfile && activeProfile.id === p.id ? "active" : ""}" type="button" data-select-profile="${escapeHtml(p.id)}">
          <span class="auth-nav-avatar">${escapeHtml((p.name || "P").charAt(0).toUpperCase())}</span>
          <span>${escapeHtml(p.name)}</span>
        </button>
      `).join("");
    } else {
      wrap.hidden = true;
    }
    document.getElementById("localProfileModal").hidden = false;
    document.getElementById("localProfileNameInput").focus();
  }

  function openLegalModal(tab = "privacy") {
    document.querySelectorAll("[data-legal-tab]").forEach((t) => t.classList.toggle("active", t.dataset.legalTab === tab));
    document.getElementById("legalPrivacyPane").hidden = tab !== "privacy";
    document.getElementById("legalTermsPane").hidden = tab !== "terms";
    document.getElementById("legalModalTitle").textContent = tab === "terms" ? "Terms of Use" : "Privacy Policy";
    document.getElementById("legalModal").hidden = false;
  }

  function handleDeleteMyData() {
    if (activeProfile) {
      const ok = confirm(`Permanently delete local profile "${activeProfile.name}" and ALL its saved logs, lab values, files, and chat history from this browser?\n\nThis cannot be undone.`);
      if (!ok) return;
      const list = getProfiles().filter((p) => p.id !== activeProfile.id);
      saveProfiles(list);
      try { localStorage.removeItem(profileDataKey(activeProfile.id)); } catch { /* ignore */ }
      setActiveProfileId(null);
      activeProfile = null;
      unsavedDirty = false;
      emergencyAlertActive = false;
      clearEditModes();
      state = buildEmptyState();
      document.getElementById("settingsModal").hidden = true;
      document.getElementById("legalModal").hidden = true;
      switchView("home");
      showToast("Local profile and all data permanently deleted.");
    } else {
      const ok = confirm("Clear all unsaved preview entries?");
      if (!ok) return;
      unsavedDirty = false;
      emergencyAlertActive = false;
      clearEditModes();
      state = buildEmptyState();
      document.getElementById("settingsModal").hidden = true;
      document.getElementById("legalModal").hidden = true;
      renderAll();
      showToast("Unsaved preview cleared.");
    }
  }

  function exportJsonBackup() {
    if (!activeProfile) {
      showToast("Create a local profile first to export a backup.");
      return;
    }
    state.lastBackupAt = new Date().toISOString();
    saveState();
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `heal-track-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    renderProfileUI();
    showToast("Backup downloaded safely!");
  }

  // ================= RENDER FUNCTIONS =================

  function renderSampleBanner() {
    const banner = document.getElementById("sampleBanner");
    if (!banner) return;
    banner.hidden = !(state.isSample && !state.bannerDismissed);
  }

  function renderHome() {
    const today = getDayLog(todayISO());
    const hasToday = dayHasAnyLog(todayISO());
    const score = calcDayScore(todayISO());
    const flagged = state.markers.map((m) => ({ m, ev: evaluateMarker(m) })).filter((x) => x.ev.status !== "optimal");
    const name = state.profile.name ? `, ${state.profile.name}` : "";

    document.getElementById("heroGreeting").textContent = hasToday ? `Today${name}` : `Welcome${name}`;
    document.getElementById("heroDate").textContent = hasToday ? "Today's Snapshot" : "Start Your Day";
    document.getElementById("heroScoreText").textContent = score !== null ? `${score}%` : "—";

    const circ = 138.2;
    document.getElementById("heroProgressCircle").style.strokeDashoffset = score !== null ? String(circ - (circ * score) / 100) : String(circ);

    document.getElementById("heroFloatLab").textContent = state.markers.length
      ? `${state.markers.length} lab value${state.markers.length > 1 ? "s" : ""} entered`
      : "No lab values yet";
    document.getElementById("heroFloatRoutine").textContent = hasToday ? "Today logged" : "Start with 1 step";

    const suppDone = today.suppsTaken?.length || 0;
    const suppTotal = state.supplements.length;
    const previewData = [
      { label: "Food & Water", val: (today.food.length || today.water) ? `${today.food.length}m · ${today.water}w` : "Log first meal", color: PILLARS.food.color },
      { label: "Movement", val: (today.steps || today.movement.length) ? `${(today.steps || 0).toLocaleString()} steps` : "Not logged yet", color: PILLARS.movement.color },
      { label: "Sleep", val: today.sleep ? `${today.sleep.hours} hrs` : "Not logged yet", color: PILLARS.sleep.color },
      { label: "Supplements", val: suppTotal ? `${suppDone}/${suppTotal} taken` : "None added yet", color: PILLARS.supplements.color }
    ];
    document.getElementById("heroPreviewPillars").innerHTML = previewData.map((p) => `
      <div class="mini-pillar">
        <span style="color:${p.color}">${escapeHtml(p.label)}</span>
        <strong>${escapeHtml(p.val)}</strong>
      </div>
    `).join("");

    document.getElementById("heroCoachTip").textContent = hasToday
      ? `You've started today (${today.water}/${state.profile.waterGoal} water, ${today.food.length} meal(s)). Keep it simple.`
      : "Log your first meal, water glass, or lab value to get a gentle next step.";

    const moveMins = (today.movement || []).reduce((s, m) => s + Number(m.minutes || 0), 0);
    const homeStats = {
      food: (today.food.length || today.water) ? `${today.food.length} meals · ${today.water} glasses` : "Log your first meal",
      movement: (today.steps || moveMins) ? `${(today.steps || 0).toLocaleString()} steps · ${moveMins} min` : "Log a short walk",
      sleep: today.sleep ? `${today.sleep.hours} hrs · ${today.sleep.quality}` : "Not logged yet",
      supplements: suppTotal ? `${suppDone}/${suppTotal} checked` : "None added yet"
    };
    document.getElementById("homePillarsGrid").innerHTML = Object.values(PILLARS).map((p) => `
      <button class="pillar-card" type="button" data-open-pillar="${p.id}">
        <span class="pillar-card-icon" style="background:${p.soft};color:${p.color}">${p.icon}</span>
        <h3>${escapeHtml(p.label)}</h3>
        <p>${escapeHtml(p.desc)}</p>
        <div class="pillar-card-stat" style="color:${p.color}">
          <span>${escapeHtml(homeStats[p.id])}</span>
          <span>Open &rarr;</span>
        </div>
      </button>
    `).join("");

    // Dark Bento Dashboard (honest empty states!)
    const darkArc = 289;
    document.getElementById("darkGaugeArc").style.strokeDashoffset = score !== null ? String(darkArc - (darkArc * score) / 100) : String(darkArc);
    document.getElementById("darkGaugeVal").textContent = score !== null ? String(score) : "—";
    document.getElementById("darkGaugeFoot").textContent = score !== null ? "Based on today's logs" : "Log today to start";

    const days = Array.from({ length: 7 }, (_, i) => shiftDate(todayISO(), i - 6));
    const anyLoggedInWeek = days.some((iso) => dayHasAnyLog(iso));
    document.getElementById("homeMiniBarsFoot").textContent = anyLoggedInWeek ? "Based strictly on logged days" : "No days logged yet";
    document.getElementById("homeMiniBars").innerHTML = days.map((iso) => {
      const s = calcDayScore(iso);
      const isT = iso === todayISO();
      return `
        <div class="mbar-col" title="${prettyDate(iso)}: ${s !== null ? `${s}%` : "No logs"}">
          <div class="mbar ${s === null ? "empty" : ""} ${isT && s !== null ? "today" : ""}" style="height:${s !== null ? Math.max(10, s) : 6}%"></div>
          <span class="mbar-lbl">${escapeHtml(shortDayLabel(iso).slice(0, 2))}</span>
        </div>
      `;
    }).join("");

    document.getElementById("homeActiveFlags").innerHTML = state.markers.length
      ? state.markers.slice(0, 3).map((m) => {
          const ev = evaluateMarker(m);
          return `
            <div class="dark-flag-pill">
              <span><strong>${escapeHtml(m.name)}</strong> &bull; ${escapeHtml(m.value)} ${escapeHtml(m.unit)}</span>
              <span class="badge-status status-${ev.status}">${escapeHtml(ev.label)}</span>
            </div>
          `;
        }).join("")
      : `<div class="dark-flag-pill"><span>No lab values entered yet — add one manually in Records.</span></div>`;

    document.getElementById("promoCtxFood").textContent = (today.food.length || today.water) ? `${today.food.length} meals, ${today.water}/${state.profile.waterGoal}w` : "No meals logged yet";
    document.getElementById("promoCtxMove").textContent = (today.steps || moveMins) ? `${(today.steps || 0).toLocaleString()} steps` : "No activity logged yet";
    document.getElementById("promoCtxSleep").textContent = today.sleep ? `${today.sleep.hours} hrs (${today.sleep.quality})` : "Not logged yet";
    document.getElementById("promoCtxLabs").textContent = (state.markers.length || suppTotal) ? `${state.markers.length} value(s) · ${suppDone}/${suppTotal} supp` : "None entered yet";
  }

  function renderToday() {
    document.getElementById("activeDateInput").value = activeDate;
    const p = state.profile;
    const name = p.name ? `, ${p.name}` : "";
    document.getElementById("todayGreeting").textContent = activeDate === todayISO() ? `Today's Tracker${name}` : `${prettyDate(activeDate)}'s Tracker`;

    // First-step onboarding strip when completely empty
    const firstStepBar = document.getElementById("todayFirstStepBar");
    if (firstStepBar) firstStepBar.hidden = hasAnyUserActivity();

    // Compact Reminders pill count
    const remCount = countEnabledReminders();
    const remLabel = document.getElementById("remindersBtnLabel");
    if (remLabel) remLabel.textContent = remCount > 0 ? `Reminders (${remCount})` : "Reminders";

    // Compact Body Profile pill
    const profBtn = document.getElementById("todayProfileBtn");
    const profLabel = document.getElementById("todayProfileBtnLabel");
    const profDot = document.getElementById("todayProfileDot");
    const bmiInfo = calcBMI(p.weightKg, p.heightCm);
    if (p.weightKg && p.heightCm && bmiInfo) {
      profBtn.classList.remove("needs-setup");
      profDot.hidden = true;
      profLabel.textContent = `Profile · BMI ${bmiInfo.bmi}`;
    } else {
      profBtn.classList.add("needs-setup");
      profDot.hidden = false;
      profLabel.textContent = "Body Profile";
    }

    const log = getDayLog(activeDate);
    const hasLog = dayHasAnyLog(activeDate);
    const score = calcDayScore(activeDate);
    const arc = 226.2;
    document.getElementById("todayScoreArc").style.strokeDashoffset = score !== null ? String(arc - (arc * score) / 100) : String(arc);
    document.getElementById("todayScoreNum").textContent = score !== null ? `${score}%` : "—";
    document.getElementById("todayScoreHeadline").textContent = !hasLog ? "Ready when you are" : score >= 75 ? "Steady day logged" : "Nice start today";
    document.getElementById("todayScoreSub").textContent = !hasLog
      ? "Log your first meal, water, walk, or sleep entry to start."
      : `${log.food.length} meal(s) · ${log.water}/${p.waterGoal} water · ${(log.steps || 0).toLocaleString()} steps`;

    const suppDone = log.suppsTaken.length;
    const suppTotal = state.supplements.length;
    const moveMins = log.movement.reduce((s, m) => s + Number(m.minutes || 0), 0);
    const qStats = [
      { label: "Food & Water", val: `${log.water}/${p.waterGoal}`, sub: log.food.length ? `${log.food.length} meal(s) logged` : "Log first meal", color: PILLARS.food.color },
      { label: "Movement", val: (log.steps || 0).toLocaleString(), sub: moveMins ? `${moveMins} active min` : "Log a walk", color: PILLARS.movement.color },
      { label: "Sleep", val: log.sleep ? `${log.sleep.hours}h` : "—", sub: log.sleep ? log.sleep.quality : "Not logged", color: PILLARS.sleep.color },
      { label: "Supplements", val: suppTotal ? `${suppDone}/${suppTotal}` : "—", sub: suppTotal ? "checked today" : "None added", color: PILLARS.supplements.color }
    ];
    document.getElementById("todayQuickStats").innerHTML = qStats.map((q) => `
      <div class="qstat-card">
        <span class="qstat-label"><span class="qstat-dot" style="background:${q.color}"></span>${escapeHtml(q.label)}</span>
        <span class="qstat-val">${escapeHtml(q.val)}</span>
        <span class="qstat-sub">${escapeHtml(q.sub)}</span>
      </div>
    `).join("");

    const streaks = calcStreaks();
    const summaryText = document.getElementById("trendsSummaryText");
    if (summaryText) {
      summaryText.textContent = (streaks.steps.current || streaks.water.current || streaks.sleep.current)
        ? `Steps: ${streaks.steps.current}d · Water: ${streaks.water.current}d · Sleep: ${streaks.sleep.current}d`
        : "No streaks yet — log a day to start";
    }

    const todayLog = getDayLog(todayISO());
    const streakDefs = [
      { label: "Steps Streak", goalText: `${p.stepGoal.toLocaleString()}/day`, color: PILLARS.movement.color, pct: Math.min(100, Math.round(((todayLog.steps || 0) / Math.max(1, p.stepGoal)) * 100)), data: streaks.steps },
      { label: "Water Streak", goalText: `${p.waterGoal}/day`, color: PILLARS.food.color, pct: Math.min(100, Math.round(((todayLog.water || 0) / Math.max(1, p.waterGoal)) * 100)), data: streaks.water },
      { label: "Sleep Streak", goalText: `${p.sleepGoal} hrs`, color: PILLARS.sleep.color, pct: Math.min(100, Math.round((((todayLog.sleep?.hours) || 0) / Math.max(1, p.sleepGoal)) * 100)), data: streaks.sleep }
    ];
    document.getElementById("todayStreaksGrid").innerHTML = streakDefs.map((s) => `
      <div class="streak-card ${s.data.current > 0 ? "active-streak" : ""}">
        <div class="streak-top">
          <span class="streak-label"><span class="qstat-dot" style="background:${s.color}"></span>${escapeHtml(s.label)}</span>
          <span class="streak-badge">${s.data.hitToday ? "Hit Today ✓" : escapeHtml(s.goalText)}</span>
        </div>
        <div class="streak-main">
          <span class="streak-count">${s.data.current}<small>day${s.data.current === 1 ? "" : "s"}</small></span>
          <span class="streak-best">Best: ${s.data.best}d</span>
        </div>
        <div class="streak-bar"><div class="streak-bar-fill" style="width:${s.pct}%;background:${s.color}"></div></div>
      </div>
    `).join("");

    // 1-Tap Quick Chips
    document.getElementById("foodQuickChips").innerHTML = getQuickMealPresets().map((m) => `
      <button class="quick-chip-btn food-chip" type="button" data-quick-food="${escapeHtml(m.name)}" data-quick-feel="${escapeHtml(m.feel)}">+ ${escapeHtml(m.label)}</button>
    `).join("");
    document.getElementById("moveQuickChips").innerHTML = QUICK_MOVE_PRESETS.map((m, idx) => `
      <button class="quick-chip-btn move-chip" type="button" data-quick-move-idx="${idx}">+ ${escapeHtml(m.label)}</button>
    `).join("");

    // Food & Water
    document.getElementById("waterCountText").textContent = String(log.water || 0);
    document.getElementById("waterGoalText").textContent = String(p.waterGoal);
    document.getElementById("foodLogList").innerHTML = log.food.length
      ? log.food.map((f) => `
          <div class="log-item">
            <div class="log-item-main">
              <strong>${escapeHtml(f.name)}</strong>
              <span>${escapeHtml(f.type)} &bull; ${escapeHtml(f.feel)} &bull; ${escapeHtml(f.time || "")}</span>
            </div>
            <div class="log-actions">
              <button class="log-edit" type="button" data-edit-food="${escapeHtml(f.id)}">Edit</button>
              <button class="log-delete" type="button" data-del-food="${escapeHtml(f.id)}" aria-label="Delete meal">&times;</button>
            </div>
          </div>
        `).join("")
      : `<div class="empty-state">Log your first meal to start — tap a 1-tap chip or type above.</div>`;

    // Movement
    document.getElementById("stepsCountText").textContent = (log.steps || 0).toLocaleString();
    document.getElementById("stepsGoalText").textContent = p.stepGoal.toLocaleString();
    document.getElementById("movementLogList").innerHTML = log.movement.length
      ? log.movement.map((m) => `
          <div class="log-item">
            <div class="log-item-main">
              <strong>${escapeHtml(m.name)}</strong>
              <span>${escapeHtml(m.minutes)} min &bull; ${escapeHtml(m.intensity)} &bull; ${escapeHtml(m.time || "")}</span>
            </div>
            <div class="log-actions">
              <button class="log-edit" type="button" data-edit-move="${escapeHtml(m.id)}">Edit</button>
              <button class="log-delete" type="button" data-del-move="${escapeHtml(m.id)}" aria-label="Delete activity">&times;</button>
            </div>
          </div>
        `).join("")
      : `<div class="empty-state">No movement logged yet — tap "10 min walk" above to start.</div>`;

    // Sleep
    const badge = document.getElementById("sleepSummaryBadge");
    if (log.sleep) {
      badge.textContent = `${log.sleep.hours} hrs · ${log.sleep.quality}`;
      document.getElementById("sleepBedtime").value = log.sleep.bedtime;
      document.getElementById("sleepWake").value = log.sleep.wake;
      document.getElementById("sleepQuality").value = log.sleep.quality;
      document.getElementById("sleepNote").value = log.sleep.note || "";
      document.getElementById("sleepCoachNote").innerHTML =
        `<strong>General note:</strong> Logged ${log.sleep.hours} hrs (${escapeHtml(log.sleep.quality)}). <em>${INLINE_DISCLAIMER}</em>`;
    } else {
      badge.textContent = "Not logged yet";
      document.getElementById("sleepCoachNote").innerHTML =
        `<strong>General note:</strong> Consistent sleep and wake times often support steadier energy. <em>${INLINE_DISCLAIMER}</em>`;
    }

    // Supplements
    document.getElementById("suppChecklist").innerHTML = state.supplements.length
      ? state.supplements.map((s) => {
          const taken = log.suppsTaken.includes(s.id);
          if (editingSuppId === s.id) {
            const opts = SUPP_TIMINGS.includes(s.timing) ? SUPP_TIMINGS : [...SUPP_TIMINGS, s.timing];
            return `
              <div class="supp-row editing">
                <form class="supp-inline-edit" data-save-supp-form="${escapeHtml(s.id)}">
                  <input type="text" name="editSuppName" value="${escapeHtml(s.name)}" required />
                  <input type="text" name="editSuppDose" value="${escapeHtml(s.dose)}" required />
                  <select name="editSuppTiming">${opts.map((t) => `<option value="${escapeHtml(t)}" ${t === s.timing ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}</select>
                  <button class="btn btn-primary btn-xs" type="submit">Save</button>
                  <button class="btn btn-outline btn-xs" type="button" data-cancel-edit-supp>Cancel</button>
                </form>
              </div>
            `;
          }
          return `
            <div class="supp-row ${taken ? "taken" : ""}">
              <div class="supp-left" data-toggle-supp="${escapeHtml(s.id)}" role="checkbox" aria-checked="${taken}" tabindex="0">
                <span class="supp-check">${taken ? "&#10003;" : ""}</span>
                <div>
                  <strong>${escapeHtml(s.name)} — ${escapeHtml(s.dose)}</strong>
                  <span class="supp-meta">Timing note: ${escapeHtml(s.timing)}</span>
                </div>
              </div>
              <div class="log-actions">
                <button class="log-edit" type="button" data-edit-supp="${escapeHtml(s.id)}">Edit</button>
                <button class="log-delete" type="button" data-del-supp="${escapeHtml(s.id)}" aria-label="Remove supplement">&times;</button>
              </div>
            </div>
          `;
        }).join("")
      : `<div class="empty-state">No supplements added yet. Only add items you actually take or your doctor recommended.</div>`;

    syncEditFormUI();

    const conflicts = detectSupplementConflicts();
    const conflictEl = document.getElementById("suppConflictTip");
    if (conflicts.length > 0) {
      conflictEl.className = "tip-box-cream";
      conflictEl.innerHTML = `<strong>Questions to confirm with your doctor/pharmacist:</strong><br>${conflicts.map((c) => `• ${escapeHtml(c)}`).join("<br>")}<br><em>${INLINE_DISCLAIMER}</em>`;
    } else {
      conflictEl.className = "tip-box-mint";
      conflictEl.innerHTML = `<strong>General spacing check:</strong> No common spacing flags matched your list. <em>${INLINE_DISCLAIMER}</em>`;
    }

    // 7-Day Bars
    const days = Array.from({ length: 7 }, (_, i) => shiftDate(activeDate, i - 6));
    document.getElementById("todayWeeklyBars").innerHTML = days.map((iso) => {
      const s = calcDayScore(iso);
      return `
        <div class="wbar-col">
          <span class="wbar-pct">${s !== null ? `${s}%` : "—"}</span>
          <div class="wbar-track">
            <div class="wbar-fill ${iso === activeDate && s !== null ? "active" : ""}" style="height:${s !== null ? Math.max(4, s) : 0}%"></div>
          </div>
          <span class="wbar-day">${escapeHtml(shortDayLabel(iso))}</span>
        </div>
      `;
    }).join("");

    // General Habit Notes Timeline — disclaimer directly on EVERY card!
    const routine = buildCustomRoutine();
    document.getElementById("routineSourceSummary").textContent = state.markers.length
      ? `Includes general notes linked to ${state.markers.length} manually entered lab value(s).`
      : `Built from general daily habits. Enter lab values manually in Records if desired.`;

    document.getElementById("routineTimeline").innerHTML = routine.map((item) => {
      const done = log.routineDone.includes(item.id);
      const pl = PILLARS[item.pillar] || PILLARS.food;
      return `
        <div class="timeline-item ${done ? "done" : ""}" data-toggle-routine="${escapeHtml(item.id)}" role="checkbox" aria-checked="${done}" tabindex="0">
          <span class="timeline-check">${done ? "&#10003;" : ""}</span>
          <div class="timeline-content">
            <div class="timeline-top">
              <span class="timeline-time">${escapeHtml(item.time)}</span>
              <span class="timeline-tag" style="background:${pl.soft};color:${pl.color}">${escapeHtml(item.tag)}</span>
            </div>
            <strong>${escapeHtml(item.title)}</strong>
            <span class="timeline-why">${escapeHtml(item.why)}</span>
            <span class="timeline-disclaimer">${INLINE_DISCLAIMER}</span>
          </div>
        </div>
      `;
    }).join("");
  }

  function applyMarkerPresetFields(presetKey, keepCustomValues = false) {
    const preset = MARKER_PRESETS[presetKey] || MARKER_PRESETS.custom;
    const isCustom = presetKey === "custom";
    document.getElementById("customMarkerWrap").hidden = !isCustom;
    document.getElementById("markerRangeSource").textContent = `Source: ${preset.source}`;
    if (!keepCustomValues) {
      document.getElementById("markerUnit").value = isCustom ? "" : preset.unit;
      document.getElementById("markerRefLow").value = preset.low !== "" ? preset.low : "";
      document.getElementById("markerRefHigh").value = preset.high !== "" ? preset.high : "";
    }
  }

  function renderRecords() {
    const sel = document.getElementById("markerPreset");
    if (sel.options.length === 0) {
      sel.innerHTML = Object.values(MARKER_PRESETS).map((p) =>
        `<option value="${p.key}">${escapeHtml(p.name)} (${escapeHtml(p.refText)})</option>`
      ).join("");
      document.getElementById("markerDate").value = todayISO();
      applyMarkerPresetFields(sel.value);
    }

    const grid = document.getElementById("markersGrid");
    if (state.markers.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">No lab values entered yet. Enter one manually above (with your lab's own units and range).</div>`;
    } else {
      grid.innerHTML = state.markers.map((m) => {
        const ev = evaluateMarker(m);
        return `
          <div class="marker-card">
            <div class="marker-top">
              <span class="marker-name">${escapeHtml(m.name)}</span>
              <span class="badge-status status-${ev.status}">${escapeHtml(ev.label)}</span>
            </div>
            <div class="marker-value">${escapeHtml(m.value)} <small>${escapeHtml(m.unit)}</small></div>
            <div class="marker-ref">${escapeHtml(ev.rangeLabel)}</div>
            <div class="marker-source">${escapeHtml(ev.sourceText)}</div>
            <p class="marker-meaning">${escapeHtml(ev.meaning)}</p>
            <p class="marker-disclaimer">${INLINE_DISCLAIMER}</p>
            <div class="marker-foot">
              <span>Tested ${escapeHtml(m.date)}</span>
              <div class="log-actions">
                <button class="log-edit" type="button" data-edit-marker="${escapeHtml(m.id)}">Edit</button>
                <button class="log-delete" type="button" data-del-marker="${escapeHtml(m.id)}" aria-label="Delete marker">&times;</button>
              </div>
            </div>
          </div>
        `;
      }).join("");
    }

    const flagged = state.markers.map((m) => ({ m, ev: evaluateMarker(m) })).filter((x) => x.ev.status !== "optimal");
    document.getElementById("activeCustomRulesGrid").innerHTML = flagged.length
      ? flagged.map(({ m, ev }) => {
          const rule = ev.status === "low" ? ev.preset.routineLow : ev.preset.routineHigh;
          const food = ev.status === "low" ? ev.preset.foodTipLow : ev.preset.foodTipHigh;
          return `
            <div class="crule-card">
              <span class="crule-pill">${escapeHtml(m.name)} &bull; ${escapeHtml(ev.label)}</span>
              <strong>${escapeHtml(rule ? rule.title : "General tracking note")}</strong>
              <p>${escapeHtml(food || ev.meaning)}</p>
              <span class="inline-disclaimer-dark">${INLINE_DISCLAIMER}</span>
            </div>
          `;
        }).join("")
      : `<div class="crule-card" style="grid-column:1/-1"><strong>No out-of-range lab values entered</strong><p>Enter a lab value manually above to see general discussion notes linked to it.</p></div>`;

    const docsGrid = document.getElementById("docsVaultGrid");
    if (state.documents.length === 0) {
      docsGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">No files stored yet. Uploaded PDFs/photos are saved locally for safekeeping (not auto-scanned).</div>`;
    } else {
      docsGrid.innerHTML = state.documents.map((doc) => {
        const ext = (doc.fileName || "file").split(".").pop().toUpperCase().slice(0, 4);
        return `
          <div class="doc-card">
            <div class="doc-top">
              <span class="doc-badge">${escapeHtml(ext)}</span>
              <button class="log-delete" type="button" data-del-doc="${escapeHtml(doc.id)}" aria-label="Delete document">&times;</button>
            </div>
            <strong>${escapeHtml(doc.title)}</strong>
            <span class="doc-meta">${escapeHtml(doc.date)} &bull; ${escapeHtml(doc.fileName)}</span>
            <p class="doc-note">${escapeHtml(doc.notes || "Stored locally for reference (not auto-scanned).")}</p>
            <div class="doc-actions">
              <button class="btn btn-outline btn-sm" type="button" data-preview-doc="${escapeHtml(doc.id)}">View</button>
              ${doc.dataUrl ? `<a class="btn btn-outline btn-sm" href="${doc.dataUrl}" download="${escapeHtml(doc.fileName)}">Download</a>` : ""}
            </div>
          </div>
        `;
      }).join("");
    }
  }

  function renderMayaChat() {
    const today = getDayLog(todayISO());
    const score = calcDayScore(todayISO());
    const suppDone = today.suppsTaken?.length || 0;
    const streaks = calcStreaks();

    document.getElementById("chatContextList").innerHTML = `
      <div class="rctx-pill"><span>Score</span><strong>${score !== null ? `${score}%` : "—"}</strong></div>
      <div class="rctx-pill"><span>Food / Water</span><strong>${today.food.length}m · ${today.water}/${state.profile.waterGoal}w</strong></div>
      <div class="rctx-pill"><span>Steps</span><strong>${(today.steps || 0).toLocaleString()}</strong></div>
      <div class="rctx-pill"><span>Sleep</span><strong>${today.sleep ? `${today.sleep.hours}h` : "—"}</strong></div>
      <div class="rctx-pill"><span>Supplements</span><strong>${suppDone}/${state.supplements.length}</strong></div>
      <div class="rctx-pill"><span>Lab Values</span><strong>${state.markers.length} entered</strong></div>
      <div class="rctx-pill"><span>Streaks</span><strong>W:${streaks.water.current}d · St:${streaks.steps.current}d</strong></div>
    `;

    // Disclaimer directly under EVERY Maya reply!
    const msgBox = document.getElementById("chatMessages");
    msgBox.innerHTML = state.chat.map((c, idx) => `
      <div class="msg-row ${c.role === "user" ? "user" : "bot"}">
        <div class="msg-bubble">${escapeHtml(c.text)}${c.role === "bot" ? `<span class="bubble-disclaimer">${INLINE_DISCLAIMER}</span>` : ""}</div>
        <div class="msg-meta-row">
          <span class="msg-time">${escapeHtml(c.time || "")}</span>
          ${c.role === "bot" ? `<button class="msg-speak-btn ${isSpeaking && speakingMsgIndex === idx ? "speaking" : ""}" type="button" data-speak-msg="${idx}">${isSpeaking && speakingMsgIndex === idx ? "■ Stop" : "🔊 Listen"}</button>` : ""}
        </div>
      </div>
    `).join("");
    msgBox.scrollTop = msgBox.scrollHeight;

    const miniBox = document.getElementById("todayChatMessages");
    if (miniBox) {
      miniBox.innerHTML = state.chat.slice(-6).map((c) => `
        <div class="tdc-msg ${c.role === "user" ? "user" : "bot"}">${escapeHtml(c.text)}${c.role === "bot" ? `<span class="bubble-disclaimer">${INLINE_DISCLAIMER}</span>` : ""}</div>
      `).join("");
      miniBox.scrollTop = miniBox.scrollHeight;
    }
    syncEmergencyUI();
    syncVoiceUI();
  }

  function renderAll() {
    renderProfileUI();
    renderSampleBanner();
    renderHome();
    renderToday();
    renderRecords();
    renderMayaChat();
    syncFloatingWidgetUI();
  }

  function sendToMaya(text, options = {}) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const fromVoice = Boolean(options.fromVoice);
    const inCall = options.targetMode === "call" || voiceModeOpen;

    if (hasEmergencyRedFlag(trimmed)) {
      emergencyAlertActive = true;
      syncEmergencyUI();
    }

    state.chat.push({ role: "user", time: timeNow(), text: trimmed });
    saveState();
    renderMayaChat();

    const reply = generateMayaReply(trimmed);
    setTimeout(() => {
      state.chat.push({ role: "bot", time: timeNow(), text: reply });
      const idx = state.chat.length - 1;
      saveState();
      renderMayaChat();

      if (inCall) {
        document.getElementById("vcTranscriptLabel").textContent = "You asked";
        document.getElementById("vcTranscriptText").textContent = reply;
        speakText(reply, idx);
      } else if (autoSpeak || fromVoice) {
        speakText(reply, idx);
      }
    }, hasEmergencyRedFlag(trimmed) ? 60 : 280);
  }

  function openVoiceMode() {
    voiceModeOpen = true;
    populateVoicePicker();
    document.getElementById("voiceCallModal").hidden = false;
    syncVoiceUI();
  }
  function closeVoiceMode() {
    voiceModeOpen = false;
    stopListening();
    stopSpeaking();
    document.getElementById("voiceCallModal").hidden = true;
    syncVoiceUI();
  }

  function openSettingsModal(focusReminders = false) {
    const p = state.profile;
    document.getElementById("settingName").value = p.name || "";
    document.getElementById("settingWeight").value = p.weightKg || "";
    document.getElementById("settingHeight").value = p.heightCm || "";
    document.getElementById("settingAge").value = p.age || "";
    document.getElementById("settingActivity").value = p.activity || "Lightly Active";
    document.getElementById("settingGoal").value = p.goal || "More Energy";
    document.getElementById("settingDiet").value = p.diet || "Balanced / No restriction";
    document.getElementById("settingWater").value = p.waterGoal;
    document.getElementById("settingSteps").value = p.stepGoal;
    document.getElementById("settingSleep").value = p.sleepGoal;

    // Reminders fields
    const r = state.reminders || defaultReminders();
    ["water", "move", "supp", "sleep"].forEach((k) => {
      const cap = k.charAt(0).toUpperCase() + k.slice(1);
      document.getElementById(`rem${cap}Enabled`).checked = Boolean(r[k]?.enabled);
      document.getElementById(`rem${cap}Time`).value = r[k]?.time || "10:00";
    });
    document.getElementById("notifPermStatus").textContent = getNotifPermissionLabel();

    const box = document.getElementById("bmiLivePreview");
    const info = calcBMI(p.weightKg, p.heightCm);
    if (info) {
      box.hidden = false;
      box.textContent = `General BMI: ${info.bmi} (${info.label}) · ${cmToFeetIn(p.heightCm)}`;
    } else box.hidden = true;

    document.getElementById("settingsModal").hidden = false;
    if (focusReminders) {
      setTimeout(() => document.getElementById("remindersSectionHead")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  }

  function openDoctorSummary() {
    const p = state.profile;
    const bmiInfo = calcBMI(p.weightKg, p.heightCm);
    const streaks = calcStreaks();
    const routine = buildCustomRoutine();
    const todayFmt = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    const displayName = p.name || (activeProfile ? activeProfile.name : "Local User");

    document.getElementById("doctorSummarySheet").innerHTML = `
      <div class="ds-header">
        <div>
          <h3 class="ds-brand">Heal <span>Track</span> — Patient Summary</h3>
          <p class="ds-subtitle">Self-reported logs &amp; manually entered lab values for doctor discussion</p>
        </div>
        <div class="ds-meta">
          <strong>${escapeHtml(displayName)}</strong><br />Generated: ${escapeHtml(todayFmt)}<br />Goal: ${escapeHtml(p.goal || "Wellness")}
        </div>
      </div>
      <div class="ds-grid-4">
        <div class="ds-stat-box"><span>Weight / Height</span><strong>${p.weightKg ? `${escapeHtml(p.weightKg)} kg` : "—"} / ${p.heightCm ? `${escapeHtml(p.heightCm)} cm` : "—"}</strong></div>
        <div class="ds-stat-box"><span>BMI (General)</span><strong>${bmiInfo ? `${bmiInfo.bmi}` : "—"}</strong></div>
        <div class="ds-stat-box"><span>Age / Activity</span><strong>${p.age ? `${escapeHtml(p.age)} yrs` : "—"} &bull; ${escapeHtml(p.activity || "—")}</strong></div>
        <div class="ds-stat-box"><span>Diet</span><strong>${escapeHtml(p.diet || "Balanced")}</strong></div>
      </div>
      <div class="ds-section">
        <h4>Entered Lab Values</h4>
        ${state.markers.length
          ? `<table class="ds-table"><thead><tr><th>Marker</th><th>Value</th><th>Range Used</th><th>Status</th><th>Date</th></tr></thead><tbody>
              ${state.markers.map((m) => { const ev = evaluateMarker(m); return `<tr><td><strong>${escapeHtml(m.name)}</strong></td><td>${escapeHtml(m.value)} ${escapeHtml(m.unit)}</td><td>${escapeHtml(ev.rangeLabel)}</td><td>${escapeHtml(ev.label)}</td><td>${escapeHtml(m.date)}</td></tr>`; }).join("")}
            </tbody></table>`
          : `<p style="margin:0;color:#64748B">No lab values entered yet.</p>`}
      </div>
      <div class="ds-two-col">
        <div class="ds-section">
          <h4>Supplements Reported</h4>
          ${state.supplements.length
            ? `<table class="ds-table"><thead><tr><th>Name</th><th>Dose</th><th>Timing</th></tr></thead><tbody>${state.supplements.map((s) => `<tr><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.dose)}</td><td>${escapeHtml(s.timing)}</td></tr>`).join("")}</tbody></table>`
            : `<p style="margin:0;color:#64748B">None listed.</p>`}
        </div>
        <div class="ds-section">
          <h4>General Habit Notes (${streaks.water.current}d water streak)</h4>
          <ul class="ds-list">${routine.map((r) => `<li><strong>${escapeHtml(r.time)}:</strong> ${escapeHtml(r.title)}</li>`).join("")}</ul>
        </div>
      </div>
      <div class="ds-section" style="margin-bottom:0">
        <h4>Questions for Your Doctor</h4>
        <textarea class="ds-notes-box" placeholder="Write symptoms, changes, or questions before printing..."></textarea>
      </div>
      <div class="ds-footer">${INLINE_DISCLAIMER} Generated by Heal Track (Device-Only Preview V1). Lab ranges vary by lab, age, and sex.</div>
    `;
    document.getElementById("doctorSummaryModal").hidden = false;
  }

  function openDocPreview(docId) {
    const doc = state.documents.find((d) => d.id === docId);
    if (!doc) return;
    document.getElementById("previewTitle").textContent = doc.title;
    const body = document.getElementById("previewContent");
    if (doc.dataUrl && doc.mimeType?.startsWith("image/")) {
      body.innerHTML = `<img src="${doc.dataUrl}" alt="${escapeHtml(doc.title)}" style="border-radius:12px;max-height:65vh;margin:auto" />`;
    } else if (doc.dataUrl && doc.mimeType === "application/pdf") {
      body.innerHTML = `<iframe src="${doc.dataUrl}" style="width:100%;height:65vh;border:1px solid #E2E8F0;border-radius:12px"></iframe>`;
    } else if (doc.textPreview) {
      body.innerHTML = `<pre>${escapeHtml(doc.textPreview)}</pre>`;
    } else {
      body.innerHTML = `<p><strong>File:</strong> ${escapeHtml(doc.fileName)}</p><p>${escapeHtml(doc.notes || "Stored locally for safekeeping (not auto-scanned).")}</p>`;
    }
    document.getElementById("previewModal").hidden = false;
  }

  // ================= EVENT BINDINGS =================
  function bindEvents() {
    document.addEventListener("click", (e) => {
      const navEl = e.target.closest("[data-nav]");
      if (navEl) {
        e.preventDefault();
        switchView(navEl.dataset.nav);
        return;
      }
      const openPillar = e.target.closest("[data-open-pillar]");
      if (openPillar) { switchView("today", openPillar.dataset.openPillar); return; }
      const askBtn = e.target.closest("[data-ask]");
      if (askBtn) { switchView("chat"); sendToMaya(askBtn.dataset.ask); return; }
      const chatPrompt = e.target.closest("[data-chat-prompt]");
      if (chatPrompt) { sendToMaya(chatPrompt.dataset.chatPrompt); return; }
      const todayAsk = e.target.closest("[data-today-ask]");
      if (todayAsk) { sendToMaya(todayAsk.dataset.todayAsk); return; }
      const speakBtn = e.target.closest("[data-speak-msg]");
      if (speakBtn) {
        const idx = Number(speakBtn.dataset.speakMsg);
        if (isSpeaking && speakingMsgIndex === idx) stopSpeaking();
        else if (state.chat[idx]) speakText(state.chat[idx].text, idx);
        return;
      }
      const pTab = e.target.closest(".pillar-tab");
      if (pTab) { switchPillarTab(pTab.dataset.pillar); return; }

      // Quick 1-tap meal / movement
      const quickFood = e.target.closest("[data-quick-food]");
      if (quickFood) {
        const name = quickFood.dataset.quickFood;
        const type = inferMealTypeByHour();
        getDayLog(activeDate).food.unshift({ id: createId("fd"), name, type, feel: quickFood.dataset.quickFeel || "Balanced", time: timeNow() });
        saveState(); renderAll();
        showToast(activeProfile ? `Added "${name}" (${type})` : `Added "${name}" (unsaved preview)`);
        return;
      }
      const quickMove = e.target.closest("[data-quick-move-idx]");
      if (quickMove) {
        const preset = QUICK_MOVE_PRESETS[Number(quickMove.dataset.quickMoveIdx)];
        if (preset) {
          const log = getDayLog(activeDate);
          log.movement.unshift({ id: createId("mv"), name: preset.name, minutes: preset.minutes, intensity: preset.intensity, time: timeNow() });
          if (/walk|jog|run|hike|step/i.test(preset.name)) log.steps = (log.steps || 0) + Math.round(preset.minutes * 90);
          saveState(); renderAll();
          showToast(activeProfile ? `Logged ${preset.name}!` : `Logged ${preset.name} (unsaved preview)`);
        }
        return;
      }

      if (e.target.closest("[data-dismiss-emergency]")) { emergencyAlertActive = false; syncEmergencyUI(); return; }
      const legalBtn = e.target.closest("[data-open-legal]");
      if (legalBtn) {
        document.getElementById("settingsModal").hidden = true;
        document.getElementById("localProfileModal").hidden = true;
        openLegalModal(legalBtn.dataset.openLegal || "privacy");
        return;
      }
      const legalTab = e.target.closest("[data-legal-tab]");
      if (legalTab) { openLegalModal(legalTab.dataset.legalTab); return; }
      if (e.target.closest("[data-delete-all-data]")) { handleDeleteMyData(); return; }
      if (e.target.closest("[data-open-doctor-summary]")) { openDoctorSummary(); return; }

      // Switch saved local profile
      const selProf = e.target.closest("[data-select-profile]");
      if (selProf) {
        const id = selProf.dataset.selectProfile;
        const found = getProfiles().find((p) => p.id === id);
        if (found) {
          activeProfile = found;
          setActiveProfileId(found.id);
          unsavedDirty = false;
          state = loadProfileState(found.id);
          document.getElementById("localProfileModal").hidden = true;
          switchView("today");
          showToast(`Switched to local profile: ${found.name}`);
        }
        return;
      }

      if (e.target.closest("#switchProfileBtn")) {
        clearEditModes();
        setActiveProfileId(null);
        activeProfile = null;
        unsavedDirty = false;
        emergencyAlertActive = false;
        state = buildEmptyState();
        document.getElementById("settingsModal").hidden = true;
        switchView("home");
        showToast("Exited local profile. Now in unsaved preview.");
        return;
      }
      if (e.target.closest("#settingsCreateProfileBtn")) {
        document.getElementById("settingsModal").hidden = true;
        openLocalProfileModal();
        return;
      }

      // Edit / Delete items
      const editSupp = e.target.closest("[data-edit-supp]");
      if (editSupp) { editingSuppId = editSupp.dataset.editSupp; renderToday(); return; }
      if (e.target.closest("[data-cancel-edit-supp]")) { editingSuppId = null; renderToday(); return; }
      const editFood = e.target.closest("[data-edit-food]");
      if (editFood) {
        const item = getDayLog(activeDate).food.find((f) => f.id === editFood.dataset.editFood);
        if (item) {
          editingFoodId = item.id;
          document.getElementById("foodName").value = item.name;
          document.getElementById("foodType").value = item.type;
          document.getElementById("foodFeel").value = item.feel;
          syncEditFormUI();
          document.getElementById("foodName").focus();
        }
        return;
      }
      const editMove = e.target.closest("[data-edit-move]");
      if (editMove) {
        const item = getDayLog(activeDate).movement.find((m) => m.id === editMove.dataset.editMove);
        if (item) {
          editingMoveId = item.id;
          document.getElementById("moveName").value = item.name;
          document.getElementById("moveMinutes").value = item.minutes;
          document.getElementById("moveIntensity").value = item.intensity;
          syncEditFormUI();
          document.getElementById("moveName").focus();
        }
        return;
      }
      const editMarker = e.target.closest("[data-edit-marker]");
      if (editMarker) {
        const m = state.markers.find((x) => x.id === editMarker.dataset.editMarker);
        if (m) {
          editingMarkerId = m.id;
          const presetKey = MARKER_PRESETS[m.presetKey] ? m.presetKey : "custom";
          document.getElementById("markerPreset").value = presetKey;
          applyMarkerPresetFields(presetKey, true);
          if (presetKey === "custom") document.getElementById("customMarkerName").value = m.name;
          document.getElementById("markerUnit").value = m.unit;
          document.getElementById("markerRefLow").value = m.refLow ?? "";
          document.getElementById("markerRefHigh").value = m.refHigh ?? "";
          document.getElementById("markerValue").value = m.value;
          document.getElementById("markerDate").value = m.date;
          syncEditFormUI();
          document.getElementById("markerForm").scrollIntoView({ behavior: "smooth", block: "center" });
          document.getElementById("markerValue").focus();
        }
        return;
      }

      const delFood = e.target.closest("[data-del-food]");
      if (delFood) { const l = getDayLog(activeDate); l.food = l.food.filter((f) => f.id !== delFood.dataset.delFood); saveState(); renderAll(); return; }
      const delMove = e.target.closest("[data-del-move]");
      if (delMove) { const l = getDayLog(activeDate); l.movement = l.movement.filter((m) => m.id !== delMove.dataset.delMove); saveState(); renderAll(); return; }
      const toggleSupp = e.target.closest("[data-toggle-supp]");
      if (toggleSupp) {
        const id = toggleSupp.dataset.toggleSupp;
        const l = getDayLog(activeDate);
        l.suppsTaken = l.suppsTaken.includes(id) ? l.suppsTaken.filter((x) => x !== id) : [...l.suppsTaken, id];
        saveState(); renderAll(); return;
      }
      const delSupp = e.target.closest("[data-del-supp]");
      if (delSupp) {
        const id = delSupp.dataset.delSupp;
        state.supplements = state.supplements.filter((s) => s.id !== id);
        Object.values(state.logs).forEach((l) => { l.suppsTaken = (l.suppsTaken || []).filter((x) => x !== id); });
        saveState(); renderAll(); return;
      }
      const toggleRoutine = e.target.closest("[data-toggle-routine]");
      if (toggleRoutine) {
        const id = toggleRoutine.dataset.toggleRoutine;
        const l = getDayLog(activeDate);
        l.routineDone = l.routineDone.includes(id) ? l.routineDone.filter((x) => x !== id) : [...l.routineDone, id];
        saveState(); renderAll(); return;
      }
      const delMarker = e.target.closest("[data-del-marker]");
      if (delMarker) { state.markers = state.markers.filter((m) => m.id !== delMarker.dataset.delMarker); saveState(); renderAll(); return; }
      const delDoc = e.target.closest("[data-del-doc]");
      if (delDoc) { state.documents = state.documents.filter((d) => d.id !== delDoc.dataset.delDoc); saveState(); renderAll(); return; }
      const prevDoc = e.target.closest("[data-preview-doc]");
      if (prevDoc) { openDocPreview(prevDoc.dataset.previewDoc); return; }

      const faqQ = e.target.closest(".faq-q");
      if (faqQ) {
        const item = faqQ.closest(".faq-item");
        const isOpen = item.classList.toggle("open");
        faqQ.setAttribute("aria-expanded", String(isOpen));
        item.querySelector(".faq-a").style.maxHeight = isOpen ? `${item.querySelector(".faq-a").scrollHeight}px` : "0px";
      }
    });

    // Onboarding quick water buttons
    document.getElementById("heroLogWaterBtn").addEventListener("click", () => {
      const l = getDayLog(todayISO());
      l.water = (l.water || 0) + 1;
      saveState();
      switchView("today", "food");
      showToast(activeProfile ? "Logged 1 glass of water!" : "Logged 1 glass (unsaved preview — create a local profile to save).");
    });
    document.getElementById("firstStepWaterBtn").addEventListener("click", () => {
      const l = getDayLog(activeDate);
      l.water = (l.water || 0) + 1;
      saveState(); renderAll();
      showToast(activeProfile ? "Great first step! Logged 1 glass of water." : "Logged 1 glass (unsaved preview).");
    });

    // Backup Nudge banner buttons
    document.getElementById("nudgeExportBtn").addEventListener("click", exportJsonBackup);
    document.getElementById("dismissBackupNudgeBtn").addEventListener("click", () => {
      state.backupNudgeDismissedDate = todayISO();
      saveState(); renderProfileUI();
    });

    // Header & Banner Local Profile buttons
    document.getElementById("profileNavBtn").addEventListener("click", () => {
      if (activeProfile) openSettingsModal(false);
      else openLocalProfileModal();
    });
    document.getElementById("bannerProfileBtn").addEventListener("click", openLocalProfileModal);
    document.getElementById("closeLocalProfileBtn").addEventListener("click", () => { document.getElementById("localProfileModal").hidden = true; });
    document.getElementById("localProfileModal").addEventListener("click", (e) => { if (e.target.id === "localProfileModal") e.target.hidden = true; });

    document.getElementById("localProfileForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("localProfileNameInput").value.trim();
      if (!name) return;
      const includeExample = document.getElementById("localProfileExample").checked;
      const newProfile = { id: createId("prof"), name, createdAt: todayISO() };
      const list = getProfiles();
      list.push(newProfile);
      saveProfiles(list);
      activeProfile = newProfile;
      setActiveProfileId(newProfile.id);

      if (includeExample) {
        state = buildExampleState();
      } else if (!unsavedDirty) {
        state = buildEmptyState();
      }
      state.profile.name = name;
      unsavedDirty = false;
      saveState();
      e.target.reset();
      document.getElementById("localProfileModal").hidden = true;
      switchView("today");
      showToast(`Local profile "${name}" created on this device (no password, no cloud).`);
    });

    // Floating Maya widget
    document.getElementById("floatingMayaFab").addEventListener("click", () => {
      floatingChatOpen = !floatingChatOpen;
      syncFloatingWidgetUI();
    });
    document.getElementById("closeFloatingMayaBtn").addEventListener("click", () => {
      floatingChatOpen = false;
      syncFloatingWidgetUI();
    });

    // Settings, Reminders, Profile buttons
    document.getElementById("openSettingsBtn").addEventListener("click", () => openSettingsModal(false));
    document.getElementById("todayProfileBtn").addEventListener("click", () => openSettingsModal(false));
    document.getElementById("openRemindersBtn").addEventListener("click", () => openSettingsModal(true));
    document.getElementById("closeSettingsBtn").addEventListener("click", () => { document.getElementById("settingsModal").hidden = true; });
    document.getElementById("settingsModal").addEventListener("click", (e) => { if (e.target.id === "settingsModal") e.target.hidden = true; });

    document.getElementById("enableNotifBtn").addEventListener("click", async () => {
      if (!("Notification" in window)) {
        showToast("Browser notifications aren't supported here.");
        return;
      }
      const perm = await Notification.requestPermission();
      document.getElementById("notifPermStatus").textContent = getNotifPermissionLabel();
      showToast(perm === "granted" ? "Browser reminders allowed!" : "Notifications were not allowed.");
    });
    document.getElementById("testNotifBtn").addEventListener("click", () => {
      if (!("Notification" in window)) { showToast("Notifications aren't supported here."); return; }
      if (Notification.permission !== "granted") { showToast("Click 'Allow Browser Notifications' first."); return; }
      new Notification("Heal Track — Test Reminder", { body: "Reminders work while this tab is open. General reminder only." });
    });

    document.getElementById("applySmartGoalsBtn").addEventListener("click", () => {
      const sugg = suggestGoalsFromProfile(document.getElementById("settingWeight").value, document.getElementById("settingActivity").value, document.getElementById("settingAge").value);
      document.getElementById("settingWater").value = sugg.waterGoal;
      document.getElementById("settingSteps").value = sugg.stepGoal;
      document.getElementById("settingSleep").value = sugg.sleepGoal;
      showToast("Suggested goals filled — click Save to keep them.");
    });

    document.getElementById("settingsForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.profile.name = document.getElementById("settingName").value.trim();
      const wVal = document.getElementById("settingWeight").value;
      const hVal = document.getElementById("settingHeight").value;
      const aVal = document.getElementById("settingAge").value;
      state.profile.weightKg = wVal ? Number(wVal) : "";
      state.profile.heightCm = hVal ? Number(hVal) : "";
      state.profile.age = aVal ? Number(aVal) : "";
      state.profile.activity = document.getElementById("settingActivity").value;
      state.profile.goal = document.getElementById("settingGoal").value;
      state.profile.diet = document.getElementById("settingDiet").value;
      state.profile.waterGoal = Math.max(1, Number(document.getElementById("settingWater").value) || 8);
      state.profile.stepGoal = Math.max(500, Number(document.getElementById("settingSteps").value) || 7000);
      state.profile.sleepGoal = Math.max(4, Number(document.getElementById("settingSleep").value) || 7.5);

      const rems = { ...defaultReminders(), ...(state.reminders || {}) };
      ["water", "move", "supp", "sleep"].forEach((k) => {
        const cap = k.charAt(0).toUpperCase() + k.slice(1);
        rems[k] = {
          ...rems[k],
          enabled: document.getElementById(`rem${cap}Enabled`).checked,
          time: document.getElementById(`rem${cap}Time`).value || rems[k].time
        };
      });
      state.reminders = rems;
      if (activeProfile && state.profile.name) {
        const list = getProfiles();
        const item = list.find((x) => x.id === activeProfile.id);
        if (item) { item.name = state.profile.name; saveProfiles(list); activeProfile = item; }
      }
      saveState(); renderAll(); document.getElementById("settingsModal").hidden = true;
      showToast(activeProfile ? "Profile & reminders saved locally!" : "Updated for this preview (create a local profile to save).");
    });

    // Example data & clear
    document.getElementById("dismissBannerBtn").addEventListener("click", () => { state.bannerDismissed = true; saveState(); renderSampleBanner(); });
    document.getElementById("clearSampleBtn").addEventListener("click", () => {
      if (confirm("Clear the example data and start completely blank?")) {
        state = buildEmptyState();
        if (activeProfile) state.profile.name = activeProfile.name;
        saveState(); renderAll(); showToast("Cleared — starting fresh!");
      }
    });
    document.getElementById("loadExampleBtn").addEventListener("click", () => {
      if (confirm("Load optional example data to explore? This will replace your current entries.")) {
        state = buildExampleState();
        if (activeProfile) state.profile.name = activeProfile.name;
        saveState(); renderAll(); document.getElementById("settingsModal").hidden = true;
        showToast("Example data loaded (clearly labeled).");
      }
    });
    document.getElementById("clearAllDataBtn").addEventListener("click", () => {
      if (confirm("Clear all logs, lab values, and chat history? Your local profile name stays.")) {
        state = buildEmptyState();
        if (activeProfile) state.profile.name = activeProfile.name;
        unsavedDirty = false; emergencyAlertActive = false;
        saveState(); renderAll(); document.getElementById("settingsModal").hidden = true;
        showToast("Logs cleared.");
      }
    });

    // Export / Import Backup
    document.getElementById("exportDataBtn").addEventListener("click", exportJsonBackup);
    document.getElementById("legalExportBtn").addEventListener("click", exportJsonBackup);
    document.getElementById("importDataInput").addEventListener("change", (e) => {
      if (!activeProfile) { showToast("Create a local profile first to import a backup."); e.target.value = ""; return; }
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || typeof parsed !== "object" || !parsed.logs) throw new Error("Invalid");
          state = normalizeLoadedState(parsed);
          saveState(); renderAll(); document.getElementById("settingsModal").hidden = true;
          showToast("Backup restored!");
        } catch { showToast("Couldn't read that .json backup file."); }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    // Inline Supplement Save
    document.addEventListener("submit", (e) => {
      const form = e.target.closest("[data-save-supp-form]");
      if (!form) return;
      e.preventDefault();
      const s = state.supplements.find((x) => x.id === form.dataset.saveSuppForm);
      if (!s) return;
      s.name = form.querySelector('input[name="editSuppName"]').value.trim();
      s.dose = form.querySelector('input[name="editSuppDose"]').value.trim();
      s.timing = form.querySelector('select[name="editSuppTiming"]').value;
      editingSuppId = null;
      saveState(); renderAll(); showToast("Supplement updated!");
    });

    // Legal / Print / Preview modals
    document.getElementById("closeLegalBtn").addEventListener("click", () => { document.getElementById("legalModal").hidden = true; });
    document.getElementById("legalModal").addEventListener("click", (e) => { if (e.target.id === "legalModal") e.target.hidden = true; });
    document.getElementById("closeDoctorSummaryBtn").addEventListener("click", () => { document.getElementById("doctorSummaryModal").hidden = true; });
    document.getElementById("printSummaryBtn").addEventListener("click", () => window.print());
    document.getElementById("closePreviewBtn").addEventListener("click", () => { document.getElementById("previewModal").hidden = true; });

    // Date & Quick Buttons
    document.getElementById("activeDateInput").addEventListener("change", (e) => { if (e.target.value) { clearEditModes(); activeDate = e.target.value; renderToday(); } });
    document.getElementById("prevDayBtn").addEventListener("click", () => { clearEditModes(); activeDate = shiftDate(activeDate, -1); renderToday(); });
    document.getElementById("nextDayBtn").addEventListener("click", () => { clearEditModes(); activeDate = shiftDate(activeDate, 1); renderToday(); });
    document.getElementById("jumpTodayBtn").addEventListener("click", () => { clearEditModes(); activeDate = todayISO(); renderToday(); });
    document.getElementById("waterPlusBtn").addEventListener("click", () => { const l = getDayLog(activeDate); l.water = (l.water || 0) + 1; saveState(); renderAll(); });
    document.getElementById("waterMinusBtn").addEventListener("click", () => { const l = getDayLog(activeDate); l.water = Math.max(0, (l.water || 0) - 1); saveState(); renderAll(); });
    document.getElementById("stepsPlusBtn").addEventListener("click", () => { const l = getDayLog(activeDate); l.steps = (l.steps || 0) + 1000; saveState(); renderAll(); });
    document.getElementById("stepsMinusBtn").addEventListener("click", () => { const l = getDayLog(activeDate); l.steps = Math.max(0, (l.steps || 0) - 500); saveState(); renderAll(); });

    // Forms: Food, Movement, Sleep, Supplements
    document.getElementById("foodCancelEditBtn").addEventListener("click", () => { editingFoodId = null; document.getElementById("foodForm").reset(); syncEditFormUI(); });
    document.getElementById("moveCancelEditBtn").addEventListener("click", () => { editingMoveId = null; document.getElementById("movementForm").reset(); document.getElementById("moveMinutes").value = "25"; syncEditFormUI(); });
    document.getElementById("markerCancelEditBtn").addEventListener("click", () => {
      editingMarkerId = null;
      document.getElementById("markerForm").reset();
      applyMarkerPresetFields(document.getElementById("markerPreset").value);
      document.getElementById("markerDate").value = todayISO();
      syncEditFormUI();
    });

    document.getElementById("foodForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("foodName").value.trim();
      if (!name) return;
      const l = getDayLog(activeDate);
      if (editingFoodId) {
        const ex = l.food.find((f) => f.id === editingFoodId);
        if (ex) { ex.name = name; ex.type = document.getElementById("foodType").value; ex.feel = document.getElementById("foodFeel").value; }
        editingFoodId = null;
      } else {
        l.food.unshift({ id: createId("fd"), name, type: document.getElementById("foodType").value, feel: document.getElementById("foodFeel").value, time: timeNow() });
      }
      e.target.reset(); saveState(); renderAll(); showToast(activeProfile ? "Meal saved locally!" : "Added (unsaved preview).");
    });

    document.getElementById("movementForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("moveName").value.trim();
      const minutes = Number(document.getElementById("moveMinutes").value) || 0;
      const intensity = document.getElementById("moveIntensity").value;
      if (!name || minutes <= 0) return;
      const l = getDayLog(activeDate);
      const isStep = (t) => /walk|jog|run|hike|step/i.test(t);
      if (editingMoveId) {
        const ex = l.movement.find((m) => m.id === editingMoveId);
        if (ex) {
          l.steps = Math.max(0, (l.steps || 0) + (isStep(name) ? Math.round(minutes * 90) : 0) - (isStep(ex.name) ? Math.round(Number(ex.minutes) * 90) : 0));
          ex.name = name; ex.minutes = minutes; ex.intensity = intensity;
        }
        editingMoveId = null;
      } else {
        l.movement.unshift({ id: createId("mv"), name, minutes, intensity, time: timeNow() });
        if (isStep(name)) l.steps = (l.steps || 0) + Math.round(minutes * 90);
      }
      e.target.reset(); document.getElementById("moveMinutes").value = "25"; saveState(); renderAll();
      showToast(activeProfile ? "Activity saved locally!" : "Added (unsaved preview).");
    });

    document.getElementById("sleepForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const bedtime = document.getElementById("sleepBedtime").value;
      const wake = document.getElementById("sleepWake").value;
      const hours = calcSleepHours(bedtime, wake);
      getDayLog(activeDate).sleep = { bedtime, wake, hours, quality: document.getElementById("sleepQuality").value, note: document.getElementById("sleepNote").value.trim() };
      saveState(); renderAll(); showToast(`Sleep logged (${hours} hrs).`);
    });

    document.getElementById("suppForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("suppName").value.trim();
      const dose = document.getElementById("suppDose").value.trim();
      if (!name) return;
      state.supplements.push({ id: createId("sup"), name, dose, timing: document.getElementById("suppTiming").value });
      e.target.reset(); saveState(); renderAll(); showToast("Added to supplements list.");
    });

    // Lab Value Manual Form (with custom unit & min/max range!)
    document.getElementById("markerPreset").addEventListener("change", (e) => applyMarkerPresetFields(e.target.value));
    document.getElementById("markerForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const presetKey = document.getElementById("markerPreset").value;
      const preset = MARKER_PRESETS[presetKey];
      const name = presetKey === "custom" ? (document.getElementById("customMarkerName").value.trim() || "Custom Marker") : preset.name;
      const value = Number(document.getElementById("markerValue").value);
      const unit = document.getElementById("markerUnit").value.trim() || "units";
      const refLowRaw = document.getElementById("markerRefLow").value.trim();
      const refHighRaw = document.getElementById("markerRefHigh").value.trim();
      const refLow = refLowRaw === "" ? "" : Number(refLowRaw);
      const refHigh = refHighRaw === "" ? "" : Number(refHighRaw);
      const date = document.getElementById("markerDate").value || todayISO();

      if (editingMarkerId) {
        const ex = state.markers.find((m) => m.id === editingMarkerId);
        if (ex) { ex.presetKey = presetKey; ex.name = name; ex.value = value; ex.unit = unit; ex.refLow = refLow; ex.refHigh = refHigh; ex.date = date; }
        editingMarkerId = null;
      } else {
        if (presetKey !== "custom") state.markers = state.markers.filter((m) => m.presetKey !== presetKey);
        state.markers.unshift({ id: createId("mk"), presetKey, name, value, unit, refLow, refHigh, date });
      }
      document.getElementById("markerValue").value = "";
      document.getElementById("customMarkerName").value = "";
      saveState(); renderAll();
      showToast(activeProfile ? `${name} saved locally.` : `${name} added (unsaved preview).`);
    });

    // File storage (explicitly NO automatic PDF reading)
    document.getElementById("reportFileInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      const fb = document.getElementById("uploadFeedback");
      if (!file) return;
      pendingUploadFile = { file, dataUrl: null, textPreview: null };
      if (file.size > 2.2 * 1024 * 1024) {
        fb.textContent = "Over 2 MB — saved by file name & notes only. Remember to enter lab values manually on the right.";
      } else {
        fb.textContent = "File ready to store locally (not scanned automatically).";
        const reader = new FileReader();
        if (file.type.startsWith("text/") || /\.(txt|csv)$/i.test(file.name)) {
          reader.onload = () => { pendingUploadFile.textPreview = String(reader.result || "").slice(0, 8000); };
          reader.readAsText(file);
        } else {
          reader.onload = () => { pendingUploadFile.dataUrl = String(reader.result || ""); };
          reader.readAsDataURL(file);
        }
      }
      document.getElementById("selectedFileLabel").textContent = `Selected: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
      document.getElementById("reportTitleInput").value = file.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
      document.getElementById("reportDateInput").value = todayISO();
      document.getElementById("reportMetaForm").hidden = false;
    });
    document.getElementById("cancelUploadBtn").addEventListener("click", () => {
      pendingUploadFile = null; document.getElementById("reportMetaForm").hidden = true;
      document.getElementById("reportFileInput").value = ""; document.getElementById("uploadFeedback").textContent = "";
    });
    document.getElementById("reportMetaForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!pendingUploadFile) return;
      state.documents.unshift({
        id: createId("doc"),
        title: document.getElementById("reportTitleInput").value.trim(),
        date: document.getElementById("reportDateInput").value || todayISO(),
        fileName: pendingUploadFile.file.name,
        mimeType: pendingUploadFile.file.type || "",
        notes: document.getElementById("reportNotesInput").value.trim(),
        dataUrl: pendingUploadFile.dataUrl,
        textPreview: pendingUploadFile.textPreview
      });
      if (saveState()) {
        pendingUploadFile = null; e.target.reset(); e.target.hidden = true;
        document.getElementById("reportFileInput").value = "";
        document.getElementById("uploadFeedback").textContent = "File stored locally (not auto-scanned — enter lab values manually).";
        renderAll();
      }
    });

    // Chat & voice
    document.getElementById("chatForm").addEventListener("submit", (e) => { e.preventDefault(); const i = document.getElementById("chatInput"); const v = i.value; i.value = ""; sendToMaya(v); });
    document.getElementById("todayChatForm").addEventListener("submit", (e) => { e.preventDefault(); const i = document.getElementById("todayChatInput"); const v = i.value; i.value = ""; sendToMaya(v); });
    document.getElementById("clearChatBtn").addEventListener("click", () => {
      emergencyAlertActive = false;
      state.chat = [{ role: "bot", time: timeNow(), text: "Fresh chat started! I'm Maya, your rule-based wellness guide (not a doctor, no cloud AI yet)." }];
      saveState(); renderMayaChat();
    });
    document.getElementById("chatMicBtn").addEventListener("click", () => startListening("chat"));
    document.getElementById("todayMicBtn").addEventListener("click", () => startListening("today"));
    document.getElementById("stopListenBannerBtn").addEventListener("click", stopListening);
    document.getElementById("stopSpeakingBtn").addEventListener("click", stopSpeaking);
    document.getElementById("autoSpeakToggleBtn").addEventListener("click", () => { autoSpeak = !autoSpeak; if (!autoSpeak) stopSpeaking(); syncVoiceUI(); });
    document.getElementById("todayAutoSpeakBtn").addEventListener("click", () => { autoSpeak = !autoSpeak; if (!autoSpeak) stopSpeaking(); syncVoiceUI(); });
    document.getElementById("openVoiceModeBtn").addEventListener("click", openVoiceMode);
    document.getElementById("closeVoiceModeBtn").addEventListener("click", closeVoiceMode);
    document.getElementById("vcEndBtn").addEventListener("click", closeVoiceMode);
    document.getElementById("vcOrbBtn").addEventListener("click", () => startListening("call"));
    document.getElementById("vcMicBtn").addEventListener("click", () => startListening("call"));
    document.getElementById("vcVoiceSelect").addEventListener("change", (e) => { selectedVoiceURI = e.target.value; });

    // Real browser back/forward routing
    window.addEventListener("popstate", () => switchView(viewFromLocation(), null, { skipRoutePush: true }));
    if (IS_FILE_PROTOCOL) {
      window.addEventListener("hashchange", () => switchView(viewFromLocation(), null, { skipRoutePush: true }));
    }

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (editingSuppId || editingFoodId || editingMoveId || editingMarkerId) { clearEditModes(); renderAll(); }
      else if (floatingChatOpen) { floatingChatOpen = false; syncFloatingWidgetUI(); }
    });
  }

  // Init
  if (canSpeak) {
    populateVoicePicker();
    if ("onvoiceschanged" in window.speechSynthesis) window.speechSynthesis.onvoiceschanged = populateVoicePicker;
  }
  bindEvents();
  switchView(activeView, null, { replaceRoute: true });
  // Check due browser reminders every 30 seconds while tab is open
  setInterval(checkDueReminders, 30000);
})();
