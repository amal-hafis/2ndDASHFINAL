from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import json
import math
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

# Yamuna-adjacent grid (GloFAS ~5 km: tune ±0.05° if needed)
YAMUNA_FLOOD_LAT = 28.63
YAMUNA_FLOOD_LON = 77.24

DELHI_EVENT_BBOX = {"min_lat": 28.40, "max_lat": 28.85, "min_lon": 76.85, "max_lon": 77.65}

EONET_URL = "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=80"
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
OPENTOPO_URL = "https://api.opentopodata.org/v1/srtm90m"

app = FastAPI()

# ✅ Allow frontend (React) to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # change to your frontend URL later
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 🗺️ Load GeoJSON using path relative to this file
GEOJSON_PATH = Path(__file__).resolve().parent / "flood_zones_realistic-1.geojson"
with GEOJSON_PATH.open(encoding="utf-8") as f:
    geo_data = json.load(f)


# -----------------------------------
# 🗺️ GET ALL ZONES (GeoJSON)
# -----------------------------------
@app.get("/zones")
def get_zones():
    return geo_data


# -----------------------------------
# 🧠 HYBRID FLOOD RISK ENGINE
# -----------------------------------
def calculate_risk(data):
    rainfall = data.get("rainfall", 0)
    waste = data.get("waste", 0)
    capacity = data.get("capacity", 100)
    slope = data.get("slope", 3)
    permeability = data.get("permeability", 50)
    integrity = data.get("structuralIntegrity", 80)
    blockage = data.get("chronicBlockageIndex", 50)

    # 🔥 Base model (same logic as your frontend)
    risk = (
        rainfall * 0.25 +
        waste * 0.15 +
        (100 - capacity) * 0.20 +
        (100 - permeability) * 0.15 +
        (100 - integrity) * 0.10 +
        blockage * 0.15
    )

    # ⚡ Non-linear effects
    if slope < 1.5:
        risk += 15
    elif slope > 5:
        risk -= 10

    if rainfall > 180:
        risk *= 1.4

    return max(0, min(100, round(risk)))


# -----------------------------------
# 🌊 PREDICT FLOOD (GLOBAL)
# -----------------------------------
@app.post("/predict")
def predict(data: dict):
    risk_score = calculate_risk(data)
    y_status = data.get("yamunaHydrologyStatus") or "NORMAL"
    if y_status == "CRISIS":
        risk_score = min(100, risk_score + 12)
    elif y_status == "ELEVATED":
        risk_score = min(100, risk_score + 6)

    return {
        "cityRiskScore": risk_score,
        "systemMode": (
            "COLLAPSE" if risk_score > 85 else
            "CRISIS" if risk_score > 70 else
            "STRESS" if risk_score > 50 else
            "NORMAL"
        )
    }


# Named zones + GeoJSON cell indices (when properties.name missing)
YAMUNA_BOOST_ZONES = frozenset({"ITO", "South Ex"})


def build_zone_risk_list(data: dict):
    zones = geo_data["features"]
    y_status = data.get("yamunaHydrologyStatus") or "NORMAL"
    if y_status == "CRISIS":
        _river_boost = 15
    elif y_status == "ELEVATED":
        _river_boost = 8
    else:
        _river_boost = 0

    results = []
    for idx, zone in enumerate(zones):
        name = zone["properties"].get("name") or f"cell_{idx}"
        geom = zone.get("geometry") or {}
        coords = geom.get("coordinates") or []
        lon_vals, lat_vals = [], []
        for ring in coords:
            for c in ring:
                lon_vals.append(c[0])
                lat_vals.append(c[1])
        centroid_lon = sum(lon_vals) / len(lon_vals) if lon_vals else 77.2
        centroid_lat = sum(lat_vals) / len(lat_vals) if lat_vals else 28.65
        yamuna_corridor = centroid_lon >= 77.12 and 28.55 <= centroid_lat <= 28.72

        zone_data = {
            **data,
            "slope": data.get("slope", 3),
            "permeability": data.get("permeability", 50),
        }

        score = calculate_risk(zone_data)
        if _river_boost and (name in YAMUNA_BOOST_ZONES or yamuna_corridor):
            score = min(100, score + _river_boost)

        results.append({
            "zone": name,
            "score": score,
            "centroidLon": round(centroid_lon, 5),
            "centroidLat": round(centroid_lat, 5),
        })
    return results


def point_in_polygon(lon: float, lat: float, polygon_coords) -> bool:
    ring = polygon_coords[0]
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        intersect = ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / (yj - yi + 1e-9) + xi
        )
        if intersect:
            inside = not inside
        j = i
    return inside


def cell_index_for_point(lon: float, lat: float):
    for idx, feat in enumerate(geo_data["features"]):
        g = feat.get("geometry") or {}
        if g.get("type") == "Polygon":
            coords = g.get("coordinates") or []
            if coords and point_in_polygon(lon, lat, coords):
                return idx
    return None


def enrich_infrastructure(infra_list, zone_scores_map: dict):
    out = []
    y0, x0 = YAMUNA_FLOOD_LAT, YAMUNA_FLOOD_LON
    for item in infra_list:
        if item.get("category") not in ("hospital", "substation"):
            continue
        lat, lon = item["latitude"], item["longitude"]
        idx = cell_index_for_point(lon, lat)
        zone_key = f"cell_{idx}" if idx is not None else "NCR"
        zscore = zone_scores_map.get(zone_key, 0)
        dy = (lat - y0) * 111.0
        dx = (lon - x0) * 85.0
        dist_km = round((dy * dy + dx * dx) ** 0.5, 2)
        if zscore >= 75:
            status = "EVAC PREP" if item["category"] == "hospital" else "SHUTDOWN"
        elif zscore >= 55:
            status = "ALERT"
        else:
            status = "MONITOR"
        type_label = "Hospital" if item["category"] == "hospital" else "Substation"
        out.append({
            **item,
            "type": type_label,
            "zone": zone_key,
            "distanceToRiverKm": dist_km,
            "zoneStress": zscore,
            "status": status,
        })
    return out


# -----------------------------------
# 🗺️ ZONE-WISE RISK (IMPORTANT)
# -----------------------------------
@app.post("/zone-risks")
def zone_risks(data: dict):
    return {"zoneRisks": build_zone_risk_list(data)}


# -----------------------------------
# 🌊 GloFAS river discharge (Open-Meteo Flood API)
# -----------------------------------
def fetch_yamuna_discharge():
    try:
        params = urlencode({
            "latitude": YAMUNA_FLOOD_LAT,
            "longitude": YAMUNA_FLOOD_LON,
            "daily": "river_discharge",
            "forecast_days": 7,
            "past_days": 3,
        })
        url = f"https://flood-api.open-meteo.com/v1/flood?{params}"
        with urlopen(url, timeout=15) as response:
            payload = json.loads(response.read().decode("utf-8"))
        daily = payload.get("daily") or {}
        times = daily.get("time") or []
        values = daily.get("river_discharge") or []
        if not values:
            return None
        # Use latest available as "current" slice
        idx = -1
        current = values[idx]
        mx = max(v for v in values if v is not None)
        recent = [v for v in values[-10:] if v is not None]
        baseline = min(recent) if recent else current
        ratio = (current / baseline) if baseline and baseline > 0 else 1.0

        if current >= 12000 or ratio >= 2.2:
            status = "CRISIS"
        elif current >= 6000 or ratio >= 1.6:
            status = "ELEVATED"
        else:
            status = "NORMAL"

        return {
            "latitude": payload.get("latitude"),
            "longitude": payload.get("longitude"),
            "unit": (payload.get("daily_units") or {}).get("river_discharge", "m³/s"),
            "todayDischargeM3s": round(current, 1),
            "maxForecast7dM3s": round(mx, 1),
            "yamunaHydrologyStatus": status,
            "yamunaDangerLevelM3s": 6000.0,
            "yamunaCriticalLevelM3s": 12000.0,
            "forecastDates": times[-7:],
            "forecastDischarge": [round(v, 2) for v in values[-7:]],
        }
    except (URLError, HTTPError, TimeoutError, json.JSONDecodeError, KeyError, ValueError):
        return None


# -----------------------------------
# 🛰️ NASA EONET — events near Delhi
# -----------------------------------
def _point_in_delhi(lat: float, lon: float) -> bool:
    b = DELHI_EVENT_BBOX
    return b["min_lat"] <= lat <= b["max_lat"] and b["min_lon"] <= lon <= b["max_lon"]


def fetch_eonet_delhi_events():
    try:
        with urlopen(EONET_URL, timeout=12) as response:
            data = json.loads(response.read().decode("utf-8"))
    except (URLError, HTTPError, TimeoutError, json.JSONDecodeError):
        return []

    out = []
    for ev in data.get("events") or []:
        title = ev.get("title", "Event")
        categories = [c.get("title", "") for c in (ev.get("categories") or [])]
        geom = ev.get("geometry") or []
        if not geom:
            continue
        last = geom[-1]
        coords = last.get("coordinates")
        if not coords:
            continue
        # GeoJSON can be Point [lon,lat] or Polygon
        lat = lon = None
        if isinstance(coords[0], (int, float)):
            lon, lat = coords[0], coords[1]
        elif coords and isinstance(coords[0], list) and isinstance(coords[0][0], (int, float)):
            lon, lat = coords[0][0], coords[0][1]
        if lat is None or not _point_in_delhi(lat, lon):
            continue
        out.append({
            "id": ev.get("id"),
            "title": title,
            "categories": categories,
            "date": last.get("date"),
            "latitude": lat,
            "longitude": lon,
        })
        if len(out) >= 8:
            break
    return out


# -----------------------------------
# 🗺️ Overpass — hospitals & substations (Delhi bbox)
# -----------------------------------
def fetch_overpass_critical_infrastructure():
    query = """
    [out:json][timeout:25];
    (
      node["amenity"="hospital"](28.45,77.05,28.75,77.40);
      node["healthcare"="hospital"](28.45,77.05,28.75,77.40);
      node["power"="substation"](28.45,77.05,28.75,77.40);
    );
    out body 18;
    """
    try:
        req = Request(
            OVERPASS_URL,
            data=query.encode("utf-8"),
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        with urlopen(req, timeout=25) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (URLError, HTTPError, TimeoutError, json.JSONDecodeError):
        return []

    items = []
    for el in (payload.get("elements") or [])[:18]:
        tags = el.get("tags") or {}
        name = tags.get("name") or tags.get("operator") or "Unnamed facility"
        lat = el.get("lat")
        lon = el.get("lon")
        if lat is None or lon is None:
            continue
        if tags.get("amenity") == "hospital" or tags.get("healthcare") == "hospital":
            cat = "hospital"
        elif tags.get("power") == "substation":
            cat = "substation"
        else:
            cat = "other"
        items.append({
            "id": el.get("id"),
            "name": name,
            "category": cat,
            "latitude": lat,
            "longitude": lon,
        })
    return items


# -----------------------------------
# ⛰️ OpenTopoData — slope estimate between two Delhi points
# -----------------------------------
def fetch_delhi_topo_slope():
    try:
        locs = "28.6139,77.2090|28.6339,77.2090"
        url = f"{OPENTOPO_URL}?locations={locs}"
        with urlopen(url, timeout=10) as response:
            payload = json.loads(response.read().decode("utf-8"))
        results = payload.get("results") or []
        if len(results) < 2:
            return None
        e0 = results[0].get("elevation")
        e1 = results[1].get("elevation")
        if e0 is None or e1 is None:
            return None
        dlat_km = abs(28.6339 - 28.6139) * 111.0
        elev_diff = e1 - e0
        slope_rad = math.atan2(elev_diff, dlat_km * 1000.0)
        slope_deg = round(math.degrees(abs(slope_rad)), 2)
        slope_deg = max(0.5, min(8.0, slope_deg))
        return {
            "elevationM": round((e0 + e1) / 2, 1),
            "slopeEstimateDeg": slope_deg,
            "source": "SRTM 90m (OpenTopoData)",
        }
    except (URLError, HTTPError, TimeoutError, json.JSONDecodeError, KeyError, ValueError):
        return None


# -----------------------------------
# 🌦️ LIVE WEATHER (OPEN-METEO, no key)
# -----------------------------------
@app.get("/weather/current")
def current_weather(latitude: float = 28.6139, longitude: float = 77.2090):
    params = urlencode({
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m",
        "timezone": "auto"
    })
    url = f"https://api.open-meteo.com/v1/forecast?{params}"

    with urlopen(url, timeout=12) as response:
        payload = json.loads(response.read().decode("utf-8"))

    current = payload.get("current", {})
    # Convert current hourly rain into a dashboard-friendly rainfall scale.
    rainfall_mm = int(round((current.get("rain", 0) or 0) * 24))
    rainfall_mm = max(0, min(300, rainfall_mm))

    return {
        "latitude": latitude,
        "longitude": longitude,
        "temperatureC": current.get("temperature_2m"),
        "humidity": current.get("relative_humidity_2m"),
        "windSpeedKmh": current.get("wind_speed_10m"),
        "rainMmLastHour": current.get("rain", 0),
        "precipitationMmLastHour": current.get("precipitation", 0),
        "rainfallForModel": rainfall_mm,
        "time": current.get("time")
    }


# -----------------------------------
# 🌐 DELHI LIVE INPUTS (open-source only)
# -----------------------------------
@app.get("/delhi/live-inputs")
def delhi_live_inputs():
    latitude = 28.6139
    longitude = 77.2090

    weather_url = (
        "https://api.open-meteo.com/v1/forecast?"
        + urlencode({
            "latitude": latitude,
            "longitude": longitude,
            "current": "temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,pressure_msl,visibility",
            "hourly": "precipitation_probability,precipitation,soil_moisture_0_to_7cm",
            "forecast_days": 2,
            "timezone": "auto"
        })
    )
    air_url = (
        "https://air-quality-api.open-meteo.com/v1/air-quality?"
        + urlencode({
            "latitude": latitude,
            "longitude": longitude,
            "current": "pm2_5,pm10,us_aqi",
            "timezone": "auto"
        })
    )

    with urlopen(weather_url, timeout=12) as response:
        weather_payload = json.loads(response.read().decode("utf-8"))
    with urlopen(air_url, timeout=12) as response:
        air_payload = json.loads(response.read().decode("utf-8"))

    current_weather_data = weather_payload.get("current", {})
    hourly = weather_payload.get("hourly", {})
    precip_prob = hourly.get("precipitation_probability", [])
    hourly_precip = hourly.get("precipitation", [])
    rain_last_hour = current_weather_data.get("rain", 0) or 0
    humidity = current_weather_data.get("relative_humidity_2m", 0) or 0
    wind_speed = current_weather_data.get("wind_speed_10m", 0) or 0
    temperature = current_weather_data.get("temperature_2m", 30) or 30
    max_precip_prob = max(precip_prob[:6]) if precip_prob else 0
    total_rain_next_24h = round(sum(hourly_precip[:24]), 1) if hourly_precip else 0
    hourly_soil = hourly.get("soil_moisture_0_to_7cm") or []
    soil_moisture_m3m3 = round(hourly_soil[0], 3) if hourly_soil and hourly_soil[0] is not None else None

    # Convert open data into simulator sliders (0-100 / specific ranges).
    rainfall_for_model = max(0, min(300, int(round(rain_last_hour * 24))))
    capacity_for_model = max(10, min(100, int(round(100 - (max_precip_prob * 0.6)))))
    permeability_for_model = max(10, min(95, int(round(80 - (humidity * 0.5)))))
    waste_for_model = max(20, min(95, int(round(40 + (max_precip_prob * 0.4)))))
    structural_integrity_for_model = max(30, min(95, int(round(88 - (temperature - 25) * 1.5))))
    blockage_index_for_model = max(20, min(95, int(round(45 + (rainfall_for_model * 0.12)))))

    yamuna_data = fetch_yamuna_discharge()
    eonet_events = fetch_eonet_delhi_events()
    critical_infrastructure = fetch_overpass_critical_infrastructure()
    terrain_topo = fetch_delhi_topo_slope()

    yamuna_status = (yamuna_data or {}).get("yamunaHydrologyStatus", "NORMAL")
    seed_slope = round(terrain_topo["slopeEstimateDeg"], 1) if terrain_topo else 2.5

    air_current = air_payload.get("current", {})
    aqi = air_current.get("us_aqi")
    aqi = int(aqi) if aqi is not None else None

    if aqi is None:
        air_quality_band = "UNKNOWN"
    elif aqi <= 50:
        air_quality_band = "GOOD"
    elif aqi <= 100:
        air_quality_band = "MODERATE"
    elif aqi <= 150:
        air_quality_band = "UNHEALTHY_SENSITIVE"
    elif aqi <= 200:
        air_quality_band = "UNHEALTHY"
    elif aqi <= 300:
        air_quality_band = "VERY_UNHEALTHY"
    else:
        air_quality_band = "HAZARDOUS"

    # Rough urban flash-flood pressure index (0-100), Delhi oriented.
    pressure_index = int(round(
        (rainfall_for_model * 0.35)
        + (max_precip_prob * 0.20)
        + ((100 - capacity_for_model) * 0.20)
        + (blockage_index_for_model * 0.15)
        + ((aqi or 100) * 0.10)
    ))
    if yamuna_status == "CRISIS":
        pressure_index += 18
    elif yamuna_status == "ELEVATED":
        pressure_index += 9
    pressure_index = max(0, min(100, pressure_index))

    hourly_times = hourly.get("time") or []
    hourly_precip_list = hourly.get("precipitation") or []
    river_ramp = 18 if yamuna_status == "CRISIS" else 9 if yamuna_status == "ELEVATED" else 0
    cum_rain = 0.0
    hourly_forecast = []
    for h in range(13):
        raw = hourly_precip_list[h] if h < len(hourly_precip_list) else None
        r = float(raw) if raw is not None else 0.0
        cum_rain += r
        stress = (
            pressure_index * 0.28
            + min(52, cum_rain * 2.0)
            + min(28, r * 9.0)
            + river_ramp * (h / 12.0)
        )
        stress = min(100.0, round(stress, 1))
        ht = hourly_times[h] if h < len(hourly_times) else ""
        hour_label = ht[11:16] if isinstance(ht, str) and len(ht) >= 16 else f"T+{h}h"
        hourly_forecast.append({
            "hour": hour_label,
            "rainfallMm": round(r, 2),
            "systemStress": stress,
        })

    sim_payload = {
        "rainfall": rainfall_for_model,
        "waste": waste_for_model,
        "capacity": capacity_for_model,
        "slope": seed_slope,
        "permeability": permeability_for_model,
        "structuralIntegrity": structural_integrity_for_model,
        "chronicBlockageIndex": blockage_index_for_model,
        "yamunaHydrologyStatus": yamuna_status,
    }
    zone_list = build_zone_risk_list(sim_payload)
    zone_scores_map = {z["zone"]: z["score"] for z in zone_list}
    infrastructure_at_risk = enrich_infrastructure(critical_infrastructure, zone_scores_map)
    infrastructure_at_risk = sorted(
        infrastructure_at_risk,
        key=lambda x: (-x.get("zoneStress", 0), x.get("distanceToRiverKm", 999)),
    )

    y_discharge = yamuna_data.get("todayDischargeM3s") if yamuna_data else None
    y_danger = float((yamuna_data or {}).get("yamunaDangerLevelM3s", 6000))
    y_crit = float((yamuna_data or {}).get("yamunaCriticalLevelM3s", 12000))

    live_alerts = []
    if pressure_index >= 75:
        live_alerts.append({"level": "critical", "title": "Flood Pressure Escalating", "desc": "Rapid runoff and drainage stress require immediate mitigation deployment."})
    elif pressure_index >= 55:
        live_alerts.append({"level": "warning", "title": "Elevated Flood Pressure", "desc": "Monitor vulnerable corridors and prepare pump teams for standby."})
    else:
        live_alerts.append({"level": "normal", "title": "Hydrology Stable", "desc": "No immediate hydrology escalation detected in live Delhi feed."})

    if max_precip_prob >= 70:
        live_alerts.append({"level": "warning", "title": "High Rain Probability", "desc": "Short-term forecast indicates high precipitation potential in next 6 hours."})
    if (aqi or 0) >= 150:
        live_alerts.append({"level": "warning", "title": "Air Quality Degraded", "desc": "Poor air quality can correlate with reduced street-level visibility and operational stress."})

    if yamuna_data:
        if yamuna_status == "CRISIS":
            live_alerts.insert(0, {
                "level": "critical",
                "title": "Yamuna discharge — CRISIS corridor",
                "desc": f"GloFAS grid discharge ~{yamuna_data.get('todayDischargeM3s')} m³/s (7d max {yamuna_data.get('maxForecast7dM3s')} m³/s). Elevate ITO / South Ex protocols.",
            })
        elif yamuna_status == "ELEVATED":
            live_alerts.insert(0, {
                "level": "warning",
                "title": "Yamuna discharge elevated",
                "desc": f"River discharge trending high ({yamuna_data.get('todayDischargeM3s')} m³/s). Monitor embankments and low-lying wards.",
            })

    for ev in eonet_events[:4]:
        cats = ", ".join(ev.get("categories") or [])
        live_alerts.insert(0, {
            "level": "warning",
            "title": f"NASA EONET — {ev.get('title', 'Event')}",
            "desc": f"Active event near Delhi bbox ({cats}). Cross-check with IMD warnings.",
        })

    timeline_feed = [
        {"time": "Now", "event": f"Observed rain {rain_last_hour}mm/h and AQI {(aqi if aqi is not None else 'N/A')} in Delhi.", "level": "warning" if pressure_index >= 55 else "normal"},
        {"time": "+3 hrs", "event": f"Precipitation probability peaks near {max_precip_prob}%. Drain stress at {100 - capacity_for_model}%.", "level": "critical" if max_precip_prob >= 75 else "warning"},
        {"time": "+12 hrs", "event": f"Projected cumulative rainfall ~{total_rain_next_24h}mm with runoff risk {int(round((100 - permeability_for_model) * 0.8))}%.", "level": "critical" if total_rain_next_24h >= 25 else "warning"},
        {"time": "+24 hrs", "event": "Rebalance mitigation assets based on observed zone anomalies and telemetry confidence trend.", "level": "normal"},
    ]

    if yamuna_data:
        timeline_feed.insert(1, {
            "time": "River",
            "event": (
                f"GloFAS (Open-Meteo Flood): Yamuna discharge ~{yamuna_data.get('todayDischargeM3s')} m³/s "
                f"(7d max {yamuna_data.get('maxForecast7dM3s')} m³/s). Status: {yamuna_status}."
            ),
            "level": "critical" if yamuna_status == "CRISIS" else "warning" if yamuna_status == "ELEVATED" else "normal",
        })

    action_recommendations = [
        {
            "action": "Pre-position mobile pumps near known low-slope corridors.",
            "location": "Dwarka / ITO",
            "urgency": "CRITICAL" if pressure_index >= 70 else "HIGH"
        },
        {
            "action": "Initiate preventive drain desilting and inlet trash removal.",
            "location": "Outer Ring and feeder roads",
            "urgency": "HIGH" if max_precip_prob >= 60 else "MEDIUM"
        },
        {
            "action": "Enable traffic diversion plan for flood-prone intersections.",
            "location": "Primary arterial junctions",
            "urgency": "MEDIUM"
        }
    ]

    return {
        "city": "Delhi",
        "coords": {"latitude": latitude, "longitude": longitude},
        "live": {
            "temperatureC": temperature,
            "humidity": humidity,
            "windSpeedKmh": wind_speed,
            "pressureMslHpa": current_weather_data.get("pressure_msl"),
            "visibilityM": current_weather_data.get("visibility"),
            "rainMmLastHour": rain_last_hour,
            "precipitationMmLastHour": current_weather_data.get("precipitation", 0),
            "maxPrecipProbabilityNext6H": max_precip_prob,
            "usAqi": aqi,
            "airQualityBand": air_quality_band,
            "totalRainNext24H": total_rain_next_24h,
            "urbanFloodPressureIndex": pressure_index,
            "soilMoistureM3m3": soil_moisture_m3m3,
            "yamunaDischargeM3s": y_discharge,
            "yamunaDangerLevel": y_danger,
            "yamunaCriticalLevelM3s": y_crit,
            "yamunaHydrologyStatus": yamuna_status,
            "hourlyForecast": hourly_forecast,
        },
        "infrastructureAtRisk": infrastructure_at_risk,
        "derived": {
            "drainStressPercent": 100 - capacity_for_model,
            "runoffRiskPercent": int(round((100 - permeability_for_model) * 0.8)),
            "blockageRiskPercent": blockage_index_for_model,
            "compositeConfidence": max(65, min(95, 100 - int(max_precip_prob * 0.2)))
        },
        "alerts": live_alerts,
        "liveTimeline": timeline_feed,
        "liveRecommendations": action_recommendations,
        "scenarioSeed": {
            "rainfall": rainfall_for_model,
            "waste": waste_for_model,
            "capacity": capacity_for_model,
            "slope": seed_slope,
            "permeability": permeability_for_model,
            "structuralIntegrity": structural_integrity_for_model,
            "chronicBlockageIndex": blockage_index_for_model,
            "yamunaHydrologyStatus": yamuna_status,
        }
    }


# -----------------------------------
# 🧪 HEALTH CHECK
# -----------------------------------
@app.get("/")
def root():
    return {"message": "FloodX Backend Running 🚀"}
