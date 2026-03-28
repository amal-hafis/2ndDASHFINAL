import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Sparkles, Droplets, Trash2, Waves, AlertTriangle, 
  Clock, Send, Zap, 
  Activity, GitMerge, TrendingUp, TrendingDown,
  Timer, BrainCircuit, XCircle, Mountain, 
  Hammer, AlertOctagon, Map, Terminal,
  RotateCcw, Volume2, VolumeX, ShieldCheck, History,
  CloudRain, Building, Sun, MessageSquare, LayoutDashboard, Megaphone, Undo2
} from 'lucide-react';
import DelhiLeafletMap from './components/DelhiLeafletMap.jsx';
import ForecastHydrograph from './components/ForecastHydrograph.jsx';
import YamunaGauge from './components/YamunaGauge.jsx';
import { displayZoneName } from './utils/zoneDisplayNames.js';
import { buildCrisisStormHydrograph } from './utils/hydrographDemo.js';
import { isStableHydrologyContradiction } from './utils/opsFeedFilters.js';
import { DELHI_WARD_ZONES_GEOJSON } from './data/delhiWardZones.js';
import { getWardZoneRisks } from './utils/wardZoneRisks.js';

/** Rough center of mock Dwarka polygon for citizen-report Marker */
const DWARKA_CITIZEN_POINT = { lat: 28.591, lng: 77.044 };

/** Demo rows when Overpass/API returns nothing — keeps table + map populated for pitch */
const DEMO_INFRA_AT_RISK = [
  {
    id: 'demo-infra-1',
    name: 'Delhi Heart and Lung Institute',
    type: 'Hospital',
    zone: 'Dwarka',
    distanceToRiverKm: 12.4,
    zoneStress: 88,
    latitude: 28.5671,
    longitude: 77.2103,
    category: 'hospital',
    demoStatusHighRisk: '[EVAC PREP]',
  },
  {
    id: 'demo-infra-2',
    name: 'BSES Substation — Dwarka Sector 6',
    type: 'Substation',
    zone: 'Dwarka',
    distanceToRiverKm: 9.2,
    zoneStress: 82,
    latitude: 28.592,
    longitude: 77.044,
    category: 'power',
    demoStatusHighRisk: '[DISPATCH PUMP]',
  },
  {
    id: 'demo-infra-3',
    name: 'ITO Metro Station — Gate B',
    type: 'Transit',
    zone: 'ITO',
    distanceToRiverKm: 4.1,
    zoneStress: 79,
    latitude: 28.628,
    longitude: 77.241,
    category: 'transit',
    demoStatusHighRisk: '[EVAC PREP]',
  },
  {
    id: 'demo-infra-4',
    name: 'Yamuna Pumping Station #4',
    type: 'Pump',
    zone: 'ITO',
    distanceToRiverKm: 2.1,
    zoneStress: 91,
    latitude: 28.618,
    longitude: 77.256,
    category: 'power',
    demoStatusHighRisk: '[DISPATCH PUMP]',
  },
];

// Short alert beep (base64) for self-contained audio
const ALERT_AUDIO = "data:audio/wav;base64,UklGRlIAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YTEAAAAA/wD/AP8A/wD/AP8A/wD/AP8A/wD/AP8A/wD/AP8A/wD/AP8A/wD/AP8A/wD/AP8A";
const API_BASE = "http://127.0.0.1:8001";

export default function App() {
  // --- STATE ---
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [timeStep, setTimeStep] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const abortControllerRef = useRef(null);
  const audioRef = useRef(typeof Audio !== "undefined" ? new Audio(ALERT_AUDIO) : null);
  
  // 🔮 Advanced Simulator State
  const initialScenario = {
    rainfall: 150,
    waste: 60,
    capacity: 40,
    slope: 2.5,
    permeability: 30,
    structuralIntegrity: 70,
    chronicBlockageIndex: 80,
    yamunaHydrologyStatus: 'NORMAL'
  };
  const [scenario, setScenario] = useState(initialScenario);

  // 🧩 Decision Impact State
  const initialActions = { deployPumps: false, clearWaste: false, divertTraffic: false };
  const [actions, setActions] = useState(initialActions);

  // 📊 AI Intelligence & Memory State
  const [intelligence, setIntelligence] = useState(null);
  const [history, setHistory] = useState([]);
  const [liveWeather, setLiveWeather] = useState(null);
  const [delhiDerived, setDelhiDerived] = useState(null);
  const [delhiContext, setDelhiContext] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [infrastructureAtRisk, setInfrastructureAtRisk] = useState([]);
  /** Monsoon preset: use crisis storm curve on the hydrograph */
  const [stormDemoActive, setStormDemoActive] = useState(false);
  /** Live-pitch: synthetic drain blockage report → map marker + KPI + hydrograph step */
  const [citizenReportActive, setCitizenReportActive] = useState(false);

  // Initial Mock State (Upgraded)
  const initialMockState = {
    cityRiskScore: 78,
    systemMode: "CRISIS",
    timeToFailure: "35 mins",
    primaryFailure: "Geomorphological Stagnation",
    confidence: 84,
    uncertaintyReason: "Subsurface structural integrity data for Outer Ring Road is based on 6-month-old surveys.",
    trendAnalysis: "Risk is elevating non-linearly. Low permeability (30%) compounding 150mm rainfall stress.",
    reasoningTechnical: "The system is entering CRISIS mode. Geomorphological vectors are the primary failure point: low terrain slope (2.5°) combined with degraded structural integrity (70%) is causing rapid subsurface water accumulation, leading to surface stagnation in Dwarka and ITO.",
    simpleReasoning: "The city is facing a severe flooding risk. Because the ground in Dwarka is very flat and the drains have some damage, the heavy rain isn't draining away. Water is pooling up quickly, which will soon flood the roads.",
    failureChain: [],
    cascadingImpacts: [],
    impactBreakdown: [],
    rootCauses: [
      "Low soil permeability (30%) forcing 70% of rainfall into immediate surface runoff."
    ],
    insights: [
      { title: "Terrain Risk", severity: "high", value: "Stagnation", desc: "Low slope (2.5°) preventing gravity runoff." },
      { title: "Structural Health", severity: "medium", value: "Vulnerable", desc: "Joint degradation detected in primary culverts." },
      { title: "Chronic Hotspots", severity: "critical", value: "Failing", desc: "Historically blocked zones exceeding capacity." }
    ],
    timeline: [
      { time: "0 mins", event: "Initial runoff overwhelms primary catchment basin.", level: "warning" },
      { time: "+15 mins", event: "Surface water pools in low-slope areas of Dwarka.", level: "warning" },
      { time: "+35 mins", event: "Subsurface drain joints leak, causing localized road subsidence.", level: "critical" },
      { time: "+60 mins", event: "Traffic gridlock triggers emergency response delays.", level: "collapse" }
    ],
    recommendations: [
      { action: "Deploy high-capacity autonomous pumps to low-slope stagnation zones.", location: "Sector 14, Dwarka", urgency: "CRITICAL" }
    ],
    critical_zones: ["Dwarka", "ITO"],
    zoneRisks: [
      { zone: "Dwarka", score: 88 },
      { zone: "ITO", score: 82 },
      { zone: "South Ex", score: 55 },
      { zone: "Rohini", score: 40 }
    ]
  };

  useEffect(() => {
    setIntelligence(initialMockState);
    setHistory([{ run: 0, score: 78, actions: "None", mode: "CRISIS" }]);
  }, []);

  useEffect(() => {
    // Auto-seed sliders from Delhi live open-source data on first load.
    handleLoadLiveWeather();
  }, []);

  // System Audio Cue Effect
  useEffect(() => {
    const mode = intelligence?.systemMode;
    const river = liveWeather?.yamunaHydrologyStatus === 'CRISIS' ||
      (liveWeather?.yamunaDischargeM3s != null && liveWeather?.yamunaDangerLevel != null &&
        Number(liveWeather.yamunaDischargeM3s) >= Number(liveWeather.yamunaDangerLevel));
    if (soundEnabled && intelligence && (mode === 'CRISIS' || mode === 'COLLAPSE' || river)) {
      audioRef.current?.play().catch(() => {});
    }
    setTimeStep(0);
  }, [intelligence, soundEnabled, liveWeather]);

  // Cycle Loading Text
  useEffect(() => {
    let interval;
    if (loading) interval = setInterval(() => setLoadingStep((prev) => (prev + 1) % 4), 800);
    else setLoadingStep(0);
    return () => clearInterval(interval);
  }, [loading]);

  const loadingMessages = [
    "Analyzing Terrain Models...",
    "Calculating Runoff Dynamics...",
    "Simulating Cascading Failures...",
    "Generating AI Insights..."
  ];

  // --- HYBRID PHYSICS ENGINE ---
  const calculateBaseRisk = (currentScenario, currentActions) => {
    let base = (currentScenario.rainfall * 0.25) + 
               (currentScenario.waste * 0.15) + 
               ((100 - currentScenario.capacity) * 0.20) +
               ((100 - currentScenario.permeability) * 0.15) +
               ((100 - currentScenario.structuralIntegrity) * 0.10) +
               (currentScenario.chronicBlockageIndex * 0.15);
    
    if (currentScenario.slope <= 1.5) base += 15;
    else if (currentScenario.slope > 5) base -= 10;
    if (currentScenario.rainfall > 180) base *= 1.4;
    
    if (currentActions.deployPumps) base -= 15;
    if (currentActions.clearWaste) base -= 20;
    if (currentActions.divertTraffic) base -= 5;

    return Math.max(0, Math.min(100, Math.round(base)));
  };

  // --- BACKEND API INTEGRATION ---
  const postJSON = async (endpoint, body, signal) => {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    });
    if (!response.ok) {
      throw new Error(`Backend error ${response.status} on ${endpoint}`);
    }
    return response.json();
  };

  const getJSON = async (endpoint) => {
    const response = await fetch(`${API_BASE}${endpoint}`);
    if (!response.ok) {
      throw new Error(`Backend error ${response.status} on ${endpoint}`);
    }
    return response.json();
  };

  const buildIntelligenceFromBackend = (predictData, zoneRiskData, currentScenario, currentActions, liveContext = null) => {
    const risk = predictData.cityRiskScore ?? 0;
    const mode = predictData.systemMode ?? "NORMAL";
    const activeActions = Object.entries(currentActions)
      .filter(([_, isActive]) => isActive)
      .map(([key]) => key);

    const topZones = [...(zoneRiskData.zoneRisks || [])]
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((z) => z.zone);

    const dynamicFailure = currentScenario.slope <= 1.5
      ? "Geomorphological Stagnation"
      : currentScenario.capacity < 40
        ? "Drain Capacity Collapse"
        : "Hydrological Overload";

    const modeTime = mode === "COLLAPSE" ? "15 mins" : mode === "CRISIS" ? "35 mins" : mode === "STRESS" ? "70 mins" : "Stable";
    const liveAlerts = liveContext?.alerts || [];
    const liveTimeline = liveContext?.liveTimeline || [];
    const liveRecommendations = liveContext?.liveRecommendations || [];

    const refreshedInsights = [
      {
        title: "Drainage Overload",
        severity: (delhiDerived?.drainStressPercent || 0) > 65 ? "critical" : (delhiDerived?.drainStressPercent || 0) > 45 ? "high" : "medium",
        value: `${delhiDerived?.drainStressPercent ?? "--"}%`,
        desc: "Real-time drain stress inferred from Delhi rainfall probability and capacity pressure."
      },
      {
        title: "Terrain Risk",
        severity: (delhiDerived?.runoffRiskPercent || 0) > 65 ? "high" : "medium",
        value: `${delhiDerived?.runoffRiskPercent ?? "--"}%`,
        desc: "Runoff risk index combines permeability and expected rainfall accumulation."
      },
      {
        title: "Chronic Hotspots",
        severity: (delhiDerived?.blockageRiskPercent || 0) > 70 ? "critical" : "medium",
        value: `${delhiDerived?.blockageRiskPercent ?? "--"}%`,
        desc: "Blockage pressure score derived from observed rain rate and waste proxy signals."
      }
    ];

    return {
      ...initialMockState,
      cityRiskScore: risk,
      systemMode: mode,
      timeToFailure: modeTime,
      primaryFailure: dynamicFailure,
      confidence: delhiDerived?.compositeConfidence ?? Math.max(55, Math.min(95, 100 - Math.round(Math.abs(risk - 50) * 0.5))),
      uncertaintyReason: liveWeather
        ? `Live feed: AQI ${liveWeather.usAqi ?? "N/A"}, humidity ${liveWeather.humidity ?? "N/A"}%, rain probability ${liveWeather.maxPrecipProbabilityNext6H ?? "N/A"}%.`
        : initialMockState.uncertaintyReason,
      trendAnalysis: `Delhi feed suggests ${liveWeather?.totalRainNext24H ?? 0}mm next 24h, pressure index ${liveWeather?.urbanFloodPressureIndex ?? "--"}, model risk ${risk}/100.`,
      reasoningTechnical: `FastAPI evaluated runoff, drainage, permeability, structural integrity, blockage, and Delhi live telemetry. System is ${mode} with flood pressure index ${liveWeather?.urbanFloodPressureIndex ?? "--"}.`,
      simpleReasoning: `Delhi live data indicates rain and drainage stress are ${mode === "CRISIS" || mode === "COLLAPSE" ? "high" : "manageable"}, so the current risk is ${risk}.`,
      cascadingImpacts: [],
      rootCauses: [
        `Drain stress: ${delhiDerived?.drainStressPercent ?? "--"}%`,
        `Runoff risk: ${delhiDerived?.runoffRiskPercent ?? "--"}%`,
        `AQI band: ${liveWeather?.airQualityBand ?? "UNKNOWN"}`
      ],
      insights: refreshedInsights,
      timeline: liveTimeline.length ? liveTimeline : initialMockState.timeline,
      recommendations: liveRecommendations.length
        ? liveRecommendations
        : [{
            action: activeActions.length ? `Prioritize active actions: ${activeActions.join(", ")}` : "Activate pumps and clear critical blockages immediately.",
            location: topZones[0] || "Primary basin sector",
            urgency: mode === "COLLAPSE" || mode === "CRISIS" ? "CRITICAL" : "MEDIUM"
          }],
      critical_zones: topZones.length ? topZones : initialMockState.critical_zones,
      zoneRisks: zoneRiskData.zoneRisks || initialMockState.zoneRisks,
      failureChain: [],
      impactBreakdown: []
    };
  };

  const handleSimulate = async (e, overrideQuery = null) => {
    e?.preventDefault();
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    const activeQuery = overrideQuery !== null ? overrideQuery : query;
    if (overrideQuery !== null) setQuery(overrideQuery);

    setLoading(true);
    setError(null);

    let currentActions = { ...actions };
    const lowerQuery = activeQuery.toLowerCase();
    if (lowerQuery.includes("pump")) currentActions.deployPumps = true;
    if (lowerQuery.includes("waste") || lowerQuery.includes("clear")) currentActions.clearWaste = true;
    if (lowerQuery.includes("traffic") || lowerQuery.includes("divert")) currentActions.divertTraffic = true;
    if (JSON.stringify(currentActions) !== JSON.stringify(actions)) setActions(currentActions);

    const activeActionsStr = Object.entries(currentActions).filter(([_, isActive]) => isActive).map(([key]) => key).join(", ");
    const simulationInput = {
      ...scenario,
      yamunaHydrologyStatus:
        scenario.yamunaHydrologyStatus ?? liveWeather?.yamunaHydrologyStatus ?? 'NORMAL',
      userCommand: activeQuery || ''
    };

    try {
      const [predictData, zoneRiskData] = await Promise.all([
        postJSON('/predict', simulationInput, abortControllerRef.current.signal),
        postJSON('/zone-risks', simulationInput, abortControllerRef.current.signal)
      ]);

      const result = buildIntelligenceFromBackend(predictData, zoneRiskData, scenario, currentActions, delhiContext);
      setIntelligence(result);
      setHistory(prev => [...prev, { run: prev.length, score: result.cityRiskScore, actions: activeActionsStr || "None", mode: result.systemMode }].slice(-5));
      if (!overrideQuery) setQuery('');
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError("Backend connection failed. Ensure FastAPI is running on 127.0.0.1:8001.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setScenario(initialScenario);
    setActions(initialActions);
    setTimeStep(0);
    setQuery('');
    setStormDemoActive(false);
    setCitizenReportActive(false);
  };

  const handleLoadLiveWeather = async () => {
    setWeatherLoading(true);
    setError(null);
    try {
      const delhi = await getJSON('/delhi/live-inputs');
      setStormDemoActive(false);
      setCitizenReportActive(false);
      setLiveWeather(delhi.live);
      setDelhiDerived(delhi.derived || null);
      setDelhiContext({
        alerts: delhi.alerts || [],
        liveTimeline: delhi.liveTimeline || [],
        liveRecommendations: delhi.liveRecommendations || []
      });
      setInfrastructureAtRisk(delhi.infrastructureAtRisk || []);
      const seed = delhi.scenarioSeed || {};
      setScenario((prev) => ({
        ...prev,
        ...seed,
        yamunaHydrologyStatus:
          seed.yamunaHydrologyStatus ?? prev.yamunaHydrologyStatus ?? 'NORMAL'
      }));
    } catch (_err) {
      setError("Live weather fetch failed. Check backend and internet connection.");
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleMapClick = (zoneKey) => {
    handleSimulate(null, `Initiate deep scan and localized simulation for ${zoneKey}`);
  };

  const hydroBaselineStress = useMemo(() => {
    if (liveWeather?.urbanFloodPressureIndex != null) {
      return Math.round(
        Math.min(72, Math.max(38, liveWeather.urbanFloodPressureIndex * 0.55 + 10))
      );
    }
    return 45;
  }, [liveWeather?.urbanFloodPressureIndex]);

  const hydrographDataForChart = useMemo(() => {
    const stormMode =
      citizenReportActive ||
      intelligence?.systemMode === 'CRISIS' ||
      intelligence?.systemMode === 'COLLAPSE' ||
      stormDemoActive;

    if (stormMode) {
      return buildCrisisStormHydrograph({ baselineStress: hydroBaselineStress });
    }
    const api = liveWeather?.hourlyForecast;
    if (!api?.length) return null;
    return api.map((row) => ({
      ...row,
      cumulativeStress: row.cumulativeStress ?? row.systemStress,
    }));
  }, [
    citizenReportActive,
    intelligence?.systemMode,
    stormDemoActive,
    liveWeather?.hourlyForecast,
    hydroBaselineStress,
  ]);

  const displayDrainStressPercent = useMemo(() => {
    const base = delhiDerived?.drainStressPercent ?? 0;
    return Math.min(100, Math.round(base + (citizenReportActive ? 20 : 0)));
  }, [delhiDerived?.drainStressPercent, citizenReportActive]);

  /** Monsoon + Citizen Report + high global risk share crisis KPI + snapshot emphasis */
  const crisisSyncActive = stormDemoActive || citizenReportActive;
  const globalRiskScore = intelligence?.cityRiskScore ?? 0;
  const kpiEscalationActive =
    globalRiskScore > 75 || stormDemoActive || citizenReportActive;
  const rainFromScenario = Number(scenario.rainfall ?? 0);
  const kpiDrainDisplay = kpiEscalationActive ? 94 : displayDrainStressPercent;
  const kpiUrbanPressureDisplay = kpiEscalationActive ? 88 : liveWeather?.urbanFloodPressureIndex;

  const infraDisplayRows = useMemo(() => {
    const base = infrastructureAtRisk.length ? infrastructureAtRisk : DEMO_INFRA_AT_RISK;
    const riskHigh = globalRiskScore > 75 || stormDemoActive || citizenReportActive;
    return base.map((row, i) => {
      const status = riskHigh
        ? row.demoStatusHighRisk ?? (i % 2 === 0 ? '[EVAC PREP]' : '[DISPATCH PUMP]')
        : '[MONITOR]';
      return { ...row, status };
    });
  }, [infrastructureAtRisk, globalRiskScore, stormDemoActive, citizenReportActive]);

  const hydroChartDemoLabel =
    [
      stormDemoActive ? 'Monsoon stress test' : null,
      citizenReportActive ? 'Citizen report' : null,
      !stormDemoActive &&
      !citizenReportActive &&
      (intelligence?.systemMode === 'CRISIS' || intelligence?.systemMode === 'COLLAPSE')
        ? 'CRISIS curve'
        : null,
    ]
      .filter(Boolean)
      .join(' · ') || null;

  // Semantic Helpers
  const getLabel = (val, type) => {
    if (type === 'rain') return val < 80 ? "Low" : val < 150 ? "Moderate" : "Extreme";
    if (type === 'slope') return val < 1.5 ? "Stagnant" : val < 4 ? "Normal" : "Flash Runoff";
    if (type === 'perm') return val < 40 ? "Concrete" : val < 70 ? "Mixed" : "Porous";
    return "";
  };

  const getModeColor = (mode) => {
    switch(mode) {
      case 'NORMAL': return 'text-emerald-500 bg-emerald-50 border-emerald-200';
      case 'STRESS': return 'text-amber-500 bg-amber-50 border-amber-200';
      case 'CRISIS': return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'COLLAPSE': return 'text-rose-600 bg-rose-50 border-rose-200';
      default: return 'text-slate-500 bg-slate-50 border-slate-200';
    }
  };

  const getConfidenceColor = (confidence) => {
    if (confidence >= 80) return 'bg-indigo-500';
    if (confidence >= 50) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  const getPersonalityMessage = (mode) => {
    switch(mode) {
      case 'COLLAPSE': return "⚠ IMMEDIATE INTERVENTION REQUIRED. SYSTEM INTEGRITY FAILING.";
      case 'CRISIS': return "⚠ CRITICAL VULNERABILITIES DETECTED. DEPLOY MITIGATION.";
      case 'STRESS': return "ELEVATED STRESS DETECTED. MONITORING THRESHOLDS.";
      case 'NORMAL': return "SYSTEM STABLE. NO IMMEDIATE THREATS DETECTED.";
      default: return "SYSTEM ONLINE.";
    }
  };

  const iconMap = {
    "Terrain Risk": <Mountain size={14} className="text-emerald-600"/>,
    "Structural Health": <Hammer size={14} className="text-slate-600"/>,
    "Chronic Hotspots": <AlertOctagon size={14} className="text-rose-600"/>,
    "Drainage Overload": <Waves size={14} className="text-cyan-600"/>
  };

  const previousScore = history.length > 1 ? history[history.length - 2].score : null;
  const riskDelta = intelligence && previousScore !== null ? intelligence.cityRiskScore - previousScore : 0;

  const wardZoneRisksDisplay = useMemo(
    () => getWardZoneRisks(intelligence?.zoneRisks),
    [intelligence?.zoneRisks]
  );

  const opsFeedAlerts = useMemo(() => {
    const risk = intelligence?.cityRiskScore ?? 0;
    const mode = intelligence?.systemMode;
    const stripStable =
      risk > 75 ||
      mode === 'CRISIS' ||
      mode === 'COLLAPSE';

    let base = [...(delhiContext?.alerts || [])].filter(
      (a) => !stripStable || !isStableHydrologyContradiction(a)
    );

    if (intelligence && risk > 75) {
      base.unshift({
        level: risk > 85 ? 'critical' : 'warning',
        title: 'SEVERE ESCALATION',
        desc: 'Rapid water accumulation detected in live feeds for Dwarka and ITO.',
      });
    }
    return base.slice(0, 4);
  }, [intelligence, intelligence?.cityRiskScore, intelligence?.systemMode, delhiContext?.alerts]);

  if (!intelligence) return <div className="min-h-screen flex items-center justify-center bg-[#0f172a]"><div className="animate-pulse flex items-center gap-3 text-indigo-400 font-mono"><BrainCircuit size={24}/> INITIALIZING FLOOD_X CORE...</div></div>;

  const riverCrisis =
    liveWeather?.yamunaHydrologyStatus === 'CRISIS' ||
    (liveWeather?.yamunaDischargeM3s != null &&
      liveWeather?.yamunaDangerLevel != null &&
      Number(liveWeather.yamunaDischargeM3s) >= Number(liveWeather.yamunaDangerLevel));

  const uiSystemMode =
    intelligence.systemMode === 'COLLAPSE'
      ? 'COLLAPSE'
      : riverCrisis || intelligence.systemMode === 'CRISIS'
        ? 'CRISIS'
        : intelligence.systemMode;

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        body { margin: 0; min-width: 320px; min-height: 100vh; }
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
        @keyframes pulse-slow {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.96; background-color: rgba(255, 237, 213, 0.4); }
        }
        .animate-pulse-slow { animation: pulse-slow 3.5s infinite; }
        .animate-pulse-fast { animation: pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
        @keyframes infra-pulse-ring {
          0%, 100% { stroke-width: 3px; filter: drop-shadow(0 0 2px #f43f5e); }
          50% { stroke-width: 5px; filter: drop-shadow(0 0 8px #f43f5e); }
        }
        path.infra-pulse-ring { animation: infra-pulse-ring 1.25s ease-in-out infinite; }
        .citizen-report-pin { background: transparent !important; border: none !important; }
      `}} />

      <div className={`min-h-screen font-sans text-slate-900 selection:bg-indigo-100 selection:text-indigo-900 pb-16 transition-colors duration-1000 ${
        uiSystemMode === "COLLAPSE" ? "bg-rose-50 animate-pulse-slow" : 
        uiSystemMode === "CRISIS" ? "bg-orange-50 animate-pulse-slow" : 
        uiSystemMode === "STRESS" ? "bg-amber-50" : "bg-slate-50"
      }`}>
        
        {/* 🚨 SYSTEM HEALTH BAR */}
        <div className="w-full h-1.5 bg-slate-200">
          <div 
            className="h-full transition-all duration-1000 ease-out bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-600"
            style={{ width: `${intelligence.cityRiskScore}%` }}
          />
        </div>

        {/* 🚨 SYSTEM HEADER */}
        <header className="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-50 shadow-sm">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2 font-black tracking-tighter text-lg text-slate-800">
                <ShieldCheck size={20} className="text-indigo-600"/> FloodX <span className="text-slate-300 font-light">|</span> Core
              </div>

              <div className={`px-3 py-1.5 rounded-lg border flex items-center gap-2 font-bold tracking-widest text-[10px] uppercase shadow-sm ${getModeColor(uiSystemMode)}`}>
                {uiSystemMode === 'COLLAPSE' ? <XCircle size={14} className="animate-ping"/> : <Activity size={14} />}
                SYS: {uiSystemMode}
                {riverCrisis && intelligence.systemMode !== 'CRISIS' && intelligence.systemMode !== 'COLLAPSE' && (
                  <span className="ml-1 text-[8px] font-bold text-rose-600">· RIVER</span>
                )}
              </div>
              
              {/* Live System Context */}
              <div className="hidden lg:flex items-center gap-5 text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-slate-100/50 px-4 py-1.5 rounded-lg border border-slate-200/50">
                <div className="flex items-center gap-1.5"><Map size={12} className="text-indigo-500"/> Focus: <span className="text-slate-800">{intelligence.critical_zones[0] || 'Clear'}</span></div>
                <div className="w-1 h-1 rounded-full bg-slate-300"></div>
                <div className="flex items-center gap-1.5"><AlertTriangle size={12} className="text-rose-500"/> Vector: <span className="text-slate-800 truncate max-w-[150px]">{intelligence.primaryFailure}</span></div>
                <div className="w-1 h-1 rounded-full bg-slate-300"></div>
                <div className="flex items-center gap-1.5"><Terminal size={12} className="text-emerald-500"/> Status: <span className={loading ? "text-indigo-600 animate-pulse" : "text-emerald-700"}>{loading ? "COMPUTING" : "ONLINE"}</span></div>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <button onClick={() => setSoundEnabled(!soundEnabled)} className="text-slate-400 hover:text-slate-600 transition-colors" title="Toggle System Alerts">
                {soundEnabled ? <Volume2 size={16}/> : <VolumeX size={16}/>}
              </button>

              <div className="flex items-center gap-4 border-l border-slate-200 pl-4">
                 <div className="text-right">
                    <div className="flex items-center justify-end gap-1.5 text-[9px] uppercase font-bold text-slate-400 tracking-widest mb-0.5">
                      Global Risk Score
                    </div>
                    <div className={`text-4xl font-black tracking-tighter leading-none transition-all duration-500 ${intelligence.cityRiskScore > 75 ? 'text-rose-600 drop-shadow-[0_0_8px_rgba(239,68,68,0.4)]' : intelligence.cityRiskScore > 50 ? 'text-orange-500' : 'text-emerald-600'}`}>
                      {intelligence.cityRiskScore}
                    </div>
                    {/* DYNAMIC CONFIDENCE BAR */}
                    <div className="w-full h-1 bg-slate-200 rounded mt-1 overflow-hidden" title={`AI Decision Confidence: ${intelligence.confidence}%`}>
                      <div className={`h-full transition-all duration-1000 ${getConfidenceColor(intelligence.confidence)}`} style={{ width: `${intelligence.confidence}%` }}></div>
                    </div>
                 </div>
              </div>
            </div>
          </div>
        </header>

        {/* MAIN GRID */}
        <main className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* ---------------- LEFT COLUMN: SIMULATOR & HISTORY ---------------- */}
          <div className="lg:col-span-3 space-y-4">
            
            {/* SIMULATION INPUTS */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                  <Droplets size={12} className="text-blue-500" /> Live Environment
                </h2>
                <button onClick={handleReset} className="text-[10px] font-bold text-slate-400 hover:text-indigo-600 flex items-center gap-1 transition-colors">
                  <RotateCcw size={10}/> Reset
                </button>
              </div>

              {/* Instant Presets */}
              <div className="flex gap-2 mb-4 overflow-x-auto pb-1 scrollbar-hide">
                <button onClick={handleLoadLiveWeather} disabled={weatherLoading} className="flex-shrink-0 flex items-center gap-1 text-[9px] font-bold uppercase bg-indigo-100 hover:bg-indigo-200 disabled:opacity-70 disabled:cursor-not-allowed text-indigo-700 px-2 py-1.5 rounded transition-colors">
                  <CloudRain size={10}/> {weatherLoading ? "Loading..." : "Delhi Live Sync"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScenario((prev) => ({ ...prev, rainfall: 150, capacity: 20 }));
                    setStormDemoActive(true);
                  }}
                  className="flex-shrink-0 flex items-center gap-1 text-[9px] font-bold uppercase bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-1.5 rounded transition-colors"
                >
                  <CloudRain size={10}/> Monsoon
                </button>
                <button onClick={() => setScenario({...scenario, permeability: 10, capacity: 50})} className="flex-shrink-0 flex items-center gap-1 text-[9px] font-bold uppercase bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-1.5 rounded transition-colors">
                  <Building size={10}/> Concrete
                </button>
                <button onClick={() => setScenario({...scenario, rainfall: 0, capacity: 100})} className="flex-shrink-0 flex items-center gap-1 text-[9px] font-bold uppercase bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-1.5 rounded transition-colors">
                  <Sun size={10}/> Clear
                </button>
              </div>

              <div className="mb-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setCitizenReportActive(true);
                    setScenario((prev) => ({ ...prev, rainfall: 150 }));
                  }}
                  className="flex flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-2 py-2 text-[9px] font-bold uppercase tracking-wide text-violet-800 shadow-sm hover:bg-violet-100"
                >
                  <Megaphone size={12} className="shrink-0" />
                  Simulate Citizen Report
                </button>
                <button
                  type="button"
                  onClick={() => setCitizenReportActive(false)}
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-[9px] font-bold uppercase tracking-wide text-slate-600 hover:bg-slate-50"
                >
                  <Undo2 size={12} className="shrink-0" />
                  Reset State
                </button>
              </div>

              <div
                className={`mb-3 rounded-lg border px-3 py-2.5 text-[10px] leading-snug ${crisisSyncActive || kpiEscalationActive ? 'border-rose-200 bg-rose-50/80 text-rose-950' : 'border-indigo-100 bg-indigo-50 text-indigo-900'}`}
              >
                  <div className="mb-2 font-bold uppercase tracking-wider">Delhi hydrology snapshot</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <div className="min-w-0 whitespace-nowrap tabular-nums">
                      Rain (1h):{' '}
                      <span className="font-semibold">
                        {rainFromScenario.toFixed(1)} mm
                      </span>
                    </div>
                    <div className="min-w-0 whitespace-nowrap tabular-nums">
                      Rain (24h):{' '}
                      <span className="font-semibold">
                        {rainFromScenario.toFixed(1)} mm
                      </span>
                    </div>
                    <div className="min-w-0 whitespace-nowrap tabular-nums">
                      Rain chance (6h):{' '}
                      <span className="font-semibold">{liveWeather ? Number(liveWeather.maxPrecipProbabilityNext6H ?? 0) : '—'}%</span>
                    </div>
                    <div className="min-w-0 whitespace-nowrap tabular-nums">
                      Humidity: <span className="font-semibold">{liveWeather ? Number(liveWeather.humidity ?? 0) : '—'}%</span>
                    </div>
                    <div className="min-w-0 whitespace-nowrap tabular-nums col-span-2">
                      Soil moisture:{' '}
                      <span className="font-semibold">
                        {liveWeather?.soilMoistureM3m3 != null
                          ? `${(Number(liveWeather.soilMoistureM3m3) * 100).toFixed(0)}% vol.`
                          : '45% (est)'}
                      </span>
                    </div>
                  </div>
                </div>

              {liveWeather && (
                <div className="mb-4">
                  <YamunaGauge
                    discharge={liveWeather.yamunaDischargeM3s}
                    dangerLevel={liveWeather.yamunaDangerLevel}
                    criticalLevel={liveWeather.yamunaCriticalLevelM3s}
                    status={liveWeather.yamunaHydrologyStatus}
                  />
                </div>
              )}

              {((liveWeather && delhiDerived) || citizenReportActive || stormDemoActive || globalRiskScore > 75) && (
                <div className="mb-4 grid grid-cols-2 gap-2">
                  <div className={`rounded-lg border px-2.5 py-2 ${kpiEscalationActive ? 'border-rose-300 bg-rose-50/90 ring-1 ring-rose-200' : 'border-slate-200 bg-white'}`}>
                    <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Urban Flood Pressure</div>
                    <div
                      className={`text-lg font-black ${
                        kpiEscalationActive
                          ? 'text-rose-600'
                          : (liveWeather?.urbanFloodPressureIndex ?? 0) > 75
                            ? 'text-rose-600'
                            : (liveWeather?.urbanFloodPressureIndex ?? 0) > 50
                              ? 'text-orange-500'
                              : 'text-emerald-600'
                      }`}
                    >
                      {kpiUrbanPressureDisplay ?? '—'}
                    </div>
                  </div>
                  <div className={`rounded-lg border px-2.5 py-2 ${kpiEscalationActive ? 'border-orange-300 bg-orange-50/90 ring-1 ring-orange-200' : 'border-slate-200 bg-white'}`}>
                    <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Drain Stress</div>
                    <div
                      className={`text-lg font-black ${
                        kpiEscalationActive ? 'text-rose-600' : 'text-cyan-600'
                      }`}
                    >
                      {kpiDrainDisplay}%
                      {citizenReportActive && !stormDemoActive && (
                        <span className="ml-1 align-middle text-[8px] font-bold uppercase text-amber-600">+report</span>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                    <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Runoff Risk</div>
                    <div className="text-lg font-black text-amber-600">{delhiDerived?.runoffRiskPercent ?? '—'}{delhiDerived != null && '%'}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                    <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Data Confidence</div>
                    <div className="text-lg font-black text-indigo-600">{delhiDerived?.compositeConfidence ?? '—'}{delhiDerived != null && '%'}</div>
                  </div>
                </div>
              )}

              {opsFeedAlerts.length > 0 && (
                <div
                  className={`mb-4 rounded-lg px-2.5 py-2 ${
                    intelligence.cityRiskScore > 75
                      ? 'border-2 border-amber-400 bg-gradient-to-b from-amber-50 to-rose-50 shadow-sm ring-1 ring-rose-200/80'
                      : 'border border-slate-200 bg-white'
                  }`}
                >
                  <div
                    className={`mb-1.5 text-[9px] font-bold uppercase tracking-widest ${
                      intelligence.cityRiskScore > 75 ? 'text-rose-800' : 'text-slate-400'
                    }`}
                  >
                    Delhi Ops Feed
                  </div>
                  <div className="space-y-1.5">
                    {opsFeedAlerts.map((alert, idx) => (
                      <div
                        key={idx}
                        className={`rounded border px-2 py-1.5 ${
                          alert.title === 'SEVERE ESCALATION'
                            ? 'border-rose-300 bg-rose-50/90'
                            : 'border-slate-100 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-0.5">
                          <span
                            className={`text-[9px] font-bold uppercase tracking-wider ${
                              alert.title === 'SEVERE ESCALATION' ? 'text-rose-900' : 'text-slate-700'
                            }`}
                          >
                            {alert.title}
                          </span>
                          <span
                            className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded ${
                              alert.level === 'critical'
                                ? 'bg-rose-200 text-rose-900'
                                : alert.level === 'warning'
                                  ? 'bg-amber-200 text-amber-900'
                                  : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {alert.level}
                          </span>
                        </div>
                        <p
                          className={`text-[10px] leading-snug ${
                            alert.title === 'SEVERE ESCALATION' ? 'font-medium text-rose-900' : 'text-slate-600'
                          }`}
                        >
                          {alert.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1 font-medium text-slate-600">
                    <span>Rainfall</span>
                    <span className="font-bold text-slate-800">{scenario.rainfall} mm <span className="text-blue-500 ml-1">({getLabel(scenario.rainfall, 'rain')})</span></span>
                  </div>
                  <input type="range" name="rainfall" min="0" max="300" value={scenario.rainfall} onChange={(e) => setScenario({ ...scenario, rainfall: parseFloat(e.target.value) })} className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-500" />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1 font-medium text-slate-600">
                    <span>Drain Capacity</span>
                    <span className="font-bold text-slate-800">{scenario.capacity}%</span>
                  </div>
                  <input type="range" name="capacity" min="0" max="100" value={scenario.capacity} onChange={(e) => setScenario({ ...scenario, capacity: parseFloat(e.target.value) })} className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-cyan-500" />
                </div>
              </div>
            </div>

            {/* TERRAIN INTELLIGENCE */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
              <h2 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Map size={12} className="text-emerald-600" /> Terrain Matrix
              </h2>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1 font-medium text-slate-600">
                    <span>Slope Angle</span>
                    <span className="font-bold text-slate-800">{scenario.slope}° <span className="text-emerald-600 ml-1">({getLabel(scenario.slope, 'slope')})</span></span>
                  </div>
                  <input type="range" name="slope" min="0" max="10" step="0.5" value={scenario.slope} onChange={(e) => setScenario({ ...scenario, slope: parseFloat(e.target.value) })} className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-emerald-500" />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1 font-medium text-slate-600">
                    <span>Soil Permeability</span>
                    <span className="font-bold text-slate-800">{scenario.permeability}% <span className="text-amber-600 ml-1">({getLabel(scenario.permeability, 'perm')})</span></span>
                  </div>
                  <input type="range" name="permeability" min="0" max="100" value={scenario.permeability} onChange={(e) => setScenario({ ...scenario, permeability: parseFloat(e.target.value) })} className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-amber-500" />
                </div>
              </div>
            </div>

            {/* MITIGATION ACTIONS */}
            <div className="bg-slate-900 rounded-2xl p-4 shadow-lg border border-slate-800 text-white relative overflow-hidden">
              <h2 className="text-[10px] font-bold uppercase tracking-widest mb-3 flex items-center gap-2 text-slate-400">
                <GitMerge size={12} className="text-indigo-400" /> Mitigation Protocol
              </h2>
              <div className="space-y-2.5 relative z-10">
                <button onClick={() => setActions(p => ({...p, deployPumps: !p.deployPumps}))} className={`w-full flex items-center justify-between p-2.5 rounded-lg border transition-all ${actions.deployPumps ? 'bg-indigo-600 border-indigo-500 shadow-inner' : 'bg-slate-800 border-slate-700 hover:bg-slate-700'}`}>
                  <span className="text-xs font-medium flex items-center gap-2"><Zap size={14}/> Deploy Pumps</span>
                  <div className={`w-3.5 h-3.5 rounded-full border-2 ${actions.deployPumps ? 'border-white bg-white' : 'border-slate-500'}`}></div>
                </button>
                <button onClick={() => setActions(p => ({...p, clearWaste: !p.clearWaste}))} className={`w-full flex items-center justify-between p-2.5 rounded-lg border transition-all ${actions.clearWaste ? 'bg-emerald-600 border-emerald-500 shadow-inner' : 'bg-slate-800 border-slate-700 hover:bg-slate-700'}`}>
                  <span className="text-xs font-medium flex items-center gap-2"><Trash2 size={14}/> Clear Waste</span>
                  <div className={`w-3.5 h-3.5 rounded-full border-2 ${actions.clearWaste ? 'border-white bg-white' : 'border-slate-500'}`}></div>
                </button>
              </div>

              <button 
                  onClick={handleSimulate} disabled={loading}
                  className="w-full mt-4 bg-white text-slate-900 hover:bg-slate-100 font-bold py-3 text-sm rounded-lg transition-all shadow-md flex justify-center items-center gap-2 disabled:opacity-90 disabled:cursor-not-allowed relative z-10"
                >
                  {loading ? (
                    <div className="flex items-center gap-2 font-mono text-[10px] text-indigo-700 tracking-wider">
                      <Activity size={14} className="animate-spin" /> {loadingMessages[loadingStep].toUpperCase()}
                    </div>
                  ) : (
                    <><Sparkles size={16} className="text-indigo-600" /> INIT SIMULATION</>
                  )}
              </button>
            </div>

            {/* HISTORY LOG */}
            {history.length > 1 && (
              <div className="bg-slate-100/50 rounded-xl p-3 border border-slate-200">
                <div className="flex justify-between items-center mb-2">
                  <h3 className="text-[9px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5"><History size={10}/> State History</h3>
                  <button onClick={() => handleSimulate(null, "Explain exactly why the risk score changed compared to my last simulation run.")} className="text-[8px] font-bold uppercase tracking-wider text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                    <MessageSquare size={10}/> Explain Change
                  </button>
                </div>
                <div className="space-y-1.5">
                  {history.slice(-3).reverse().map((h, i) => (
                    <div key={i} className="flex items-center justify-between text-[10px] bg-white px-2 py-1.5 rounded shadow-sm border border-slate-100">
                      <span className="text-slate-500 font-mono">RUN_{h.run}</span>
                      <span className={`font-bold ${h.score > 75 ? 'text-rose-600' : h.score > 50 ? 'text-orange-500' : 'text-emerald-600'}`}>R:{h.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>

          {/* ---------------- CENTER COLUMN: AI COMMAND & INSIGHTS ---------------- */}
          <div className="lg:col-span-6 space-y-4 flex flex-col">
            
            {/* ENGINEERING PANEL */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 transition-all flex flex-col relative flex-1 overflow-hidden">
              
              <div className="flex flex-wrap justify-between items-center gap-2 px-6 py-4 border-b border-slate-100 bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-2">
                    <LayoutDashboard size={14} className="text-indigo-500"/> Runoff &amp; infrastructure
                  </h3>
                  <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded ${uiSystemMode === 'COLLAPSE' || uiSystemMode === 'CRISIS' ? 'bg-rose-100 text-rose-700 animate-pulse' : 'bg-slate-200 text-slate-600'}`}>
                    {getPersonalityMessage(uiSystemMode)}
                  </span>
                </div>
                {riskDelta !== 0 && (
                  <span className={`flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${riskDelta > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {riskDelta > 0 ? <TrendingUp size={10}/> : <TrendingDown size={10}/>} {Math.abs(riskDelta)} pts vs last run
                  </span>
                )}
              </div>

              {error && (
                <div className="bg-rose-50 text-rose-700 px-4 py-2 text-xs font-medium flex items-center gap-2 border-b border-rose-100">
                  <AlertTriangle size={14} /> {error}
                </div>
              )}

              <div className={`p-6 transition-opacity duration-500 flex-1 overflow-y-auto space-y-5 ${loading ? 'opacity-40' : 'opacity-100'}`}>
                
                {intelligence.recommendations?.length > 0 && (
                  <div className="rounded-xl border border-emerald-700/40 bg-slate-800 p-4 shadow-md ring-1 ring-slate-700/60">
                    <h4 className="text-[9px] font-bold uppercase tracking-widest text-emerald-400 mb-1.5 flex items-center gap-1.5">
                      <ShieldCheck size={12}/> Primary directive
                    </h4>
                    <p className="text-sm font-bold text-slate-50 leading-snug">
                      {intelligence.recommendations[0].action}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-emerald-200/90 mt-2 uppercase tracking-wider">
                      <span>📍 {intelligence.recommendations[0].location}</span>
                      <span className="flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-200">⚡ {intelligence.recommendations[0].urgency}</span>
                    </div>
                  </div>
                )}

                <ForecastHydrograph
                  data={hydrographDataForChart}
                  demoLabel={hydroChartDemoLabel}
                />

                <div className="rounded-xl border border-slate-600 bg-slate-800/40 overflow-hidden ring-1 ring-slate-700/50">
                  <div className="border-b border-slate-700 bg-slate-800 px-3 py-2 text-[9px] font-bold uppercase tracking-widest text-slate-300">
                    At-risk infrastructure (Overpass × zone stress)
                  </div>
                  <div className="overflow-x-auto max-h-[220px] overflow-y-auto">
                    <table className="w-full text-left text-[10px]">
                      <thead className="sticky top-0 bg-slate-800 text-[8px] font-bold uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-2 py-1.5">Asset</th>
                          <th className="px-2 py-1.5">Type</th>
                          <th className="px-2 py-1.5">Zone</th>
                          <th className="px-2 py-1.5">River dist.</th>
                          <th className="px-2 py-1.5">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {infraDisplayRows.slice(0, 14).map((row) => (
                          <tr key={row.id} className="border-t border-slate-600/60 bg-white hover:bg-slate-50/90">
                            <td className="px-2 py-1.5 font-medium text-slate-800 max-w-[120px] truncate" title={row.name}>{row.name}</td>
                            <td className="px-2 py-1.5 text-slate-600">{row.type}</td>
                            <td className="px-2 py-1.5 text-slate-800" title={row.zone}>
                              <span className="font-medium">{displayZoneName(row.zone)}</span>
                              {/^cell_\d+$/i.test(String(row.zone)) && (
                                <span className="ml-1 font-mono text-[9px] text-slate-500">({row.zone})</span>
                              )}
                            </td>
                            <td className="px-2 py-1.5 text-slate-600">{row.distanceToRiverKm} km</td>
                            <td className="px-2 py-1.5">
                              {kpiEscalationActive ? (
                                <span className="font-mono text-[10px] font-extrabold text-rose-600 animate-pulse">{row.status}</span>
                              ) : (
                                <span className="font-mono font-bold text-slate-400">{row.status}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {!infraDisplayRows.length && (
                          <tr>
                            <td colSpan={5} className="px-3 py-4 text-center text-slate-500 italic">No infrastructure rows.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Agentic Command Terminal */}
              <div className="p-4 bg-slate-900 border-t border-slate-800">
                <div className="flex justify-between items-end mb-2">
                  <div className="text-[9px] text-slate-400 font-bold uppercase tracking-widest flex items-center gap-2">
                     Suggested: <span className="text-indigo-400 cursor-pointer hover:text-white transition-colors" onClick={() => setQuery("Simulate extreme rainfall in Dwarka")}>"Simulate extreme rainfall"</span>
                  </div>
                </div>
                <form onSubmit={handleSimulate} className="flex items-center gap-2 bg-slate-800 p-1.5 rounded-xl border border-slate-700 focus-within:border-indigo-500 transition-colors shadow-inner">
                  <div className="flex items-center gap-1.5 pl-3 pr-2 text-[11px] font-mono font-bold text-indigo-400 select-none">
                    <Terminal size={12}/> twin@city:~#
                  </div>
                  <input 
                    type="text"
                    placeholder='Enter system override...'
                    className="flex-1 bg-transparent border-none outline-none text-white placeholder:text-slate-500 text-sm py-2 font-mono"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <button type="submit" disabled={loading} className="bg-indigo-600 text-white hover:bg-indigo-500 p-2.5 rounded-lg transition-all disabled:opacity-50 shrink-0">
                    <Send size={14} />
                  </button>
                </form>
              </div>
            </div>

            {/* INSIGHT CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {intelligence.insights.map((insight, idx) => {
                const bgColors = {
                  low: "bg-emerald-50 border-emerald-200 text-emerald-800",
                  medium: "bg-amber-50 border-amber-200 text-amber-800",
                  high: "bg-orange-50 border-orange-200 text-orange-800",
                  critical: "bg-rose-50 border-rose-200 text-rose-800"
                };
                return (
                  <div key={idx} className={`rounded-xl p-3 border bg-white ${bgColors[insight.severity]} shadow-sm hover:shadow-md transition-shadow`}>
                    <h3 className="text-[9px] font-bold uppercase tracking-widest opacity-80 mb-1 flex items-center gap-1.5">
                      {iconMap[insight.title]} {insight.title}
                    </h3>
                    <div className="text-base font-black mb-1 leading-none">{insight.value}</div>
                    <p className="text-[10px] opacity-80 leading-snug">{insight.desc}</p>
                  </div>
                );
              })}
            </div>
            
          </div>

          {/* ---------------- RIGHT COLUMN: MAP & TIMELINE ---------------- */}
          <div className="lg:col-span-3 space-y-4">

            {/* TIME-TO-FAILURE WIDGET */}
            <div className={`rounded-2xl p-4 border shadow-sm relative overflow-hidden ${uiSystemMode === 'COLLAPSE' ? 'bg-rose-600 border-rose-700 text-white shadow-rose-500/30' : uiSystemMode === 'CRISIS' ? 'bg-orange-500 border-orange-600 text-white shadow-orange-500/30' : 'bg-slate-900 border-slate-800 text-white'}`}>
               <div className="flex items-center justify-between mb-1">
                 <h3 className="text-[10px] font-bold uppercase tracking-widest opacity-80 flex items-center gap-1.5">
                   <Timer size={12}/> Est. Critical Failure
                 </h3>
                 {uiSystemMode !== 'NORMAL' && <div className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></div>}
               </div>
               <div className={`text-3xl font-black tracking-tighter ${uiSystemMode === 'CRISIS' || uiSystemMode === 'COLLAPSE' ? 'animate-pulse' : ''}`}>
                 {intelligence.timeToFailure}
               </div>
            </div>
            
            {/* GIS — GeoJSON + infrastructure */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 relative group flex flex-col">
               <div className="flex justify-between items-center mb-3">
                 <h2 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                   Live GIS — zones &amp; assets
                 </h2>
                 <span className="text-[8px] font-bold text-slate-400 uppercase bg-slate-100 px-1.5 py-0.5 rounded">Click polygon</span>
               </div>
              
              <div className="relative mb-3 w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-900 [&_.leaflet-container]:h-[320px] [&_.leaflet-container]:w-full [&_.leaflet-container]:rounded-xl">
                <DelhiLeafletMap
                  wardGeojson={DELHI_WARD_ZONES_GEOJSON}
                  zoneRisks={wardZoneRisksDisplay}
                  infrastructureAtRisk={infraDisplayRows}
                  onZoneSelect={handleMapClick}
                  citizenReportActive={citizenReportActive}
                  citizenReportPoint={
                    citizenReportActive
                      ? { id: 'citizen-dwarka-drain', lat: DWARKA_CITIZEN_POINT.lat, lng: DWARKA_CITIZEN_POINT.lng }
                      : null
                  }
                />
              </div>

              {/* Map Legend */}
              <div className="mb-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
                <span className="flex items-center gap-1"><div className="w-2 h-2 bg-rose-500 rounded-sm"></div> &gt;80</span>
                <span className="flex items-center gap-1"><div className="w-2 h-2 bg-amber-500 rounded-sm"></div> &gt;50</span>
                <span className="flex items-center gap-1"><div className="w-2 h-2 bg-emerald-400 rounded-sm"></div> else</span>
              </div>

              {/* Multi-Zone Comparison — same four wards as map polygons */}
              {wardZoneRisksDisplay.length > 0 && (
                <div className="bg-slate-50 rounded-lg p-2 border border-slate-100">
                  <h4 className="text-[8px] font-bold uppercase text-slate-400 tracking-widest mb-1.5 px-1">Zone Diagnostics</h4>
                  <div className="space-y-1">
                    {[...wardZoneRisksDisplay].sort((a, b) => b.score - a.score).map((z, i) => (
                      <div key={`${z.zone}-${i}`} className="flex justify-between items-center gap-2 text-[10px] px-2 py-1 bg-white rounded shadow-sm border border-slate-100">
                        <span className="min-w-0 font-medium text-slate-700" title={z.zone}>
                          <span className="block truncate">{z.zone}</span>
                        </span>
                        <span className={`font-bold font-mono ${z.score > 80 ? 'text-rose-600' : z.score > 50 ? 'text-amber-600' : 'text-emerald-600'}`}>{z.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* TIME EVOLUTION SCRUBBER & TIMELINE */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex flex-col h-[280px]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                  <Clock size={12} className="text-indigo-500" /> Event Evolution
                </h2>
                <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                  {intelligence.timeline[timeStep]?.time}
                </span>
              </div>
              
              {/* Scrub Slider */}
              <div className="mb-4">
                <input 
                  type="range" 
                  min="0" 
                  max={intelligence.timeline.length - 1}
                  value={timeStep}
                  onChange={(e) => setTimeStep(parseInt(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-500" 
                />
                <div className="flex justify-between text-[8px] font-bold text-slate-400 uppercase mt-1">
                  <span>Now</span>
                  <span>Future</span>
                </div>
              </div>

              {/* Highlighted Timeline Event */}
              <div className="flex-1 overflow-y-auto space-y-0 relative before:absolute before:inset-0 before:ml-2 before:h-full before:w-0.5 before:bg-slate-100 pr-1">
                {intelligence.timeline.map((item, idx) => {
                  const isActive = idx === timeStep;
                  return (
                    <div key={idx} className={`relative flex items-start gap-3 pb-3 last:pb-0 transition-all duration-300 ${isActive ? 'opacity-100 scale-100' : 'opacity-40 scale-95'}`}>
                      <div className={`w-4 h-4 rounded-full border-[3px] shadow-sm z-10 shrink-0 mt-0.5 transition-colors ${isActive ? 'border-indigo-100' : 'border-white'} ${item.level === 'collapse' ? 'bg-rose-500' : item.level === 'critical' ? 'bg-orange-500' : item.level === 'warning' ? 'bg-amber-400' : 'bg-emerald-400'}`}></div>
                      <div className={`flex-1 rounded-lg p-2.5 border transition-all ${isActive ? 'shadow-md border-indigo-200 bg-indigo-50/30' : 'shadow-sm border-slate-100 bg-slate-50'}`}>
                        <div className={`font-bold text-[10px] mb-0.5 ${isActive ? 'text-indigo-700' : 'text-slate-500'}`}>{item.time}</div>
                        <p className={`text-[11px] leading-snug ${isActive ? 'text-slate-800 font-medium' : 'text-slate-500'}`}>{item.event}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            
          </div>
        </main>
        
        {/* SYSTEM STATUS FOOTER */}
        <div className="fixed bottom-2 right-4 text-[9px] font-bold tracking-widest uppercase text-slate-400/80 z-50 pointer-events-none drop-shadow-sm">
          FloodX AI Core v1.0 • Live Simulation • Delhi Model
        </div>
      </div>
    </>
  );
}