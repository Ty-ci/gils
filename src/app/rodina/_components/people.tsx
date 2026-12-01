'use client'

import Link from 'next/link'

import { Avatar, Chip, Icon, type Tone } from '@/app/rodina/_components/ui'
import { mediaUrl, useFamily } from '@/app/rodina/_lib/FamilyContext'
import type { Family, Person } from '@/lib/rodina/graph'

/** Colour of a family branch: the first two branches get blue and terracotta. */
export const toneOf = (family: Family, person: Person | undefined | null): Tone => {
  const index = person ? family.branches.indexOf(person.branch) : -1
  if (index === 0) {
    return 'accent'
  }
  if (index === 1) {
    return 'clay'
  }

  return 'ochre'
}

export const toneDot: Record<Tone, string> = {
  accent: 'bg-kr-accent',
  clay: 'bg-kr-clay',
  ochre: 'bg-kr-ochre',
}

export const toneText: Record<Tone, string> = {
  accent: 'text-kr-accent',
  clay: 'text-kr-clay-ink',
  ochre: 'text-kr-ochre-ink',
}

/** The portrait photo of a person, if one is set or any photo is tagged with them. */
export const portraitOf = (family: Family, person: Person, width = 160): string | null => {
  const chosen = family.media.find((item) => item.id === person.row.portrait)
  const fallback = family.media.find((item) => item.kind === 'foto' && item.people[0] === person.id)

  return mediaUrl((chosen ?? fallback)?.fileId ?? null, width)
}

export const PersonAvatar = ({ person, size = 44 }: { person: Person; size?: number }) => {
  const family = useFamily()

  return (
    <Avatar
      initials={person.initials}
      tone={toneOf(family, person)}
      size={size}
      uncertain={person.uncertain}
      src={portraitOf(family, person, size * 2)}
    />
  )
}

export const personHref = (id: string) => `/rodina/osoba/${encodeURIComponent(id)}`

/** A compact clickable row: avatar, name, relation and years. */
export const PersonRow = ({ person, note }: { person: Person; note?: string | null }) => (
  <Link
    href={personHref(person.id)}
    className="flex min-h-11 items-center gap-2.5 rounded-xl p-2 hover:bg-kr-paper focus-visible:outline-2 focus-visible:outline-kr-accent"
  >
    <PersonAvatar person={person} size={38} />
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-serif text-[15px] font-semibold text-kr-ink">
        {person.name}
      </span>
      <span className="truncate text-xs text-kr-muted">
        {[note, person.lifespan].filter(Boolean).join(' · ')}
      </span>
    </span>
    <Icon name="chev" className="ml-auto size-4 text-kr-muted" />
  </Link>
)

/** Names of people by id, as chips; unknown ids shown as they are. */
export const PeopleChips = ({ ids }: { ids: string[] }) => {
  const family = useFamily()

  return (
    <span className="flex flex-wrap gap-1.5">
      {ids.map((id) => {
        const person = family.people.get(id)

        return person ? (
          <Link
            key={id}
            href={personHref(id)}
            className="rounded-full focus-visible:outline-2 focus-visible:outline-kr-accent"
          >
            <Chip>{person.name}</Chip>
          </Link>
        ) : (
          <Chip key={id}>{id}</Chip>
        )
      })}
    </span>
  )
}

/** A narrator or „who knows“ value: a person's name if it is an ID, else the text. */
export const nameOrText = (family: Family, value: string) => family.people.get(value)?.name ?? value
