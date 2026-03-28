/**
 * Mock irregular ward polygons for Delhi (rough shapes for hackathon demo).
 * Coordinates [lon, lat] per GeoJSON.
 */
export const DELHI_WARD_ZONES_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Dwarka' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [77.02, 28.565],
            [77.055, 28.562],
            [77.072, 28.585],
            [77.065, 28.605],
            [77.035, 28.612],
            [77.015, 28.598],
            [77.012, 28.578],
            [77.02, 28.565],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'ITO' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [77.218, 28.615],
            [77.238, 28.612],
            [77.248, 28.628],
            [77.242, 28.642],
            [77.225, 28.645],
            [77.212, 28.632],
            [77.218, 28.615],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'South Ex' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [77.2, 28.545],
            [77.225, 28.542],
            [77.24, 28.558],
            [77.232, 28.578],
            [77.208, 28.582],
            [77.195, 28.565],
            [77.2, 28.545],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Rohini' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [77.078, 28.695],
            [77.11, 28.69],
            [77.128, 28.715],
            [77.118, 28.738],
            [77.085, 28.745],
            [77.068, 28.72],
            [77.078, 28.695],
          ],
        ],
      },
    },
  ],
};
