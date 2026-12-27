/* =========================================================
   Heal Track — Personal Health Manager (V1.5)
   Device-Only Preview (V1): local-first browser storage,
   Smart Routine Customization Engine, 1-Tap Quick Logging,
   and Dr. Das — AI Wellness Guide (Not a doctor).
   ========================================================= */

(() => {
  "use strict";

  const ACCOUNTS_KEY = "heal_track_accounts_v1";
  const SESSION_KEY = "heal_track_session_v1";
  const USER_DATA_PREFIX = "heal_track_user_";

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }
  function userDataKey(email) {
    return USER_DATA_PREFIX + encodeURIComponent(normalizeEmail(email));
  }
  function getAccounts() {
    try {
      const raw = localStorage.getItem(ACCOUNTS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }
  function saveAccounts(accounts) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }
  function generateSalt() {
    if (window.crypto && crypto.getRandomValues) {
      const arr = new Uint8Array(16);
      crypto.getRandomValues(arr);
      return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  }
  async function hashPassword(password, salt) {
    const input = `${salt}:${password}`;
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      const data = new TextEncoder().encode(input);
      const buf = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    // Lightweight fallback only for environments where Web Crypto is unavailable
    let h1 = 0xdeadbeef ^ input.length;
    let h2 = 0x41c6ce57 ^ input.length;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    return `fb_${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
  }
  function getCurrentSessionEmail() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.email ? normalizeEmail(parsed.email) : null;
    } catch {
      return null;
    }
  }
  function setSessionEmail(email) {
    if (email) {
      localStorage.setItem(SESSION_KEY, JSON.stringify({ email: normalizeEmail(email) }));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  // Fixed Pillar Metadata (reused consistently across the app)
  const PILLARS = {
    food: {
      id: "food",
      label: "Food",
      color: "#EA580C",
      soft: "#FFF4ED",
      desc: "Log simple meals & water so your energy stays steady.",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`
    },
    movement: {
      id: "movement",
      label: "Movement",
      color: "#1463FF",
      soft: "#EFF6FF",
      desc: "Walks, stretching, workouts & daily steps — every bit adds up.",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`
    },
    sleep: {
      id: "sleep",
      label: "Sleep",
      color: "#6366F1",
      soft: "#EEF2FF",
      desc: "Bedtime, wake time & how rested you actually feel.",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
    },
    supplements: {
      id: "supplements",
      label: "Supplements",
      color: "#10B981",
      soft: "#EBF9F4",
      desc: "Daily checklist synced to your lab reports & food timings.",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>`
    }
  };

  // 1-Tap Quick Movement Presets
  const QUICK_MOVE_PRESETS = [
    { name: "10 min walk", minutes: 10, intensity: "Easy", label: "10 min walk" },
    { name: "20 min walk", minutes: 20, intensity: "Moderate", label: "20 min walk" },
    { name: "15 min yoga", minutes: 15, intensity: "Easy", label: "15 min yoga" },
    { name: "5 min stretch", minutes: 5, intensity: "Easy", label: "5 min stretch" },
    { name: "30 min workout", minutes: 30, intensity: "Active", label: "30 min workout" }
  ];

  // Common Lab Biomarker Presets with General Reference Ranges & Plain-English Customization Rules
  const MARKER_PRESETS = {
    vitamin_d: {
      key: "vitamin_d",
      name: "Vitamin D (25-OH)",
      unit: "ng/mL",
      low: 30,
      high: 100,
      refText: "30 – 100 ng/mL",
      meanings: {
        low: "Commonly linked to tiredness, low mood, and weaker bone/muscle recovery.",
        optimal: "Healthy range — keep up your daylight and balanced meals.",
        high: "Above typical range — worth reviewing your supplement dose with a doctor."
      },
      routineLow: {
        time: "8:30 AM",
        tag: "Lab Priority",
        pillar: "supplements",
        title: "Take Vitamin D3 with a meal containing healthy fat",
        why: "Your Vitamin D is low — taking it with eggs, nuts, ghee, or yogurt helps your body absorb it much better. Add 15 min morning sunlight."
      },
      foodTipLow: "Include egg yolks, fatty fish, fortified milk, mushrooms, and a spoon of healthy fats at breakfast or lunch."
    },
    vitamin_b12: {
      key: "vitamin_b12",
      name: "Vitamin B12",
      unit: "pg/mL",
      low: 300,
      high: 900,
      refText: "300 – 900 pg/mL",
      meanings: {
        low: "Can contribute to sluggish energy, brain fog, or tingling in hands/feet.",
        optimal: "Solid energy & nerve support range.",
        high: "Elevated — often from recent B12 supplements; mention it at your next checkup."
      },
      routineLow: {
        time: "9:00 AM",
        tag: "Energy Timing",
        pillar: "supplements",
        title: "Take Vitamin B12 in the morning after breakfast",
        why: "Your B12 is below ideal — morning timing supports daytime energy and avoids feeling wired at night."
      },
      foodTipLow: "Focus on dairy, curd, eggs, fish, paneer, or B12-fortified cereals/plant milk."
    },
    ferritin: {
      key: "ferritin",
      name: "Iron / Ferritin",
      unit: "ng/mL",
      low: 40,
      high: 150,
      refText: "40 – 150 ng/mL (general)",
      meanings: {
        low: "Low iron stores can make walks feel harder and leave you tired faster.",
        optimal: "Good iron reserves for steady daily stamina.",
        high: "Higher than typical — skip extra iron pills unless your doctor specifically asked."
      },
      routineLow: {
        time: "11:00 AM",
        tag: "Absorption Rule",
        pillar: "food",
        title: "Pair iron foods with Vitamin C — away from tea/coffee",
        why: "Your ferritin looks low. Keep tea, coffee, and milk at least 1 hour away from iron-rich meals or supplements."
      },
      foodTipLow: "Add spinach, lentils/dal, chickpeas, beets, or lean meat paired with lemon juice, orange, or amla."
    },
    hba1c: {
      key: "hba1c",
      name: "HbA1c (3-mo Sugar)",
      unit: "%",
      low: 4.0,
      high: 5.6,
      watchHigh: 6.4,
      refText: "< 5.7% typical",
      meanings: {
        low: "Unusually low — double check with your doctor if you feel dizzy or shaky.",
        optimal: "Steady average blood sugar balance.",
        watch: "Borderline watch zone — gentle post-meal walks & fiber make a big difference.",
        high: "Elevated average blood sugar — great reason to share with your doctor & tighten meal rhythm."
      },
      routineHigh: {
        time: "1:45 PM",
        tag: "Sugar Steady",
        pillar: "movement",
        title: "Take a calm 15-min walk after your biggest meal",
        why: "Your HbA1c is worth supporting — light walking right after lunch or dinner smooths blood sugar spikes naturally."
      },
      foodTipHigh: "Start meals with veggies/salad and protein before carbs; skip sugary drinks on an empty stomach."
    },
    fasting_glucose: {
      key: "fasting_glucose",
      name: "Fasting Blood Sugar",
      unit: "mg/dL",
      low: 70,
      high: 99,
      watchHigh: 125,
      refText: "70 – 99 mg/dL",
      meanings: {
        low: "On the low side — eat regular balanced meals and check with a doctor if symptomatic.",
        optimal: "Healthy fasting glucose level.",
        watch: "Slightly above ideal — better sleep and lighter late dinners often help.",
        high: "High fasting glucose — pair Heal Track habits with guidance from your doctor."
      },
      routineHigh: {
        time: "8:00 PM",
        tag: "Evening Habit",
        pillar: "food",
        title: "Keep dinner lighter & finish 2–3 hrs before bed",
        why: "Finishing dinner earlier helps calm overnight blood sugar for steadier morning numbers."
      },
      foodTipHigh: "Aim for protein + fiber at dinner (dal, veggies, tofu, eggs, grilled fish) and lighter refined carbs."
    },
    tsh: {
      key: "tsh",
      name: "Thyroid (TSH)",
      unit: "mIU/L",
      low: 0.4,
      high: 4.0,
      refText: "0.4 – 4.0 mIU/L",
      meanings: {
        low: "Below typical range — can sometimes feel like restlessness; confirm with your doctor.",
        optimal: "Typical balanced thyroid range.",
        high: "Above typical range — can contribute to sluggishness or weight changes; follow up with your doctor."
      },
      routineHigh: {
        time: "7:00 AM",
        tag: "Timing Spacing",
        pillar: "supplements",
        title: "Keep morning empty-stomach meds 4 hrs away from iron/calcium",
        why: "If your doctor prescribes thyroid medication, spacing it from supplements & coffee protects absorption."
      },
      foodTipHigh: "Focus on steady whole foods, adequate protein, and selenium sources like eggs, nuts, and seeds."
    },
    cholesterol: {
      key: "cholesterol",
      name: "Total Cholesterol",
      unit: "mg/dL",
      low: 120,
      high: 199,
      watchHigh: 239,
      refText: "< 200 mg/dL",
      meanings: {
        low: "On the low side — discuss with your doctor if part of an ongoing plan.",
        optimal: "Healthy general total cholesterol range.",
        watch: "Borderline watch zone — soluble fiber & steady walking help a lot.",
        high: "Elevated — pair daily walks, fiber, and heart-smart fats with a doctor checkup."
      },
      routineHigh: {
        time: "6:30 PM",
        tag: "Heart Smart",
        pillar: "movement",
        title: "25–30 min brisk walk or easy cycling",
        why: "Regular daily cardio gently supports healthier cholesterol ratios alongside oat/bean fiber."
      },
      foodTipHigh: "Swap fried snacks for oats, flax/chia seeds, walnuts, olive/mustard oil, and colorful veggies."
    },
    hemoglobin: {
      key: "hemoglobin",
      name: "Hemoglobin",
      unit: "g/dL",
      low: 12.0,
      high: 17.5,
      refText: "12.0 – 17.5 g/dL (general)",
      meanings: {
        low: "Low hemoglobin can cause fatigue or shortness of breath — worth discussing with your doctor.",
        optimal: "Healthy oxygen-carrying blood range.",
        high: "Slightly elevated — stay hydrated and mention it at your next visit."
      },
      routineLow: {
        time: "1:00 PM",
        tag: "Energy Fuel",
        pillar: "food",
        title: "Include iron + protein + squeeze of citrus at lunch",
        why: "Your hemoglobin is on the lower side — pairing iron-rich food with Vitamin C supports recovery."
      },
      foodTipLow: "Prioritize greens, legumes, dates, pomegranate, eggs, and citrus fruits."
    },
    custom: {
      key: "custom",
      name: "Custom Marker",
      unit: "units",
      low: 0,
      high: 9999,
      refText: "Personal tracking",
      meanings: {
        optimal: "Saved for easy personal tracking — ask Dr. Das anytime if you want help framing questions for your doctor."
      }
    }
  };

  // Urgent red-flag symptom checker (triggers immediate safety alert banner & response)
  const EMERGENCY_REGEX = /\b(chest pain|chest tightness|heart attack|can'?t breathe|cannot breathe|shortness of breath|trouble breathing|difficulty breathing|hard to breathe|stroke|face droop\w*|slurred speech|one[- ]sided weakness|severe bleeding|heavy bleeding|unconscious|passed out|faint(?:ed|ing)?|overdose|poison\w*|anaphylaxis|swelling throat|throat swelling|tongue swelling|suicid\w*|kill myself|self[- ]harm|hurt myself|severe pain|worst headache)\b/i;

  function hasEmergencyRedFlag(text) {
    return EMERGENCY_REGEX.test(String(text || ""));
  }

  // Helper dates
  function todayISO() {
    const d = new Date();
    return formatISO(d);
  }
  function formatISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  function shiftDate(iso, delta) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + delta);
    return formatISO(dt);
  }
  function shortDayLabel(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString(undefined, { weekday: "short" });
  }
  function prettyDate(iso) {
    if (iso === todayISO()) return "Today";
    if (iso === shiftDate(todayISO(), -1)) return "Yesterday";
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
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

  function calcSleepHours(bedtime, wake) {
    if (!bedtime || !wake) return 0;
    const [bh, bm] = bedtime.split(":").map(Number);
    const [wh, wm] = wake.split(":").map(Number);
    let mins = (wh * 60 + wm) - (bh * 60 + bm);
    if (mins <= 0) mins += 24 * 60;
    return Math.round((mins / 60) * 10) / 10;
  }

  function evaluateMarker(marker) {
    const preset = MARKER_PRESETS[marker.presetKey] || MARKER_PRESETS.custom;
    if (preset.key === "custom") {
      return { status: "optimal", label: "Tracked", meaning: preset.meanings.optimal, preset };
    }
    const v = Number(marker.value);
    if (v < preset.low) {
      return { status: "low", label: "Low", meaning: preset.meanings.low || "Below typical range.", preset };
    }
    if (preset.watchHigh && v > preset.high && v <= preset.watchHigh) {
      return { status: "watch", label: "Watch", meaning: preset.meanings.watch || "Borderline range.", preset };
    }
    if (preset.watchHigh && v > preset.watchHigh) {
      return { status: "high", label: "High", meaning: preset.meanings.high || "Above typical range.", preset };
    }
    if (v > preset.high) {
      return { status: "high", label: "High", meaning: preset.meanings.high || "Above typical range.", preset };
    }
    return { status: "optimal", label: "Optimal", meaning: preset.meanings.optimal || "Inside typical range.", preset };
  }

  function createId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // Starter Sample State (clearly marked so user can wipe & start fresh with 1 click)
  function buildSampleState() {
    const t = todayISO();
    const y1 = shiftDate(t, -1);
    const y2 = shiftDate(t, -2);
    const y3 = shiftDate(t, -3);
    const y4 = shiftDate(t, -4);
    const y5 = shiftDate(t, -5);
    const y6 = shiftDate(t, -6);

    return {
      isSample: true,
      bannerDismissed: false,
      profile: {
        name: "Friend",
        weightKg: 72,
        heightCm: 172,
        age: 32,
        activity: "Lightly Active",
        goal: "More Energy",
        diet: "Eggetarian",
        waterGoal: 8,
        stepGoal: 7000,
        sleepGoal: 7.5
      },
      supplements: [
        { id: "sup_d3", name: "Vitamin D3", dose: "2000 IU", timing: "With Breakfast" },
        { id: "sup_b12", name: "Vitamin B12", dose: "500 mcg", timing: "With Breakfast" },
        { id: "sup_omega", name: "Omega-3 Fish Oil", dose: "1000 mg", timing: "With Lunch" },
        { id: "sup_mag", name: "Magnesium Glycinate", dose: "200 mg", timing: "Before Bed" }
      ],
      markers: [
        { id: "mk_1", presetKey: "vitamin_d", name: "Vitamin D (25-OH)", value: 19, unit: "ng/mL", date: shiftDate(t, -14) },
        { id: "mk_2", presetKey: "vitamin_b12", name: "Vitamin B12", value: 248, unit: "pg/mL", date: shiftDate(t, -14) },
        { id: "mk_3", presetKey: "hba1c", name: "HbA1c (3-mo Sugar)", value: 5.8, unit: "%", date: shiftDate(t, -14) },
        { id: "mk_4", presetKey: "ferritin", name: "Iron / Ferritin", value: 58, unit: "ng/mL", date: shiftDate(t, -14) }
      ],
      documents: [
        {
          id: "doc_sample_1",
          title: "Annual Wellness Blood Panel (Sample)",
          date: shiftDate(t, -14),
          fileName: "sample-annual-panel.txt",
          mimeType: "text/plain",
          notes: "Sample starter report demonstrating how Heal Track connects labs to daily timings.",
          textPreview: "SAMPLE LAB REPORT\nVitamin D (25-OH): 19 ng/mL [Low]\nVitamin B12: 248 pg/mL [Low]\nHbA1c: 5.8% [Watch]\nIron / Ferritin: 58 ng/mL [Optimal]\n\nTip: Upload your own PDF/image report anytime inside Records."
        }
      ],
      logs: {
        [t]: {
          water: 5,
          steps: 4600,
          food: [
            { id: "fd_1", name: "2 scrambled eggs, whole-wheat toast & berries", type: "Breakfast", feel: "Protein-rich", time: "8:20 AM" },
            { id: "fd_2", name: "Dal tadka, brown rice, cucumber salad & curd", type: "Lunch", feel: "Balanced", time: "1:15 PM" }
          ],
          movement: [
            { id: "mv_1", name: "Morning sunlight walk", minutes: 18, intensity: "Easy", time: "8:55 AM" }
          ],
          sleep: { bedtime: "23:45", wake: "06:30", hours: 6.8, quality: "Okay", note: "Scrolled phone a bit late" },
          suppsTaken: ["sup_d3", "sup_b12"],
          routineDone: ["rt_water", "rt_vitamin_d"]
        },
        [y1]: { water: 8, steps: 7200, food: [{ id: "f1a", name: "Oats with nuts", type: "Breakfast", feel: "Balanced", time: "8:00 AM" }, { id: "f1b", name: "Paneer wrap", type: "Lunch", feel: "Protein-rich", time: "1:00 PM" }], movement: [{ id: "m1a", name: "Evening walk", minutes: 30, intensity: "Moderate", time: "6:15 PM" }], sleep: { bedtime: "23:10", wake: "06:45", hours: 7.6, quality: "Rested", note: "" }, suppsTaken: ["sup_d3", "sup_b12", "sup_omega", "sup_mag"], routineDone: ["rt_water", "rt_vitamin_d", "rt_move"] },
        [y2]: { water: 8, steps: 7100, food: [{ id: "f2a", name: "Idli & sambar", type: "Breakfast", feel: "Balanced", time: "8:30 AM" }], movement: [{ id: "m2a", name: "Mobility stretch", minutes: 15, intensity: "Easy", time: "7:30 AM" }], sleep: { bedtime: "23:00", wake: "06:35", hours: 7.6, quality: "Okay", note: "" }, suppsTaken: ["sup_d3", "sup_b12"], routineDone: ["rt_water"] },
        [y3]: { water: 8, steps: 7400, food: [{ id: "f3a", name: "Smoothie bowl", type: "Breakfast", feel: "Light", time: "8:15 AM" }, { id: "f3b", name: "Grilled veggies & rice", type: "Dinner", feel: "Balanced", time: "7:45 PM" }], movement: [{ id: "m3a", name: "Park jog", minutes: 28, intensity: "Active", time: "7:00 AM" }], sleep: { bedtime: "22:50", wake: "06:40", hours: 7.8, quality: "Rested", note: "" }, suppsTaken: ["sup_d3", "sup_b12", "sup_omega", "sup_mag"], routineDone: ["rt_water", "rt_vitamin_d", "rt_move", "rt_sleep"] },
        [y4]: { water: 4, steps: 3900, food: [{ id: "f4a", name: "Toast & tea", type: "Breakfast", feel: "Light", time: "9:00 AM" }], movement: [], sleep: { bedtime: "00:15", wake: "06:30", hours: 6.3, quality: "Tired", note: "" }, suppsTaken: ["sup_d3"], routineDone: [] },
        [y5]: { water: 7, steps: 6400, food: [{ id: "f5a", name: "Eggs & fruit", type: "Breakfast", feel: "Balanced", time: "8:00 AM" }], movement: [{ id: "m5a", name: "Yoga flow", minutes: 25, intensity: "Easy", time: "6:45 PM" }], sleep: { bedtime: "23:00", wake: "06:35", hours: 7.6, quality: "Rested", note: "" }, suppsTaken: ["sup_d3", "sup_b12", "sup_omega"], routineDone: ["rt_water", "rt_vitamin_d"] },
        [y6]: { water: 6, steps: 5800, food: [{ id: "f6a", name: "Poha & peanuts", type: "Breakfast", feel: "Balanced", time: "8:30 AM" }], movement: [{ id: "m6a", name: "Brisk walk", minutes: 22, intensity: "Moderate", time: "6:00 PM" }], sleep: { bedtime: "23:20", wake: "06:40", hours: 7.3, quality: "Okay", note: "" }, suppsTaken: ["sup_d3", "sup_b12"], routineDone: ["rt_water", "rt_move"] }
      },
      chat: [
        {
          role: "bot",
          time: "Just now",
          text: "Hey there! I'm Dr. Das, your AI Wellness Guide inside Heal Track (not a doctor).\n\nI'm already looking at your sample starter logs & blood panel (low Vitamin D, low B12, and borderline HbA1c). Ask me anything in plain language — like what to eat today, when to take supplements, or why your energy dipped!"
        }
      ]
    };
  }

  function buildEmptyState() {
    return {
      isSample: false,
      bannerDismissed: true,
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
      supplements: [],
      markers: [],
      documents: [],
      logs: {},
      chat: [
        {
          role: "bot",
          time: timeNow(),
          text: "Welcome to Heal Track! I'm Dr. Das — your AI Wellness Guide (not a doctor).\n\nStart fresh by tapping a quick meal or walk in Today, logging last night's sleep, or adding a lab value inside Records so I can customize your timings right away!"
        }
      ]
    };
  }

  function loadUserState(email) {
    try {
      const raw = localStorage.getItem(userDataKey(email));
      if (!raw) return buildEmptyState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return buildEmptyState();
      return {
        ...buildEmptyState(),
        ...parsed,
        profile: { ...buildEmptyState().profile, ...(parsed.profile || {}) }
      };
    } catch {
      return buildEmptyState();
    }
  }

  function initSession() {
    const email = getCurrentSessionEmail();
    if (!email) return { user: null, data: buildSampleState() };
    const accounts = getAccounts();
    const acct = accounts[email];
    if (!acct) {
      setSessionEmail(null);
      return { user: null, data: buildSampleState() };
    }
    return {
      user: { email: acct.email, name: acct.name },
      data: loadUserState(email)
    };
  }

  const initial = initSession();
  let currentUser = initial.user;
  let state = initial.data;
  let guestDirty = false;
  let activeDate = todayISO();
  // Signed-in users land straight on Today; guests land on Home!
  let activeView = currentUser ? "today" : "home";
  let floatingChatOpen = false;
  let emergencyAlertActive = false;
  let pendingUploadFile = null;
  let editingSuppId = null;
  let editingFoodId = null;
  let editingMoveId = null;
  let editingMarkerId = null;

  // Dr. Das Voice Agent State (Web Speech API — 100% free & private in browser)
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  let recognition = null;
  let isListening = false;
  let isSpeaking = false;
  let autoSpeak = true;
  let voiceModeOpen = false;
  let voiceTarget = "chat"; // "chat" | "today" | "call"
  let selectedVoiceURI = "";
  let speakingMsgIndex = -1;
  let liveTranscriptBuffer = "";

  function toSpeakableText(raw) {
    return String(raw || "")
      .replace(/[•✓○→←]/g, ", ")
      .replace(/\s*\|\s*/g, ", ")
      .replace(/\n+/g, ". ")
      .replace(/\.{2,}/g, ".")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function getAvailableVoices() {
    if (!canSpeak) return [];
    const voices = window.speechSynthesis.getVoices() || [];
    return voices.filter((v) => /^en/i.test(v.lang));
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

  function syncEmergencyUI() {
    const mainAlert = document.getElementById("emergencyAlertBanner");
    const miniAlert = document.getElementById("todayEmergencyAlert");
    if (mainAlert) mainAlert.hidden = !emergencyAlertActive;
    if (miniAlert) miniAlert.hidden = !emergencyAlertActive;
  }

  function syncFloatingWidgetUI() {
    const wrap = document.getElementById("floatingDrDasWrap");
    const drawer = document.getElementById("todayDrDasCard");
    const fab = document.getElementById("floatingDrDasFab");
    if (!wrap || !drawer || !fab) return;
    const showFab = activeView === "today" || activeView === "records";
    wrap.hidden = !showFab;
    if (!showFab) {
      floatingChatOpen = false;
    }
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
        todayStatus.textContent = liveTranscriptBuffer ? `Listening: "${liveTranscriptBuffer}"` : "Listening... speak naturally to Dr. Das";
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
        stateLabel.textContent = "Dr. Das is speaking...";
        micLabel.textContent = "Interrupt & Speak";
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
          ? "Speaking aloud..."
          : "Voice & text guide • ready";
    }
  }

  function stopSpeaking() {
    if (canSpeak) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
    isSpeaking = false;
    speakingMsgIndex = -1;
    syncVoiceUI();
    renderDrDasSpeakButtons();
  }

  function renderDrDasSpeakButtons() {
    document.querySelectorAll("[data-speak-msg]").forEach((btn) => {
      const idx = Number(btn.dataset.speakMsg);
      const active = isSpeaking && speakingMsgIndex === idx;
      btn.classList.toggle("speaking", active);
      btn.textContent = active ? "■ Stop" : "🔊 Listen";
    });
  }

  function speakText(rawText, msgIndex = -1, onComplete = null) {
    if (!canSpeak) {
      showToast("Voice playback isn't supported in this browser.");
      return;
    }
    stopSpeaking();
    const clean = toSpeakableText(rawText);
    if (!clean) return;
    const utter = new SpeechSynthesisUtterance(clean);
    const voices = getAvailableVoices();
    const voice = pickDefaultVoice(voices);
    if (voice) utter.voice = voice;
    utter.rate = 0.98;
    utter.pitch = 1.02;

    isSpeaking = true;
    speakingMsgIndex = msgIndex;
    syncVoiceUI();
    renderDrDasSpeakButtons();

    utter.onend = () => {
      isSpeaking = false;
      speakingMsgIndex = -1;
      syncVoiceUI();
      renderDrDasSpeakButtons();
      if (typeof onComplete === "function") onComplete();
    };
    utter.onerror = () => {
      isSpeaking = false;
      speakingMsgIndex = -1;
      syncVoiceUI();
      renderDrDasSpeakButtons();
    };

    try {
      window.speechSynthesis.speak(utter);
    } catch {
      isSpeaking = false;
      speakingMsgIndex = -1;
      syncVoiceUI();
    }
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
      showToast("Voice input works best in Chrome or Edge. You can still type & listen to Dr. Das!");
      return;
    }
    if (isSpeaking) stopSpeaking();
    if (isListening) {
      stopListening();
      return;
    }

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
      document.getElementById("vcTranscriptText").textContent = "Go ahead — ask Dr. Das anything...";
    } else if (target === "chat") {
      document.getElementById("voiceListenText").textContent = "Listening... speak naturally to Dr. Das";
    }

    recognition.onresult = (event) => {
      let interim = "";
      finalText = "";
      for (let i = 0; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += transcript + " ";
        else interim += transcript;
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
        showToast("Please allow microphone access in your browser to speak to Dr. Das.");
      } else if (err === "no-speech") {
        showToast("Didn't catch that — tap the mic and try again.");
      } else if (err && err !== "aborted") {
        showToast("Voice input paused. Feel free to tap the mic again.");
      }
    };

    recognition.onend = () => {
      const spoken = (finalText || liveTranscriptBuffer).trim();
      recognition = null;
      isListening = false;
      liveTranscriptBuffer = "";
      syncVoiceUI();
      if (spoken) {
        sendToDrDas(spoken, { fromVoice: true, targetMode: target });
      }
    };

    try {
      recognition.start();
    } catch {
      stopListening();
      showToast("Couldn't access microphone right now.");
    }
  }

  const SUPP_TIMINGS = [
    "With Breakfast",
    "Empty Stomach",
    "With Lunch",
    "Evening",
    "Before Bed"
  ];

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
      document.getElementById("markerSubmitBtn").textContent = editingMarkerId ? "Save Marker Changes" : "Save Marker & Update Today's Plan";
      document.getElementById("markerCancelEditBtn").hidden = !editingMarkerId;
    }
  }

  function saveState() {
    if (!currentUser) {
      guestDirty = true;
      renderAuthUI();
      return true;
    }
    try {
      localStorage.setItem(userDataKey(currentUser.email), JSON.stringify(state));
      return true;
    } catch (err) {
      showToast("Storage is full — try a smaller report file or export a backup.");
      return false;
    }
  }

  const EYE_OPEN_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const EYE_OFF_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

  function ensureGmailDomain(raw) {
    const val = String(raw || "").trim().toLowerCase();
    if (!val) return "";
    if (val.includes("@")) {
      return val.endsWith("@") ? `${val}gmail.com` : val;
    }
    return `${val}@gmail.com`;
  }

  function isValidEmailFormat(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  function bindGmailSuggestion(inputId, listId, chipId) {
    const input = document.getElementById(inputId);
    const list = document.getElementById(listId);
    const chip = document.getElementById(chipId);
    if (!input || !list || !chip) return;

    function refresh() {
      const raw = input.value.trim();
      if (!raw || (raw.includes("@") && !raw.endsWith("@"))) {
        list.innerHTML = "";
        chip.hidden = true;
        return;
      }
      const prefix = raw.replace(/@+$/, "");
      if (!prefix || /\s/.test(prefix)) {
        list.innerHTML = "";
        chip.hidden = true;
        return;
      }
      const suggested = `${prefix.toLowerCase()}@gmail.com`;
      list.innerHTML = `<option value="${escapeHtml(suggested)}"></option>`;
      chip.textContent = `Use ${suggested}`;
      chip.dataset.emailValue = suggested;
      chip.hidden = false;
    }

    input.addEventListener("input", refresh);
    input.addEventListener("focus", refresh);
    input.addEventListener("blur", () => {
      setTimeout(() => {
        const raw = input.value.trim();
        if (raw && (!raw.includes("@") || raw.endsWith("@")) && !/\s/.test(raw)) {
          input.value = ensureGmailDomain(raw);
          refresh();
        }
      }, 150);
    });
    chip.addEventListener("click", () => {
      input.value = chip.dataset.emailValue || ensureGmailDomain(input.value);
      chip.hidden = true;
      list.innerHTML = "";
      input.focus();
    });
  }

  function initPasswordToggles() {
    document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
      btn.innerHTML = EYE_OPEN_SVG;
    });
  }

  function resetAuthControls() {
    ["signInPassword", "signUpPassword", "signUpConfirm"].forEach((id) => {
      const inp = document.getElementById(id);
      if (inp) inp.type = "password";
    });
    document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
      btn.innerHTML = EYE_OPEN_SVG;
      btn.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-label", btn.dataset.togglePw === "signUpConfirm" ? "Show confirm password" : "Show password");
    });
    ["signInEmailSuggest", "signUpEmailSuggest"].forEach((id) => {
      const chip = document.getElementById(id);
      if (chip) chip.hidden = true;
    });
    ["signInEmailList", "signUpEmailList"].forEach((id) => {
      const list = document.getElementById(id);
      if (list) list.innerHTML = "";
    });
  }

  function showAuthModal(defaultTab = "signin") {
    const modal = document.getElementById("authModal");
    if (!modal) return;
    document.getElementById("authError").hidden = true;
    document.getElementById("authError").textContent = "";
    resetAuthControls();
    switchAuthTab(defaultTab);
    modal.hidden = false;
  }

  function switchAuthTab(tab) {
    document.querySelectorAll("[data-auth-tab]").forEach((t) => t.classList.toggle("active", t.dataset.authTab === tab));
    document.getElementById("signInForm").hidden = tab !== "signin";
    document.getElementById("signUpForm").hidden = tab !== "signup";
    document.getElementById("authModalTitle").textContent = tab === "signup" ? "Create your Heal Track account" : "Sign in to Heal Track";
    document.getElementById("authError").hidden = true;
  }

  function showAuthError(msg) {
    const err = document.getElementById("authError");
    err.textContent = msg;
    err.hidden = false;
  }

  function openLegalModal(tab = "privacy") {
    const modal = document.getElementById("legalModal");
    if (!modal) return;
    switchLegalTab(tab);
    modal.hidden = false;
  }

  function switchLegalTab(tab) {
    document.querySelectorAll("[data-legal-tab]").forEach((t) => t.classList.toggle("active", t.dataset.legalTab === tab));
    document.getElementById("legalPrivacyPane").hidden = tab !== "privacy";
    document.getElementById("legalTermsPane").hidden = tab !== "terms";
    document.getElementById("legalModalTitle").textContent = tab === "terms" ? "Terms of Use" : "Privacy Policy";
  }

  function handleDeleteMyData() {
    if (currentUser) {
      const ok = confirm(
        `Permanently delete your Heal Track account (${currentUser.email}) and ALL saved logs, reports, and chat history from this browser?\n\nThis cannot be undone.`
      );
      if (!ok) return;
      const email = currentUser.email;
      const accounts = getAccounts();
      delete accounts[email];
      saveAccounts(accounts);
      try { localStorage.removeItem(userDataKey(email)); } catch { /* ignore */ }
      setSessionEmail(null);
      currentUser = null;
      guestDirty = false;
      emergencyAlertActive = false;
      clearEditModes();
      state = buildSampleState();
      document.getElementById("settingsModal").hidden = true;
      document.getElementById("legalModal").hidden = true;
      switchView("home");
      showToast("Your account and all data have been permanently deleted.");
    } else {
      const ok = confirm("Clear all temporary guest entries from this session?");
      if (!ok) return;
      guestDirty = false;
      emergencyAlertActive = false;
      clearEditModes();
      state = buildEmptyState();
      document.getElementById("settingsModal").hidden = true;
      document.getElementById("legalModal").hidden = true;
      renderAll();
      showToast("Guest session cleared.");
    }
  }

  function renderAuthUI() {
    const navBtn = document.getElementById("authNavBtn");
    const avatar = document.getElementById("authNavAvatar");
    const label = document.getElementById("authNavLabel");
    const chatPill = document.getElementById("chatModePill");
    const guestBanner = document.getElementById("guestBanner");
    const guestText = document.getElementById("guestBannerText");

    if (currentUser) {
      const displayName = state.profile.name || currentUser.name || currentUser.email.split("@")[0];
      navBtn.classList.add("signed-in");
      avatar.hidden = false;
      avatar.textContent = displayName.charAt(0).toUpperCase();
      label.textContent = displayName.length > 12 ? displayName.slice(0, 12) : displayName;
      if (chatPill) {
        chatPill.textContent = "Saved on This Device";
        chatPill.classList.remove("guest");
      }
      if (guestBanner) guestBanner.hidden = true;
    } else {
      navBtn.classList.remove("signed-in");
      avatar.hidden = true;
      label.textContent = "Sign In";
      if (chatPill) {
        chatPill.textContent = "Guest Preview (Not Saved)";
        chatPill.classList.add("guest");
      }
      if (guestBanner) {
        guestBanner.hidden = false;
        guestBanner.classList.toggle("has-unsaved", guestDirty);
        guestText.innerHTML = guestDirty
          ? `<strong>Unsaved guest changes:</strong> You have unsaved logs from this visit. Refreshing will clear them — sign in to save on this device!`
          : `<strong>Guest mode (Device-Only Preview V1):</strong> Your entries are <strong>not saved</strong>. Sign in to save your progress inside this browser.`;
      }
    }

    const acctCard = document.getElementById("accountStatusCard");
    if (acctCard) {
      if (currentUser) {
        const displayName = state.profile.name || currentUser.name || "Member";
        acctCard.className = "account-status-card signed-in";
        acctCard.innerHTML = `
          <div class="acct-meta">
            <strong>${escapeHtml(displayName)}</strong>
            <span>${escapeHtml(currentUser.email)} &bull; Saved on this device</span>
          </div>
          <button class="btn btn-outline btn-sm" id="logoutBtn" type="button">Log Out</button>
        `;
      } else {
        acctCard.className = "account-status-card guest";
        acctCard.innerHTML = `
          <div class="acct-meta">
            <strong>Browsing as Guest</strong>
            <span>Data is NOT saved until you sign in</span>
          </div>
          <button class="btn btn-primary btn-sm" id="settingsSignInBtn" type="button">Sign In</button>
        `;
      }
    }

    const exportBtn = document.getElementById("exportDataBtn");
    if (exportBtn) exportBtn.disabled = !currentUser;
    const legalExportBtn = document.getElementById("legalExportBtn");
    if (legalExportBtn) legalExportBtn.disabled = !currentUser;
    const importInput = document.getElementById("importDataInput");
    if (importInput) importInput.disabled = !currentUser;
    const deleteBtn = document.getElementById("deleteAccountBtn");
    if (deleteBtn) deleteBtn.textContent = currentUser ? "Delete Account & All Data" : "Clear Guest Session";
  }

  function getDayLog(dateISO = activeDate) {
    if (!state.logs[dateISO]) {
      state.logs[dateISO] = {
        water: 0,
        steps: 0,
        food: [],
        movement: [],
        sleep: null,
        suppsTaken: [],
        routineDone: []
      };
    }
    return state.logs[dateISO];
  }

  // Build smart 1-tap meal suggestions from recent meals + user's diet preference
  function getQuickMealPresets() {
    const seen = new Set();
    const presets = [];

    // 1. Add up to 3 most recent unique meals from user's own logs
    const dates = Object.keys(state.logs).sort().reverse();
    for (const d of dates) {
      const meals = state.logs[d]?.food || [];
      for (const m of meals) {
        const clean = String(m.name || "").trim();
        const key = clean.toLowerCase();
        if (clean && !seen.has(key)) {
          seen.add(key);
          presets.push({
            name: clean,
            label: clean.length > 26 ? `${clean.slice(0, 24)}…` : clean,
            feel: m.feel || "Balanced"
          });
          if (presets.length >= 3) break;
        }
      }
      if (presets.length >= 3) break;
    }

    // 2. Fill remaining spots with calm everyday diet-friendly defaults
    const diet = state.profile.diet || "Balanced / No restriction";
    const defaults = (diet === "Vegetarian" || diet === "Vegan")
      ? [
          { name: "Dal rice & cucumber salad", feel: "Balanced" },
          { name: "Oats with fruit & nuts", feel: "Balanced" },
          { name: "Sprouts & veggie chaat", feel: "Protein-rich" },
          { name: "Roasted chana & fruit", feel: "Light" }
        ]
      : [
          { name: "Dal rice & salad", feel: "Balanced" },
          { name: "2 eggs & toast", feel: "Protein-rich" },
          { name: "Oats & fruit", feel: "Balanced" },
          { name: "Curd & mixed nuts", feel: "Light" }
        ];

    for (const item of defaults) {
      if (presets.length >= 5) break;
      const key = item.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        presets.push({ name: item.name, label: item.name, feel: item.feel });
      }
    }
    return presets;
  }

  // Compute daily harmony score (0..100) fairly across 4 pillars + routine
  function calcDayScore(dateISO) {
    const log = state.logs[dateISO];
    if (!log) return 0;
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

  function parseTimeToMinutes(timeStr) {
    const match = String(timeStr || "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return 0;
    let h = Number(match[1]) % 12;
    if (match[3].toUpperCase() === "PM") h += 12;
    return h * 60 + Number(match[2]);
  }

  // Body Metrics & Streak Helpers
  function calcBMI(weightKg, heightCm) {
    const w = Number(weightKg);
    const h = Number(heightCm) / 100;
    if (!w || !h || h <= 0) return null;
    const bmi = Math.round((w / (h * h)) * 10) / 10;
    let label = "Healthy Range";
    let badge = "optimal";
    if (bmi < 18.5) { label = "Underweight"; badge = "watch"; }
    else if (bmi >= 25 && bmi < 30) { label = "Slightly Above"; badge = "watch"; }
    else if (bmi >= 30) { label = "High"; badge = "high"; }
    return { bmi, label, badge };
  }

  function cmToFeetIn(cm) {
    const n = Number(cm);
    if (!n) return "";
    const totalIn = Math.round(n / 2.54);
    const ft = Math.floor(totalIn / 12);
    const inch = totalIn % 12;
    return `${ft}'${inch}"`;
  }

  function suggestGoalsFromProfile(weightKg, activity, age) {
    const w = Number(weightKg) || 70;
    const waterGlasses = Math.max(6, Math.min(14, Math.round((w * 33) / 250)));
    let stepGoal = 7000;
    if (activity === "Sedentary") stepGoal = 6000;
    else if (activity === "Lightly Active") stepGoal = 7500;
    else if (activity === "Moderately Active") stepGoal = 9000;
    else if (activity === "Very Active") stepGoal = 10500;
    const a = Number(age) || 30;
    const sleepGoal = a < 18 ? 8.5 : 7.5;
    return { waterGoal: waterGlasses, stepGoal, sleepGoal };
  }

  function calcSingleStreak(predicate) {
    const today = todayISO();
    const hitToday = predicate(state.logs[today]);
    let current = 0;
    let cursor = hitToday ? today : shiftDate(today, -1);
    for (let i = 0; i < 365; i++) {
      if (predicate(state.logs[cursor])) {
        current++;
        cursor = shiftDate(cursor, -1);
      } else {
        break;
      }
    }
    const sortedDates = Object.keys(state.logs).sort();
    let best = 0;
    let running = 0;
    let prev = null;
    sortedDates.forEach((iso) => {
      if (predicate(state.logs[iso])) {
        if (prev && shiftDate(prev, 1) === iso) running++;
        else running = 1;
        if (running > best) best = running;
        prev = iso;
      } else {
        running = 0;
        prev = null;
      }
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

  // Build dynamic routine items from saved medical records + body profile + supplements
  function buildCustomRoutine() {
    const p = state.profile;
    const goalText = p.goal ? ` (Goal: ${p.goal})` : "";
    const dietTip = p.diet === "Vegetarian" || p.diet === "Vegan"
      ? "Try dal, sprouts, tofu, paneer, nuts, or chia seeds for steady plant protein."
      : p.diet === "Eggetarian"
        ? "Pair 2 eggs, curd, paneer, or dal with colorful veggies for steady protein."
        : "Include a clean protein source (eggs, fish, chicken, dal, or curd) with veggies.";

    const items = [
      {
        id: "rt_water",
        time: "7:15 AM",
        pillar: "food",
        tag: "Morning Start",
        title: `Drink 1–2 glasses of plain water (${p.waterGoal}/day target)`,
        why: p.weightKg
          ? `Tailored hydration for ${p.weightKg} kg wakes up digestion & steady focus before tea or coffee.`
          : "Gentle hydration wakes up digestion and focus before tea or coffee."
      }
    ];

    const seenIds = new Set(["rt_water"]);

    state.markers.forEach((m) => {
      const ev = evaluateMarker(m);
      const preset = ev.preset;
      if (ev.status === "low" && preset.routineLow) {
        const id = `rt_${preset.key}`;
        if (!seenIds.has(id)) {
          seenIds.add(id);
          items.push({ id, ...preset.routineLow });
        }
      } else if ((ev.status === "high" || ev.status === "watch") && preset.routineHigh) {
        const id = `rt_${preset.key}`;
        if (!seenIds.has(id)) {
          seenIds.add(id);
          items.push({ id, ...preset.routineHigh });
        }
      }
    });

    if (!seenIds.has("rt_hemoglobin") && !seenIds.has("rt_ferritin")) {
      items.push({
        id: "rt_meal_focus",
        time: "12:45 PM",
        pillar: "food",
        tag: p.diet ? p.diet.split(" ")[0] : "Balanced Meal",
        title: `Protein + fiber-first lunch${goalText}`,
        why: dietTip
      });
    }

    if (!seenIds.has("rt_hba1c") && !seenIds.has("rt_cholesterol")) {
      items.push({
        id: "rt_move",
        time: "5:30 PM",
        pillar: "movement",
        tag: p.goal === "Build Strength" ? "Strength Focus" : "Daily Habit",
        title: p.goal === "Build Strength"
          ? `20–25 min light strength or brisk walk (${Math.round(p.stepGoal / 1000)}k steps)`
          : `Aim for ${(p.stepGoal / 1000).toFixed(1).replace(/\.0$/, "")}k steps or a 20-min easy walk`,
        why: p.activity === "Sedentary"
          ? "Especially helpful on desk-heavy days to loosen hips and steady energy."
          : "A gentle afternoon walk clears screen fatigue and helps deeper sleep."
      });
    } else {
      items.push({
        id: "rt_move",
        time: "6:00 PM",
        pillar: "movement",
        tag: "Light Reset",
        title: "Stretch shoulders & legs for 5 minutes",
        why: "Keeps your body loose after sitting — no intense workout required."
      });
    }

    const hasMag = state.supplements.some((s) => s.name.toLowerCase().includes("magnesium"));
    items.push({
      id: "rt_sleep",
      time: p.goal === "Better Sleep" ? "9:45 PM" : "10:15 PM",
      pillar: "sleep",
      tag: "Wind Down",
      title: hasMag ? "Dim screens & take Magnesium before bed" : "Dim bright screens 30 mins before sleep",
      why: `Targeting ${p.sleepGoal} hrs of calm sleep helps steady tomorrow's cravings & energy.`
    });

    items.sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
    return items;
  }

  function detectSupplementConflicts() {
    const names = state.supplements.map((s) => ({
      name: s.name.toLowerCase(),
      timing: s.timing,
      raw: s.name
    }));
    const tips = [];

    const iron = names.find((s) => s.name.includes("iron"));
    const calcium = names.find((s) => s.name.includes("calcium"));
    if (iron && calcium && iron.timing === calcium.timing) {
      tips.push(`Space ${iron.raw} and ${calcium.raw} at least 2 hours apart — calcium can block iron absorption.`);
    }
    const vitD = names.find((s) => s.name.includes("vitamin d") || s.name.includes("d3"));
    if (vitD && vitD.timing === "Empty Stomach") {
      tips.push(`Move ${vitD.raw} from Empty Stomach to With Breakfast or With Lunch — it absorbs much better with food fats.`);
    }
    const b12 = names.find((s) => s.name.includes("b12"));
    if (b12 && b12.timing === "Before Bed") {
      tips.push(`Consider taking ${b12.raw} in the morning instead — for some people, late B12 feels mildly energizing.`);
    }
    if (iron && iron.timing === "With Breakfast") {
      tips.push(`If you drink morning tea/coffee, wait 1 hour before or after taking ${iron.raw}.`);
    }
    return tips;
  }

  // Dr. Das — AI Wellness Guide (Not a doctor). Checks urgent red flags FIRST!
  function generateDrDasReply(question) {
    if (hasEmergencyRedFlag(question)) {
      return `Please get real medical help right away.\n\nWhat you mentioned sounds like it could be an urgent symptom. I am an AI Wellness Guide (not a doctor) and cannot diagnose or handle emergencies.\n\n• India: Call 112 or 108\n• US / Canada: Call 911\n• UK: Call 999\n• Or go to the nearest hospital / ask someone nearby to stay with you.`;
    }

    const q = question.toLowerCase();
    const p = state.profile;
    const userName = p.name ? ` ${p.name}` : "";
    const targetDate = activeView === "today" ? activeDate : todayISO();
    const dayLabel = prettyDate(targetDate);
    const dayLog = getDayLog(targetDate);
    const score = calcDayScore(targetDate);
    const streaks = calcStreaks();
    const bmiInfo = calcBMI(p.weightKg, p.heightCm);
    const routine = buildCustomRoutine();
    const pendingRoutine = routine.filter((r) => !(dayLog.routineDone || []).includes(r.id));
    const pendingSupps = state.supplements.filter((s) => !(dayLog.suppsTaken || []).includes(s.id));
    const takenSupps = state.supplements.filter((s) => (dayLog.suppsTaken || []).includes(s.id));
    const flagged = state.markers
      .map((m) => ({ m, ev: evaluateMarker(m) }))
      .filter((x) => x.ev.status !== "optimal");
    const optimalMarkers = state.markers
      .map((m) => ({ m, ev: evaluateMarker(m) }))
      .filter((x) => x.ev.status === "optimal");
    const conflicts = detectSupplementConflicts();

    const mealNames = (dayLog.food || []).map((f) => `${f.type}: "${f.name}"`);
    const moveNames = (dayLog.movement || []).map((m) => `"${m.name}" (${m.minutes} min)`);
    const moveMins = (dayLog.movement || []).reduce((s, m) => s + Number(m.minutes || 0), 0);
    const waterLeft = Math.max(0, p.waterGoal - (dayLog.water || 0));
    const stepsLeft = Math.max(0, p.stepGoal - (dayLog.steps || 0));

    const buildOneLabReminder = () => {
      if (flagged.length === 0) return "";
      const top = flagged[0];
      return `Keeping your ${top.m.name} (${top.m.value} ${top.m.unit}, ${top.ev.label}) in mind too.`;
    };

    const buildFoodTieIn = () => {
      const tips = flagged
        .map(({ m, ev }) => {
          const t = ev.status === "low" ? ev.preset.foodTipLow : ev.preset.foodTipHigh;
          return t ? `For ${m.name} (${ev.label}): ${t}` : null;
        })
        .filter(Boolean);
      const dietLine = p.diet && p.diet !== "Balanced / No restriction"
        ? `Matching your ${p.diet} preference`
        : "Simple everyday plate";
      if (tips.length > 0) return `${dietLine}:\n• ${tips.slice(0, 2).join("\n• ")}`;
      return `${dietLine}: aim for protein + colorful veggies/fiber + a comfortable carb portion.`;
    };

    if (/^(hi|hey|hello|namaste|good morning|good evening|good afternoon|yo)\b/.test(q.trim())) {
      const nextStep = pendingRoutine[0] ? `Next gentle step: ${pendingRoutine[0].time} — ${pendingRoutine[0].title}.` : "You've checked off your whole routine — lovely consistency!";
      return `Hey${userName}! Warm check-in from Dr. Das, your AI Wellness Guide (not a doctor).\n\nLooking at ${dayLabel}: score is ${score}% (${mealNames.length} meal(s), ${dayLog.water}/${p.waterGoal} water, ${(dayLog.steps || 0).toLocaleString()} steps, ${dayLog.sleep ? `${dayLog.sleep.hours} hrs sleep` : "sleep not logged yet"}). ${nextStep}\n\nAsk me anything about your meals, routine, sleep, walks, supplements, or lab reports!`;
    }

    if (/thank|thanks|awesome|helpful|great job|nice/.test(q)) {
      return `Always here for you${userName}! Take things one calm step at a time — you're doing far better than you think.`;
    }

    if (/how am i doing|check[- ]?in|my day|review.*day|today.*sheet|summary|progress|overall|score|status|tell me about today/.test(q)) {
      const parts = [
        `• Food & Water: ${mealNames.length ? mealNames.join(", ") : "no meals logged yet"} | ${dayLog.water}/${p.waterGoal} glasses (${streaks.water.current}d streak).`,
        `• Movement: ${(dayLog.steps || 0).toLocaleString()}/${p.stepGoal.toLocaleString()} steps${moveNames.length ? ` — ${moveNames.join(", ")}` : " (no activity added yet)"} (${streaks.steps.current}d streak).`,
        `• Sleep: ${dayLog.sleep ? `${dayLog.sleep.hours} hrs (${dayLog.sleep.bedtime}–${dayLog.sleep.wake}, felt ${dayLog.sleep.quality})` : "not logged yet"} (${streaks.sleep.current}d streak).`,
        `• Supplements: ${takenSupps.length}/${state.supplements.length} taken${pendingSupps.length ? ` — still left: ${pendingSupps.map((s) => s.name).join(", ")}` : " — all done!"}.`
      ];
      const labNote = flagged.length
        ? `\n\nLab connection: ${flagged.map(({ m, ev }) => `${m.name} (${ev.label})`).join(", ")} — which is why I've kept ${pendingRoutine[0] ? `"${pendingRoutine[0].title}"` : "your meal & timing nudges"} front and center.`
        : `\n\nLab connection: No flagged lab values right now, so focus cleanly on steady daily habits!`;
      let nextNudge = "";
      if (waterLeft > 0) nextNudge = `Drink 1–2 glasses of water soon (${waterLeft} left).`;
      else if (pendingSupps.length) nextNudge = `Check off ${pendingSupps[0].name} (${pendingSupps[0].timing}).`;
      else if (stepsLeft > 0) nextNudge = `Take an easy 10–15 min walk (${stepsLeft.toLocaleString()} steps left).`;
      else nextNudge = "Enjoy a calm wind-down tonight!";

      return `Here's your ${dayLabel} check-in${userName} (Harmony: ${score}%):\n\n${parts.join("\n")}${labNote}\n\nMy single easy pick next: ${nextNudge}`;
    }

    if (/pending|left|remaining|what'?s next|next step|routine|schedule|timeline|timing|shift|adjust|morning|afternoon|evening|night/.test(q) && !/supplement.*conflict|clash/.test(q)) {
      const doneCount = routine.length - pendingRoutine.length;
      const pendingText = pendingRoutine.length
        ? pendingRoutine.map((i) => `• ${i.time} — ${i.title}`).join("\n")
        : "Everything on today's routine is checked off — awesome job!";
      const suppText = pendingSupps.length
        ? `\n\nSupplements still left today:\n• ${pendingSupps.map((s) => `${s.name} (${s.dose}) — ${s.timing}`).join("\n• ")}`
        : state.supplements.length ? "\n\nSupplements: All checked off for today!" : "";
      const mealTip = dayLog.food?.length ? `\n\nSince you've already had ${mealNames[0]}, keep your next meal calm and spaced nicely.` : "";
      return `On ${dayLabel} you've finished ${doneCount}/${routine.length} routine step(s).\n\nStill pending:\n${pendingText}${suppText}${mealTip}\n\nIf you're traveling or eating late, just slide meal-paired vitamins to your next proper meal.`;
    }

    if (/supplement|pill|tablet|vitamin|dose|conflict|clash|omega|magnesium|calcium|tea|coffee|milk|empty stomach/.test(q)) {
      if (state.supplements.length === 0) {
        return `You haven't listed any supplements yet${userName}. Add them inside Today → Supplements (name, dose & timing) and I'll track what's taken, spot clashes, and pair them with your actual meals!`;
      }
      const list = state.supplements.map((s) => {
        const done = (dayLog.suppsTaken || []).includes(s.id) ? "✓" : "○";
        return `${done} ${s.name} (${s.dose}) — ${s.timing}`;
      });
      const clashText = conflicts.length > 0
        ? `\n\nTiming heads-up:\n• ${conflicts.join("\n• ")}`
        : `\n\nGood news — no timing clashes found right now.`;
      const mealPairing = dayLog.food?.length
        ? `\n\nMeal pairing check: You logged ${mealNames[mealNames.length - 1]} today — fat-soluble vitamins like D3 and Omega-3 absorb best alongside a balanced meal.`
        : `\n\nTip: Wait until you eat a meal with a little healthy fat before taking Vitamin D3 or Omega-3.`;
      return `Here's your ${dayLabel} supplement sheet (${takenSupps.length}/${state.supplements.length} taken):\n\n${list.join("\n")}${clashText}${mealPairing}\n\nNote: Always confirm dose changes with your licensed doctor.`;
    }

    if (/eat|food|meal|diet|breakfast|lunch|dinner|snack|hungry|craving|protein|carb|water|hydrat|drink|dal|egg|rice|salad|paneer|oats|fruit/.test(q)) {
      const loggedLine = mealNames.length
        ? `So far on ${dayLabel}, you logged:\n• ${mealNames.join("\n• ")}`
        : `You haven't logged any meals on ${dayLabel} yet.`;
      const waterNote = waterLeft > 0
        ? `Water is ${dayLog.water}/${p.waterGoal} glasses — having ${Math.min(2, waterLeft)} glass(es) over the next couple hours is an easy win (${streaks.water.current}d streak).`
        : `You already hit your ${p.waterGoal}-glass water goal today (${streaks.water.current}d streak)!`;
      const bodyNote = p.goal ? `Since your goal is "${p.goal}", keep the next meal calm, steady, and not rushed.` : "";
      return `${loggedLine}\n\n${waterNote}\n\n${buildFoodTieIn()}\n\n${bodyNote}`;
    }

    if (/walk|move|step|exercise|gym|workout|yoga|stretch|active|run|jog|desk|sitting|cardio|strength/.test(q)) {
      const loggedAct = moveNames.length
        ? `Logged on ${dayLabel}: ${moveNames.join(", ")} (${moveMins} min total).`
        : `No activities logged on ${dayLabel} yet.`;
      const hba1cFlag = flagged.find(({ ev }) => ev.preset.key === "hba1c" || ev.preset.key === "fasting_glucose");
      const labTie = hba1cFlag
        ? `\n\nWhy this matters for your reports: With ${hba1cFlag.m.name} at ${hba1cFlag.m.value} ${hba1cFlag.m.unit} (${hba1cFlag.ev.label}), even a calm 10–15 min walk right after lunch or dinner smooths blood sugar beautifully!`
        : "";
      const idea = stepsLeft > 0
        ? `You're ${stepsLeft.toLocaleString()} steps from your ${p.stepGoal.toLocaleString()} goal (${streaks.steps.current}d streak). A gentle ${Math.min(25, Math.max(10, Math.round(stepsLeft / 90)))}-min walk covers it easily!`
        : `Goal hit today! (${(dayLog.steps || 0).toLocaleString()} steps, ${streaks.steps.current}d streak). A gentle 5-min stretch is plenty.`;
      return `${loggedAct}\n\n${idea}${labTie}`;
    }

    if (/sleep|bed|insomnia|wake|nap|rest|wind down|tired|sluggish|energy|fatigue|exhausted|headache|dizzy|stress|anxious|burnout|afternoon|3 pm|groggy|sore/.test(q)) {
      const sleepLine = dayLog.sleep
        ? `Last logged sleep (${dayLabel}): ${dayLog.sleep.hours} hrs (${dayLog.sleep.bedtime} → ${dayLog.sleep.wake}), woke up feeling "${dayLog.sleep.quality}"${dayLog.sleep.note ? ` — note: "${dayLog.sleep.note}"` : ""}.`
        : `Sleep isn't logged for ${dayLabel} yet — adding bedtime & wake time helps me spot energy patterns!`;
      const clues = [];
      if (dayLog.sleep && dayLog.sleep.hours < p.sleepGoal) {
        clues.push(`You slept ${(p.sleepGoal - dayLog.sleep.hours).toFixed(1)} hr under your ${p.sleepGoal} hr target.`);
      }
      if ((dayLog.water || 0) < p.waterGoal * 0.5) {
        clues.push(`Water is still light (${dayLog.water}/${p.waterGoal} glasses) — mild dehydration often feels like tiredness or headaches.`);
      }
      if ((dayLog.steps || 0) < 3000) {
        clues.push(`Movement is light so far (${(dayLog.steps || 0).toLocaleString()} steps) — 5–10 min of daylight walking wakes circulation gently.`);
      }
      const energyLab = flagged.find(({ ev }) => ["vitamin_d", "vitamin_b12", "ferritin", "hemoglobin", "tsh"].includes(ev.preset.key));
      if (energyLab) {
        clues.push(`From your labs: ${energyLab.m.name} is ${energyLab.m.value} ${energyLab.m.unit} (${energyLab.ev.label}), which is commonly tied to lower energy.`);
      }
      const safetyNote = /dizzy|headache|pain|fever/.test(q)
        ? `\n\nQuick care note: I'm an AI Wellness Guide (not a doctor). If a symptom feels severe, sudden, or keeps coming back, please check in with a licensed doctor.`
        : "";
      return `${sleepLine}\n\nWhat stands out today:\n• ${clues.length ? clues.join("\n• ") : "Nothing major looks off today — a glass of water, short stretch, and early wind-down should help!"}\n\nSleep Streak: ${streaks.sleep.current} day(s) (Best: ${streaks.sleep.best}d).${safetyNote}`;
    }

    if (/lab|report|blood|marker|result|vitamin d|b12|iron|ferritin|hba1c|sugar|glucose|tsh|thyroid|cholesterol|hemoglobin/.test(q)) {
      if (state.markers.length === 0) {
        return `You haven't saved any lab values yet${userName}. Head to Records to add values like Vitamin D, B12, or HbA1c — meanwhile, looking at ${dayLabel} (${score}% harmony, ${dayLog.water}/${p.waterGoal} water, ${(dayLog.steps || 0).toLocaleString()} steps), I'm right here to help with daily habits too!`;
      }
      const lines = flagged.map(({ m, ev }) => {
        const tip = ev.status === "low" ? ev.preset.foodTipLow : ev.preset.foodTipHigh;
        return `• ${m.name}: ${m.value} ${m.unit} (${ev.label}) — ${ev.meaning}${tip ? ` Food idea: ${tip}` : ""}`;
      });
      const optLine = optimalMarkers.length
        ? `\n\nLooking steady: ${optimalMarkers.map(({ m }) => `${m.name} (${m.value} ${m.unit})`).join(", ")}.`
        : "";
      const todayBridge = `\n\nConnecting to ${dayLabel}: ${takenSupps.length}/${state.supplements.length} supplements checked, ${mealNames.length} meal(s) logged, and ${(dayLog.steps || 0).toLocaleString()} steps.${pendingSupps.length ? ` Next easy win: check off ${pendingSupps[0].name}.` : ""}`;
      return (flagged.length
        ? `Here's a plain-English summary of your ${flagged.length} marker(s) (review with your doctor for medical decisions):\n\n${lines.join("\n")}${optLine}${todayBridge}`
        : `Awesome news${userName} — all ${state.markers.length} saved lab marker(s) look optimal!${optLine}${todayBridge}`);
    }

    if (/bmi|weight|height|age|streak|consistency|profile|goal/.test(q)) {
      const bodyLine = bmiInfo
        ? `Your profile: ${p.weightKg} kg, ${p.heightCm} cm (${cmToFeetIn(p.heightCm)}) — general BMI ${bmiInfo.bmi} (${bmiInfo.label}). Goal: ${p.goal || "Wellness"} | Diet: ${p.diet || "Balanced"}.`
        : "You haven't entered your height and weight yet — tap Body Profile in Today (or the gear icon) for smarter targets!";
      return `${bodyLine}\n\nActive goal streaks:\n• Steps (${p.stepGoal.toLocaleString()}): ${streaks.steps.current}d (Best: ${streaks.steps.best}d)\n• Water (${p.waterGoal} gl): ${streaks.water.current}d (Best: ${streaks.water.best}d)\n• Sleep (${p.sleepGoal} hrs): ${streaks.sleep.current}d (Best: ${streaks.sleep.best}d)\n\nOn ${dayLabel} you're at ${score}% harmony — keep showing up gently!`;
    }

    const nextAction = pendingSupps.length
      ? `check off ${pendingSupps[0].name} (${pendingSupps[0].timing})`
      : waterLeft > 0
        ? `sip ${Math.min(2, waterLeft)} more glass(es) of water`
        : stepsLeft > 0
          ? `fit in a quick ${Math.min(20, Math.max(10, Math.round(stepsLeft / 90)))}-min walk`
          : "wind down nicely tonight";
    return `I've got both your ${dayLabel} sheet and reports open${userName}! Here's the quick picture:\n\n• Today: ${score}% harmony · ${mealNames.length} meal(s) · ${dayLog.water}/${p.waterGoal} water · ${(dayLog.steps || 0).toLocaleString()} steps · ${dayLog.sleep ? `${dayLog.sleep.hours}h sleep` : "sleep not logged"}\n• Reports: ${flagged.length ? flagged.map(({ m, ev }) => `${m.name} (${ev.label})`).join(", ") : "no flagged markers"}\n• Easy next step: ${nextAction}.\n\nAsk me about a meal, energy, sleep, a supplement timing, or a lab value. ${buildOneLabReminder()}`;
  }

  // Toast helper
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  // Navigation switching
  function switchView(viewName, pillarFocus = null) {
    if (viewName !== "drdas" && voiceModeOpen) {
      closeVoiceMode();
    }
    if (isListening) stopListening();
    activeView = viewName;
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${viewName}`));
    document.querySelectorAll("[data-nav]").forEach((btn) => {
      if (btn.classList.contains("nav-link") || btn.classList.contains("mobile-nav-btn") || btn.id === "drDasNavBtn") {
        btn.classList.toggle("active", btn.dataset.nav === viewName);
      }
    });
    if (pillarFocus && viewName === "today") {
      switchPillarTab(pillarFocus);
    }
    syncFloatingWidgetUI();
    renderAll();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function switchPillarTab(pillar) {
    document.querySelectorAll(".pillar-tab").forEach((t) => t.classList.toggle("active", t.dataset.pillar === pillar));
    document.querySelectorAll(".pillar-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${pillar}`));
  }

  // ================= RENDER FUNCTIONS =================

  function renderSampleBanner() {
    const banner = document.getElementById("sampleBanner");
    if (!banner) return;
    banner.hidden = !(currentUser && state.isSample && !state.bannerDismissed);
  }

  function renderHome() {
    const today = getDayLog(todayISO());
    const score = calcDayScore(todayISO());
    const flagged = state.markers.map((m) => ({ m, ev: evaluateMarker(m) })).filter((x) => x.ev.status !== "optimal");
    const name = state.profile.name ? `, ${state.profile.name}` : "";
    const hour = new Date().getHours();
    const greetWord = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

    document.getElementById("heroGreeting").textContent = `${greetWord}${name}`;
    document.getElementById("heroDate").textContent = `${prettyDate(todayISO())}'s Snapshot`;
    document.getElementById("heroScoreText").textContent = `${score}%`;

    const circ = 138.2;
    document.getElementById("heroProgressCircle").style.strokeDashoffset = String(circ - (circ * score) / 100);

    document.getElementById("heroFloatLab").textContent = flagged.length
      ? `${flagged.length} lab flag${flagged.length > 1 ? "s" : ""} active`
      : `${state.markers.length} report${state.markers.length === 1 ? "" : "s"} tracked`;
    document.getElementById("heroFloatRoutine").textContent = `${buildCustomRoutine().length} custom timings`;

    const suppDone = today.suppsTaken?.length || 0;
    const suppTotal = state.supplements.length;
    const previewData = [
      { label: "Food & Water", val: `${today.food?.length || 0} meals · ${today.water}/${state.profile.waterGoal}w`, color: PILLARS.food.color },
      { label: "Movement", val: `${(today.steps || 0).toLocaleString()} steps`, color: PILLARS.movement.color },
      { label: "Sleep", val: today.sleep ? `${today.sleep.hours} hrs` : "Log sleep", color: PILLARS.sleep.color },
      { label: "Supplements", val: suppTotal ? `${suppDone}/${suppTotal} taken` : "Add list", color: PILLARS.supplements.color }
    ];
    document.getElementById("heroPreviewPillars").innerHTML = previewData.map((p) => `
      <div class="mini-pillar">
        <span style="color:${p.color}">${escapeHtml(p.label)}</span>
        <strong>${escapeHtml(p.val)}</strong>
      </div>
    `).join("");

    let tip = "Everything looks steady — keep sipping water and enjoy a calm evening walk.";
    if (flagged.length > 0 && flagged[0].ev.preset.key === "vitamin_d") {
      tip = `Vitamin D is ${flagged[0].m.value} ${flagged[0].m.unit} (${flagged[0].ev.label}). Take D3 with breakfast + 10 min daylight today!`;
    } else if ((today.water || 0) < state.profile.waterGoal / 2) {
      tip = `Quick win: 2 glasses of water over the next hour will help steady your afternoon focus.`;
    } else if (!today.sleep) {
      tip = `Log last night's sleep inside Today so I can fine-tune your energy tips.`;
    }
    document.getElementById("heroCoachTip").textContent = tip;

    const moveMins = (today.movement || []).reduce((s, m) => s + Number(m.minutes || 0), 0);
    const homeStats = {
      food: `${today.food?.length || 0} meals · ${today.water} glasses`,
      movement: `${(today.steps || 0).toLocaleString()} steps · ${moveMins} min`,
      sleep: today.sleep ? `${today.sleep.hours} hrs · ${today.sleep.quality}` : "Not logged yet",
      supplements: suppTotal ? `${suppDone}/${suppTotal} taken today` : "0 added yet"
    };
    document.getElementById("homePillarsGrid").innerHTML = Object.values(PILLARS).map((p) => `
      <button class="pillar-card" type="button" data-open-pillar="${p.id}">
        <span class="pillar-card-icon" style="background:${p.soft};color:${p.color}">${p.icon}</span>
        <h3>${escapeHtml(p.label)}</h3>
        <p>${escapeHtml(p.desc)}</p>
        <div class="pillar-card-stat" style="color:${p.color}">
          <span>${escapeHtml(homeStats[p.id])}</span>
          <span>Log &rarr;</span>
        </div>
      </button>
    `).join("");

    const darkArc = 289;
    document.getElementById("darkGaugeArc").style.strokeDashoffset = String(darkArc - (darkArc * score) / 100);
    document.getElementById("darkGaugeVal").textContent = String(score);
    document.getElementById("darkGaugeFoot").textContent = score >= 75 ? "Strong calm rhythm" : score >= 45 ? "Nice momentum today" : "Easy start — pick 1 win";

    const days = Array.from({ length: 7 }, (_, i) => shiftDate(todayISO(), i - 6));
    document.getElementById("homeMiniBars").innerHTML = days.map((iso) => {
      const s = calcDayScore(iso);
      const isT = iso === todayISO();
      return `
        <div class="mbar-col" title="${prettyDate(iso)}: ${s}%">
          <div class="mbar ${isT ? "today" : ""}" style="height:${Math.max(10, s)}%"></div>
          <span class="mbar-lbl">${escapeHtml(shortDayLabel(iso).slice(0, 2))}</span>
        </div>
      `;
    }).join("");

    document.getElementById("homeActiveFlags").innerHTML = flagged.length
      ? flagged.slice(0, 3).map(({ m, ev }) => `
          <div class="dark-flag-pill">
            <span><strong>${escapeHtml(m.name)}</strong> &bull; ${escapeHtml(m.value)} ${escapeHtml(m.unit)}</span>
            <span class="badge-status status-${ev.status}">${escapeHtml(ev.label)}</span>
          </div>
        `).join("")
      : `<div class="dark-flag-pill"><span>All saved lab markers look steady!</span><span class="badge-status status-optimal">Clear</span></div>`;

    document.getElementById("promoCtxFood").textContent = `${today.food?.length || 0} meals, ${today.water}/${state.profile.waterGoal} glasses water`;
    document.getElementById("promoCtxMove").textContent = `${(today.steps || 0).toLocaleString()} / ${state.profile.stepGoal.toLocaleString()} steps`;
    document.getElementById("promoCtxSleep").textContent = today.sleep ? `${today.sleep.hours} hrs (${today.sleep.quality})` : "Not logged yet";
    document.getElementById("promoCtxLabs").textContent = `${flagged.length} flag(s) · ${suppDone}/${suppTotal} supplements`;
  }

  function renderToday() {
    const dateInput = document.getElementById("activeDateInput");
    dateInput.value = activeDate;

    const p = state.profile;
    const name = p.name ? `, ${p.name}` : "";
    document.getElementById("todayGreeting").textContent =
      activeDate === todayISO() ? `Today's Health Plan${name}` : `${prettyDate(activeDate)}'s Health Plan`;

    // Compact Body Profile pill in Today header (replaces cluttered full-width strip!)
    const profBtn = document.getElementById("todayProfileBtn");
    const profLabel = document.getElementById("todayProfileBtnLabel");
    const profDot = document.getElementById("todayProfileDot");
    const bmiInfo = calcBMI(p.weightKg, p.heightCm);
    if (profBtn && profLabel && profDot) {
      if (p.weightKg && p.heightCm && bmiInfo) {
        profBtn.classList.remove("needs-setup");
        profDot.hidden = true;
        profLabel.textContent = `Profile · BMI ${bmiInfo.bmi}`;
      } else {
        profBtn.classList.add("needs-setup");
        profDot.hidden = false;
        profLabel.textContent = "Set Up Profile";
      }
    }

    const log = getDayLog(activeDate);
    const score = calcDayScore(activeDate);
    const arc = 226.2;
    document.getElementById("todayScoreArc").style.strokeDashoffset = String(arc - (arc * score) / 100);
    document.getElementById("todayScoreNum").textContent = `${score}%`;

    const headline =
      score >= 80 ? "Steady, calm consistency!"
      : score >= 50 ? "Nice groove going today"
      : score > 0 ? "Good start — pick 1 easy win"
      : "Ready for a fresh, gentle day";
    document.getElementById("todayScoreHeadline").textContent = headline;
    document.getElementById("todayScoreSub").textContent =
      `${log.food.length} meal(s) · ${log.water}/${p.waterGoal} water · ${(log.steps || 0).toLocaleString()} steps`;

    // Quick Stats Cards
    const suppDone = log.suppsTaken.length;
    const suppTotal = state.supplements.length;
    const moveMins = log.movement.reduce((s, m) => s + Number(m.minutes || 0), 0);
    const qStats = [
      { label: "Food & Water", val: `${log.water}/${p.waterGoal}`, sub: `${log.food.length} meal(s) logged`, color: PILLARS.food.color },
      { label: "Movement", val: (log.steps || 0).toLocaleString(), sub: `${moveMins} active min`, color: PILLARS.movement.color },
      { label: "Sleep", val: log.sleep ? `${log.sleep.hours}h` : "—", sub: log.sleep ? log.sleep.quality : "Not logged", color: PILLARS.sleep.color },
      { label: "Supplements", val: `${suppDone}/${suppTotal}`, sub: suppTotal ? "checked today" : "add in tab", color: PILLARS.supplements.color }
    ];
    document.getElementById("todayQuickStats").innerHTML = qStats.map((q) => `
      <div class="qstat-card">
        <span class="qstat-label"><span class="qstat-dot" style="background:${q.color}"></span>${escapeHtml(q.label)}</span>
        <span class="qstat-val">${escapeHtml(q.val)}</span>
        <span class="qstat-sub">${escapeHtml(q.sub)}</span>
      </div>
    `).join("");

    // Streaks Summary inside Collapsible Accordion
    const streaks = calcStreaks();
    const summaryText = document.getElementById("trendsSummaryText");
    if (summaryText) {
      summaryText.textContent = `Steps: ${streaks.steps.current}d · Water: ${streaks.water.current}d · Sleep: ${streaks.sleep.current}d`;
    }

    const todayLog = getDayLog(todayISO());
    const streakDefs = [
      {
        label: "Steps Streak",
        goalText: `${p.stepGoal.toLocaleString()} steps/day`,
        color: PILLARS.movement.color,
        pct: Math.min(100, Math.round(((todayLog.steps || 0) / Math.max(1, p.stepGoal)) * 100)),
        data: streaks.steps
      },
      {
        label: "Water Streak",
        goalText: `${p.waterGoal} glasses/day`,
        color: PILLARS.food.color,
        pct: Math.min(100, Math.round(((todayLog.water || 0) / Math.max(1, p.waterGoal)) * 100)),
        data: streaks.water
      },
      {
        label: "Sleep Streak",
        goalText: `${p.sleepGoal} hrs/night`,
        color: PILLARS.sleep.color,
        pct: Math.min(100, Math.round((((todayLog.sleep?.hours) || 0) / Math.max(1, p.sleepGoal)) * 100)),
        data: streaks.sleep
      }
    ];
    document.getElementById("todayStreaksGrid").innerHTML = streakDefs.map((s) => `
      <div class="streak-card ${s.data.current > 0 ? "active-streak" : ""}">
        <div class="streak-top">
          <span class="streak-label"><span class="qstat-dot" style="background:${s.color}"></span>${escapeHtml(s.label)}</span>
          <span class="streak-badge">${s.data.hitToday ? "Goal Hit Today ✓" : escapeHtml(s.goalText)}</span>
        </div>
        <div class="streak-main">
          <span class="streak-count">${s.data.current}<small>day${s.data.current === 1 ? "" : "s"}</small></span>
          <span class="streak-best">Best: ${s.data.best}d</span>
        </div>
        <div class="streak-bar">
          <div class="streak-bar-fill" style="width:${s.pct}%;background:${s.color}"></div>
        </div>
      </div>
    `).join("");

    // 1-Tap Quick Meal Chips
    const mealChips = getQuickMealPresets();
    const foodChipsEl = document.getElementById("foodQuickChips");
    if (foodChipsEl) {
      foodChipsEl.innerHTML = mealChips.map((m) => `
        <button class="quick-chip-btn food-chip" type="button" data-quick-food="${escapeHtml(m.name)}" data-quick-feel="${escapeHtml(m.feel)}" title="Tap to add ${escapeHtml(m.name)}">
          + ${escapeHtml(m.label)}
        </button>
      `).join("");
    }

    // 1-Tap Quick Movement Presets
    const moveChipsEl = document.getElementById("moveQuickChips");
    if (moveChipsEl) {
      moveChipsEl.innerHTML = QUICK_MOVE_PRESETS.map((m, idx) => `
        <button class="quick-chip-btn move-chip" type="button" data-quick-move-idx="${idx}">
          + ${escapeHtml(m.label)}
        </button>
      `).join("");
    }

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
              <button class="log-edit" type="button" data-edit-food="${escapeHtml(f.id)}" aria-label="Edit meal">Edit</button>
              <button class="log-delete" type="button" data-del-food="${escapeHtml(f.id)}" aria-label="Delete meal">&times;</button>
            </div>
          </div>
        `).join("")
      : `<div class="empty-state">No meals logged for ${prettyDate(activeDate)} yet. Tap a 1-tap meal chip or type one above!</div>`;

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
              <button class="log-edit" type="button" data-edit-move="${escapeHtml(m.id)}" aria-label="Edit activity">Edit</button>
              <button class="log-delete" type="button" data-del-move="${escapeHtml(m.id)}" aria-label="Delete activity">&times;</button>
            </div>
          </div>
        `).join("")
      : `<div class="empty-state">No movement logged yet — tap "10 min walk" above for an easy start!</div>`;

    // Sleep
    const badge = document.getElementById("sleepSummaryBadge");
    if (log.sleep) {
      badge.textContent = `${log.sleep.hours} hrs · ${log.sleep.quality}`;
      document.getElementById("sleepBedtime").value = log.sleep.bedtime;
      document.getElementById("sleepWake").value = log.sleep.wake;
      document.getElementById("sleepQuality").value = log.sleep.quality;
      document.getElementById("sleepNote").value = log.sleep.note || "";
      document.getElementById("sleepCoachNote").innerHTML =
        log.sleep.hours >= p.sleepGoal
          ? `<strong>Dr. Das tip:</strong> Nice rest! ${log.sleep.hours} hrs hits your goal — enjoy steady energy today.`
          : `<strong>Dr. Das tip:</strong> You got ${log.sleep.hours} hrs (just ${(p.sleepGoal - log.sleep.hours).toFixed(1)} hr shy). Go easy on afternoon caffeine and aim to dim lights 20 min earlier tonight.`;
    } else {
      badge.textContent = "Not logged yet";
      document.getElementById("sleepCoachNote").innerHTML =
        `<strong>Coach tip:</strong> Consistent sleep and wake times within 30 minutes help steady your morning energy better than sleeping in late.`;
    }

    // Supplements Checklist
    document.getElementById("suppChecklist").innerHTML = state.supplements.length
      ? state.supplements.map((s) => {
          const taken = log.suppsTaken.includes(s.id);
          if (editingSuppId === s.id) {
            const opts = SUPP_TIMINGS.includes(s.timing) ? SUPP_TIMINGS : [...SUPP_TIMINGS, s.timing];
            return `
              <div class="supp-row editing">
                <form class="supp-inline-edit" data-save-supp-form="${escapeHtml(s.id)}">
                  <input type="text" name="editSuppName" value="${escapeHtml(s.name)}" placeholder="Supplement name" required aria-label="Supplement name" />
                  <input type="text" name="editSuppDose" value="${escapeHtml(s.dose)}" placeholder="Dose" required aria-label="Supplement dose" />
                  <select name="editSuppTiming" aria-label="Best timing">
                    ${opts.map((t) => `<option value="${escapeHtml(t)}" ${t === s.timing ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
                  </select>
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
                  <span class="supp-meta">Best timing: ${escapeHtml(s.timing)}</span>
                </div>
              </div>
              <div class="log-actions">
                <button class="log-edit" type="button" data-edit-supp="${escapeHtml(s.id)}" aria-label="Edit supplement">Edit</button>
                <button class="log-delete" type="button" data-del-supp="${escapeHtml(s.id)}" aria-label="Remove supplement">&times;</button>
              </div>
            </div>
          `;
        }).join("")
      : `<div class="empty-state">No supplements added yet. Add any vitamins you take below for one-tap tracking!</div>`;

    syncEditFormUI();

    const conflicts = detectSupplementConflicts();
    const conflictEl = document.getElementById("suppConflictTip");
    if (conflicts.length > 0) {
      conflictEl.className = "tip-box-cream";
      conflictEl.innerHTML = `<strong>Timing heads-up:</strong><br>${conflicts.map((c) => `• ${escapeHtml(c)}`).join("<br>")}`;
    } else {
      conflictEl.className = "tip-box-mint";
      conflictEl.innerHTML = `<strong>Timing check:</strong> No timing clashes detected — your supplement spacing looks clean.`;
    }

    // 7-day Rhythm Chart (inside collapsible accordion)
    const days = Array.from({ length: 7 }, (_, i) => shiftDate(activeDate, i - 6));
    document.getElementById("todayWeeklyBars").innerHTML = days.map((iso) => {
      const s = calcDayScore(iso);
      const isActive = iso === activeDate;
      return `
        <div class="wbar-col">
          <span class="wbar-pct">${s}%</span>
          <div class="wbar-track">
            <div class="wbar-fill ${isActive ? "active" : ""}" style="height:${Math.max(4, s)}%"></div>
          </div>
          <span class="wbar-day">${escapeHtml(shortDayLabel(iso))}</span>
        </div>
      `;
    }).join("");

    // Custom Routine Timeline
    const routine = buildCustomRoutine();
    const flaggedCount = state.markers.filter((m) => evaluateMarker(m).status !== "optimal").length;
    document.getElementById("routineSourceSummary").textContent = flaggedCount
      ? `Adapted automatically using ${flaggedCount} active lab flag(s) and your goals.`
      : `Built around your daily goals. Add lab values in Records to customize further.`;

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
          </div>
        </div>
      `;
    }).join("");
  }

  function renderRecords() {
    const sel = document.getElementById("markerPreset");
    if (sel.options.length === 0) {
      sel.innerHTML = Object.values(MARKER_PRESETS).map((p) =>
        `<option value="${p.key}">${escapeHtml(p.name)} (${escapeHtml(p.refText)})</option>`
      ).join("");
      document.getElementById("markerUnit").value = MARKER_PRESETS[sel.value].unit;
      document.getElementById("markerDate").value = todayISO();
    }

    const grid = document.getElementById("markersGrid");
    if (state.markers.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">No lab values saved yet. Add a marker above (like Vitamin D or HbA1c) to see plain-English meanings and auto-customize your Today timings!</div>`;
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
            <div class="marker-ref">Typical range: ${escapeHtml(ev.preset.refText)}</div>
            <p class="marker-meaning">${escapeHtml(ev.meaning)}</p>
            <div class="marker-foot">
              <span>Tested ${escapeHtml(m.date)}</span>
              <div class="log-actions">
                <button class="log-edit" type="button" data-edit-marker="${escapeHtml(m.id)}" aria-label="Edit marker">Edit</button>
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
              <strong>${escapeHtml(rule ? `${rule.time} — ${rule.title}` : "Gentle monitoring active")}</strong>
              <p>${escapeHtml(food || ev.meaning)}</p>
            </div>
          `;
        }).join("")
      : `<div class="crule-card" style="grid-column:1/-1"><strong>No flagged markers right now</strong><p>Your Today plan uses your balanced default habits. Anytime you add a low or elevated lab marker above, custom meal &amp; supplement timings appear here automatically.</p></div>`;

    const docsGrid = document.getElementById("docsVaultGrid");
    if (state.documents.length === 0) {
      docsGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">No report files uploaded yet. Attach PDFs, lab photos, or text reports above.</div>`;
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
            <p class="doc-note">${escapeHtml(doc.notes || "Saved privately in your local Heal Track vault.")}</p>
            <div class="doc-actions">
              <button class="btn btn-outline btn-sm" type="button" data-preview-doc="${escapeHtml(doc.id)}">View</button>
              ${doc.dataUrl ? `<a class="btn btn-outline btn-sm" href="${doc.dataUrl}" download="${escapeHtml(doc.fileName)}">Download</a>` : ""}
            </div>
          </div>
        `;
      }).join("");
    }
  }

  function renderDrDas() {
    const today = getDayLog(todayISO());
    const flagged = state.markers.map((m) => ({ m, ev: evaluateMarker(m) })).filter((x) => x.ev.status !== "optimal");
    const suppDone = today.suppsTaken?.length || 0;

    const streaks = calcStreaks();
    document.getElementById("chatContextList").innerHTML = `
      <div class="rctx-pill"><span>Score</span><strong>${calcDayScore(todayISO())}%</strong></div>
      <div class="rctx-pill"><span>Food / Water</span><strong>${today.food.length}m · ${today.water}/${state.profile.waterGoal}w</strong></div>
      <div class="rctx-pill"><span>Steps</span><strong>${(today.steps || 0).toLocaleString()}</strong></div>
      <div class="rctx-pill"><span>Sleep</span><strong>${today.sleep ? `${today.sleep.hours}h` : "Not logged"}</strong></div>
      <div class="rctx-pill"><span>Supplements</span><strong>${suppDone}/${state.supplements.length}</strong></div>
      <div class="rctx-pill"><span>Streaks</span><strong>W:${streaks.water.current}d · St:${streaks.steps.current}d · Sl:${streaks.sleep.current}d</strong></div>
      <div class="rctx-pill"><span>Lab Flags</span><strong>${flagged.length} active</strong></div>
    `;

    const msgBox = document.getElementById("chatMessages");
    msgBox.innerHTML = state.chat.map((c, idx) => `
      <div class="msg-row ${c.role === "user" ? "user" : "bot"}">
        <div class="msg-bubble">${escapeHtml(c.text)}</div>
        <div class="msg-meta-row">
          <span class="msg-time">${escapeHtml(c.time || "")}</span>
          ${c.role === "bot" ? `<button class="msg-speak-btn ${isSpeaking && speakingMsgIndex === idx ? "speaking" : ""}" type="button" data-speak-msg="${idx}" aria-label="Listen to Dr. Das reply">${isSpeaking && speakingMsgIndex === idx ? "■ Stop" : "🔊 Listen"}</button>` : ""}
        </div>
      </div>
    `).join("");
    msgBox.scrollTop = msgBox.scrollHeight;

    const miniBox = document.getElementById("todayChatMessages");
    if (miniBox) {
      const recent = state.chat.slice(-6);
      miniBox.innerHTML = recent.map((c) => `
        <div class="tdc-msg ${c.role === "user" ? "user" : "bot"}">${escapeHtml(c.text)}</div>
      `).join("");
      miniBox.scrollTop = miniBox.scrollHeight;
    }
    syncEmergencyUI();
    syncVoiceUI();
  }

  function renderAll() {
    renderAuthUI();
    renderSampleBanner();
    renderHome();
    renderToday();
    renderRecords();
    renderDrDas();
    syncFloatingWidgetUI();
  }

  // Send a message to Dr. Das (with urgent red-flag detection!)
  function sendToDrDas(text, options = {}) {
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
    renderDrDas();

    if (inCall) {
      document.getElementById("vcTranscriptLabel").textContent = "You asked";
      document.getElementById("vcTranscriptText").textContent = `"${trimmed}"`;
      document.getElementById("vcStateLabel").textContent = "Dr. Das is checking your day & labs...";
    }

    const msgBox = document.getElementById("chatMessages");
    const typing = document.createElement("div");
    typing.className = "msg-row bot";
    typing.id = "typingIndicator";
    typing.innerHTML = `<div class="msg-bubble typing-bubble"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div>`;
    msgBox.appendChild(typing);
    msgBox.scrollTop = msgBox.scrollHeight;

    const miniBox = document.getElementById("todayChatMessages");
    if (miniBox) {
      const miniTyping = document.createElement("div");
      miniTyping.className = "tdc-msg bot";
      miniTyping.id = "todayTypingIndicator";
      miniTyping.textContent = "Dr. Das is checking your day & reports...";
      miniBox.appendChild(miniTyping);
      miniBox.scrollTop = miniBox.scrollHeight;
    }

    setTimeout(() => {
      const existing = document.getElementById("typingIndicator");
      if (existing) existing.remove();
      const existingMini = document.getElementById("todayTypingIndicator");
      if (existingMini) existingMini.remove();
      const reply = generateDrDasReply(trimmed);
      state.chat.push({ role: "bot", time: timeNow(), text: reply });
      const newIndex = state.chat.length - 1;
      saveState();
      renderDrDas();

      if (inCall) {
        document.getElementById("vcTranscriptLabel").textContent = "Dr. Das replied";
        document.getElementById("vcTranscriptText").textContent = reply;
        speakText(reply, newIndex);
      } else if (autoSpeak || fromVoice) {
        speakText(reply, newIndex);
      }
    }, hasEmergencyRedFlag(trimmed) ? 100 : 420);
  }

  function openVoiceMode() {
    voiceModeOpen = true;
    populateVoicePicker();
    document.getElementById("voiceCallModal").hidden = false;
    document.getElementById("vcTranscriptLabel").textContent = "Live transcript";
    document.getElementById("vcTranscriptText").textContent = "Tap the orb below and ask Dr. Das: \"How am I doing today?\" or \"Review my lab reports\".";
    syncVoiceUI();
  }

  function closeVoiceMode() {
    voiceModeOpen = false;
    stopListening();
    stopSpeaking();
    document.getElementById("voiceCallModal").hidden = true;
    syncVoiceUI();
  }

  // ================= EVENT BINDINGS =================
  function bindEvents() {
    document.addEventListener("click", (e) => {
      const navBtn = e.target.closest("[data-nav]");
      if (navBtn) {
        e.preventDefault();
        switchView(navBtn.dataset.nav);
        return;
      }

      const openPillar = e.target.closest("[data-open-pillar]");
      if (openPillar) {
        switchView("today", openPillar.dataset.openPillar);
        return;
      }

      const askBtn = e.target.closest("[data-ask]");
      if (askBtn) {
        const prompt = askBtn.dataset.ask;
        switchView("drdas");
        sendToDrDas(prompt);
        return;
      }

      const chatPromptBtn = e.target.closest("[data-chat-prompt]");
      if (chatPromptBtn) {
        sendToDrDas(chatPromptBtn.dataset.chatPrompt);
        return;
      }

      const speakMsgBtn = e.target.closest("[data-speak-msg]");
      if (speakMsgBtn) {
        const idx = Number(speakMsgBtn.dataset.speakMsg);
        if (isSpeaking && speakingMsgIndex === idx) {
          stopSpeaking();
        } else if (state.chat[idx]) {
          speakText(state.chat[idx].text, idx);
        }
        return;
      }

      const todayAskBtn = e.target.closest("[data-today-ask]");
      if (todayAskBtn) {
        sendToDrDas(todayAskBtn.dataset.todayAsk);
        return;
      }

      const pTab = e.target.closest(".pillar-tab");
      if (pTab) {
        switchPillarTab(pTab.dataset.pillar);
        return;
      }

      // 1-Tap Quick Meal Add
      const quickFood = e.target.closest("[data-quick-food]");
      if (quickFood) {
        const name = quickFood.dataset.quickFood;
        const feel = quickFood.dataset.quickFeel || "Balanced";
        const type = inferMealTypeByHour();
        const log = getDayLog(activeDate);
        log.food.unshift({ id: createId("fd"), name, type, feel, time: timeNow() });
        saveState();
        renderAll();
        showToast(currentUser ? `Added "${name}" (${type})` : `Added "${name}" for preview only`);
        return;
      }

      // 1-Tap Quick Movement Add
      const quickMove = e.target.closest("[data-quick-move-idx]");
      if (quickMove) {
        const preset = QUICK_MOVE_PRESETS[Number(quickMove.dataset.quickMoveIdx)];
        if (preset) {
          const log = getDayLog(activeDate);
          log.movement.unshift({
            id: createId("mv"),
            name: preset.name,
            minutes: preset.minutes,
            intensity: preset.intensity,
            time: timeNow()
          });
          if (/walk|jog|run|hike|step/i.test(preset.name)) {
            log.steps = (log.steps || 0) + Math.round(preset.minutes * 90);
          }
          saveState();
          renderAll();
          showToast(currentUser ? `Logged ${preset.name}!` : `Logged ${preset.name} for preview only`);
        }
        return;
      }

      // Dismiss Urgent Emergency Alert Banner
      if (e.target.closest("[data-dismiss-emergency]")) {
        emergencyAlertActive = false;
        syncEmergencyUI();
        return;
      }

      // Open Legal Modal (Privacy / Terms)
      const legalBtn = e.target.closest("[data-open-legal]");
      if (legalBtn) {
        const settingsModal = document.getElementById("settingsModal");
        const authModal = document.getElementById("authModal");
        if (settingsModal) settingsModal.hidden = true;
        if (authModal) authModal.hidden = true;
        openLegalModal(legalBtn.dataset.openLegal || "privacy");
        return;
      }
      const legalTab = e.target.closest("[data-legal-tab]");
      if (legalTab) {
        switchLegalTab(legalTab.dataset.legalTab);
        return;
      }

      // Delete All Data / Account
      if (e.target.closest("[data-delete-all-data]")) {
        handleDeleteMyData();
        return;
      }

      // Inline edit & form edit actions
      const editSupp = e.target.closest("[data-edit-supp]");
      if (editSupp) {
        editingSuppId = editSupp.dataset.editSupp;
        renderToday();
        const input = document.querySelector(`[data-save-supp-form="${editingSuppId}"] input[name="editSuppName"]`);
        if (input) { input.focus(); input.select(); }
        return;
      }
      if (e.target.closest("[data-cancel-edit-supp]")) {
        editingSuppId = null;
        renderToday();
        return;
      }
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
          const presetSel = document.getElementById("markerPreset");
          presetSel.value = MARKER_PRESETS[m.presetKey] ? m.presetKey : "custom";
          const isCustom = presetSel.value === "custom";
          document.getElementById("customMarkerWrap").hidden = !isCustom;
          document.getElementById("markerUnit").readOnly = !isCustom;
          if (isCustom) document.getElementById("customMarkerName").value = m.name;
          document.getElementById("markerUnit").value = m.unit;
          document.getElementById("markerValue").value = m.value;
          document.getElementById("markerDate").value = m.date;
          syncEditFormUI();
          document.getElementById("markerForm").scrollIntoView({ behavior: "smooth", block: "center" });
          document.getElementById("markerValue").focus();
        }
        return;
      }

      // Deletions & toggles
      const delFood = e.target.closest("[data-del-food]");
      if (delFood) {
        if (editingFoodId === delFood.dataset.delFood) { editingFoodId = null; document.getElementById("foodForm").reset(); }
        const log = getDayLog(activeDate);
        log.food = log.food.filter((f) => f.id !== delFood.dataset.delFood);
        saveState(); renderAll(); return;
      }
      const delMove = e.target.closest("[data-del-move]");
      if (delMove) {
        if (editingMoveId === delMove.dataset.delMove) { editingMoveId = null; document.getElementById("movementForm").reset(); }
        const log = getDayLog(activeDate);
        log.movement = log.movement.filter((m) => m.id !== delMove.dataset.delMove);
        saveState(); renderAll(); return;
      }
      const toggleSupp = e.target.closest("[data-toggle-supp]");
      if (toggleSupp) {
        const id = toggleSupp.dataset.toggleSupp;
        const log = getDayLog(activeDate);
        if (log.suppsTaken.includes(id)) log.suppsTaken = log.suppsTaken.filter((x) => x !== id);
        else log.suppsTaken.push(id);
        saveState(); renderAll(); return;
      }
      const delSupp = e.target.closest("[data-del-supp]");
      if (delSupp) {
        const id = delSupp.dataset.delSupp;
        if (editingSuppId === id) editingSuppId = null;
        state.supplements = state.supplements.filter((s) => s.id !== id);
        Object.values(state.logs).forEach((l) => {
          l.suppsTaken = (l.suppsTaken || []).filter((x) => x !== id);
        });
        saveState(); renderAll(); showToast("Supplement removed"); return;
      }
      const toggleRoutine = e.target.closest("[data-toggle-routine]");
      if (toggleRoutine) {
        const id = toggleRoutine.dataset.toggleRoutine;
        const log = getDayLog(activeDate);
        if (log.routineDone.includes(id)) log.routineDone = log.routineDone.filter((x) => x !== id);
        else log.routineDone.push(id);
        saveState(); renderAll(); return;
      }
      const delMarker = e.target.closest("[data-del-marker]");
      if (delMarker) {
        if (editingMarkerId === delMarker.dataset.delMarker) { editingMarkerId = null; document.getElementById("markerForm").reset(); }
        state.markers = state.markers.filter((m) => m.id !== delMarker.dataset.delMarker);
        saveState(); renderAll(); showToast("Lab marker removed"); return;
      }
      const delDoc = e.target.closest("[data-del-doc]");
      if (delDoc) {
        state.documents = state.documents.filter((d) => d.id !== delDoc.dataset.delDoc);
        saveState(); renderAll(); showToast("Document removed from vault"); return;
      }
      const previewDoc = e.target.closest("[data-preview-doc]");
      if (previewDoc) {
        openDocPreview(previewDoc.dataset.previewDoc);
        return;
      }

      // Auth / Logout buttons inside dynamic Account Card
      if (e.target.closest("#logoutBtn")) {
        clearEditModes();
        setSessionEmail(null);
        currentUser = null;
        guestDirty = false;
        emergencyAlertActive = false;
        state = buildSampleState();
        document.getElementById("settingsModal").hidden = true;
        switchView("home");
        showToast("Logged out. Guest changes will no longer be saved.");
        return;
      }
      if (e.target.closest("#settingsSignInBtn")) {
        document.getElementById("settingsModal").hidden = true;
        showAuthModal("signin");
        return;
      }
      const authTab = e.target.closest("[data-auth-tab]");
      if (authTab) {
        switchAuthTab(authTab.dataset.authTab);
        return;
      }
      const pwToggle = e.target.closest("[data-toggle-pw]");
      if (pwToggle) {
        const targetId = pwToggle.dataset.togglePw;
        const input = document.getElementById(targetId);
        if (input) {
          const showing = input.type === "password";
          input.type = showing ? "text" : "password";
          pwToggle.innerHTML = showing ? EYE_OFF_SVG : EYE_OPEN_SVG;
          pwToggle.setAttribute("aria-pressed", String(showing));
          pwToggle.setAttribute("aria-label", showing ? "Hide password" : "Show password");
          input.focus();
        }
        return;
      }

      if (e.target.closest("[data-open-doctor-summary]")) {
        openDoctorSummary();
        return;
      }

      // FAQ Accordion
      const faqQ = e.target.closest(".faq-q");
      if (faqQ) {
        const item = faqQ.closest(".faq-item");
        const isOpen = item.classList.toggle("open");
        faqQ.setAttribute("aria-expanded", String(isOpen));
        const ans = item.querySelector(".faq-a");
        ans.style.maxHeight = isOpen ? `${ans.scrollHeight}px` : "0px";
      }
    });

    // Floating Dr. Das quick-chat toggle button
    document.getElementById("floatingDrDasFab").addEventListener("click", () => {
      floatingChatOpen = !floatingChatOpen;
      syncFloatingWidgetUI();
      if (floatingChatOpen) {
        const box = document.getElementById("todayChatMessages");
        if (box) box.scrollTop = box.scrollHeight;
      }
    });
    document.getElementById("closeFloatingDrDasBtn").addEventListener("click", () => {
      floatingChatOpen = false;
      syncFloatingWidgetUI();
    });

    // Compact Body Profile Pill inside Today header opens Settings
    document.getElementById("todayProfileBtn").addEventListener("click", () => {
      document.getElementById("openSettingsBtn").click();
    });

    // Legal modal close & export
    const legalModal = document.getElementById("legalModal");
    document.getElementById("closeLegalBtn").addEventListener("click", () => { legalModal.hidden = true; });
    legalModal.addEventListener("click", (e) => { if (e.target === legalModal) legalModal.hidden = true; });
    document.getElementById("legalExportBtn").addEventListener("click", () => {
      document.getElementById("exportDataBtn").click();
    });

    // Header & Banner Sign In buttons
    document.getElementById("authNavBtn").addEventListener("click", () => {
      if (currentUser) {
        document.getElementById("openSettingsBtn").click();
      } else {
        showAuthModal("signin");
      }
    });
    document.getElementById("bannerSignInBtn").addEventListener("click", () => {
      showAuthModal("signin");
    });

    // Auth Modal Close & Forms
    const authModal = document.getElementById("authModal");
    document.getElementById("closeAuthBtn").addEventListener("click", () => { authModal.hidden = true; });
    authModal.addEventListener("click", (e) => { if (e.target === authModal) authModal.hidden = true; });

    document.getElementById("signInForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const emailInput = document.getElementById("signInEmail");
      const email = ensureGmailDomain(emailInput.value);
      emailInput.value = email;
      if (!isValidEmailFormat(email)) {
        showAuthError("Please enter a valid email address (for example, name@gmail.com).");
        return;
      }
      const password = document.getElementById("signInPassword").value;
      const accounts = getAccounts();
      const acct = accounts[email];
      if (!acct) {
        showAuthError("No account found with that email. Switch to Create Account to sign up.");
        return;
      }
      const candidateHash = await hashPassword(password, acct.salt);
      if (candidateHash !== acct.hash) {
        showAuthError("Incorrect password. Please try again.");
        return;
      }
      currentUser = { email: acct.email, name: acct.name };
      setSessionEmail(acct.email);
      guestDirty = false;
      state = loadUserState(acct.email);
      e.target.reset();
      resetAuthControls();
      authModal.hidden = true;
      // Send signed-in users straight to Today!
      switchView("today");
      showToast(`Welcome back, ${state.profile.name || acct.name}!`);
    });

    document.getElementById("signUpForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("signUpName").value.trim();
      const emailInput = document.getElementById("signUpEmail");
      const email = ensureGmailDomain(emailInput.value);
      emailInput.value = email;
      if (!isValidEmailFormat(email)) {
        showAuthError("Please enter a valid email address (for example, name@gmail.com).");
        return;
      }
      const password = document.getElementById("signUpPassword").value;
      const confirmPw = document.getElementById("signUpConfirm").value;
      const includeSample = document.getElementById("signUpSample").checked;

      if (!name) {
        showAuthError("Please enter your first name.");
        return;
      }
      if (password.length < 6) {
        showAuthError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPw) {
        showAuthError("Passwords do not match.");
        return;
      }
      const accounts = getAccounts();
      if (accounts[email]) {
        showAuthError("An account with this email already exists. Please Sign In instead.");
        return;
      }

      const salt = generateSalt();
      const hash = await hashPassword(password, salt);
      accounts[email] = { email, name, salt, hash, createdAt: todayISO() };
      saveAccounts(accounts);

      currentUser = { email, name };
      setSessionEmail(email);
      guestDirty = false;
      state = includeSample ? buildSampleState() : buildEmptyState();
      state.profile.name = name;
      state.bannerDismissed = false;
      saveState();

      e.target.reset();
      resetAuthControls();
      authModal.hidden = true;
      switchView("today");
      showToast(`Account created! Welcome, ${name} — saved on this device.`);
    });

    // Sample banner actions
    document.getElementById("dismissBannerBtn").addEventListener("click", () => {
      state.bannerDismissed = true; saveState(); renderSampleBanner();
    });
    document.getElementById("clearSampleBtn").addEventListener("click", () => {
      if (confirm("Clear the sample starter data and begin fresh with your own health info?")) {
        state = buildEmptyState();
        if (currentUser) state.profile.name = currentUser.name;
        saveState(); renderAll();
        showToast("Fresh workspace ready! Start logging anytime.");
      }
    });

    // Delegated inline supplement save form submit
    document.addEventListener("submit", (e) => {
      const form = e.target.closest("[data-save-supp-form]");
      if (!form) return;
      e.preventDefault();
      const id = form.dataset.saveSuppForm;
      const supp = state.supplements.find((s) => s.id === id);
      if (!supp) return;
      const newName = form.querySelector('input[name="editSuppName"]').value.trim();
      const newDose = form.querySelector('input[name="editSuppDose"]').value.trim();
      const newTiming = form.querySelector('select[name="editSuppTiming"]').value;
      if (!newName || !newDose) return;
      supp.name = newName;
      supp.dose = newDose;
      supp.timing = newTiming;
      editingSuppId = null;
      saveState();
      renderAll();
      showToast(currentUser ? "Supplement updated!" : "Updated for preview only — sign in to save!");
    });

    // Escape key cancels active inline/form edit or closes floating drawer/legal modal
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (editingSuppId || editingFoodId || editingMoveId || editingMarkerId) {
        clearEditModes();
        renderAll();
      } else if (floatingChatOpen) {
        floatingChatOpen = false;
        syncFloatingWidgetUI();
      } else if (!legalModal.hidden) {
        legalModal.hidden = true;
      }
    });

    // Cancel edit buttons for Food, Movement, Lab Marker forms
    document.getElementById("foodCancelEditBtn").addEventListener("click", () => {
      editingFoodId = null;
      document.getElementById("foodForm").reset();
      syncEditFormUI();
    });
    document.getElementById("moveCancelEditBtn").addEventListener("click", () => {
      editingMoveId = null;
      document.getElementById("movementForm").reset();
      document.getElementById("moveMinutes").value = "25";
      syncEditFormUI();
    });
    document.getElementById("markerCancelEditBtn").addEventListener("click", () => {
      editingMarkerId = null;
      document.getElementById("markerForm").reset();
      document.getElementById("customMarkerWrap").hidden = true;
      document.getElementById("markerUnit").readOnly = true;
      document.getElementById("markerUnit").value = MARKER_PRESETS[document.getElementById("markerPreset").value].unit;
      document.getElementById("markerDate").value = todayISO();
      syncEditFormUI();
    });

    // Date navigation
    document.getElementById("activeDateInput").addEventListener("change", (e) => {
      if (e.target.value) { clearEditModes(); activeDate = e.target.value; renderToday(); }
    });
    document.getElementById("prevDayBtn").addEventListener("click", () => {
      clearEditModes(); activeDate = shiftDate(activeDate, -1); renderToday();
    });
    document.getElementById("nextDayBtn").addEventListener("click", () => {
      clearEditModes(); activeDate = shiftDate(activeDate, 1); renderToday();
    });
    document.getElementById("jumpTodayBtn").addEventListener("click", () => {
      clearEditModes(); activeDate = todayISO(); renderToday();
    });

    // Water & Steps quick controls
    document.getElementById("waterPlusBtn").addEventListener("click", () => {
      const log = getDayLog(activeDate); log.water = (log.water || 0) + 1;
      saveState(); renderAll();
    });
    document.getElementById("waterMinusBtn").addEventListener("click", () => {
      const log = getDayLog(activeDate); log.water = Math.max(0, (log.water || 0) - 1);
      saveState(); renderAll();
    });
    document.getElementById("stepsPlusBtn").addEventListener("click", () => {
      const log = getDayLog(activeDate); log.steps = (log.steps || 0) + 1000;
      saveState(); renderAll();
    });
    document.getElementById("stepsMinusBtn").addEventListener("click", () => {
      const log = getDayLog(activeDate); log.steps = Math.max(0, (log.steps || 0) - 500);
      saveState(); renderAll();
    });

    // Food form (Add or Edit)
    document.getElementById("foodForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("foodName").value.trim();
      if (!name) return;
      const type = document.getElementById("foodType").value;
      const feel = document.getElementById("foodFeel").value;
      const log = getDayLog(activeDate);
      if (editingFoodId) {
        const existing = log.food.find((f) => f.id === editingFoodId);
        if (existing) {
          existing.name = name;
          existing.type = type;
          existing.feel = feel;
        }
        editingFoodId = null;
        e.target.reset();
        saveState(); renderAll();
        showToast(currentUser ? "Meal updated!" : "Updated for preview only — sign in to save!");
      } else {
        log.food.unshift({ id: createId("fd"), name, type, feel, time: timeNow() });
        e.target.reset();
        saveState(); renderAll();
        showToast(currentUser ? "Meal saved!" : "Added for preview only — sign in to save!");
      }
    });

    // Movement form (Add or Edit)
    document.getElementById("movementForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("moveName").value.trim();
      const minutes = Number(document.getElementById("moveMinutes").value) || 0;
      const intensity = document.getElementById("moveIntensity").value;
      if (!name || minutes <= 0) return;
      const log = getDayLog(activeDate);
      const isStepActivity = (txt) => /walk|jog|run|hike|step/i.test(txt);
      if (editingMoveId) {
        const existing = log.movement.find((m) => m.id === editingMoveId);
        if (existing) {
          const oldSteps = isStepActivity(existing.name) ? Math.round(Number(existing.minutes || 0) * 90) : 0;
          const newSteps = isStepActivity(name) ? Math.round(minutes * 90) : 0;
          log.steps = Math.max(0, (log.steps || 0) + (newSteps - oldSteps));
          existing.name = name;
          existing.minutes = minutes;
          existing.intensity = intensity;
        }
        editingMoveId = null;
        e.target.reset();
        document.getElementById("moveMinutes").value = "25";
        saveState(); renderAll();
        showToast(currentUser ? "Activity updated!" : "Updated for preview only — sign in to save!");
      } else {
        log.movement.unshift({ id: createId("mv"), name, minutes, intensity, time: timeNow() });
        if (isStepActivity(name)) {
          log.steps = (log.steps || 0) + Math.round(minutes * 90);
        }
        e.target.reset();
        document.getElementById("moveMinutes").value = "25";
        saveState(); renderAll();
        showToast(currentUser ? "Activity logged!" : "Logged for preview only — sign in to save!");
      }
    });

    // Sleep form
    document.getElementById("sleepForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const bedtime = document.getElementById("sleepBedtime").value;
      const wake = document.getElementById("sleepWake").value;
      const hours = calcSleepHours(bedtime, wake);
      getDayLog(activeDate).sleep = {
        bedtime,
        wake,
        hours,
        quality: document.getElementById("sleepQuality").value,
        note: document.getElementById("sleepNote").value.trim()
      };
      saveState(); renderAll(); showToast(currentUser ? `Sleep saved (${hours} hrs)!` : `Sleep preview (${hours} hrs) — sign in to save!`);
    });

    // Supplement add form
    document.getElementById("suppForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("suppName").value.trim();
      const dose = document.getElementById("suppDose").value.trim();
      const timing = document.getElementById("suppTiming").value;
      if (!name) return;
      state.supplements.push({ id: createId("sup"), name, dose, timing });
      e.target.reset();
      saveState(); renderAll(); showToast(currentUser ? "Supplement added to checklist!" : "Added for preview only — sign in to save!");
    });

    // Marker preset change
    document.getElementById("markerPreset").addEventListener("change", (e) => {
      const preset = MARKER_PRESETS[e.target.value];
      const customWrap = document.getElementById("customMarkerWrap");
      const unitInput = document.getElementById("markerUnit");
      if (e.target.value === "custom") {
        customWrap.hidden = false;
        unitInput.readOnly = false;
        unitInput.value = "";
        unitInput.placeholder = "e.g., mg/dL";
      } else {
        customWrap.hidden = true;
        unitInput.readOnly = true;
        unitInput.value = preset.unit;
      }
    });

    // Marker form submit (Add or Edit)
    document.getElementById("markerForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const presetKey = document.getElementById("markerPreset").value;
      const preset = MARKER_PRESETS[presetKey];
      const value = Number(document.getElementById("markerValue").value);
      const date = document.getElementById("markerDate").value || todayISO();
      const name = presetKey === "custom"
        ? (document.getElementById("customMarkerName").value.trim() || "Custom Marker")
        : preset.name;
      const unit = document.getElementById("markerUnit").value.trim() || "units";

      if (editingMarkerId) {
        const existing = state.markers.find((m) => m.id === editingMarkerId);
        if (existing) {
          existing.presetKey = presetKey;
          existing.name = name;
          existing.value = value;
          existing.unit = unit;
          existing.date = date;
        }
        editingMarkerId = null;
        saveState(); renderAll();
        document.getElementById("markerValue").value = "";
        document.getElementById("customMarkerName").value = "";
        document.getElementById("customMarkerWrap").hidden = true;
        document.getElementById("markerUnit").readOnly = true;
        document.getElementById("markerUnit").value = MARKER_PRESETS[document.getElementById("markerPreset").value].unit;
        showToast(currentUser ? `${name} updated — Today's timings refreshed!` : `${name} updated for preview only!`);
      } else {
        if (presetKey !== "custom") {
          state.markers = state.markers.filter((m) => m.presetKey !== presetKey);
        }
        state.markers.unshift({ id: createId("mk"), presetKey, name, value, unit, date });
        saveState(); renderAll();
        document.getElementById("markerValue").value = "";
        document.getElementById("customMarkerName").value = "";
        showToast(currentUser ? `${name} saved — Today's timings updated!` : `${name} previewed — sign in to save permanently!`);
      }
    });

    // File Upload Flow
    document.getElementById("reportFileInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      const feedback = document.getElementById("uploadFeedback");
      if (!file) return;
      if (file.size > 2.2 * 1024 * 1024) {
        feedback.textContent = "Note: This file is over 2 MB. It will be saved by name & notes only (browser storage limit).";
        pendingUploadFile = { file, dataUrl: null, textPreview: null };
      } else {
        feedback.textContent = "";
        pendingUploadFile = { file, dataUrl: null, textPreview: null };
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
      pendingUploadFile = null;
      document.getElementById("reportMetaForm").hidden = true;
      document.getElementById("reportFileInput").value = "";
      document.getElementById("uploadFeedback").textContent = "";
    });

    document.getElementById("reportMetaForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!pendingUploadFile) return;
      const newDoc = {
        id: createId("doc"),
        title: document.getElementById("reportTitleInput").value.trim(),
        date: document.getElementById("reportDateInput").value || todayISO(),
        fileName: pendingUploadFile.file.name,
        mimeType: pendingUploadFile.file.type || "",
        notes: document.getElementById("reportNotesInput").value.trim(),
        dataUrl: pendingUploadFile.dataUrl,
        textPreview: pendingUploadFile.textPreview
      };
      state.documents.unshift(newDoc);
      if (saveState()) {
        pendingUploadFile = null;
        e.target.reset();
        e.target.hidden = true;
        document.getElementById("reportFileInput").value = "";
        document.getElementById("uploadFeedback").textContent = "Saved securely inside your Heal Track vault!";
        renderAll();
        showToast(currentUser ? "Report saved to vault!" : "Report previewed only — sign in to save!");
      }
    });

    // Floating Today/Records Dr. Das form
    document.getElementById("todayChatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("todayChatInput");
      const val = input.value;
      input.value = "";
      sendToDrDas(val);
    });

    // Voice Agent Controls
    document.getElementById("chatMicBtn").addEventListener("click", () => startListening("chat"));
    document.getElementById("todayMicBtn").addEventListener("click", () => startListening("today"));
    document.getElementById("stopListenBannerBtn").addEventListener("click", stopListening);
    document.getElementById("stopSpeakingBtn").addEventListener("click", stopSpeaking);

    document.getElementById("autoSpeakToggleBtn").addEventListener("click", () => {
      autoSpeak = !autoSpeak;
      if (!autoSpeak) stopSpeaking();
      syncVoiceUI();
      showToast(autoSpeak ? "Dr. Das voice replies turned ON." : "Dr. Das voice replies muted.");
    });
    document.getElementById("todayAutoSpeakBtn").addEventListener("click", () => {
      autoSpeak = !autoSpeak;
      if (!autoSpeak) stopSpeaking();
      syncVoiceUI();
      showToast(autoSpeak ? "Dr. Das voice replies turned ON." : "Dr. Das voice replies muted.");
    });

    // Live Voice Call Overlay Controls
    document.getElementById("openVoiceModeBtn").addEventListener("click", openVoiceMode);
    document.getElementById("closeVoiceModeBtn").addEventListener("click", closeVoiceMode);
    document.getElementById("vcEndBtn").addEventListener("click", closeVoiceMode);
    document.getElementById("vcOrbBtn").addEventListener("click", () => startListening("call"));
    document.getElementById("vcMicBtn").addEventListener("click", () => startListening("call"));
    document.getElementById("vcVoiceSelect").addEventListener("change", (e) => {
      selectedVoiceURI = e.target.value;
    });
    document.getElementById("voiceCallModal").addEventListener("click", (e) => {
      if (e.target.id === "voiceCallModal") closeVoiceMode();
    });

    // Chat form
    document.getElementById("chatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("chatInput");
      const val = input.value;
      input.value = "";
      sendToDrDas(val);
    });

    document.getElementById("clearChatBtn").addEventListener("click", () => {
      emergencyAlertActive = false;
      state.chat = [
        { role: "bot", time: timeNow(), text: "Fresh chat started! I'm Dr. Das, your AI Wellness Guide (not a doctor). Ask about your food, sleep, supplements, or lab reports." }
      ];
      saveState(); renderDrDas();
    });

    // Settings Modal
    const modal = document.getElementById("settingsModal");
    function updateBmiPreview() {
      const box = document.getElementById("bmiLivePreview");
      const w = document.getElementById("settingWeight").value;
      const h = document.getElementById("settingHeight").value;
      const info = calcBMI(w, h);
      if (!info) { box.hidden = true; return; }
      const sugg = suggestGoalsFromProfile(w, document.getElementById("settingActivity").value, document.getElementById("settingAge").value);
      box.hidden = false;
      box.textContent = `General BMI: ${info.bmi} (${info.label}) · ${cmToFeetIn(h)} · Suggested water: ${sugg.waterGoal} glasses/day`;
    }
    ["settingWeight", "settingHeight", "settingAge", "settingActivity"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateBmiPreview);
      document.getElementById(id).addEventListener("change", updateBmiPreview);
    });
    document.getElementById("applySmartGoalsBtn").addEventListener("click", () => {
      const sugg = suggestGoalsFromProfile(
        document.getElementById("settingWeight").value,
        document.getElementById("settingActivity").value,
        document.getElementById("settingAge").value
      );
      document.getElementById("settingWater").value = sugg.waterGoal;
      document.getElementById("settingSteps").value = sugg.stepGoal;
      document.getElementById("settingSleep").value = sugg.sleepGoal;
      showToast("Smart daily goals applied! Click Save to keep them.");
    });

    document.getElementById("openSettingsBtn").addEventListener("click", () => {
      document.getElementById("settingName").value = state.profile.name || "";
      document.getElementById("settingWeight").value = state.profile.weightKg || "";
      document.getElementById("settingHeight").value = state.profile.heightCm || "";
      document.getElementById("settingAge").value = state.profile.age || "";
      document.getElementById("settingActivity").value = state.profile.activity || "Lightly Active";
      document.getElementById("settingGoal").value = state.profile.goal || "More Energy";
      document.getElementById("settingDiet").value = state.profile.diet || "Balanced / No restriction";
      document.getElementById("settingWater").value = state.profile.waterGoal;
      document.getElementById("settingSteps").value = state.profile.stepGoal;
      document.getElementById("settingSleep").value = state.profile.sleepGoal;
      updateBmiPreview();
      modal.hidden = false;
    });
    document.getElementById("closeSettingsBtn").addEventListener("click", () => { modal.hidden = true; });
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });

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
      saveState(); renderAll(); modal.hidden = true;
      showToast(currentUser ? "Profile & routine updated!" : "Profile updated for this visit — sign in to save!");
    });

    // Doctor Visit Summary Modal
    const docSumModal = document.getElementById("doctorSummaryModal");
    document.getElementById("closeDoctorSummaryBtn").addEventListener("click", () => { docSumModal.hidden = true; });
    docSumModal.addEventListener("click", (e) => { if (e.target === docSumModal) docSumModal.hidden = true; });
    document.getElementById("printSummaryBtn").addEventListener("click", () => {
      window.print();
    });

    // Export Backup
    document.getElementById("exportDataBtn").addEventListener("click", () => {
      if (!currentUser) {
        showToast("Sign in first to export your saved account data.");
        return;
      }
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `heal-track-backup-${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Backup downloaded!");
    });

    // Import Backup
    document.getElementById("importDataInput").addEventListener("change", (e) => {
      if (!currentUser) {
        showToast("Sign in first to import a backup.");
        e.target.value = "";
        return;
      }
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || typeof parsed !== "object" || !parsed.logs) throw new Error("Invalid file");
          state = { ...buildEmptyState(), ...parsed };
          saveState(); renderAll(); modal.hidden = true;
          showToast("Backup restored successfully!");
        } catch {
          showToast("Couldn't read that backup file. Please choose a valid Heal Track .json file.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("resetSampleBtn").addEventListener("click", () => {
      if (confirm("Replace current data with the sample starter data?")) {
        state = buildSampleState();
        if (currentUser) state.profile.name = currentUser.name;
        saveState(); renderAll(); modal.hidden = true;
        showToast("Sample starter data restored.");
      }
    });

    document.getElementById("clearAllDataBtn").addEventListener("click", () => {
      if (confirm("Clear all Heal Track logs, reports, and chat for this session/account? (Your login will stay.)")) {
        state = buildEmptyState();
        if (currentUser) state.profile.name = currentUser.name;
        guestDirty = false;
        emergencyAlertActive = false;
        saveState(); renderAll(); modal.hidden = true;
        showToast("All logs cleared. Starting fresh!");
      }
    });

    // Preview Modal Close
    const previewModal = document.getElementById("previewModal");
    document.getElementById("closePreviewBtn").addEventListener("click", () => { previewModal.hidden = true; });
    previewModal.addEventListener("click", (e) => { if (e.target === previewModal) previewModal.hidden = true; });
  }

  function openDoctorSummary() {
    const p = state.profile;
    const bmiInfo = calcBMI(p.weightKg, p.heightCm);
    const streaks = calcStreaks();
    const routine = buildCustomRoutine();
    const conflicts = detectSupplementConflicts();

    const days7 = Array.from({ length: 7 }, (_, i) => shiftDate(todayISO(), i - 6));
    const logs7 = days7.map((d) => state.logs[d]).filter(Boolean);
    const avgWater = logs7.length ? (logs7.reduce((s, l) => s + Number(l.water || 0), 0) / logs7.length).toFixed(1) : "0";
    const avgSteps = logs7.length ? Math.round(logs7.reduce((s, l) => s + Number(l.steps || 0), 0) / logs7.length).toLocaleString() : "0";
    const sleepLogs = logs7.filter((l) => l.sleep && l.sleep.hours);
    const avgSleep = sleepLogs.length ? (sleepLogs.reduce((s, l) => s + Number(l.sleep.hours), 0) / sleepLogs.length).toFixed(1) : "—";
    const avgMeals = logs7.length ? (logs7.reduce((s, l) => s + (l.food?.length || 0), 0) / logs7.length).toFixed(1) : "0";

    const todayFmt = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    const displayName = p.name || (currentUser ? currentUser.name : "Guest Patient");

    const sheet = document.getElementById("doctorSummarySheet");
    sheet.innerHTML = `
      <div class="ds-header">
        <div>
          <h3 class="ds-brand">Heal <span>Track</span> — Patient Summary</h3>
          <p class="ds-subtitle">Single-sheet overview of daily routine, habits, supplements &amp; saved lab markers</p>
        </div>
        <div class="ds-meta">
          <strong>${escapeHtml(displayName)}</strong><br />
          Generated: ${escapeHtml(todayFmt)}<br />
          Goal: ${escapeHtml(p.goal || "General Wellness")}
        </div>
      </div>

      <div class="ds-grid-4">
        <div class="ds-stat-box"><span>Weight / Height</span><strong>${p.weightKg ? `${escapeHtml(p.weightKg)} kg` : "—"} / ${p.heightCm ? `${escapeHtml(p.heightCm)} cm` : "—"}</strong></div>
        <div class="ds-stat-box"><span>BMI (General)</span><strong>${bmiInfo ? `${bmiInfo.bmi} (${bmiInfo.label})` : "—"}</strong></div>
        <div class="ds-stat-box"><span>Age / Activity</span><strong>${p.age ? `${escapeHtml(p.age)} yrs` : "—"} &bull; ${escapeHtml(p.activity || "—")}</strong></div>
        <div class="ds-stat-box"><span>Diet Preference</span><strong>${escapeHtml(p.diet || "Balanced")}</strong></div>
      </div>

      <div class="ds-section">
        <h4>7-Day Habit Averages &amp; Active Goal Streaks</h4>
        <div class="ds-grid-4">
          <div class="ds-stat-box"><span>Avg Water / Day</span><strong>${avgWater} / ${p.waterGoal} gl (${streaks.water.current}d streak)</strong></div>
          <div class="ds-stat-box"><span>Avg Steps / Day</span><strong>${avgSteps} (${streaks.steps.current}d streak)</strong></div>
          <div class="ds-stat-box"><span>Avg Sleep / Night</span><strong>${avgSleep === "—" ? "—" : `${avgSleep} hrs`} (${streaks.sleep.current}d streak)</strong></div>
          <div class="ds-stat-box"><span>Avg Meals Logged</span><strong>${avgMeals} / day</strong></div>
        </div>
      </div>

      <div class="ds-section">
        <h4>Saved Lab Markers</h4>
        ${state.markers.length
          ? `<table class="ds-table">
              <thead><tr><th>Marker</th><th>Value</th><th>Typical Range</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                ${state.markers.map((m) => {
                  const ev = evaluateMarker(m);
                  return `<tr><td><strong>${escapeHtml(m.name)}</strong></td><td>${escapeHtml(m.value)} ${escapeHtml(m.unit)}</td><td>${escapeHtml(ev.preset.refText)}</td><td>${escapeHtml(ev.label)}</td><td>${escapeHtml(m.date)}</td></tr>`;
                }).join("")}
              </tbody>
            </table>`
          : `<p style="margin:0;color:#64748B">No lab markers entered yet.</p>`}
      </div>

      <div class="ds-two-col">
        <div class="ds-section">
          <h4>Current Supplements &amp; Timings</h4>
          ${state.supplements.length
            ? `<table class="ds-table">
                <thead><tr><th>Supplement</th><th>Dose</th><th>Timing</th></tr></thead>
                <tbody>
                  ${state.supplements.map((s) => `<tr><td><strong>${escapeHtml(s.name)}</strong></td><td>${escapeHtml(s.dose)}</td><td>${escapeHtml(s.timing)}</td></tr>`).join("")}
                </tbody>
              </table>
              ${conflicts.length ? `<p style="margin:0.4rem 0 0;font-size:0.74rem;color:#92400E"><strong>Spacing notes:</strong> ${conflicts.map((c) => escapeHtml(c)).join(" | ")}</p>` : ""}`
            : `<p style="margin:0;color:#64748B">No supplements listed.</p>`}
        </div>

        <div class="ds-section">
          <h4>Current Daily Routine Plan</h4>
          <ul class="ds-list">
            ${routine.map((r) => `<li><strong>${escapeHtml(r.time)}:</strong> ${escapeHtml(r.title)}</li>`).join("")}
          </ul>
        </div>
      </div>

      <div class="ds-section" style="margin-bottom:0">
        <h4>Patient Notes / Questions for Doctor</h4>
        <textarea class="ds-notes-box" placeholder="Optional: write any symptoms, recent changes, or questions before printing..."></textarea>
      </div>

      <div class="ds-footer">
        Generated by Heal Track (Device-Only Preview V1) — Patient-reported wellness summary for discussion with a licensed clinician. Typical reference ranges are general guides; clinical decisions and prescriptions should always be confirmed by your doctor.
      </div>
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
      body.innerHTML = `<p><strong>File:</strong> ${escapeHtml(doc.fileName)}</p><p><strong>Date:</strong> ${escapeHtml(doc.date)}</p><p>${escapeHtml(doc.notes || "Stored as metadata in your local vault.")}</p>`;
    }
    document.getElementById("previewModal").hidden = false;
  }

  // Init
  if (canSpeak) {
    populateVoicePicker();
    if ("onvoiceschanged" in window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = populateVoicePicker;
    }
  }
  initPasswordToggles();
  bindGmailSuggestion("signInEmail", "signInEmailList", "signInEmailSuggest");
  bindGmailSuggestion("signUpEmail", "signUpEmailList", "signUpEmailSuggest");
  bindEvents();
  // Apply initial route cleanly (signed-in -> Today, guest -> Home)
  switchView(activeView);
})();
