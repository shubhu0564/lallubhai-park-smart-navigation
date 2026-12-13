import React, { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  LayersControl,
  ScaleControl,
  ZoomControl,
  Pane,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DATA_PATH = "/data/";
const INITIAL_CENTER = [19.05, 72.90];
const INITIAL_ZOOM = 17;

const cleanPropertyValue = (value) => {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text || ["null", "undefined", "none", "n/a"].includes(text.toLowerCase())) {
    return "";
  }
  return text;
};

// LP_Bldg_Numbered.geojson uses BLDG_NAME, MAP_LABEL, MAP_NO and BLDG_NO.
// Prefer the GIS-provided building name; never invent a real-world name.
const getFeatureName = (feature, fallback = "Unlabelled GIS footprint") => {
  const p = feature?.properties || {};
  const candidates = [
    p.BLDG_NAME,
    p.bldg_name,
    p.building_name,
    p.MAP_LABEL,
    p.map_label,
    p.Name,
    p.NAME,
    p.name,
    p.Landmark,
    p.LANDMARK,
    p.landmark,
  ];

  for (const candidate of candidates) {
    const value = cleanPropertyValue(candidate);
    if (value) {
      // MAP_LABEL contains both the map number and the building name.
      // Keep it as a name only when no separate BLDG_NAME is available.
      return value;
    }
  }

  return fallback;
};

const getBuildingNumber = (feature) => {
  const p = feature?.properties || {};
  const directNumber =
    cleanPropertyValue(p.MAP_NO) ||
    cleanPropertyValue(p.map_no);

  if (directNumber) return directNumber;

  // MAP_LABEL values in this dataset are formatted as "12 Building Name".
  const mapLabel = cleanPropertyValue(p.MAP_LABEL || p.map_label);
  if (mapLabel) {
    const match = mapLabel.match(/^([0-9]+(?:\/[0-9]+)*)\s+/);
    if (match) return match[1];
  }

  // BLDG_NO is an internal GIS identifier, not the public BMC map number.
  return "Not on reference map";
};

const getFeatureCenter = (feature) => {
  if (!feature?.geometry) return null;
  try {
    const bounds = L.geoJSON(feature).getBounds();
    if (!bounds.isValid()) return null;
    const center = bounds.getCenter();
    return [center.lat, center.lng];
  } catch (error) {
    console.error("Could not calculate GIS feature center:", error);
    return null;
  }
};

function FitSelectedPlace({ selectedPlace }) {
  const map = useMap();
  useEffect(() => {
    if (!selectedPlace?.feature?.geometry) return;
    const bounds = L.geoJSON(selectedPlace.feature).getBounds();
    if (!bounds.isValid()) return;
    map.invalidateSize({ pan: false });
    map.fitBounds(bounds, {
      paddingTopLeft: [38, 38],
      paddingBottomRight: [38, 112],
      maxZoom: 19,
      animate: true,
    });
  }, [selectedPlace?.selectionKey, map]);
  return null;
}

function FitInitialBounds({ boundary, buildings, selectedPlace }) {
  const map = useMap();
  useEffect(() => {
    if (selectedPlace?.feature?.geometry) return;
    const data = boundary || buildings;
    if (!data) return;
    const bounds = L.geoJSON(data).getBounds();
    if (bounds.isValid()) {
      map.invalidateSize({ pan: false });
      map.fitBounds(bounds, {
        paddingTopLeft: [24, 24],
        paddingBottomRight: [24, 90],
        maxZoom: 17,
      });
    }
  }, [boundary, buildings, selectedPlace?.selectionKey, map]);
  return null;
}

const selectedBuildingIcon = L.divIcon({
  className: "selected-building-marker",
  html: `
    <div style="
      width:24px;height:24px;background:#e31b23;border:3px solid #fff;
      border-radius:50% 50% 50% 0;transform:rotate(-45deg);
      box-shadow:0 2px 8px rgba(0,0,0,.4);position:relative;">
      <div style="width:7px;height:7px;background:#fff;border-radius:50%;
        position:absolute;top:5px;left:5px;"></div>
    </div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 24],
});

function SelectedBuildingMarker({ position, icon }) {
  return <Marker position={position} icon={icon} />;
}

function FitHighlightBounds({ places = [] }) {
  const map = useMap();
  useEffect(() => {
    const features = places.map((place) => place.feature)
      .filter((feature) => feature?.geometry);
    if (!features.length) return;
    const group = L.featureGroup(features.map((feature) => L.geoJSON(feature)));
    const bounds = group.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        paddingTopLeft: [45, 45],
        paddingBottomRight: [45, 115],
        maxZoom: 17,
        animate: true,
      });
    }
  }, [places, map]);
  return null;
}

function HighlightLayer({ places = [], onSelectPlace, style, prefix }) {
  return (
    <>
      {places.map((place) => (
        <GeoJSON
          key={`${prefix}-${place.id}`}
          data={place.feature}
          pane="selectedFeaturePane"
          style={style}
          // Do not let GeoJSON Point features create Leaflet's default blue pin.
          // Polygon and MultiPolygon features still receive the red category style.
          pointToLayer={(feature, latlng) =>
            L.circleMarker(latlng, {
              radius: 0,
              opacity: 0,
              fillOpacity: 0,
              interactive: false,
            })
          }
          eventHandlers={{
            click: (event) => {
              if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
              onSelectPlace?.(place);
            },
          }}
        />
      ))}
    </>
  );
}


function MapInteractionController({ enabled }) {
  const map = useMap();

  useEffect(() => {
    const handlers = [
      map.dragging,
      map.touchZoom,
      map.doubleClickZoom,
      map.scrollWheelZoom,
      map.boxZoom,
      map.keyboard,
    ];

    handlers.forEach((handler) => {
      if (!handler) return;
      if (enabled) handler.enable();
      else handler.disable();
    });

    const timer = window.setTimeout(() => {
      map.invalidateSize({ pan: false });
    }, 150);

    return () => window.clearTimeout(timer);
  }, [enabled, map]);

  return null;
}


function FullscreenMapChrome({ selectedPlace, selectedCenter, onExit }) {
  const map = useMap();

  const resetView = () => {
    map.closePopup();
    map.invalidateSize({ pan: false });
    map.setView(INITIAL_CENTER, INITIAL_ZOOM, { animate: true });
  };

  const zoomIn = () => map.zoomIn();
  const zoomOut = () => map.zoomOut();

  const openDirections = () => {
    if (!selectedCenter) return;
    const [latitude, longitude] = selectedCenter;
    const destination = `${latitude},${longitude}`;
    const directionsUrl =
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=walking`;
    window.open(directionsUrl, "_blank", "noopener,noreferrer");
  };

  const selectedName = selectedPlace?.name || "Select a building";
  const selectedNumber =
    selectedPlace?.buildingNumber && selectedPlace.buildingNumber !== "Not available"
      ? `No: ${selectedPlace.buildingNumber}`
      : selectedPlace?.detail || "Search for a building or click one on the map";

  return (
    <>
      <div className="gis-fullscreen-legend" aria-label="Map legend">
        <div className="gis-legend-row">
          <span className="gis-legend-line gis-legend-boundary" />
          <span>Park Boundary</span>
        </div>
        <div className="gis-legend-row">
          <span className="gis-legend-square gis-legend-building" />
          <span>Building</span>
        </div>
        <div className="gis-legend-row">
          <span className="gis-legend-square gis-legend-open" />
          <span>Open Space</span>
        </div>
        <div className="gis-legend-row">
          <span className="gis-legend-line gis-legend-railway" />
          <span>Railway</span>
        </div>
      </div>

      <div className="gis-fullscreen-bottom-bar">
        <div className="gis-fullscreen-place">
          <span className="gis-fullscreen-place-pin" aria-hidden="true">⌖</span>
          <div className="gis-fullscreen-place-copy">
            <strong>{selectedName}</strong>
            <small>{selectedNumber}</small>
          </div>
        </div>
        <div className="gis-fullscreen-actions">
          <button
            type="button"
            className="gis-fullscreen-directions"
            onClick={openDirections}
            disabled={!selectedCenter}
            title={selectedCenter ? "Get walking directions" : "Select a building first"}
          >
            <span aria-hidden="true">➤</span>
            <span>Get Direction</span>
          </button>
        </div>
        <div className="gis-fullscreen-toolbar">
          <button type="button" onClick={resetView} title="Reset map view" aria-label="Reset map view">◎</button>
          <button type="button" onClick={zoomIn} title="Zoom in" aria-label="Zoom in">＋</button>
          <button type="button" onClick={zoomOut} title="Zoom out" aria-label="Zoom out">−</button>
          <button type="button" onClick={onExit} title="Exit fullscreen" aria-label="Exit fullscreen">⤢</button>
        </div>
      </div>
    </>
  );
}

function GISMap({
  selectedPlace,
  onSelectPlace,
  parkHighlights = [],
  landmarkHighlights = [],
  categoryHighlights = [],
}) {
  const [layers, setLayers] = useState({
    buildings: null,
    boundary: null,
    streets: null,
    railway: null,
    openSpaces: null,
    busStops: { type: "FeatureCollection", features: [] },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const emptyFeatureCollection = {
      type: "FeatureCollection",
      features: [],
    };

    const loadGeoJSON = async (fileName, { optional = false } = {}) => {
      const url = `${DATA_PATH}${fileName}`;
      const response = await fetch(url, { cache: "no-cache" });

      if (!response.ok) {
        if (optional && response.status === 404) {
          console.warn(`Optional GIS layer not found: public/data/${fileName}`);
          return emptyFeatureCollection;
        }
        throw new Error(
          `Could not load ${fileName} (HTTP ${response.status}). Check that it exists in public/data/.`
        );
      }

      const responseText = await response.text();
      const trimmedText = responseText.trim();

      if (!trimmedText || trimmedText.startsWith("<!doctype") || trimmedText.startsWith("<html")) {
        if (optional) {
          console.warn(`Optional GIS layer did not return GeoJSON: ${fileName}`);
          return emptyFeatureCollection;
        }
        throw new Error(
          `${fileName} returned an HTML page instead of JSON. Check its exact filename and location in public/data/. Requested URL: ${url}`
        );
      }

      let geojson;
      try {
        geojson = JSON.parse(responseText);
      } catch (parseError) {
        if (optional) {
          console.warn(`Optional GIS layer contains invalid JSON: ${fileName}`, parseError);
          return emptyFeatureCollection;
        }
        throw new Error(`${fileName} contains invalid JSON: ${parseError.message}`);
      }

      if (
        !geojson ||
        (geojson.type !== "FeatureCollection" && geojson.type !== "Feature")
      ) {
        if (optional) {
          console.warn(`Optional GIS layer is not valid GeoJSON: ${fileName}`);
          return emptyFeatureCollection;
        }
        throw new Error(`${fileName} is not valid GeoJSON. Expected FeatureCollection or Feature.`);
      }

      return geojson;
    };

    const loadLayers = async () => {
      try {
        setLoading(true);
        setError("");

        const [buildings, boundary, streets, railway, openSpaces, busStops] =
          await Promise.all([
            loadGeoJSON("LP_Bldg_Numbered.geojson"),
            loadGeoJSON("LP_BBoundary.geojson"),
            loadGeoJSON("LP_Streets.geojson"),
            loadGeoJSON("LP_Railway.geojson"),
            loadGeoJSON("LP_Open_spaces.geojson"),
            // Bus stops are optional: their absence must not break the main map.
            loadGeoJSON("bus-stops.geojson", { optional: true }),
          ]);

        if (!cancelled) {
          setLayers({ buildings, boundary, streets, railway, openSpaces, busStops });
        }
      } catch (err) {
        console.error("GIS data loading error:", err);
        if (!cancelled) setError(err.message || "Unable to load GIS data.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadLayers();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen]);

  const buildingStyle = () => ({
    color: "#111111",
    weight: 1.2,
    opacity: 1,
    fillColor: "#050505",
    fillOpacity: 1,
  });

  // Fully opaque red fill: the entire selected polygon becomes red.
  const selectedStyle = () => ({
    color: "#c90012",
    weight: 3,
    opacity: 1,
    fillColor: "#ed101b",
    fillOpacity: 1,
  });

  const parkStyle = () => ({
    color: "#c90012",
    weight: 3,
    opacity: 1,
    fillColor: "#ed101b",
    fillOpacity: 1,
    lineCap: "round",
    lineJoin: "round",
  });

  const openSpaceStyle = () => ({
    color: "#65c99a",
    weight: 1.8,
    opacity: 1,
    fillColor: "#d9f7e8",
    fillOpacity: 0.92,
  });

  const boundaryStyle = () => ({
    color: "#e31b23",
    weight: 3,
    opacity: 1,
    fillOpacity: 0,
    fillColor: "transparent",
  });

  const streetStyle = () => ({
    color: "#aeb4ba",
    weight: 1.2,
    opacity: 1,
  });

  const railwayStyle = () => ({
    color: "#555555",
    weight: 2,
    opacity: 1,
    dashArray: "6, 5",
  });

  const buildingFeatures = useMemo(() => {
    if (!layers.buildings) return [];
    return layers.buildings.type === "FeatureCollection"
      ? layers.buildings.features.filter((feature) => feature?.geometry)
      : [layers.buildings].filter((feature) => feature?.geometry);
  }, [layers.buildings]);

  const openSpaceFeatures = useMemo(() => {
    if (!layers.openSpaces) return [];
    return layers.openSpaces.type === "FeatureCollection"
      ? layers.openSpaces.features.filter((feature) => feature?.geometry)
      : [layers.openSpaces].filter((feature) => feature?.geometry);
  }, [layers.openSpaces]);

  const busStopFeatures = useMemo(() => {
    if (!layers.busStops) return [];
    return layers.busStops.type === "FeatureCollection"
      ? layers.busStops.features.filter((feature) => feature?.geometry)
      : [layers.busStops].filter((feature) => feature?.geometry);
  }, [layers.busStops]);

  const selectedFeature = selectedPlace?.feature || null;
  const selectedCenter = useMemo(
    () => getFeatureCenter(selectedFeature),
    [selectedFeature]
  );

  if (loading) {
    return (
      <div className="gis-map-loading">
        <div className="gis-map-spinner" />
        <p>Loading Lallubhai Park GIS map...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="gis-map-error">
        <h3>GIS Map Loading Error</h3>
        <p>{error}</p>
        <p>Confirm that the five required GeoJSON files are in public/data. The bus-stops.geojson layer is optional.</p>
      </div>
    );
  }

  return (
    <div
      className={`gis-map-wrapper${isFullscreen ? " gis-map-fullscreen" : ""}`}
      style={isFullscreen ? {
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        width: "100vw",
        height: "100dvh",
        background: "#ffffff",
        padding: 0,
        margin: 0,
      } : undefined}
    >
      {!isFullscreen && (
        <button
          type="button"
          className="gis-map-fullscreen-button"
          onClick={() => setIsFullscreen(true)}
          aria-label="Open fullscreen map"
          title="View fullscreen"
        >
          ⛶
        </button>
      )}

      {isFullscreen && (
        <button
          type="button"
          className="gis-map-fullscreen-button gis-map-fullscreen-exit"
          onClick={() => setIsFullscreen(false)}
          aria-label="Exit fullscreen map"
          title="Exit fullscreen"
        >
          ✕
        </button>
      )}

      <MapContainer
        center={INITIAL_CENTER}
        zoom={INITIAL_ZOOM}
        minZoom={14}
        maxZoom={22}
        scrollWheelZoom={false}
        dragging={false}
        touchZoom={false}
        doubleClickZoom={false}
        boxZoom={false}
        keyboard={false}
        zoomControl={false}
        style={isFullscreen ? { height: "100dvh", width: "100%" } : undefined}
        className="park-map"
      >
        <MapInteractionController enabled={isFullscreen} />
        {isFullscreen && (
          <FullscreenMapChrome
            selectedPlace={selectedPlace}
            selectedCenter={selectedCenter}
            onExit={() => setIsFullscreen(false)}
          />
        )}
        {isFullscreen && <ZoomControl position="topright" />}

        {/* Explicit pane order ensures open spaces receive clicks above buildings. */}
        <Pane name="buildingPane" style={{ zIndex: 410 }} />
        <Pane name="openSpacePane" style={{ zIndex: 450 }} />
        <Pane name="selectedFeaturePane" style={{ zIndex: 650 }} />

        <LayersControl position="topright">
          <LayersControl.BaseLayer checked name="Black & White Map">
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="&copy; OpenStreetMap contributors"
              className="grayscale-basemap"
            />
          </LayersControl.BaseLayer>

          <LayersControl.Overlay checked name="Streets">
            {layers.streets && (
              <GeoJSON data={layers.streets} style={streetStyle} />
            )}
          </LayersControl.Overlay>

          <LayersControl.Overlay checked name="Railway">
            {layers.railway && (
              <GeoJSON data={layers.railway} style={railwayStyle} />
            )}
          </LayersControl.Overlay>

          <LayersControl.Overlay checked name="Buildings">
            {buildingFeatures.map((feature, index) => {
              const properties = feature.properties || {};
              const name = getFeatureName(feature, `Unlabelled GIS footprint ${String(index + 1).padStart(2, "0")}`);
              const buildingNumber = getBuildingNumber(feature);
              const featureId =
                properties.fid_1 ??
                properties.FID ??
                properties.fid ??
                properties.id ??
                properties.BLDG_NO ??
                properties.bldg_no ??
                properties.MAP_LABEL ??
                properties.MAP_NO ??
                index;

              const place = {
                id: `GIS-${featureId}`,
                name,
                category: "GIS Building",
                detail: `Map No: ${buildingNumber}`,
                buildingNumber,
                buildingNo: buildingNumber,
                feature,
                selectionKey: `GIS-${featureId}`,
              };

              return (
                <GeoJSON
                  key={`building-${featureId}-${index}`}
                  data={feature}
                  pane="buildingPane"
                  style={buildingStyle}
                  eventHandlers={{
                    click: (event) => {
                      if (event.originalEvent) {
                        L.DomEvent.stopPropagation(event.originalEvent);
                      }
                      onSelectPlace?.({
                        ...place,
                        selectionKey: `${place.selectionKey}-${Date.now()}`,
                      });
                    },
                  }}
                />
              );
            })}
          </LayersControl.Overlay>

          <LayersControl.Overlay checked name="Open Spaces">
            {openSpaceFeatures.map((feature, index) => {
              const properties = feature.properties || {};
              const name = getFeatureName(feature, `Open space ${index + 1}`);
              const featureId =
                properties.fid_1 ??
                properties.FID ??
                properties.fid ??
                properties.id ??
                properties.OBJECTID ??
                properties.objectid ??
                index;

              const place = {
                id: `OPEN-${featureId}`,
                name,
                category: "Open Space",
                detail: name,
                buildingNumber: "Not applicable",
                buildingNo: "Not applicable",
                feature,
                selectionKey: `OPEN-${featureId}`,
              };

              return (
                <GeoJSON
                  key={`open-space-${featureId}-${index}`}
                  data={feature}
                  pane="openSpacePane"
                  style={openSpaceStyle}
                  eventHandlers={{
                    click: (event) => {
                      if (event.originalEvent) {
                        L.DomEvent.stopPropagation(event.originalEvent);
                      }
                      onSelectPlace?.({
                        ...place,
                        selectionKey: `${place.selectionKey}-${Date.now()}`,
                      });
                    },
                  }}
                />
              );
            })}
          </LayersControl.Overlay>

          <LayersControl.Overlay checked name="Bus Stops">
            {busStopFeatures.length > 0 && (
              <GeoJSON
                data={layers.busStops}
                pointToLayer={(feature, latlng) =>
                  L.circleMarker(latlng, {
                    radius: 7,
                    color: "#ffffff",
                    weight: 2,
                    fillColor: "#e53935",
                    fillOpacity: 1,
                  })
                }
                onEachFeature={(feature, layer) => {
                  const properties = feature.properties || {};
                  const stopName =
                    cleanPropertyValue(properties.name) ||
                    cleanPropertyValue(properties.NAME) ||
                    cleanPropertyValue(properties.stop_name) ||
                    cleanPropertyValue(properties.StopName) ||
                    "Bus Stop";
                  layer.bindPopup(`<strong>${L.Util.escapeHTML(stopName)}</strong>`);
                }}
              />
            )}
          </LayersControl.Overlay>

          <LayersControl.Overlay checked name="Park Boundary">
            {layers.boundary && (
              <GeoJSON data={layers.boundary} style={boundaryStyle} />
            )}
          </LayersControl.Overlay>
        </LayersControl>

        <FitInitialBounds
          boundary={layers.boundary}
          buildings={layers.buildings}
          selectedPlace={selectedPlace}
        />
        <FitSelectedPlace selectedPlace={selectedPlace} />

        {parkHighlights.length > 0 && !selectedPlace && (
          <>
            <FitHighlightBounds places={parkHighlights} />
            <HighlightLayer
              places={parkHighlights}
              onSelectPlace={onSelectPlace}
              style={parkStyle}
              prefix="park-highlight"
            />
          </>
        )}

        {landmarkHighlights.length > 0 && !selectedPlace && (
          <HighlightLayer
            places={landmarkHighlights}
            onSelectPlace={onSelectPlace}
            style={parkStyle}
            prefix="landmark-highlight"
          />
        )}

        {categoryHighlights.length > 0 && !selectedPlace && (
          <>
            <FitHighlightBounds places={categoryHighlights} />
            <HighlightLayer
              places={categoryHighlights}
              onSelectPlace={onSelectPlace}
              style={parkStyle}
              prefix="category-highlight"
            />
          </>
        )}

        {selectedFeature && (
          <GeoJSON
            key={`selected-feature-${selectedPlace.selectionKey || selectedPlace.id}`}
            data={selectedFeature}
            pane="selectedFeaturePane"
            style={selectedStyle}
            interactive={false}
          />
        )}

        {selectedCenter && (
          <SelectedBuildingMarker
            key={`selected-marker-${selectedPlace.selectionKey || selectedPlace.id}`}
            position={selectedCenter}
            icon={selectedBuildingIcon}
          />
        )}

        <ScaleControl position="bottomleft" />
      </MapContainer>
    </div>
  );
}

export default GISMap;
