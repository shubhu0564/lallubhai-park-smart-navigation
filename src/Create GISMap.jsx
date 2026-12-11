
import { useEffect, useState } from "react";

import {
  MapContainer,
  TileLayer,
  GeoJSON,
  LayersControl,
  ScaleControl,
  useMap,
  ZoomControl
} from "react-leaflet";

import L from "leaflet";

import "leaflet/dist/leaflet.css";

const { BaseLayer, Overlay } = LayersControl;

// Actual GIS data paths
const GIS_FILES = {
  boundary: "/data/LP_BBoundary.geojson",
  buildings: "/data/LP_Bldg.geojson",
  streets: "/data/LP_Streets.geojson",
  railway: "/data/LP_Railway.geojson",
  openSpaces: "/data/LP_Open_spaces.geojson"
};

// Escape popup text for safety
function safeText(value) {
  return String(value ?? "Not available")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// Automatically fit map to park boundary
function FitParkBounds({ boundary }) {
  const map = useMap();

  useEffect(() => {
    if (!boundary) return;

    const boundaryLayer = L.geoJSON(boundary);
    const bounds = boundaryLayer.getBounds();

    if (bounds.isValid()) {
      map.fitBounds(bounds.pad(0.18), {
        animate: false,
        padding: [25, 25]
      });
    }
  }, [boundary, map]);

  return null;
}

// Automatically refresh map size
function MapResize() {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 300);

    return () => clearTimeout(timer);
  }, [map]);

  return null;
}

// Generate popup from actual GIS attributes
function createPopup(feature, layer, layerName) {
  const properties = feature.properties || {};

  const rows = Object.entries(properties)
    .filter(([key, value]) =>
      value !== null &&
      value !== undefined &&
      String(value).trim() !== ""
    )
    .slice(0, 12)
    .map(([key, value]) => `
      <div style="
        display:flex;
        justify-content:space-between;
        gap:12px;
        padding:5px 0;
        border-bottom:1px solid #eee;
      ">
        <strong>${safeText(key)}</strong>
        <span>${safeText(value)}</span>
      </div>
    `)
    .join("");

  const popup = `
    <div style="
      min-width:180px;
      max-width:280px;
      font-family:Arial,sans-serif;
      font-size:12px;
    ">
      <div style="
        font-size:15px;
        font-weight:700;
        color:#087f72;
        margin-bottom:8px;
      ">
        ${safeText(layerName)}
      </div>

      ${rows || "No attribute information available."}
    </div>
  `;

  layer.bindPopup(popup);
}

// GIS map component
export default function GISMap() {
  const [gis, setGis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load GIS files
  useEffect(() => {
    let active = true;

    async function loadGIS() {
      try {
        setLoading(true);

        const entries = await Promise.all(
          Object.entries(GIS_FILES).map(
            async ([key, url]) => {
              const response = await fetch(url);

              if (!response.ok) {
                throw new Error(
                  `Failed to load ${url}. HTTP ${response.status}`
                );
              }

              const data = await response.json();

              if (
                data.type !== "FeatureCollection" ||
                !Array.isArray(data.features)
              ) {
                throw new Error(
                  `${url} is not a valid GeoJSON FeatureCollection`
                );
              }

              return [key, data];
            }
          )
        );

        if (!active) return;

        const loadedData = Object.fromEntries(entries);

        if (!loadedData.boundary.features.length) {
          throw new Error("The park boundary contains no features.");
        }

        setGis(loadedData);
        setError("");
      } catch (err) {
        if (active) {
          setError(err.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadGIS();

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="gis-loading">
        <div className="gis-spinner"></div>
        <strong>Loading Lallubhai Park GIS Map...</strong>
        <span>Loading buildings, roads and park layers</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="gis-error">
        <strong>Unable to load GIS map</strong>
        <p>{error}</p>
        <small>
          Check that all five GeoJSON files are inside public/data.
        </small>
      </div>
    );
  }

  const styles = {
    boundary: {
      color: "#ed3237",
      weight: 3,
      opacity: 1,
      fillColor: "#ed3237",
      fillOpacity: 0.04
    },

    buildings: {
      color: "#252b31",
      weight: 0.7,
      opacity: 1,
      fillColor: "#353b42",
      fillOpacity: 0.78
    },

    streets: {
      color: "#d18a35",
      weight: 1.2,
      opacity: 0.9,
      fillColor: "#e7bd79",
      fillOpacity: 0.25
    },

    railway: {
      color: "#1765d1",
      weight: 3,
      opacity: 0.95
    },

    openSpaces: {
      color: "#07966d",
      weight: 1.5,
      opacity: 1,
      fillColor: "#54d6a5",
      fillOpacity: 0.55
    }
  };

  return (
    <div className="gis-map-wrapper">

      <MapContainer
        center={[19.11, 72.85]}
        zoom={16}
        minZoom={12}
        maxZoom={19}
        scrollWheelZoom={true}
        zoomControl={false}
        className="park-map"
      >

        <MapResize />

        <FitParkBounds boundary={gis.boundary} />

        <ZoomControl position="topleft" />

        <LayersControl position="topright">

          {/* Satellite imagery */}
          <BaseLayer checked name="Satellite Imagery">

            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              attribution="Tiles © Esri and its imagery providers"
              maxZoom={19}
            />

          </BaseLayer>

          {/* Street map */}
          <BaseLayer name="OpenStreetMap">

            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="&copy; OpenStreetMap contributors"
              maxZoom={19}
            />

          </BaseLayer>

          {/* Light map */}
          <BaseLayer name="Light Map">

            <TileLayer
              url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
              attribution="&copy; OpenStreetMap &copy; CARTO"
              maxZoom={19}
            />

          </BaseLayer>

          {/* Park boundary */}
          <Overlay checked name="Park Boundary">

            <GeoJSON
              key="boundary"
              data={gis.boundary}
              style={styles.boundary}
              onEachFeature={(feature, layer) =>
                createPopup(feature, layer, "Park Boundary")
              }
            />

          </Overlay>

          {/* Buildings */}
          <Overlay checked name="Buildings">

            <GeoJSON
              key="buildings"
              data={gis.buildings}
              style={styles.buildings}
              onEachFeature={(feature, layer) =>
                createPopup(feature, layer, "Building")
              }
            />

          </Overlay>

          {/* Streets */}
          <Overlay checked name="Streets">

            <GeoJSON
              key="streets"
              data={gis.streets}
              style={styles.streets}
              onEachFeature={(feature, layer) =>
                createPopup(feature, layer, "Street")
              }
            />

          </Overlay>

          {/* Railway */}
          <Overlay checked name="Railway">

            <GeoJSON
              key="railway"
              data={gis.railway}
              style={styles.railway}
              onEachFeature={(feature, layer) =>
                createPopup(feature, layer, "Railway")
              }
            />

          </Overlay>

          {/* Open spaces */}
          <Overlay checked name="Parks and Open Spaces">

            <GeoJSON
              key="openSpaces"
              data={gis.openSpaces}
              style={styles.openSpaces}
              onEachFeature={(feature, layer) =>
                createPopup(feature, layer, "Open Space")
              }
            />

          </Overlay>

        </LayersControl>

        <ScaleControl
          position="bottomleft"
          metric={true}
          imperial={false}
        />

      </MapContainer>

      <div className="gis-map-credit">
        GIS DATA · LALLUBHAI PARK
      </div>

    </div>
  );
}
