'use client'

// Pickers used by the editors: people, places (with OpenStreetMap search),
// fuzzy dates, sources and certainty.

import { useEffect, useMemo, useState } from 'react'
import {
  Button as AriaButton,
  ComboBox,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
} from 'react-aria-components'

import {
  Btn,
  Chip,
  Field,
  Icon,
  inputClass,
  Segmented,
  Select,
  TextInput,
} from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { type PlaceHit, searchPlaces } from '@/app/rodina/actions'
import {
  formatFuzzy,
  formatPartial,
  type FuzzyDate,
  parsePartial,
  type Precision,
  precisionLabels,
  precisions,
} from '@/lib/rodina/fuzzyDate'
import { type Certainty, newId, plain } from '@/lib/rodina/graph'
import { blankRow, type PlaceRow, type SourceRow } from '@/lib/rodina/schema'

const listBoxClass =
  'max-h-72 w-[var(--trigger-width)] overflow-auto rounded-xl border border-kr-line bg-kr-card p-1 shadow-kr outline-none'
const itemClass =
  'flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm text-kr-ink outline-none data-[focused]:bg-kr-paper data-[selected]:font-semibold'

// ── People ───────────────────────────────────────────────────────────────────

/** Pick one person (or none). */
export const PersonPicker = ({
  label,
  value,
  onChange,
  exclude = [],
  allowEmpty = true,
}: {
  label: string
  value: string
  onChange: (id: string) => void
  exclude?: string[]
  allowEmpty?: boolean
}) => {
  const family = useFamily()
  const items = useMemo(
    () => [
      ...(allowEmpty ? [{ id: '', name: '— nikto —', note: '' }] : []),
      ...family.peopleList
        .filter((person) => !exclude.includes(person.id))
        .map((person) => ({ id: person.id, name: person.name, note: person.lifespan })),
    ],
    [family, exclude, allowEmpty],
  )

  return (
    <ComboBox
      className="flex min-w-0 flex-col gap-1.5"
      defaultItems={items}
      selectedKey={value}
      onSelectionChange={(key) => onChange(key === null ? '' : String(key))}
      menuTrigger="focus"
    >
      <Label className="text-[13px] font-medium text-kr-body">{label}</Label>
      <div className="relative">
        <Input className={`${inputClass} pr-10`} />
        <AriaButton className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center text-kr-muted">
          <Icon name="chev" className="size-4 rotate-90" />
        </AriaButton>
      </div>
      <Popover className={listBoxClass}>
        <ListBox>
          {(item: { id: string; name: string; note: string }) => (
            <ListBoxItem id={item.id} textValue={item.name} className={itemClass}>
              {item.name}
              {item.note ? (
                <span className="ml-auto text-xs text-kr-muted">{item.note}</span>
              ) : null}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  )
}

/** Pick several people: chips plus a picker that adds one at a time. */
export const PeoplePicker = ({
  label,
  value,
  onChange,
}: {
  label: string
  value: string[]
  onChange: (ids: string[]) => void
}) => {
  const family = useFamily()
  const [picking, setPicking] = useState('')

  return (
    <div className="flex flex-col gap-2">
      <PersonPicker
        key={value.join(',')}
        label={label}
        value={picking}
        exclude={value}
        onChange={(id) => {
          if (id) {
            onChange([...value, id])
          }
          setPicking('')
        }}
      />
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Vybrané osoby">
          {value.map((id) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => onChange(value.filter((other) => other !== id))}
                aria-label={`Odobrať ${family.people.get(id)?.name ?? id}`}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-kr-line bg-kr-paper px-3 text-[13px] text-kr-body hover:border-kr-edge"
              >
                {family.people.get(id)?.name ?? id}
                <Icon name="x" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

// ── Places ───────────────────────────────────────────────────────────────────

export type PlaceChoice = { id: string; created: PlaceRow | null }

/**
 * Pick a place the chronicle knows, or look one up on OpenStreetMap; a new
 * place comes back in `created`, to be saved with the rest of the change.
 */
export const PlacePicker = ({
  label,
  value,
  onChange,
}: {
  label: string
  value: PlaceChoice
  onChange: (choice: PlaceChoice) => void
}) => {
  const family = useFamily()
  const { editPassword } = useFamilyContext()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<PlaceHit[]>([])
  const [searching, setSearching] = useState(false)
  const current = value.created ?? family.places.get(value.id)?.row ?? null

  const known = useMemo(() => {
    const word = plain(query)

    return [...family.places.values()]
      .filter((place) => !word || plain(`${place.name} ${place.row.municipality}`).includes(word))
      .slice(0, 6)
  }, [family, query])

  useEffect(() => {
    if (query.trim().length < 3) {
      setHits([])

      return undefined
    }
    let active = true
    const timer = setTimeout(() => {
      setSearching(true)
      searchPlaces(editPassword(), query).then(
        (result) => {
          if (active) {
            setHits(result)
            setSearching(false)
          }
        },
        () => active && setSearching(false),
      )
    }, 450)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, editPassword])

  if (current) {
    return (
      <Field label={label}>
        <div className="flex min-h-11 items-center gap-2 rounded-[10px] border border-kr-edge bg-kr-card px-3">
          <Icon name="pin" className="size-4 text-kr-muted" />
          <span className="min-w-0 flex-1 truncate text-[15px] text-kr-ink">
            {current.name}
            {current.lat ? (
              <span className="ml-2 text-xs text-kr-muted">
                {current.lat}, {current.lng}
              </span>
            ) : (
              <span className="ml-2 text-xs text-kr-clay-ink">bez súradníc</span>
            )}
          </span>
          <button
            type="button"
            className="cursor-pointer text-sm font-medium text-kr-accent"
            onClick={() => onChange({ id: '', created: null })}
          >
            Zmeniť
          </button>
        </div>
      </Field>
    )
  }

  return (
    <div className="flex flex-col gap-1.5">
      <TextInput
        label={label}
        value={query}
        onChange={setQuery}
        placeholder="Napíšte obec alebo mesto…"
      />
      {query ? (
        <ul className="flex flex-col rounded-xl border border-kr-line bg-kr-card p-1">
          {known.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                className={`${itemClass} w-full`}
                onClick={() => onChange({ id: place.id, created: null })}
              >
                <Icon name="pin" className="size-4 text-kr-muted" />
                {place.name}
                <span className="ml-auto text-xs text-kr-muted">v kronike</span>
              </button>
            </li>
          ))}
          {hits.map((hit) => (
            <li key={`${hit.lat},${hit.lng}`}>
              <button
                type="button"
                className={`${itemClass} w-full text-left`}
                onClick={() => {
                  const id = newId('m', hit.name, family.places.keys())
                  onChange({
                    id,
                    created: blankRow('miesta', {
                      id,
                      name: hit.name,
                      municipality: hit.municipality,
                      country: hit.country,
                      lat: hit.lat,
                      lng: hit.lng,
                    }),
                  })
                }}
              >
                <Icon name="map" className="size-4 text-kr-muted" />
                <span className="min-w-0 truncate">{hit.label}</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className={`${itemClass} w-full text-kr-accent`}
              onClick={() => {
                const id = newId('m', query, family.places.keys())
                onChange({ id, created: blankRow('miesta', { id, name: query.trim() }) })
              }}
            >
              <Icon name="plus" className="size-4" />
              Použiť „{query.trim()}“ bez súradníc
            </button>
          </li>
          {searching ? (
            <li className="px-2.5 py-2 text-xs text-kr-muted">Hľadám na mape…</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  )
}

// ── Dates ────────────────────────────────────────────────────────────────────

/**
 * A remembered date: how sure we are (presne, približne, medzi, pred, po,
 * nevieme) and one or two dates typed as 1924, 3/1924 or 14. 3. 1924.
 */
export const FuzzyDateField = ({
  label,
  value,
  onChange,
  toLabel,
}: {
  label: string
  value: FuzzyDate
  onChange: (value: FuzzyDate) => void
  /** Show a second „do“ date even when not `medzi` (stays: until when). */
  toLabel?: string
}) => {
  const [fromText, setFromText] = useState(formatPartial(value.from))
  const [toText, setToText] = useState(formatPartial(value.to))
  // The value changed from outside (the form's undo): the text follows - unless
  // it already says the same, or is a date still being typed.
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    if ((parsePartial(fromText) ?? value.from) !== value.from) {
      setFromText(formatPartial(value.from))
    }
    // A hidden „do“ keeps its text, for when „medzi“ comes back.
    const toShown = value.precision === 'medzi' || Boolean(toLabel)
    if (toShown && (parsePartial(toText) ?? value.to) !== value.to) {
      setToText(formatPartial(value.to))
    }
  }
  const fromParsed = parsePartial(fromText)
  const toParsed = parsePartial(toText)
  const showTo = value.precision === 'medzi' || Boolean(toLabel)

  const update = (next: { from?: string; to?: string; precision?: Precision }) => {
    const from = next.from !== undefined ? parsePartial(next.from) : fromParsed
    const to = next.to !== undefined ? parsePartial(next.to) : toParsed
    onChange({
      from: from ?? value.from,
      to: showTo || next.precision === 'medzi' ? (to ?? value.to) : '',
      precision: next.precision ?? value.precision,
    })
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1.5 text-[13px] font-medium text-kr-body">{label}</legend>
      <Segmented
        size="sm"
        label={`${label}: presnosť`}
        options={precisions.map((precision) => ({
          value: precision,
          label: precisionLabels[precision],
        }))}
        value={value.precision}
        onChange={(precision) => update({ precision })}
      />
      {value.precision === 'nevieme' ? null : (
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={value.precision === 'medzi' ? 'Od' : 'Dátum'}
            hint={
              fromParsed === null ? (
                <span className="text-kr-clay-ink">Napíšte 1924, 3/1924 alebo 14. 3. 1924</span>
              ) : null
            }
          >
            <input
              value={fromText}
              onChange={(event) => {
                setFromText(event.target.value)
                update({ from: event.target.value })
              }}
              placeholder="napr. 14. 3. 1924"
              aria-invalid={fromParsed === null || undefined}
              className={inputClass}
            />
          </Field>
          {showTo ? (
            <Field
              label={value.precision === 'medzi' ? 'Do' : (toLabel ?? 'Do')}
              hint={
                toParsed === null ? <span className="text-kr-clay-ink">Neplatný dátum</span> : null
              }
            >
              <input
                value={toText}
                onChange={(event) => {
                  setToText(event.target.value)
                  update({ to: event.target.value })
                }}
                placeholder="prázdne = doteraz"
                className={inputClass}
              />
            </Field>
          ) : null}
        </div>
      )}
      {value.from ? (
        <span className="text-xs text-kr-muted">Zobrazí sa: {formatFuzzy(value)}</span>
      ) : null}
    </fieldset>
  )
}

// ── Sources and certainty ────────────────────────────────────────────────────

export type SourceChoice = { id: string; created: SourceRow | null }

/** Where a fact comes from: an existing source, or a new one written with the change. */
export const SourcePicker = ({
  value,
  onChange,
}: {
  value: SourceChoice
  onChange: (choice: SourceChoice) => void
}) => {
  const family = useFamily()
  const [adding, setAdding] = useState(Boolean(value.created))
  const draft = value.created ?? blankRow('zdroje', { type: 'rozhovor' })

  const sources = [...family.sources.values()].sort((a, b) => b.row.date.localeCompare(a.row.date))

  if (adding) {
    const set = (patch: Partial<SourceRow>) => {
      const next = { ...draft, ...patch } as SourceRow
      const label = [family.people.get(next.narrator)?.name, next.date, next.description]
        .filter(Boolean)
        .join(' ')
      const id = value.created?.id || newId('z', label || next.type, family.sources.keys())
      onChange({ id, created: { ...next, id } })
    }

    return (
      <fieldset className="flex flex-col gap-3 rounded-xl border border-kr-line bg-kr-paper p-3">
        <legend className="px-1 text-[13px] font-medium text-kr-body">Nový zdroj</legend>
        <Select
          label="Druh"
          value={draft.type}
          onChange={(type) => set({ type })}
          options={['rozhovor', 'dokument', 'fotka', 'spomienka'].map((type) => ({
            value: type,
            label: type,
          }))}
        />
        <PersonPicker
          label="Kto to povedal / komu patrí spomienka"
          value={draft.narrator}
          onChange={(narrator) => set({ narrator })}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextInput
            label="Kedy (rrrr-mm-dd)"
            value={draft.date}
            onChange={(date) => set({ date })}
            placeholder="2026-11-26"
          />
          <TextInput
            label="Popis"
            value={draft.description}
            onChange={(description) => set({ description })}
          />
        </div>
        <Btn
          variant="ghost"
          className="self-start"
          onClick={() => {
            setAdding(false)
            onChange({ id: '', created: null })
          }}
        >
          Vybrať existujúci zdroj
        </Btn>
      </fieldset>
    )
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Select
        label="Odkiaľ to vieme"
        value={value.id}
        onChange={(id) => onChange({ id, created: null })}
        options={[
          { value: '', label: '— nevyplnené —' },
          ...sources.map((source) => ({
            value: source.id,
            label: `${source.label} (${source.row.type || 'zdroj'})`,
          })),
        ]}
      />
      <Btn variant="ghost" icon="plus" className="self-start" onClick={() => setAdding(true)}>
        Nový zdroj
      </Btn>
    </div>
  )
}

export const CertaintyPicker = ({
  value,
  onChange,
}: {
  value: Certainty
  onChange: (value: Certainty) => void
}) => (
  <div className="flex flex-col gap-1.5">
    <span className="text-[13px] font-medium text-kr-body">Istota</span>
    <Segmented
      size="sm"
      label="Istota"
      value={value}
      onChange={onChange}
      options={[
        { value: '', label: 'Neuvedené' },
        { value: 'iste', label: 'Isté', icon: 'check' },
        { value: 'asi', label: 'Asi', icon: 'help' },
        { value: 'neiste', label: 'Neisté', icon: 'x' },
      ]}
    />
  </div>
)

export const certaintyChip = (certainty: Certainty) => {
  if (certainty === 'neiste') {
    return <Chip tone="clay">neisté</Chip>
  }
  if (certainty === 'asi') {
    return <Chip tone="ochre">asi</Chip>
  }
  if (certainty === 'iste') {
    return <Chip tone="green">overené</Chip>
  }

  return null
}
