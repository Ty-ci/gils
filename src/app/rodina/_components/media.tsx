'use client'

import { useState } from 'react'

import { MediaEditor } from '@/app/rodina/_components/editors'
import { nameOrText, PeopleChips } from '@/app/rodina/_components/people'
import { Btn, Card, CenterDialog, Chip, Empty, Icon, Segmented } from '@/app/rodina/_components/ui'
import { mediaUrl, useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { formatFuzzy, parsePartial } from '@/lib/rodina/fuzzyDate'
import type { Media, MediaKind } from '@/lib/rodina/graph'

const dateLabel = (value: string) => {
  const parsed = parsePartial(value)

  return parsed ? formatFuzzy({ from: parsed, to: '', precision: 'presne' }) : value
}

const driveLink = (item: Media) =>
  item.fileId ? `https://drive.google.com/file/d/${item.fileId}/view` : null

const Placeholder = ({ kind }: { kind: MediaKind }) => (
  <span className="flex size-full items-center justify-center bg-kr-photo text-[#8c7d66]">
    <Icon
      name={
        kind === 'foto' ? 'photo' : kind === 'video' ? 'video' : kind === 'audio' ? 'mic' : 'doc'
      }
      className="size-7"
    />
  </span>
)

const Lightbox = ({
  items,
  index,
  onClose,
  onMove,
}: {
  items: Media[]
  index: number
  onClose: () => void
  onMove: (i: number) => void
}) => {
  const item = items[index]
  const src = mediaUrl(item.fileId, 1600)

  return (
    <CenterDialog isOpen onClose={onClose} title={item.title}>
      <div className="flex flex-col gap-3">
        <div className="flex max-h-[65vh] items-center justify-center overflow-hidden rounded-xl bg-kr-ink/90">
          {src ? (
            <img src={src} alt={item.title} className="max-h-[65vh] w-auto object-contain" />
          ) : (
            <div className="aspect-4/3 w-full">
              <Placeholder kind="foto" />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-kr-muted">
          {item.row.date ? <span>{dateLabel(item.row.date)}</span> : null}
          <PeopleChips ids={item.people} />
          <span className="ml-auto flex gap-1.5">
            <Btn
              icon="back"
              aria-label="Predchádzajúca"
              disabled={index === 0}
              onClick={() => onMove(index - 1)}
            >
              <span className="sr-only">Predchádzajúca</span>
            </Btn>
            <Btn
              aria-label="Ďalšia"
              disabled={index === items.length - 1}
              onClick={() => onMove(index + 1)}
            >
              <Icon name="chev" className="size-4" />
            </Btn>
          </span>
        </div>
        {item.row.note ? <p className="text-sm">{item.row.note}</p> : null}
      </div>
    </CenterDialog>
  )
}

export const PhotoGrid = ({
  items,
  onEdit,
}: {
  items: Media[]
  onEdit?: (item: Media) => void
}) => {
  const [open, setOpen] = useState<number | null>(null)

  return (
    <>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4">
        {items.map((item, index) => {
          const src = mediaUrl(item.fileId, 480)

          return (
            <li key={item.id} className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setOpen(index)}
                aria-label={`Otvoriť fotku: ${item.title}`}
                className="aspect-4/3 w-full cursor-pointer overflow-hidden rounded-xl border border-kr-line focus-visible:outline-2 focus-visible:outline-kr-accent"
              >
                {src ? (
                  <img src={src} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  <Placeholder kind="foto" />
                )}
              </button>
              <div className="flex items-start gap-2">
                <div className="flex min-w-0 flex-col">
                  <span className="text-sm font-semibold text-kr-ink">{item.title}</span>
                  <span className="text-xs text-kr-muted">
                    {[
                      dateLabel(item.row.date),
                      item.people.length ? `${item.people.length} os.` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                {onEdit ? (
                  <button
                    type="button"
                    aria-label={`Upraviť ${item.title}`}
                    onClick={() => onEdit(item)}
                    className="ml-auto cursor-pointer rounded-lg p-1.5 text-kr-muted hover:bg-kr-paper"
                  >
                    <Icon name="edit" className="size-4" />
                  </button>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
      {open !== null && items[open] ? (
        <Lightbox items={items} index={open} onClose={() => setOpen(null)} onMove={setOpen} />
      ) : null}
    </>
  )
}

export const RecordingCard = ({ item, onEdit }: { item: Media; onEdit?: () => void }) => {
  const family = useFamily()
  const src = mediaUrl(item.fileId)
  const link = driveLink(item)

  return (
    <Card as="article" className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-kr-accent text-white">
          <Icon name={item.kind === 'video' ? 'video' : 'mic'} className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="font-semibold text-kr-ink">{item.title}</span>
          <span className="text-xs text-kr-muted">
            {[
              item.row.narrator ? `rozpráva ${nameOrText(family, item.row.narrator)}` : '',
              dateLabel(item.row.date),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <span className="ml-auto flex items-center gap-1">
          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg p-1.5 text-[13px] font-medium text-kr-accent"
            >
              <Icon name="drive" className="size-4" />
              Drive
            </a>
          ) : null}
          {onEdit ? (
            <button
              type="button"
              aria-label={`Upraviť ${item.title}`}
              onClick={onEdit}
              className="cursor-pointer rounded-lg p-1.5 text-kr-muted hover:bg-kr-paper"
            >
              <Icon name="edit" className="size-4" />
            </button>
          ) : null}
        </span>
      </div>
      {src ? (
        item.kind === 'video' ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video controls preload="metadata" src={src} className="w-full rounded-xl bg-kr-ink" />
        ) : (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <audio controls preload="none" src={src} className="w-full" />
        )
      ) : (
        <p className="text-sm text-kr-muted">Súbor zatiaľ nie je pripojený.</p>
      )}
      {item.row.transcript ? (
        <details className="rounded-[10px] bg-kr-paper px-3 py-2.5 text-sm">
          <summary className="cursor-pointer text-kr-body">
            {item.row.transcript.slice(0, 160)}
            {item.row.transcript.length > 160 ? '…' : ''}
          </summary>
          {item.row.transcript.length > 160 ? (
            <p className="mt-2 whitespace-pre-line text-kr-body">{item.row.transcript}</p>
          ) : null}
        </details>
      ) : null}
      {item.people.length ? <PeopleChips ids={item.people} /> : null}
    </Card>
  )
}

/** Photos, recordings, videos and documents of a person, with filters and editing. */
export const MediaSection = ({ items, personId }: { items: Media[]; personId?: string }) => {
  const { editing } = useFamilyContext()
  const [filter, setFilter] = useState<'all' | MediaKind>('all')
  const [editingItem, setEditingItem] = useState<Media | null | 'new'>(null)
  const count = (kind: MediaKind) => items.filter((item) => item.kind === kind).length
  const shown = items.filter((item) => filter === 'all' || item.kind === filter)
  const photos = shown.filter((item) => item.kind === 'foto')
  const others = shown.filter((item) => item.kind === 'audio' || item.kind === 'video')
  const docs = shown.filter((item) => item.kind === 'dokument')

  return (
    <Card id="media" className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="font-serif text-[26px] font-semibold text-kr-ink">Fotky, nahrávky, videá</h2>
        <span className="text-[13px] text-kr-muted">Uložené v Google Drive, pripojené odkazom</span>
        {editing ? (
          <Btn icon="link" className="ml-auto" onClick={() => setEditingItem('new')}>
            Pridať z Drive
          </Btn>
        ) : null}
      </div>
      {items.length === 0 ? (
        <Empty>
          Zatiaľ žiadne médiá. {editing ? 'Pridajte odkaz na súbor v Google Drive.' : ''}
        </Empty>
      ) : (
        <>
          <Segmented
            size="sm"
            label="Filter médií"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `Všetko · ${items.length}` },
              { value: 'foto', label: `Fotky · ${count('foto')}`, icon: 'photo' },
              { value: 'audio', label: `Nahrávky · ${count('audio')}`, icon: 'mic' },
              { value: 'video', label: `Videá · ${count('video')}`, icon: 'video' },
              { value: 'dokument', label: `Dokumenty · ${count('dokument')}`, icon: 'doc' },
            ]}
          />
          {photos.length ? (
            <PhotoGrid items={photos} onEdit={editing ? setEditingItem : undefined} />
          ) : null}
          {others.length ? (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4">
              {others.map((item) => (
                <RecordingCard
                  key={item.id}
                  item={item}
                  onEdit={editing ? () => setEditingItem(item) : undefined}
                />
              ))}
            </div>
          ) : null}
          {docs.length ? (
            <ul className="flex flex-col gap-2">
              {docs.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-kr-line px-3 py-2.5"
                >
                  <Icon name="doc" className="size-5 text-kr-muted" />
                  <span className="font-medium text-kr-ink">{item.title}</span>
                  {item.row.date ? <Chip>{dateLabel(item.row.date)}</Chip> : null}
                  {driveLink(item) ? (
                    <a
                      className="ml-auto text-sm font-medium text-kr-accent"
                      href={mediaUrl(item.fileId) ?? '#'}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Otvoriť
                    </a>
                  ) : null}
                  {editing ? (
                    <button
                      type="button"
                      aria-label="Upraviť"
                      onClick={() => setEditingItem(item)}
                      className="cursor-pointer p-1.5 text-kr-muted"
                    >
                      <Icon name="edit" className="size-4" />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
      {editingItem ? (
        <MediaEditor
          media={editingItem === 'new' ? null : editingItem}
          initialPeople={personId ? [personId] : []}
          onClose={() => setEditingItem(null)}
        />
      ) : null}
    </Card>
  )
}
