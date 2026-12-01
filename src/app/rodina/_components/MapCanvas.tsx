'use client'

import 'maplibre-gl/dist/maplibre-gl.css'

import maplibregl, { type GeoJSONSource, type Map as MapLibreMap } from 'maplibre-gl'
import { useEffect, useRef } from 'react'

// Free OpenStreetMap vector tiles, no API key (https://openfreemap.org).
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

/** Used when the tiles can't be reached (offline, blocked): pins on a plain ground. */
const FALLBACK_STYLE = {
  version: 8 as const,
  sources: {},
  layers: [{ id: 'ground', type: 'background' as const, paint: { 'background-color': '#e8eef0' } }],
}

export type MapPoint = {
  id: string
  lng: number
  lat: number
  color: string
  label?: string
  /** Dashed ring for uncertain stays. */
  uncertain?: boolean
}

export type MapLine = { id: string; coordinates: [number, number][]; color: string }

const pointsGeoJSON = (points: MapPoint[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: points.map((point) => ({
    type: 'Feature',
    id: undefined,
    properties: {
      id: point.id,
      color: point.color,
      label: point.label ?? '',
      uncertain: point.uncertain ? 1 : 0,
    },
    geometry: { type: 'Point', coordinates: [point.lng, point.lat] },
  })),
})

const linesGeoJSON = (lines: MapLine[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: lines.map((line) => ({
    type: 'Feature',
    properties: { id: line.id, color: line.color },
    geometry: { type: 'LineString', coordinates: line.coordinates },
  })),
})

/** Several people in one town fan out a little so every pin stays visible. */
export const fanOut = (points: MapPoint[]): MapPoint[] => {
  const seen = new Map<string, number>()

  return points.map((point) => {
    const key = `${point.lat.toFixed(3)},${point.lng.toFixed(3)}`
    const index = seen.get(key) ?? 0
    seen.set(key, index + 1)
    if (index === 0) {
      return point
    }
    const angle = index * 2.1
    const radius = 0.018 * Math.sqrt(index)

    return {
      ...point,
      lng: point.lng + Math.cos(angle) * radius * 1.5,
      lat: point.lat + Math.sin(angle) * radius,
    }
  })
}

/**
 * A MapLibre map with pins and dashed routes. Props update the sources in
 * place, so a year slider can drive it without re-creating the map.
 */
export const MapCanvas = ({
  points,
  lines = [],
  fitKey,
  onPointClick,
  className = '',
  label,
  interactive = true,
}: {
  points: MapPoint[]
  lines?: MapLine[]
  /** Change it to re-fit the view to all points (e.g. when the people shown change). */
  fitKey?: string
  onPointClick?: (id: string) => void
  className?: string
  label: string
  interactive?: boolean
}) => {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibreMap | null>(null)
  const ready = useRef(false)
  const latest = useRef({ points, lines, onPointClick })
  useEffect(() => {
    latest.current = { points, lines, onPointClick }
  })

  const fit = () => {
    const current = map.current
    const all = latest.current.points
    if (!current || all.length === 0) {
      return
    }
    const bounds = new maplibregl.LngLatBounds()
    all.forEach((point) => bounds.extend([point.lng, point.lat]))
    current.fitBounds(bounds, { padding: 60, maxZoom: 9, duration: 0 })
  }

  useEffect(() => {
    if (!container.current) {
      return undefined
    }
    const instance = new maplibregl.Map({
      container: container.current,
      style: STYLE_URL,
      center: [17.5, 48.8],
      zoom: 6,
      interactive,
      attributionControl: { compact: true },
    })
    map.current = instance
    if (interactive) {
      instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    }
    const setup = (withLabels: boolean) => {
      if (instance.getSource('pins')) {
        return
      }
      instance.addSource('routes', { type: 'geojson', data: linesGeoJSON(latest.current.lines) })
      instance.addSource('pins', { type: 'geojson', data: pointsGeoJSON(latest.current.points) })
      instance.addLayer({
        id: 'routes',
        type: 'line',
        source: 'routes',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 2.5,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.85,
        },
      })
      instance.addLayer({
        id: 'pins',
        type: 'circle',
        source: 'pins',
        paint: {
          'circle-radius': 8,
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#fffdf8',
        },
      })
      if (withLabels) {
        instance.addLayer({
          id: 'pin-labels',
          type: 'symbol',
          source: 'pins',
          layout: {
            'text-field': ['get', 'label'],
            'text-size': 12,
            'text-offset': [0, 1.3],
            'text-anchor': 'top',
            'text-font': ['Noto Sans Regular'],
            'text-optional': true,
          },
          paint: { 'text-color': '#2a2420', 'text-halo-color': '#fffdf8', 'text-halo-width': 1.5 },
        })
      }
      instance.on('click', 'pins', (event) => {
        const id = event.features?.[0]?.properties.id as string | undefined
        if (id) {
          latest.current.onPointClick?.(id)
        }
      })
      instance.on('mouseenter', 'pins', () => {
        instance.getCanvas().style.cursor = 'pointer'
      })
      instance.on('mouseleave', 'pins', () => {
        instance.getCanvas().style.cursor = ''
      })
      ready.current = true
      fit()
    }
    let fellBack = false
    instance.on('load', () => setup(!fellBack))
    instance.on('error', (event) => {
      // The style itself failed: draw the pins on a plain background instead.
      if (
        !fellBack &&
        !instance.isStyleLoaded() &&
        String(event.error.message).includes('styles')
      ) {
        fellBack = true
        instance.setStyle(FALLBACK_STYLE)
        instance.once('styledata', () => setup(false))
      }
    })

    return () => {
      ready.current = false
      instance.remove()
      map.current = null
    }
  }, [interactive])

  useEffect(() => {
    const current = map.current
    if (!current || !ready.current) {
      return
    }
    current.getSource<GeoJSONSource>('pins')?.setData(pointsGeoJSON(points))
    current.getSource<GeoJSONSource>('routes')?.setData(linesGeoJSON(lines))
  }, [points, lines])

  useEffect(() => {
    if (ready.current) {
      fit()
    }
  }, [fitKey])

  return (
    <div ref={container} role="region" aria-label={label} className={`size-full ${className}`} />
  )
}
