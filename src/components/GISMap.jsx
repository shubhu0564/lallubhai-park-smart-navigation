import React, { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  LayersControl,
  ScaleControl,
  Pane,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DATA_PATH = "/data/";
const INITIAL_CENTER = [19.05, 72.90];
const INITIAL_ZOOM = 17;

const getFeatureName = (feature, fallback = "Unnamed location") => {
  const p = feature?.properties || {};
  const candidates = [
    p.BLDG_NAME, p.bldg_namee, p.bldg_name, p.building_name,
    p.buildingName, p.Name, p.NAME, p.name, p.Landmark,
    p.LANDMARK, p.landmark, p.TYPE, p.Type,
  ];
  const found = candidates.find(
    (value) => typeof value === "string" && value.trim().length > 0
  );
  return found ? found.trim() : fallback;
};

const getBuildingNumber = (feature) => {
  const p = feature?.properties || {};
  return (
    p.MAP_NO ?? p.map_no ?? p.MAP_NUM ?? p.map_num ??
    p.BLDG_NO ?? p.bldg_no ?? p.building_no ?? p.Building_No ??
    "Not available"
  );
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
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loadGeoJSON = async (fileName) => {
      const response = await fetch(`${DATA_PATH}${fileName}`);
      if (!response.ok) {
        throw new Error(`Could not load ${fileName}. Check public/data/${fileName}.`);
      }
      const geojson = await response.json();
      if (
        !geojson ||
        (geojson.type !== "FeatureCollection" && geojson.type !== "Feature")
      ) {
        throw new Error(`${fileName} is not valid GeoJSON.`);
      }
      return geojson;
    };

    const loadLayers = async () => {
      try {
        setLoading(true);
        setError("");
        const [buildings, boundary, streets, railway, openSpaces] =
          await Promise.all([
            loadGeoJSON("LP_Bldg_Numbered.geojson"),
            loadGeoJSON("LP_BBoundary.geojson"),
            loadGeoJSON("LP_Streets.geojson"),
            loadGeoJSON("LP_Railway.geojson"),
            loadGeoJSON("LP_Open_spaces.geojson"),
          ]);
        if (!cancelled) {
          setLayers({ buildings, boundary, streets, railway, openSpaces });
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
        <p>Confirm that all five GeoJSON files are in public/data.</p>
      </div>
    );
  }

  return (
    <div className="gis-map-wrapper">
      <MapContainer
        center={INITIAL_CENTER}
        zoom={INITIAL_ZOOM}
        minZoom={14}
        maxZoom={22}
        scrollWheelZoom
        zoomControl
        className="park-map"
      >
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
              const name = getFeatureName(feature, "Unnamed building");
              const buildingNumber = getBuildingNumber(feature);
              const featureId =
                properties.fid_1 ??
                properties.FID ??
                properties.fid ??
                properties.id ??
                properties.BLDG_NO ??
                properties.bldg_no ??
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
