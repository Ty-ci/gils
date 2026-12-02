'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'

import { fanOut, MapCanvas, type MapLine, type MapPoint } from '@/app/rodina/_components/MapCanvas'
import { personHref } from '@/app/rodina/_components/people'
import { Card, Empty, Icon, IconBtn, PageTitle, Segmented } from '@/app/rodina/_components/ui'
import { useFamily } from '@/app/rodina/_lib/FamilyContext'
import { formatFuzzy } from '@/lib/rodina/fuzzyDate'
import { eventTypeInfo, lifeYears, type Stay, staysOf } from '@/lib/rodina/graph'

const palette = [
  '#2e4a6b',
  '#a4553a',
  '#4f7a5a',
  '#7d4e92',
  '#a97a22',
  '#2f6f84',
  '#6b6158',
  '#b23a5b',
  '#3d6b2e',
  '#5b4fa8',
]

type Layer = 'byvanie' | 'studium' | 'praca'
const layerTypes: Layer[] = ['byvanie', 'studium', 'praca']

const kindWord: Record<Layer, string> = { byvanie: 'býval(a)', studium: 'štúdium', praca: 'práca' }

const stayLabel = (stay: Stay) =>
  stay.event.date.to
    ? formatFuzzy(stay.event.date, { short: true })
    : `od ${formatFuzzy(stay.event.date, { short: true })}`

export const MapView = () => {
  const family = useFamily()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const thisYear = new Date().getFullYear()

  const withStays = useMemo(
    () =>
      family.peopleList
        .map((person, index) => ({
          person,
          colour: palette[index % palette.length],
          stays: staysOf(family, person.id),
        }))
        .filter((entry) => entry.stays.length > 0),
    [family],
  )
  const minYear =
    Math.floor(
      Math.min(
        thisYear - 30,
        ...withStays.flatMap((entry) => entry.stays.map((stay) => stay.start)),
      ) / 10,
    ) * 10

  const only = params.get('osoby')?.split(',').filter(Boolean) ?? []
  const [hidden, setHidden] = useState<Set<string>>(
    () =>
      new Set(
        only.length
          ? withStays.map((entry) => entry.person.id).filter((id) => !only.includes(id))
          : [],
      ),
  )
  const [year, setYear] = useState(() => {
    const fromUrl = Number(params.get('rok'))
    if (fromUrl > 1000) {
      return fromUrl
    }
    const firstStay = withStays.find((entry) => only.includes(entry.person.id))?.stays[0]

    return firstStay ? Math.ceil(firstStay.start) : Math.min(thisYear, 1952)
  })
  const [layers, setLayers] = useState<Set<Layer>>(new Set(layerTypes))
  const [routes, setRoutes] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<'1' | '4'>('1')
  const [selectedPlace, setSelectedPlace] = useState<string | null>(params.get('miesto'))
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!playing) {
      return undefined
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    timer.current = setInterval(
      () =>
        setYear((current) =>
          current >= thisYear ? minYear : Math.min(thisYear, current + (reduce ? 10 : 1)),
        ),
      reduce ? 1500 : speed === '4' ? 70 : 260,
    )

    return () => {
      if (timer.current) {
        clearInterval(timer.current)
      }
    }
  }, [playing, speed, minYear, thisYear])

  // Keep the year in the URL (without a history entry per year) once playback stops.
  useEffect(() => {
    if (playing) {
      return undefined
    }
    const handle = setTimeout(() => {
      const next = new URLSearchParams(params.toString())
      next.set('rok', String(year))
      router.replace(`${pathname}?${next.toString()}`, { scroll: false })
    }, 400)

    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, playing])

  const togglePerson = (id: string) =>
    setHidden((currentHidden) => {
      const next = new Set(currentHidden)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }

      return next
    })

  const active = (stay: Stay) => stay.start <= year + 0.999 && year < stay.end
  const visible = withStays.filter((entry) => !hidden.has(entry.person.id))

  const current = withStays.map((entry) => {
    // Overlapping stays (a move mid-year): the one that started last wins.
    const stay = entry.stays
      .filter((item) => layers.has(item.event.type as Layer) && active(item))
      .at(-1)
    const person = entry.person
    const years = lifeYears(person)
    const alive = years ? years.start <= year + 1 && year <= years.end : true

    return { ...entry, stay: alive && !hidden.has(person.id) ? stay : undefined }
  })

  const points: MapPoint[] = fanOut(
    current
      .filter((entry) => entry.stay)
      .map((entry) => ({
        id: entry.stay!.place.id,
        lat: entry.stay!.place.lat as number,
        lng: entry.stay!.place.lng as number,
        color: entry.colour,
        label: entry.person.shortName,
        uncertain: entry.stay!.event.uncertain,
      })),
  )

  const lines: MapLine[] = routes
    ? visible.flatMap((entry) => {
        const passed = entry.stays.filter((stay) => stay.start <= year + 0.999)
        if (passed.length < 2) {
          return []
        }

        return [
          {
            id: entry.person.id,
            color: entry.colour,
            coordinates: passed.map(
              (stay) => [stay.place.lng as number, stay.place.lat as number] as [number, number],
            ),
          },
        ]
      })
    : []

  const byPlace = new Map<string, { name: string; items: typeof current }>()
  current.forEach((entry) => {
    if (!entry.stay) {
      return
    }
    const group = byPlace.get(entry.stay.place.id) ?? { name: entry.stay.place.name, items: [] }
    group.items.push(entry)
    byPlace.set(entry.stay.place.id, group)
  })
  const placeGroups = [...byPlace.entries()].sort(([a], [b]) =>
    a === selectedPlace ? -1 : b === selectedPlace ? 1 : 0,
  )

  const placesWithoutCoords = [...family.places.values()].filter(
    (place) => place.lat === null,
  ).length

  const layerChips = (
          <div role="group" aria-label="Vrstvy" className="flex gap-1.5 max-md:w-max md:flex-wrap">
            {layerTypes.map((layer) => (
              <button
                key={layer}
                type="button"
                aria-pressed={layers.has(layer)}
                onClick={() =>
                  setLayers((currentLayers) => {
                    const next = new Set(currentLayers)
                    if (next.has(layer)) {
                      next.delete(layer)
                    } else {
                      next.add(layer)
                    }

                    return next
                  })
                }
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium ${
                  layers.has(layer)
                    ? 'border-kr-ink bg-kr-ink text-kr-card'
                    : 'border-kr-line bg-kr-card text-kr-body'
                }`}
              >
                <Icon name={eventTypeInfo[layer].icon} className="size-3.5" />
                {eventTypeInfo[layer].label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={routes}
              onClick={() => setRoutes((on) => !on)}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium ${
                routes
                  ? 'border-kr-ink bg-kr-ink text-kr-card'
                  : 'border-kr-line bg-kr-card text-kr-body'
              }`}
            >
              <Icon name="move" className="size-3.5" />
              Trasy presunov
            </button>
          </div>
  )

  return (
    <div className="mx-auto flex max-w-[1376px] flex-col gap-3 px-4 pt-4 pb-10 sm:px-8 md:gap-4 md:pt-6">
      <PageTitle
        title="Kde sme žili"
        sub={
          <span className="max-md:hidden">
            Posuňte rok alebo stlačte Prehrať – mapa ukáže, kto kde býval, študoval a pracoval.
          </span>
        }
        actions={<div className="max-md:hidden">{layerChips}</div>}
      />
      {/* Phones: the layers as one strip that scrolls sideways. */}
      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-8 sm:px-8 md:hidden">{layerChips}</div>
      <div className="flex flex-wrap items-stretch gap-5">
        <aside
          aria-label="Osoby na mape"
          className="flex max-w-[300px] min-w-0 flex-[1_1_240px] flex-col gap-1 rounded-[20px] border border-kr-line bg-kr-card p-4 max-md:hidden"
        >
          <div className="mx-1 mb-2 flex items-center">
            <span className="font-serif text-lg font-semibold text-kr-ink">Osoby</span>
            <button
              type="button"
              onClick={() => setHidden(new Set())}
              className="ml-auto min-h-8 cursor-pointer text-[13px] font-medium text-kr-accent"
            >
              Všetci
            </button>
          </div>
          {withStays.length === 0 ? (
            <Empty>Zatiaľ nikto nemá zapísané miesta s polohou.</Empty>
          ) : null}
          {current.map((entry) => {
            const off = hidden.has(entry.person.id)

            return (
              <button
                key={entry.person.id}
                type="button"
                aria-pressed={!off}
                onClick={() => togglePerson(entry.person.id)}
                className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left ${off ? 'opacity-45' : 'bg-kr-paper'}`}
              >
                <span
                  className="size-3.5 shrink-0 rounded-full"
                  style={{ background: entry.colour }}
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-kr-ink">
                    {entry.person.name}
                  </span>
                  <span className="truncate text-xs text-kr-muted">
                    {entry.stay
                      ? `${entry.stay.place.name} · ${kindWord[entry.stay.event.type as Layer]}`
                      : '—'}
                  </span>
                </span>
              </button>
            )
          })}
          {withStays.length < family.peopleList.length ? (
            <p className="mt-2 px-1 text-xs text-kr-muted">
              {family.peopleList.length - withStays.length} osôb zatiaľ nemá bývanie, štúdium ani
              prácu s miestom.
            </p>
          ) : null}
        </aside>

        <Card
          aria-label="Mapa"
          className="flex min-w-0 flex-[999_1_560px] flex-col overflow-hidden"
        >
          <div className="relative h-[52dvh] bg-[#e8eef0] md:h-[min(62vh,560px)]">
            <MapCanvas
              label="Mapa bydlísk rodiny"
              points={points}
              lines={lines}
              fitKey={[...hidden].join(',')}
              onPointClick={setSelectedPlace}
            />
          </div>
          {/* Phones: play, year and slider in one row, right under the map. */}
          <div className="flex items-center gap-3 border-t border-kr-line p-3 md:flex-wrap md:gap-4 md:px-5 md:py-4">
            <button
              type="button"
              aria-label={playing ? 'Pozastaviť' : 'Prehrať'}
              onClick={() => setPlaying((on) => !on)}
              className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-kr-accent text-white hover:bg-kr-accent-700 md:size-[52px]"
            >
              <Icon name={playing ? 'pause' : 'play'} className="size-5" />
            </button>
            <output
              htmlFor="map-year"
              className="w-[76px] shrink-0 font-serif text-[30px]/none font-semibold text-kr-ink tabular-nums md:w-[104px] md:text-[40px]/none"
            >
              {year}
            </output>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:flex-[1_1_320px]">
              <label htmlFor="map-year" className="text-xs text-kr-muted max-md:sr-only">
                Rok na mape
              </label>
              <input
                id="map-year"
                type="range"
                min={minYear}
                max={thisYear}
                step={1}
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
                className="h-6 w-full accent-kr-accent"
              />
              <div
                aria-hidden="true"
                className="flex justify-between text-[11px] text-kr-muted tabular-nums"
              >
                <span>{minYear}</span>
                <span>{Math.round((minYear + thisYear) / 2)}</span>
                <span>{thisYear}</span>
              </div>
            </div>
            <div className="max-md:hidden">
              <Segmented
                size="sm"
                label="Rýchlosť"
                value={speed}
                onChange={setSpeed}
                options={[
                  { value: '1', label: '1×' },
                  { value: '4', label: '4×' },
                ]}
              />
            </div>
            <div className="flex gap-1 max-md:hidden">
              <IconBtn
                icon="back"
                label="O rok späť"
                onClick={() => setYear((y) => Math.max(minYear, y - 1))}
              />
              <IconBtn
                icon="chev"
                label="O rok ďalej"
                onClick={() => setYear((y) => Math.min(thisYear, y + 1))}
              />
            </div>
          </div>
        </Card>

        {/* Phones: who is on the map, as chips under it (tap to hide or show). */}
        {withStays.length > 0 ? (
          <div className="-mx-4 -my-1.5 w-[calc(100%+2rem)] overflow-x-auto px-4 sm:-mx-8 sm:w-[calc(100%+4rem)] sm:px-8 md:hidden">
            <div role="group" aria-label="Osoby na mape" className="flex w-max gap-1.5">
              {current.map((entry) => {
                const off = hidden.has(entry.person.id)

                return (
                  <button
                    key={entry.person.id}
                    type="button"
                    aria-pressed={!off}
                    onClick={() => togglePerson(entry.person.id)}
                    className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] font-medium ${
                      off
                        ? 'border-dashed border-kr-edge bg-transparent text-kr-muted'
                        : 'border-kr-line bg-kr-card text-kr-ink'
                    }`}
                  >
                    <span
                      className={`size-3 shrink-0 rounded-full ${off ? 'opacity-40' : ''}`}
                      style={{ background: entry.colour }}
                    />
                    {entry.person.shortName}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        <aside
          aria-label="Miesta v danom roku"
          className="flex max-w-[320px] min-w-0 flex-[1_1_260px] flex-col gap-2.5 rounded-[20px] border border-kr-line bg-kr-card p-4"
        >
          <span className="font-serif text-lg font-semibold text-kr-ink">V roku {year}</span>
          {placeGroups.length === 0 ? (
            <p className="text-sm text-kr-muted">V tomto roku nemáme o nikom miesto.</p>
          ) : null}
          {placeGroups.map(([id, group]) => (
            <div
              key={id}
              className={`flex flex-col gap-1.5 border-t border-kr-line pt-2.5 ${id === selectedPlace ? 'rounded-lg bg-kr-ochre-tint/60 px-2' : ''}`}
            >
              <span className="flex items-center gap-1.5 text-sm font-semibold text-kr-ink">
                <Icon name="pin" className="size-[15px]" />
                {group.name}
              </span>
              {group.items.map((entry) => (
                <Link
                  key={entry.person.id}
                  href={personHref(entry.person.id)}
                  className="flex items-center gap-2 text-[13px] hover:underline"
                >
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: entry.colour }}
                  />
                  <span className="text-kr-body">{entry.person.name}</span>
                  <span className="ml-auto text-right whitespace-nowrap text-kr-muted">
                    {entry.stay
                      ? `${kindWord[entry.stay.event.type as Layer]} · ${stayLabel(entry.stay)}`
                      : ''}
                  </span>
                </Link>
              ))}
            </div>
          ))}
          {placesWithoutCoords > 0 ? (
            <p className="mt-auto pt-3 text-xs text-kr-muted">
              {placesWithoutCoords} miest nemá súradnice – doplňte ich v karte „miesta“ (Lat, Lng).
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
