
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
  ChevronDown,
  Compass,
  HeartHandshake
} from "lucide-react";

import GISMap from "./components/GISMap";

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
    name: "Sardar Vallabhai Patel Park",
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
  { name: "Landmark", icon: Landmark },
  { name: "Park / Playground", icon: Trees },
  { name: "Bus Stop", icon: Bus },
  { name: "Public Toilet", icon: Toilet }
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
        p.Name ??
        p.name ??
        p.NAME;

      return typeof value === "string" ? value.trim() : "";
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

        // Combine multiple polygon parts belonging to the same named building.
        const groupedBuildings = new Map();

        buildingFeatures.forEach((feature, index) => {
          const p = feature.properties || {};
          const sourceBuildingNo =
            p.BLDG_NO ??
            p.bldg_no ??
            p.building_no ??
            p.Building_No ??
            null;

          // MAP_NO is the reference-map number; BLDG_NO is the source GIS group number.
          const mapNumber =
            p.MAP_NO ??
            p.map_no ??
            p.MAP_NUM ??
            p.map_num ??
            null;

          const mapLabel = typeof p.MAP_LABEL === "string" ? p.MAP_LABEL.trim() : "";
          const mapLabelName = mapLabel
            ? mapLabel.replace(/^\\s*\\d+\\s*/, "").trim()
            : "";

          const actualName =
            getFeatureName(feature) ||
            mapLabelName ||
            (mapNumber !== null
              ? `Building No. ${mapNumber}`
              : sourceBuildingNo !== null
                ? `Building No. ${sourceBuildingNo}`
                : `Unnamed building ${index + 1}`);

          const displayNumber = mapNumber ?? sourceBuildingNo ?? "Not available";
          const hasSourceName = Boolean(getFeatureName(feature) || mapLabelName);
          const hasSourceNumber = mapNumber !== null || sourceBuildingNo !== null;
          const key = hasSourceName || hasSourceNumber
            ? `${normalizeName(actualName)}-${String(displayNumber)}`
            : `${normalizeName(actualName)}-${index}`;

          if (!groupedBuildings.has(key)) {
            groupedBuildings.set(key, {
              id: `GIS-${key}`,
              name: actualName,
              category: "GIS Building",
              buildingNo: displayNumber,
              buildingNumber: displayNumber,
              mapNumber,
              sourceBuildingNo,
              features: [],
            });
          }

          groupedBuildings.get(key).features.push(feature);
        });

        const buildings = Array.from(groupedBuildings.values()).map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          detail: `Map No: ${item.buildingNumber}`,
          buildingNo: item.buildingNo,
          buildingNumber: item.buildingNumber,
          mapNumber: item.mapNumber,
          sourceBuildingNo: item.sourceBuildingNo,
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
          const number =
            p.BLDG_NO ??
            p.bldg_no ??
            p.building_no ??
            p.Number ??
            null;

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

  // Search.
  const filtered = useMemo(() => {
    const searchValue = query.trim().toLowerCase();

    return allPlaces.filter((place) => {
      const isOneOfEightOfficialLandmarks =
        category === "Landmark" &&
        ["A", "B", "C", "D", "E", "F", "H"].includes(String(place.id));

      const isOneOfTwoParks =
        category === "Park / Playground" &&
        ["A", "G"].includes(String(place.id));

      // When the user types a search, search across every category.
      // The category selection is used only when the search box is empty.
      const matchesCategory =
        searchValue.length > 0 ||
        category === "All places" ||
        place.category === category ||
        isOneOfEightOfficialLandmarks ||
        isOneOfTwoParks;

      const searchText = [
        place.name,
        place.category,
        place.id,
        place.detail,
        place.mr || ""
      ]
        .join(" ")
        .toLowerCase();

      return (
        matchesCategory &&
        searchText.includes(searchValue)
      );
    });
  }, [allPlaces, query, category]);

  // Select the actual GeoJSON feature so the map can highlight its polygon.
  const selectPlace = (place) => {
    if (!place) return;
    // Clear category-wide highlighting when an individual place is selected.
setCategory("All places");
setQuery("");

    const properties = place.feature?.properties || {};

    setSelected({
      ...place,
      buildingNumber:
        place.buildingNumber ??
        place.buildingNo ??
        properties.BLDG_NO ??
        properties.bldg_no ??
        properties.building_no ??
        properties.Number ??
        "Not available",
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
              alt="Brihanmumbai Municipal Corporation emblem"
              style={{
                width: "42px",
                height: "46px",
                objectFit: "contain",
                display: "block",
              }}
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

            <a
              className="studio-mark"
              href="https://sapthakalaa.co.in/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Visit Sapthakalaa website"
              title="Visit Sapthakalaa"
            >
              <img
                src="/sapthakalaa-logo.png"
                alt="Sapthakalaa"
                style={{
                  width: "30px",
                  height: "30px",
                  objectFit: "contain",
                  display: "block",
                }}
              />
            </a>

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

        {/* STATUS */}
        <section className="status-row">
          <div className="status-card">
            <span className="status-icon">
              <CloudSun size={24} />
            </span>

            <div className="status-copy">
              <strong>Park GIS navigation map</strong>
              <small>
                Explore buildings and public facilities
              </small>
            </div>

            <span className="status-count">
              {gisLoading ? "..." : gisPlaces.length}
              <small> buildings</small>
            </span>

            <ChevronRight size={17} />
          </div>

          <div className="live-gps">
            <span className="gps-dot" />
            <span>Live GPS tracking</span>

            <button onClick={locate}>
              Enable
              <LocateFixed size={15} />
            </button>
          </div>
        </section>

        {/* SEARCH */}
        <section className="search-section">
          <div className="search-wrap">
            <Search size={19} />

            <input
              value={query}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search buildings, landmarks, roads, schools..."
              aria-label="Search places"
            />

            {query && (
              <button
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                <X size={17} />
              </button>
            )}
          </div>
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
                      ? categoryLabels[item.name]
                      : item.name}
                  </span>
                </button>
              );
            })}
          </div>

          {(query.trim() || (category !== "All places" && category !== "Landmark" && category !== "Park / Playground")) && (
            <div className="filter-summary">
              Showing {filtered.length} result(s)

              <button
                onClick={() => {
                  setQuery("");
                  setCategory("All places");
                }}
              >
                Show all
              </button>
            </div>
          )}

          {/* SEARCH RESULTS */}
          {(query.trim() || (category !== "All places" && category !== "Landmark" && category !== "Park / Playground")) && (
            <div className="search-results">
              {filtered.length > 0 ? (
                filtered.map((place) => (
                  <button
                    key={place.id}
                    className="search-result-item"
                    onClick={() => selectPlace(place)}
                    type="button"
                    title={
                      place.feature?.geometry
                        ? `Show ${place.name} on the GIS map`
                        : `${place.name}: map coordinates still need to be added`
                    }
                  >
                    <MapPin size={16} />

                    <span>
                      <strong>{place.name}</strong>
                      <small>
                        {place.category}
                        {place.category === "GIS Building"
                          ? ` · Map No: ${place.buildingNumber ?? place.buildingNo ?? "Not available"}`
                          : ""}
                        {!place.feature?.geometry ? " · Location data pending" : ""}
                      </small>
                    </span>

                    <ChevronRight size={16} />
                  </button>
                ))
              ) : (
                <p>
                  {gisLoading
                    ? "Loading GIS building data..."
                    : "No matching places found."}
                </p>
              )}
            </div>
          )}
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
  parkHighlights={
    category === "Park / Playground" && !selected
      ? parkHighlights
      : []
  }
  landmarkHighlights={
    category === "Landmark" && !selected
      ? landmarkHighlights
      : []
  }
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
                    ? (
                        selected.detail ||
                        selected.address ||
                        (selected.buildingNumber && selected.buildingNumber !== "Not available"
                          ? `Map No: ${selected.buildingNumber}`
                          : selected.buildingNo && selected.buildingNo !== "Not available"
                            ? `Map No: ${selected.buildingNo}`
                            : selected.category)
                      )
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
        <section className="people-section">
          <div className="people-card">
            <div className="people-icon">
              <HeartHandshake size={26} />
            </div>

            <h2>GUIDED BY</h2>

            <div className="people-name">
              Shri. Ameet Satam ji
            </div>

            <p>
              Hon’ble MLA &amp; President of BJP Mumbai
            </p>
          </div>

          <div className="people-divider" />

          <div className="people-card">
            <div className="people-icon gold">
              <Building size={26} />
            </div>

            <h2>PROJECT INITIATED BY</h2>

            <div className="people-name">
              Shri. Aneesh Naval Makwaaney ji
            </div>

            <p>Corporator</p>
          </div>

          <div className="people-divider" />

          <div className="people-divider" />

          <div className="design-section">
            <h2>DESIGN BY</h2>

            <a
              className="design-logo"
              href="https://sapthakalaa.co.in/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Visit Sapthakalaa website"
              title="Visit Sapthakalaa"
            >
              <img
                src="/sapthakalaa-logo.png"
                alt="Sapthakalaa"
                style={{
                  width: "48px",
                  height: "48px",
                  objectFit: "contain",
                  display: "block",
                }}
              />
            </a>

            <strong>Sapthakalaa</strong>

            <small>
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
