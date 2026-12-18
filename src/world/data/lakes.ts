// The eight named lakes of design.md §4.4 as (lon, lat) polygons, ~1890
// extents. Lake Chad is drawn at its large late-19th-century "Normal Chad"
// extent, considerably bigger than the modern lake.

interface LakeDef {
  /** Landmark id; display names come from the language files (i18n). */
  id: string
  points: Array<[number, number]>
  /** Interior anchor (lon, lat): jump target, lake-level sample point and
   *  landmark position. */
  center: [number, number]
}

export const LAKES: LakeDef[] = [
  {
    id: 'lake-chad',
    center: [14.1, 13.2],
    points: [
      [13.0, 13.2], [13.5, 13.9], [14.1, 14.0], [14.9, 13.75], [15.3, 13.0],
      [15.0, 12.4], [14.2, 12.5], [13.5, 12.7], [13.05, 12.9],
    ],
  },
  {
    id: 'lake-tana',
    center: [37.3, 11.95],
    points: [
      [37.0, 12.25], [37.45, 12.3], [37.6, 12.0], [37.5, 11.7], [37.35, 11.6],
      [37.05, 11.75],
    ],
  },
  {
    id: 'lake-albert',
    center: [30.9, 1.7],
    points: [
      [30.35, 1.0], [30.6, 0.95], [31.45, 2.2], [31.3, 2.45], [30.95, 2.0],
      [30.4, 1.25],
    ],
  },
  {
    id: 'lake-edward',
    center: [29.6, -0.38],
    points: [
      [29.35, -0.05], [29.75, -0.1], [29.9, -0.45], [29.7, -0.7], [29.4, -0.6],
      [29.3, -0.3],
    ],
  },
  {
    id: 'lake-victoria',
    center: [32.9, -1.1],
    points: [
      [31.7, 0.3], [32.5, 0.4], [33.3, 0.3], [33.95, 0.0], [34.1, -0.6],
      [33.9, -1.4], [33.4, -2.2], [32.9, -2.55], [32.2, -2.5], [31.7, -2.1],
      [31.6, -1.2], [31.6, -0.4],
    ],
  },
  {
    id: 'lake-rudolf',
    center: [36.25, 3.5],
    points: [
      [35.85, 4.45], [36.2, 4.6], [36.3, 4.0], [36.6, 3.1], [36.6, 2.45],
      [36.35, 2.4], [36.15, 3.2], [35.9, 4.0],
    ],
  },
  {
    id: 'lake-tanganyika',
    center: [29.9, -6.1],
    points: [
      [29.15, -3.4], [29.35, -3.35], [29.55, -4.3], [29.6, -5.3], [30.05, -6.3],
      [30.5, -7.2], [31.15, -8.55], [30.9, -8.85], [30.35, -8.0], [29.9, -7.0],
      [29.45, -6.0], [29.2, -5.0], [29.0, -4.0],
    ],
  },
  {
    id: 'lake-nyasa',
    center: [34.5, -12.0],
    points: [
      [33.9, -9.5], [34.3, -9.5], [34.65, -10.4], [34.7, -11.4], [34.85, -12.3],
      [35.3, -13.6], [35.25, -14.45], [34.9, -14.4], [34.55, -13.5], [34.35, -12.4],
      [34.1, -11.0], [33.9, -10.0],
    ],
  },
]

export const LAKE_ALBERT_INDEX = LAKES.findIndex((lake) => lake.id === 'lake-albert')
