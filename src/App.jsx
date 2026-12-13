import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import {
  Building,
  Search,
  Navigation,
  MapPin,
  LocateFixed,
  Bus,
  Trees,
  Landmark,
  Toilet,
  Menu,
  X,
  Info,
  ChevronRight,
  Crosshair,
  Building2,
  CloudSun,
  Activity,
  ChevronDown,
  Compass,
  HeartHandshake
} from "lucide-react";

import GISMap from "./components/GISMap";
import "./dashboard-layout.css";

const places = [
  {
    id: "A",
    name: "Lallubhai Park",
    category: "Landmark",
    detail: "Main park landmark",
    mr: "लल्लुभाई पार्क"
  },
  {
    id: "B",
    name: "MTNL",
    category: "Landmark",
    detail: "MTNL landmark",
    mr: "एमटीएनएल"
  },
  {
    id: "C",
    name: "TATA Colony",
    category: "Landmark",
    detail: "TATA Colony",
    mr: "टाटा कॉलनी"
  },
  {
    id: "D",
    name: "Rajasthan Vidyarthi Griha",
    category: "Educational Institute",
    detail: "Student residence / institution",
    mr: "राजस्थान विद्यार्थी गृह"
  },
  {
    id: "E",
    name: "Madanlal Rajpuria Vidyarthi Griha",
    category: "Educational Institute",
    detail: "Student residence / institution",
    mr: "मदनलाल राजपुरिया विद्यार्थी गृह"
  },
  {
    id: "F",
    name: "ICICI Bank Apartment",
    category: "Landmark",
    detail: "ICICI Bank Apartment landmark",
    mr: "आयसीआयसीआय बँक अपार्टमेंट"
  },
  {
    id: "G",
    name: "Sardar Vallabhai Patel Garden",
    category: "Park / Playground",
    detail: "Garden / open space",
    mr: "सरदार वल्लभभाई पटेल उद्यान"
  },
  {
    id: "H",
    name: "Nirmaya Seva Foundation",
    category: "Landmark",
    detail: "Community service landmark",
    mr: "निर्मया सेवा फाउंडेशन"
  },
  {
    id: "BUS1",
    name: "Bus Stop — Swami Vivekanand Road",
    category: "Bus Stop",
    detail: "Bus stop shown on the information map",
    mr: "बस थांबा"
  },
  {
    id: "BUS2",
    name: "Bus Stop — Swami Vivekanand Road East",
    category: "Bus Stop",
    detail: "Bus stop shown on the information map",
    mr: "बस थांबा"
  },
  {
    id: "TOILET",
    name: "Public Toilet",
    category: "Public Toilet",
    detail: "Public toilet shown on the information map",
    mr: "सार्वजनिक स्वच्छतागृह"
  }
];

const categories = [
  { name: "Landmark", icon: Landmark, label: "Landmark" },
  { name: "Park / Playground", icon: Trees, label: "Park / Playground" },
  { name: "Bus Stop", icon: Bus, label: "Bus Stop" },
  { name: "Public Toilet", icon: Toilet, label: "Public Toilet" }
];

const categoryLabels = {
  Landmark: "महत्त्वाचे ठिकाण",
  "Park / Playground": "उद्यान / खेळाचे मैदान",
  "Bus Stop": "बस थांबा",
  "Educational Institute": "शैक्षणिक संस्था",
  "Public Toilet": "सार्वजनिक स्वच्छतागृह",
  "GIS Building": "इमारत"
};

function App() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All places");
  const [selected, setSelected] = useState(null);

  const [gisPlaces, setGisPlaces] = useState([]);
  const [directoryPlaces, setDirectoryPlaces] = useState(places);
  const [gisLoading, setGisLoading] = useState(true);

  const [language, setLanguage] = useState("EN");
  const [mobilePanel, setMobilePanel] = useState(false);
  const [notice, setNotice] = useState("");
  const [airQuality, setAirQuality] = useState({
    aqi: null,
    temperature: null,
    pm25: null,
    pm10: null,
    status: "Loading air quality..."
  });

  // Live AQI and temperature for Lallubhai Park, Mumbai.
  useEffect(() => {
    let cancelled = false;

    async function loadAirQuality() {
      try {
        const latitude = 19.111419;
        const longitude = 72.843939;

        const [airResponse, weatherResponse] = await Promise.all([
          fetch(
            `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=us_aqi,pm2_5,pm10`
          ),
          fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m`
          )
        ]);

        if (!airResponse.ok || !weatherResponse.ok) {
          throw new Error("Live air quality data is unavailable");
        }

        const airJson = await airResponse.json();
        const weatherJson = await weatherResponse.json();
        const currentAir = airJson.current || {};
        const aqi = Number.isFinite(currentAir.us_aqi)
          ? Math.round(currentAir.us_aqi)
          : null;

        let status = "Unavailable";
        if (aqi !== null) {
          if (aqi <= 50) status = "Good";
          else if (aqi <= 100) status = "Moderate";
          else if (aqi <= 150) status = "Unhealthy for sensitive groups";
          else if (aqi <= 200) status = "Unhealthy";
          else if (aqi <= 300) status = "Very unhealthy";
          else status = "Hazardous";
        }

        if (!cancelled) {
          setAirQuality({
            aqi,
            temperature: weatherJson.current?.temperature_2m ?? null,
            pm25: currentAir.pm2_5 ?? null,
            pm10: currentAir.pm10 ?? null,
            status
          });
        }
      } catch (error) {
        console.error("AQI loading error:", error);
        if (!cancelled) {
          setAirQuality((previous) => ({
            ...previous,
            status: "Live data unavailable"
          }));
        }
      }
    }

    loadAirQuality();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load building and open-space GIS features, then connect verified directory places.
  useEffect(() => {
    let cancelled = false;

    const normalizeName = (value) =>
      String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "");

    const getFeatureName = (feature) => {
      const p = feature?.properties || {};
      const value =
        p.BLDG_NAME ??
        p.bldg_namee ??
        p.bldg_name ??
        p.building_name ??
        p.buildingName ??
        p.Building_Name ??
        p.Name ??
        p.name ??
        p.NAME;

      return value == null ? "" : String(value).trim();
    };

    // BMC reference-board directory (public names/numbers). Blank entries are intentionally blank.
const BMC_BOARD_NAMES = {
  "01": "Sir Shapoorjee B. Colony",
  "02": "Viral Apartment",
  "03": "Labh Saaphire",
  "04": "Jamuna Apartment",
  "05/06": "DLH Plaza",
  "07": "Jay Yashwant Nagar Society",
  "08": "Sagar Avenue",
  "09": "Reshmi",
  "10": "Krishnakunj",
  "11": "Vivan Homes",
  "12": "Platinum Park",
  "13": "Poruchesty",
  "14": "Shewasis",
  "15": "Skyvue (Bhailal Bhavan Society)",
  "16": "Amrutkunj",
  "17": "Shreyas",
  "18": "Mesacon",
  "19": "Sohag Andheri",
  "20": "Om Joshi Apartment",
  "21": "Bakul",
  "22": "Yashodhan Boi",
  "23": "",
  "24": "56 Park Avenue",
  "25/26": "Navbahar Apartment",
  "27": "",
  "28": "",
  "29": "",
  "30": "Jijake Bhavan",
  "31": "Rushabh Ap. 2",
  "32": "Chandraprabha Sc. 2",
  "33": "Avishkar",
  "34": "Aparna Apartment",
  "35": "Sanghavi Villa",
  "36": "Sai Darshan",
  "37": "Lata Kunj",
  "38": "Dev Plaza",
  "39": "Parvati",
  "40": "Manisha Apt",
  "41": "Manisha Nx.",
  "42": "Yashomangal",
  "43": "",
  "44": "Abhishek Chs.",
  "45": "Garden Court Chs.",
  "46": "Janak Puri",
  "47": "Bharat Apt.",
  "48/49": "Dilnivaz Apt.",
  "50": "Vaikuntha",
  "51": "Navkar Poonam Chs.",
  "52": "Shree Chs.",
  "53": "Lalbunglow",
  "54": "Clover Park View",
  "55": "Phulwadi",
  "56": "Indrayani",
  "57": "",
  "58": "Swasti",
  "59": "Muktirag",
  "60": "Kalpavriksha Orion Society",
  "61": "Muktirag Bldg.",
  "62": "Silver Oak",
  "63": "Bhuimani Bhuvan",
  "64": "Ghar Mandir",
  "65": "Fair Heaven",
  "66": "Masrani Hospital",
  "67": "Usha Milan",
  "68": "Hotel Karl Residency",
  "69": "Hotel Park View",
  "70": "Park Darshan Society",
  "71": "Navkar Palace",
  "72": "Smita",
  "73": "Chanakya Puri",
  "74": "Krishna Shrav",
  "75": "Navkar Shatrunjay",
  "76": "Shrinath Bhavan",
  "77": "Basant Vihar",
  "78": "Pallav Apt.",
  "79": "Villa Kiara",
  "80": "Pallav Bunglow",
  "81": "Rukmini Niwas",
  "82": "Om Dham",
  "83": "Jeevan Dham",
  "84": "Elegance Sahajiv Chs.",
  "85": "Shanti Niketan",
  "86": "Sahyadri",
  "87": "Shivneri Chs.",
  "88": "Nav Kalpita Chs.",
  "89": "Tirath Apt.",
  "90": "Kamudben",
  "91": "Chandan Apt. C-wing",
  "92": "Chandan Apt.",
  "93": "Sai Jyote",
};

const BMC_GIS_NAME_OVERRIDES = {
  "muktirag": "59",
  "kalpvriksh orion society": "60",
  "muktirag building": "61",
  "sai jyote": "93"
};

async function loadGISPlaces() {
      try {
        const [buildingResponse, openResponse] = await Promise.all([
          fetch("/data/LP_Bldg_Numbered.geojson"),
          fetch("/data/LP_Open_spaces.geojson")
        ]);

        if (!buildingResponse.ok || !openResponse.ok) {
          throw new Error("Unable to load GIS building/open-space data.");
        }

        const [buildingGeoJSON, openGeoJSON] = await Promise.all([
          buildingResponse.json(),
          openResponse.json()
        ]);

        if (
          buildingGeoJSON.type !== "FeatureCollection" ||
          !Array.isArray(buildingGeoJSON.features) ||
          openGeoJSON.type !== "FeatureCollection" ||
          !Array.isArray(openGeoJSON.features)
        ) {
          throw new Error("Invalid GIS GeoJSON data.");
        }

        const buildingFeatures = buildingGeoJSON.features.filter(
          (feature) => feature?.geometry
        );
        const openFeatures = openGeoJSON.features.filter(
          (feature) => feature?.geometry
        );

        // Build directory entries from the official map labels.
        // MAP_NO is the public reference-board number. BLDG_NO is an internal
        // GIS attribute and can differ, so it must never be shown as the map number.
        const clean = (value) => {
          if (value === null || value === undefined) return "";
          const text = String(value).trim();
          return ["", "null", "undefined", "none", "n/a"].includes(text.toLowerCase())
            ? ""
            : text;
        };

        const groupedBuildings = new Map();

        buildingFeatures.forEach((feature) => {
          const properties = feature.properties || {};
          const rawMapLabel = clean(properties.MAP_LABEL ?? properties.map_label);
          const mapLabelMatch = rawMapLabel.match(/^([0-9]+(?:\/[0-9]+)*)\s+(.+)$/);
          const sourceName = clean(getFeatureName(feature));
          const normalizedSourceName = normalizeName(sourceName);
          let mapNo = clean(properties.MAP_NO ?? properties.map_no ?? properties.MAP_NUMBER ?? properties.map_number)
            || (mapLabelMatch ? mapLabelMatch[1] : "");

          // The BMC board says 59 is Muktirag, not Landmark Realty.
          // Do not publish the conflicting GIS label as a verified public number.
          if (mapNo === "59" && normalizedSourceName !== "muktirag") {
            mapNo = "";
          }

          // Assign a public number without MAP_NO only for exact, reviewed name matches.
          // Never substitute internal BLDG_NO for the BMC reference-board number.
          if (!mapNo && BMC_GIS_NAME_OVERRIDES[normalizedSourceName]) {
            mapNo = BMC_GIS_NAME_OVERRIDES[normalizedSourceName];
          }

          const mapLabelName = mapLabelMatch ? mapLabelMatch[2].trim() : "";
          const boardName = mapNo ? BMC_BOARD_NAMES[mapNo] : "";
          const actualName =
            (boardName && boardName.trim()) ||
            mapLabelName ||
            sourceName;

          // Do not invent names or public map numbers for blank source records.
          // Keep these polygons visible on the GIS layer, but out of the searchable directory.
          if (!actualName) return;

          const internalBuildingNo = clean(
            properties.BLDG_NO ??
            properties.bldg_no ??
            properties.building_no ??
            properties.Building_No
          );

          const normalizedName = normalizeName(actualName);
          const key = mapNo
            ? `MAP-${mapNo}`
            : `NAME-${normalizedName}-${internalBuildingNo}`;

          if (!groupedBuildings.has(key)) {
            groupedBuildings.set(key, {
              id: `GIS-${key}`,
              name: actualName,
              category: "GIS Building",
              mapNo: mapNo || "",
              buildingNo: mapNo || "",
              buildingNumber: mapNo || "",
              internalBuildingNo,
              aliases: [],
              features: [],
              names: new Set()
            });
          }

          const building = groupedBuildings.get(key);
          building.features.push(feature);
          building.names.add(actualName);
          building.aliases.push(
            ...[rawMapLabel, mapNo, actualName]
              .filter(Boolean)
              .map(String)
          );
        });

        const buildings = Array.from(groupedBuildings.values()).map((item) => ({
          id: item.id,
          name: Array.from(item.names).join(" / "),
          category: item.category,
          detail: item.mapNo
            ? `Reference-board No. ${item.mapNo}`
            : "Reference-board number not matched to a GIS footprint",
          mapNo: item.mapNo,
          buildingNo: item.mapNo || "",
          buildingNumber: item.mapNo || "",
          internalBuildingNo: item.internalBuildingNo,
          aliases: [...new Set(item.aliases)],
          feature: {
            type: "FeatureCollection",
            features: item.features
          }
        }));

        // Only attach locations that have a real matching feature in the supplied GIS files.
        const verifiedMatches = {
          A: { source: openFeatures, names: ["Lallubhai Park"] },
          B: { source: buildingFeatures, names: ["MTNL"] },
          C: { source: openFeatures, names: ["Tata Housing Colony"] },
          D: { source: buildingFeatures, names: ["Rajasthan Vidyarthi Griha"] },
          E: {
            source: buildingFeatures,
            names: [
              "Madanlaal Rajpariya Vidyarthi gruh",
              "Madanlal Rajpuria Vidyarthi Griha"
            ]
          },
          F: {
            source: buildingFeatures,
            names: ["ICICI Bank Appartments", "ICICI Bank Apartment"]
          }
        };

        const linkedDirectory = places.map((place) => {
          // Match Sardar Vallabhbhai Patel Garden to the public open-space
          // polygon containing the Google Maps reference point supplied by the user.
          if (place.id === "G") {
            const gardenReferencePoint = L.latLng(19.111419, 72.843939);
            const publicOpenSpaces = openFeatures.filter(
              (feature) =>
                String(feature.properties?.Landmark || "").toLowerCase() === "public"
            );

            const gardenFeature = publicOpenSpaces
              .map((feature) => {
                const bounds = L.geoJSON(feature).getBounds();
                return {
                  feature,
                  distance: bounds.isValid()
                    ? bounds.getCenter().distanceTo(gardenReferencePoint)
                    : Number.POSITIVE_INFINITY,
                  contains: bounds.isValid() && bounds.contains(gardenReferencePoint)
                };
              })
              .sort((a, b) => {
                if (a.contains !== b.contains) return a.contains ? -1 : 1;
                return a.distance - b.distance;
              })[0]?.feature;

            if (gardenFeature) {
              return {
                ...place,
                feature: {
                  ...gardenFeature,
                  properties: {
                    ...gardenFeature.properties,
                    Name: "Sardar Vallabhbhai Patel Garden",
                    displayName: "Sardar Vallabhbhai Patel Garden"
                  }
                },
                mapLocationAvailable: true,
                address: "Navpada, T E Colony, Andheri West, Mumbai, Maharashtra",
                detail: "Sardar Vallabhbhai Patel Garden"
              };
            }
          }

          // H is placed approximately from the BMC reference-board plan.
          // Do not enable navigation until its exact entrance is verified.
          if (place.id === "H") {
            return {
              ...place,
              feature: {
                type: "Feature",
                properties: {
                  name: "Nirmaya Seva Foundation",
                  locationSource: "Approximate position digitized from BMC reference map"
                },
                geometry: {
                  type: "Point",
                  coordinates: [72.8434174, 19.1109122]
                }
              },
              locationEstimated: true,
              mapLocationAvailable: true,
              detail: "Approximate map position — entrance needs verification"
            };
          }

          const match = verifiedMatches[place.id];
          if (!match) return place;

          const allowedNames = match.names.map(normalizeName);
          const feature = match.source.find((candidate) =>
            allowedNames.includes(normalizeName(getFeatureName(candidate)))
          );

          if (!feature) return place;

          const p = feature.properties || {};
          // BLDG_NO is an internal GIS field, not the BMC public reference number.
          const number = null;

          return {
            ...place,
            feature,
            mapLocationAvailable: true,
            buildingNumber: number ?? "Not applicable",
            buildingNo: number ?? "Not applicable",
            detail: number ? `Building No: ${number}` : place.detail
          };
        });

        if (!cancelled) {
          setGisPlaces(buildings);
          setDirectoryPlaces(linkedDirectory);
        }
      } catch (error) {
        console.error("GIS loading error:", error);
        if (!cancelled) setNotice(error.message);
      } finally {
        if (!cancelled) setGisLoading(false);
      }
    }

    loadGISPlaces();

    return () => {
      cancelled = true;
    };
  }, []);

  // Search both verified directory locations and GIS building features.
  const allPlaces = useMemo(
    () => [...directoryPlaces, ...gisPlaces],
    [directoryPlaces, gisPlaces]
  );

  // Search names, Marathi names, map labels/numbers, and GIS attribute values.
  // Normalize punctuation and accents, then require every typed word to match.
  const filtered = useMemo(() => {
    const searchTokens = query
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9\u0900-\u097f]+/i)
      .filter(Boolean);

    return allPlaces.filter((place) => {
      const isOneOfEightOfficialLandmarks =
        category === "Landmark" &&
        ["A", "B", "C", "D", "E", "F", "H"].includes(String(place.id));

      const isOneOfTwoParks =
        category === "Park / Playground" &&
        ["A", "G"].includes(String(place.id));

      const matchesCategory =
        category === "All places" ||
        place.category === category ||
        isOneOfEightOfficialLandmarks ||
        isOneOfTwoParks;

      const featureList = place.feature?.type === "FeatureCollection"
        ? place.feature.features || []
        : place.feature
          ? [place.feature]
          : [];

      const featureValues = featureList.flatMap((feature) =>
        Object.values(feature?.properties || {}).filter(
          (value) => typeof value === "string" || typeof value === "number"
        )
      );

      const searchableText = [
        place.name,
        place.category,
        place.id,
        place.detail,
        place.mr || "",
        place.buildingNo ?? "",
        place.buildingNumber ?? "",
        ...(place.aliases || []),
        ...featureValues
      ]
        .join(" ")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\u0900-\u097f]+/gi, " ");

      const matchesSearch =
        searchTokens.length === 0 ||
        searchTokens.every((token) => searchableText.includes(token));

      return matchesCategory && matchesSearch;
    });
  }, [allPlaces, query, category]);

  // Select the actual GeoJSON feature so the map can highlight its polygon.
  const selectPlace = (place) => {
    if (!place) return;

    const properties = place.feature?.properties || {};

    setSelected({
      ...place,
      buildingNumber:
        place.mapNo ??
        place.buildingNumber ??
        place.buildingNo ??
        "Not assigned in GIS source",
      selectionKey: `${place.id}-${Date.now()}`
    });

    setMobilePanel(false);

    if (!place.feature?.geometry) {
      setNotice(
        `${place.name} selected. Its map location is not available yet, so map highlighting and walking directions cannot be shown.`
      );
    } else {
      setNotice("");
    }

    // Bring the selected destination panel and map into view.
    window.setTimeout(() => {
      document.getElementById("gis-map-section")?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }, 80);
  };

  // Typing filters the search suggestions only.
  // The map highlights a building only after the user clicks a result.
  const handleSearchChange = (value) => {
    setQuery(value);
  };

  // Reset selection.
  const clearMap = () => {
    setSelected(null);
    setCategory("All places");
    setQuery("");
    setNotice("Map view reset.");
  };

  // Current GPS location.
  const locate = () => {
    if (!navigator.geolocation) {
      setNotice("Location services are not supported.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setNotice(
          `GPS location: ${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`
        );
      },
      () => {
        setNotice(
          "Location access denied. Enable browser location permission."
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000
      }
    );
  };

  // Highlight both mapped parks together when Park / Playground is selected.
  const parkHighlights = useMemo(
    () =>
      directoryPlaces
        .filter((place) => ["A", "G"].includes(String(place.id)))
        .filter((place) => place.feature?.geometry),
    [directoryPlaces]
  );

  // All eight BMC reference landmarks (A-H) with available GIS geometry.
  // H currently uses the approximate point already defined above.
  const landmarkHighlights = useMemo(
    () =>
      directoryPlaces
        .filter((place) => ["A", "B", "C", "D", "E", "F", "G", "H"].includes(String(place.id)))
        .filter((place) => place.feature?.geometry),
    [directoryPlaces]
  );

  const navigate = () => {
    if (!selected?.feature?.geometry) {
      setNotice("Please select a mapped location first.");
      return;
    }

    if (selected.locationEstimated) {
      setNotice("This marker is approximate from the reference board. Verify its exact entrance before using walking directions.");
      return;
    }

    try {
      // Keep the Google Maps destination identical to the marker position in GISMap.jsx.
      const buildingLayer = L.geoJSON(selected.feature);
      const bounds = buildingLayer.getBounds();

      if (!bounds.isValid()) {
        setNotice("This building does not have valid GIS coordinates.");
        return;
      }

      const center = bounds.getCenter();
      const latitude = Number(center.lat.toFixed(7));
      const longitude = Number(center.lng.toFixed(7));

      // Guard against invalid or non-geographic coordinates.
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        setNotice("The selected building has invalid latitude/longitude values.");
        return;
      }

      const destination = `${latitude},${longitude}`;

      const googleMapsUrl = new URL("https://www.google.com/maps/dir/");
      googleMapsUrl.searchParams.set("api", "1");
      googleMapsUrl.searchParams.set("destination", destination);
      googleMapsUrl.searchParams.set("travelmode", "walking");
      googleMapsUrl.searchParams.set("dir_action", "navigate");

      // Open synchronously from the button click so the browser does not block it.
      const mapsWindow = window.open(
        googleMapsUrl.toString(),
        "_blank",
        "noopener,noreferrer"
      );

      if (!mapsWindow) {
        // Fallback for browsers that block new tabs.
        window.location.href = googleMapsUrl.toString();
      }
    } catch (error) {
      console.error("Direction error:", error);
      setNotice("Unable to open Google Maps directions for this building.");
    }
  };

  return (
    <div className="app-shell">

      {/* HEADER */}
      <header className="topbar">
        <div className="topbar-inner">

          <button
            className="brand-mark"
            onClick={clearMap}
            aria-label="Home"
          >
            <img
              src="/bmc-logo.png"
              alt="Brihanmumbai Municipal Corporation"
              className="bmc-header-logo"
            />
          </button>

          <div className="brand-copy">
            <div className="brand-name">
              Brihanmumbai Municipal Corporation
            </div>

            <div className="brand-sub">
              Lallubhai Park · K/West Ward – 70
            </div>
          </div>

          <div className="top-actions">
            <button
              className="lang-button"
              onClick={() =>
                setLanguage(language === "EN" ? "MR" : "EN")
              }
            >
              {language === "EN" ? "Eng" : "मराठी"}
              <ChevronDown size={15} />
            </button>

            <button
              className="studio-mark"
              aria-label="Project information"
              onClick={() =>
                setNotice("Lallubhai Park GIS Smart Navigation")
              }
            >
              <Compass size={23} />
            </button>

            <button
              className="mobile-menu"
              onClick={() => setMobilePanel(!mobilePanel)}
            >
              {mobilePanel ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>

      <main className="page-content">

        {/* HERO */}
        <section className="hero-banner">
          <div className="hero-kicker">
            BMC · K/WEST WARD 70
          </div>

          <h1>
            {language === "EN"
              ? "LET'S EXPLORE"
              : "चला, परिसर पाहूया"}
          </h1>

          <p>
            {language === "EN"
              ? "Lallubhai Park & Neighbourhood"
              : "लल्लुभाई पार्क आणि परिसर"}
          </p>

          <div className="hero-decoration">
            <Compass size={84} strokeWidth={1} />
          </div>
        </section>

        {/* LIVE AIR QUALITY */}
        <section className="status-row dashboard-aqi-row">
          <div className="aqi-card">
            <span className="aqi-icon">
              <CloudSun size={23} />
            </span>

            <div className="aqi-main">
              <div className="aqi-title-line">
                <strong>AQI {airQuality.aqi ?? "--"}</strong>
                <span className={`aqi-status ${
                  airQuality.aqi !== null && airQuality.aqi <= 50
                    ? "aqi-good"
                    : airQuality.aqi !== null && airQuality.aqi <= 100
                    ? "aqi-moderate"
                    : "aqi-poor"
                }`}>
                  {airQuality.status}
                </span>
              </div>
              <small>Air Quality · Lallubhai Park, Mumbai</small>
              <small className="aqi-pollutants">
                PM2.5: {airQuality.pm25 == null ? "--" : `${Number(airQuality.pm25).toFixed(1)} µg/m³`}
                {"  "}·{"  "}
                PM10: {airQuality.pm10 == null ? "--" : `${Number(airQuality.pm10).toFixed(1)} µg/m³`}
              </small>
            </div>

            <div className="aqi-temperature">
              <strong>
                {airQuality.temperature == null
                  ? "--°C"
                  : `${Math.round(airQuality.temperature)}°C`}
              </strong>
              <small>Temperature</small>
            </div>
          </div>
        </section>

        {/* SEARCH WITH LIVE DROPDOWN RESULTS */}
        <section className="search-section" style={{ position: "relative", zIndex: 30 }}>
          <div className="search-wrap">
            <Search size={19} />

            <input
              value={query}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search buildings, landmarks, roads, schools..."
              aria-label="Search places"
              aria-expanded={Boolean(query.trim())}
              aria-controls="live-search-results"
            />

            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                <X size={17} />
              </button>
            )}
          </div>

          {query.trim() && (
            <div
              id="live-search-results"
              className="live-search-results"
              role="listbox"
              aria-label="Matching places"
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                left: 0,
                right: 0,
                maxHeight: "260px",
                overflowY: "auto",
                overscrollBehavior: "contain",
                background: "#ffffff",
                border: "1px solid #e2e8e6",
                borderRadius: "14px",
                boxShadow: "0 12px 28px rgba(20, 45, 40, 0.16)",
                padding: "6px",
                zIndex: 3000
              }}
            >
              <div style={{
                padding: "7px 10px",
                color: "#788681",
                fontSize: "10px",
                fontWeight: 700,
                letterSpacing: "0.12em",
                textTransform: "uppercase"
              }}>
                {gisLoading ? "Searching places..." : `${filtered.length} matching place${filtered.length === 1 ? "" : "s"}`}
              </div>

              {filtered.length > 0 ? (
                filtered.slice(0, 50).map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    role="option"
                    aria-selected={selected?.id === place.id}
                    className={`search-result-item ${selected?.id === place.id ? "selected" : ""}`}
                    onClick={() => {
                      selectPlace(place);
                      setQuery("");
                    }}
                    style={{
                      width: "100%",
                      minHeight: "54px",
                      display: "flex",
                      alignItems: "center",
                      gap: "11px",
                      padding: "9px 10px",
                      border: 0,
                      borderBottom: "1px solid #f0f2f1",
                      borderRadius: "9px",
                      background: selected?.id === place.id ? "#eef9f6" : "#ffffff",
                      color: "#1d302c",
                      textAlign: "left",
                      cursor: "pointer"
                    }}
                  >
                    <span style={{
                      width: "32px",
                      height: "32px",
                      flex: "0 0 32px",
                      display: "grid",
                      placeItems: "center",
                      borderRadius: "50%",
                      color: "#159b87",
                      background: "#eaf8f5"
                    }}>
                      {place.category === "Bus Stop" ? <Bus size={16} /> :
                       place.category === "Park / Playground" ? <Trees size={16} /> :
                       place.category === "Public Toilet" ? <Toilet size={16} /> :
                       place.category === "Landmark" ? <Landmark size={16} /> :
                       <Building2 size={16} />}
                    </span>

                    <span style={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: "3px"
                    }}>
                      <strong style={{
                        fontSize: "13px",
                        lineHeight: 1.35,
                        fontWeight: 600,
                        overflowWrap: "anywhere"
                      }}>
                        {place.name}
                        {place.category === "GIS Building" && place.buildingNo != null
                          ? ` — Reference Map No: ${place.mapNo || place.buildingNo}`
                          : ""}
                      </strong>
                      <small style={{ color: "#7b8984", fontSize: "10px" }}>
                        {place.detail || place.category}
                        {!place.feature?.geometry ? " · Map location pending" : ""}
                      </small>
                    </span>

                    <span style={{
                      flex: "0 0 auto",
                      maxWidth: "100px",
                      color: "#73817c",
                      background: "#f3f6f5",
                      borderRadius: "20px",
                      padding: "4px 7px",
                      fontSize: "8px",
                      fontWeight: 700,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      textAlign: "center"
                    }}>
                      {place.category}
                    </span>
                  </button>
                ))
              ) : (
                <div style={{
                  padding: "18px 12px",
                  color: "#788681",
                  fontSize: "13px",
                  textAlign: "center"
                }}>
                  {gisLoading
                    ? "Loading GIS locations..."
                    : "No matching places found. Try another name or building number."}
                </div>
              )}
            </div>
          )}
        </section>

        {/* CATEGORIES */}
        <section className="category-panel">
          <div className="category-grid">
            {categories.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.name}
                  className={`category ${
                    category === item.name ? "active" : ""
                  }`}
                  onClick={() => {
                    setCategory(
                      category === item.name
                        ? "All places"
                        : item.name
                    );
                    setQuery("");
                    setSelected(null);
                  }}
                >
                  <span className="category-icon">
                    <Icon size={21} />
                  </span>

                  <span className="category-label">
                    {language === "MR"
                      ? categoryLabels[item.name] || item.name
                      : item.label || item.name}
                  </span>
                  <small className="category-count">
                    {allPlaces.filter((place) =>
                      place.category === item.name ||
                      (item.name === "Landmark" &&
                        ["A", "B", "C", "D", "E", "F", "H"].includes(String(place.id))) ||
                      (item.name === "Park / Playground" &&
                        ["A", "G"].includes(String(place.id)))
                    ).length}
                  </small>
                </button>
              );
            })}
          </div>


        </section>

        {/* GIS MAP */}
        <section className="map-section" id="gis-map-section">

          <div className="section-title">
            <div>
              <span className="section-kicker">GIS MAP</span>

              <h2>
                {selected
                  ? selected.name
                  : "Explore Lallubhai Park"}
              </h2>
            </div>

            <div className="map-actions">
              <button onClick={locate}>
                <LocateFixed size={16} />
                <span>My location</span>
              </button>

              <button
                onClick={clearMap}
                aria-label="Reset map"
              >
                <Crosshair size={16} />
              </button>
            </div>
          </div>

          <div className="map-frame" style={{ position: "relative", overflow: "hidden" }}>
            <GISMap
              selectedPlace={selected}
              onSelectPlace={selectPlace}
              parkHighlights={category === "Park / Playground" && !query.trim() ? parkHighlights : []}
              landmarkHighlights={category === "Landmark" && !query.trim() ? landmarkHighlights : []}
            />

            <div className="map-overlay-label">
              <span className="map-dot" />
              LALLUBHAI PARK · GIS MAP
            </div>

            {/* Destination and direction bar stays visible at the bottom of the map */}
            <div
              className="map-destination-bar"
              style={{
                position: "absolute",
                zIndex: 2000,
                left: "10px",
                right: "10px",
                bottom: "10px",
                minHeight: "48px",
                display: "flex",
                alignItems: "center",
                gap: "9px",
                padding: "7px 10px",
                background: "rgba(255,255,255,0.98)",
                border: "1px solid #e5e9e7",
                borderRadius: "12px",
                boxShadow: "0 3px 14px rgba(0,0,0,0.18)",
              }}
            >
              <div
                className="map-destination-icon"
                style={{
                  width: "30px",
                  height: "30px",
                  flex: "0 0 30px",
                  display: "grid",
                  placeItems: "center",
                  color: "#d84b70",
                  background: "#fff0f4",
                  borderRadius: "50%",
                }}
              >
                <MapPin size={17} />
              </div>

              <div
                className="map-destination-details"
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: "3px",
                }}
              >
                <strong style={{ fontSize: "12px", color: "#172321" }}>
                  {selected?.name || "Select a building"}
                </strong>
                <span style={{ fontSize: "10px", color: "#77817e" }}>
                  {selected
                    ? (selected.address ||
                      (selected.category === "GIS Building"
                        ? `Map No: ${selected.mapNo ?? selected.buildingNumber ?? "Not assigned in GIS source"}`
                        : selected.category))
                    : "Search for a building or click one on the map"}
                </span>
              </div>

              <button
                className="map-direction-button"
                onClick={navigate}
                disabled={!selected?.feature?.geometry || selected?.locationEstimated}
                type="button"
                title={!selected ? "Select a building first" : "Open walking directions"}
                style={{
                  flex: "0 0 auto",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "5px",
                  minHeight: "32px",
                  padding: "0 12px",
                  border: 0,
                  borderRadius: "20px",
                  background: selected?.feature?.geometry && !selected?.locationEstimated ? "#159b78" : "#9bbdb3",
                  color: "#ffffff",
                  fontSize: "10px",
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: selected?.feature?.geometry && !selected?.locationEstimated ? "pointer" : "not-allowed",
                  opacity: selected?.feature?.geometry && !selected?.locationEstimated ? 1 : 0.75,
                }}
              >
                <Navigation size={14} />
                Get Direction
              </button>

              {selected && (
                <button
                  className="map-destination-close"
                  onClick={() => setSelected(null)}
                  aria-label="Clear selected building"
                  type="button"
                  style={{
                    width: "24px",
                    height: "24px",
                    flex: "0 0 24px",
                    display: "grid",
                    placeItems: "center",
                    border: 0,
                    borderRadius: "50%",
                    background: "transparent",
                    color: "#8b9692",
                    cursor: "pointer",
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {notice && (
            <div className="notice">
              <Info size={17} />
              <span>{notice}</span>
              <button onClick={() => setNotice("")}>
                <X size={16} />
              </button>
            </div>
          )}
        </section>


        {/* FILTERED PLACES — intentionally displayed BELOW the GIS map */}
        {category !== "All places" && (
          <section className="below-map-results" id="place-results">
            <div className="below-map-results-heading">
              <div>
                <span className="section-kicker">
                  "SELECTED CATEGORY"
                </span>
                <h2>
                  {category}
                </h2>
                <p>Showing {filtered.length} result(s)</p>
              </div>
              <button
                type="button"
                className="below-map-clear"
                onClick={() => {
                  setQuery("");
                  setCategory("All places");
                  setSelected(null);
                }}
              >
                Show all
              </button>
            </div>

            <div className="below-map-results-list">
              {filtered.length > 0 ? (
                filtered.map((place) => (
                  <button
                    key={place.id}
                    className={`search-result-item ${selected?.id === place.id ? "selected" : ""}`}
                    onClick={() => selectPlace(place)}
                    type="button"
                    title={
                      place.feature?.geometry
                        ? `Show ${place.name} on the GIS map`
                        : `${place.name}: map coordinates still need to be added`
                    }
                  >
                    <MapPin size={17} />
                    <span>
                      <strong>{place.name}</strong>
                      <small>
                        {place.category}
                        {place.buildingNo && place.category === "GIS Building"
                          ? ` · Map No: ${place.mapNo || place.buildingNo}`
                          : ""}
                        {!place.feature?.geometry ? " · Location data pending" : ""}
                      </small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))
              ) : (
                <p className="below-map-empty">
                  {gisLoading
                    ? "Loading GIS building data..."
                    : "No matching places found in this category."}
                </p>
              )}
            </div>
          </section>
        )}

                {/* INFORMATION */}
        <section className="history-card">
          <p>
            Explore Lallubhai Park and its surrounding
            neighbourhood using this digital GIS map.
            View building footprints, park boundaries,
            streets, railway lines and open spaces.
          </p>

          <p>
            Search for a building by name to locate its
            geographic position. Select a building to
            highlight it and open walking directions.
          </p>
        </section>

        {/* ACKNOWLEDGEMENTS */}
        <section
          className="ack-reference-section"
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "#ffffff",
            padding: "28px 16px 24px",
            textAlign: "center",
            borderTop: "1px solid #e5e7eb"
          }}
        >
          <div
            className="ack-reference-card"
            style={{
              width: "100%",
              maxWidth: "560px",
              margin: "0 auto",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center"
            }}
          >
            <h2 style={{
              margin: "0 0 20px",
              color: "#17263d",
              fontSize: "clamp(22px, 5vw, 34px)",
              lineHeight: 1.25,
              fontWeight: 800,
              letterSpacing: "0.22em"
            }}>
              GUIDED BY
            </h2>

            <img
              className="ack-reference-photo"
              src="/ameet-satam.jpg"
              alt="Shri. Ameet Satam"
              loading="eager"
              onError={(event) => {
                const image = event.currentTarget;
                if (image.dataset.fallback !== "used") {
                  image.dataset.fallback = "used";
                  image.src = "/ameet-satam.webp";
                }
              }}
              style={{
                display: "block",
                width: "min(220px, 62vw)",
                height: "190px",
                maxWidth: "100%",
                margin: "0 auto 12px",
                objectFit: "contain",
                objectPosition: "center bottom",
                border: 0,
                borderRadius: 0,
                boxShadow: "none",
                background: "transparent"
              }}
            />

            <div style={{
              margin: "0",
              color: "#17263d",
              fontSize: "clamp(21px, 4.8vw, 31px)",
              lineHeight: 1.35,
              fontWeight: 700
            }}>
              Shri. Ameet Satam Ji
            </div>

            <p style={{
              margin: "5px 0 24px",
              color: "#526174",
              fontSize: "clamp(14px, 3vw, 19px)",
              lineHeight: 1.55
            }}>
              Hon’ble MLA &amp;
              <br />
              President of Mumbai BJP
            </p>
          </div>

          <div style={{
            width: "100%",
            maxWidth: "560px",
            height: "1px",
            margin: "0 auto 22px",
            background: "#dfe3e8"
          }} />

          <div
            className="ack-reference-card"
            style={{
              width: "100%",
              maxWidth: "560px",
              margin: "0 auto",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center"
            }}
          >
            <h2 style={{
              margin: "0 0 20px",
              color: "#17263d",
              fontSize: "clamp(19px, 4.4vw, 30px)",
              lineHeight: 1.3,
              fontWeight: 800,
              letterSpacing: "0.17em"
            }}>
              PROJECT INITIATED BY
            </h2>

            <img
              className="ack-reference-photo"
              src="/aneesh-makwaaney.jpg"
              alt="Shri. Aneesh Naval Makwaaney"
              loading="eager"
              onError={(event) => {
                const image = event.currentTarget;
                if (image.dataset.fallback !== "used") {
                  image.dataset.fallback = "used";
                  image.src = "/aneesh-makwaaney.webp";
                }
              }}
              style={{
                display: "block",
                width: "min(220px, 62vw)",
                height: "190px",
                maxWidth: "100%",
                margin: "0 auto 12px",
                objectFit: "contain",
                objectPosition: "center bottom",
                border: 0,
                borderRadius: 0,
                boxShadow: "none",
                background: "transparent"
              }}
            />

            <div style={{
              margin: "0",
              color: "#17263d",
              fontSize: "clamp(19px, 4.5vw, 29px)",
              lineHeight: 1.35,
              fontWeight: 700
            }}>
              Shri. Aneesh Naval Makwaaney
            </div>

            <p style={{
              margin: "5px 0 24px",
              color: "#526174",
              fontSize: "clamp(14px, 3vw, 19px)",
              lineHeight: 1.55
            }}>
              Corporator
            </p>
          </div>

          <div style={{
            width: "100%",
            maxWidth: "560px",
            height: "1px",
            margin: "0 auto 22px",
            background: "#dfe3e8"
          }} />

          <div
            className="ack-reference-design"
            style={{
              width: "100%",
              maxWidth: "560px",
              margin: "0 auto",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center"
            }}
          >
            <h2 style={{
              margin: "0 0 12px",
              color: "#17263d",
              fontSize: "clamp(19px, 4.5vw, 30px)",
              lineHeight: 1.3,
              fontWeight: 800,
              letterSpacing: "0.22em"
            }}>
              DESIGN BY
            </h2>

            <a
              href="https://sapthakalaa.co.in/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Sapthakalaa website"
              style={{
                width: "94px",
                height: "94px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 8px",
                textDecoration: "none"
              }}
            >
              <img
                src="/sapthakalaa-full-logo.jpg"
                alt="Sapthakalaa"
                loading="eager"
                onError={(event) => {
                  const image = event.currentTarget;
                  if (image.dataset.fallback !== "used") {
                    image.dataset.fallback = "used";
                    image.src = "/sapthakalaa-logo.png";
                  }
                }}
                style={{
                  display: "block",
                  width: "94px",
                  height: "94px",
                  objectFit: "contain"
                }}
              />
            </a>

            <strong style={{
              color: "#17263d",
              fontSize: "14px",
              lineHeight: 1.4,
              fontWeight: 700
            }}>
              Sapthakalaa
            </strong>

            <small style={{
              display: "block",
              maxWidth: "230px",
              marginTop: "4px",
              color: "#667386",
              fontSize: "11px",
              lineHeight: 1.5
            }}>
              Environmental Design, Planning and Management
            </small>
          </div>
        </section>

        {/* FOOTER */}
        <footer className="page-footer">
          <span>
            © Design by Sapthakalaa Environmental Design,
            Planning and Management
          </span>

          <span>
            Smart Navigation · Developed by Shubham Shinde
          </span>
        </footer>

      </main>
    </div>
  );
}

export default App;
