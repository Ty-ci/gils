'use client'

// Pieces about one person used on several pages: quick contact buttons, the
// short scouting path, and a row of the directory.

import Link from 'next/link'

import { Avatar, Icon, SpojkaTag, StatusDot, YearStrip } from '@/app/jednotka/alumni/_components/ui'
import { ROUTE, useAlumni } from '@/app/jednotka/alumni/_lib/AlumniContext'
import {
  contactLinks,
  formatDate,
  formatInterval,
  holderName,
  type Person,
  ZBOR_COLOR,
} from '@/lib/alumni/model'

export const personHref = (id: string) => `${ROUTE}/osoba/${encodeURIComponent(id)}`

export const personColor = (person: Person) => person.mainUnit?.color ?? ZBOR_COLOR

const actionClass =
  'flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border-[1.5px] border-(--al-ink) bg-(--al-card) text-[13px] font-semibold text-(--al-ink) no-underline hover:bg-(--al-paper)'

/** Call / message / e-mail, whichever the person has; the preferred channel first. */
export const ContactButtons = ({ person, onLog }: { person: Person; onLog?: () => void }) => {
  const links = contactLinks(person)
  const message =
    links.preferred === 'whatsapp' && links.whatsapp
      ? { href: links.whatsapp, label: 'WhatsApp' }
      : links.sms
        ? { href: links.sms, label: person.row.channel === 'Signal' ? 'Správa' : 'SMS' }
        : null

  return (
    <div className="grid grid-cols-4 gap-2">
      {links.call ? (
        <a href={links.call} className={actionClass}>
          <Icon name="phone" />
          Zavolať
        </a>
      ) : null}
      {message ? (
        <a href={message.href} className={actionClass} target={message.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">
          <Icon name="chat" />
          {message.label}
        </a>
      ) : null}
      {links.email ? (
        <a href={links.email} className={actionClass}>
          <Icon name="mail" />
          E-mail
        </a>
      ) : null}
      {onLog ? (
        <button
          type="button"
          onClick={onLog}
          className={`${actionClass} cursor-pointer border-(--al-green)! bg-(--al-green)! text-(--al-paper)!`}
        >
          <Icon name="plus" />
          Zápis
        </button>
      ) : null}
      {!links.call && !links.email ? (
        <p className="col-span-3 m-0 self-center text-sm text-(--al-orange-ink)">
          Bez kontaktu – skús cez niekoho z jeho kruhov.
        </p>
      ) : null}
    </div>
  )
}

/** The roles someone held, oldest first, with who they took over from and handed to. */
export const RoleList = ({ person, compact = false }: { person: Person; compact?: boolean }) => {
  const alumni = useAlumni()
  const items = [
    ...person.memberships.map((m) => ({
      key: m.id,
      at: m.span.from,
      when: formatInterval(m.span),
      what: `člen: ${m.unit?.name ?? '?'}`,
      lead: false,
      top: false,
      line: '',
    })),
    ...person.roles.map((r) => ({
      key: r.id,
      at: r.span.from + 0.01,
      when: formatInterval(r.span),
      what: [r.role, r.unit && r.unit.kind !== 'zbor' ? r.unit.name : ''].filter(Boolean).join(' · '),
      lead: true,
      top: r.unit?.kind === 'zbor',
      line: [
        r.before ? `prevzal(a) od ${holderName(alumni, r.before)}` : '',
        r.after ? `odovzdal(a): ${holderName(alumni, r.after)}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    })),
  ].sort((a, b) => a.at - b.at)

  if (!items.length) {
    return <p className="m-0 text-sm text-(--al-muted)">Skautská cesta zatiaľ nie je zapísaná.</p>
  }

  return (
    <ol className={`m-0 flex list-none flex-col border-l-2 border-(--al-ink) pl-4 ${compact ? 'gap-2' : 'gap-3.5'}`}>
      {items.map((item) => (
        <li key={item.key} className="relative flex flex-col gap-0.5">
          <span
            aria-hidden="true"
            className="absolute top-1 left-[-23px] size-3 rounded-full border-2"
            style={{
              background: item.top ? 'var(--al-orange)' : item.lead ? 'var(--al-green)' : 'var(--al-card)',
              borderColor: item.top ? 'var(--al-orange)' : item.lead ? 'var(--al-green)' : 'var(--al-ink)',
            }}
          />
          <span className="al-mono text-xs text-(--al-muted)">{item.when}</span>
          <span className={item.lead ? 'font-semibold' : ''}>{item.what}</span>
          {item.line && !compact ? <span className="text-[13px] text-(--al-muted)">{item.line}</span> : null}
        </li>
      ))}
    </ol>
  )
}

/** One row of the directory: a card on phones, a table row on wide screens. */
export const DirectoryRow = ({
  person,
  selected,
  onSelect,
}: {
  person: Person
  selected: boolean
  onSelect: (event: React.MouseEvent) => void
}) => {
  const alumni = useAlumni()
  const color = personColor(person)
  const call = contactLinks(person).call

  return (
    <li
      className={`flex items-stretch border-(--al-ink) max-md:mb-2.5 max-md:rounded-lg max-md:border-[1.5px] max-md:bg-(--al-card) md:border-b md:border-b-[#ddd3bd] ${
        selected ? 'bg-(--al-highlight) md:shadow-[inset_4px_0_0_var(--al-orange)]' : ''
      }`}
    >
      <Link
        href={personHref(person.id)}
        onClick={onSelect}
        className="flex min-w-0 flex-1 gap-3 p-3 text-(--al-ink) no-underline md:grid md:grid-cols-[40px_minmax(150px,1.3fr)_148px_minmax(160px,1.4fr)_96px] md:items-center md:px-4 md:py-2.5"
      >
        <Avatar person={person} size={40} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-1.5">
            <span className="al-display text-[17px]/tight font-bold">{person.display}</span>
            {person.isSpojka ? <SpojkaTag /> : null}
          </span>
          <span className="truncate text-[13px] text-(--al-muted)">
            {[person.nick ? person.name : '', person.city].filter(Boolean).join(' · ')}
          </span>
          {/* On phones the strip and work sit under the name. */}
          <span className="flex items-center gap-2 md:hidden">
            <YearStrip span={person.span} leads={person.leads} color={color} first={alumni.firstYear} last={alumni.lastYear} width={108} height={8} />
            <span className="al-mono text-[11px] text-(--al-muted)">{person.span ? formatInterval(person.span, true) : '—'}</span>
          </span>
          <span className="truncate text-[13px] md:hidden">
            <b>{person.row.profession}</b>
            {person.skills.length ? ` · ${person.skills.slice(0, 3).join(', ')}` : ''}
          </span>
        </span>
        <span className="flex flex-col gap-1 max-md:hidden">
          <YearStrip span={person.span} leads={person.leads} color={color} first={alumni.firstYear} last={alumni.lastYear} />
          <span className="al-mono truncate text-[11px] text-(--al-muted)">
            {person.span ? formatInterval(person.span, true) : '—'}
            {person.mainUnit ? ` · ${person.mainUnit.name}` : ''}
          </span>
        </span>
        <span className="flex min-w-0 flex-col gap-1 max-md:hidden">
          <span className="truncate text-sm font-semibold">{person.row.profession || '—'}</span>
          <span className="flex flex-wrap gap-1">
            {person.skills.slice(0, 3).map((skill) => (
              <span key={skill} className="al-tag">
                {skill}
              </span>
            ))}
            {person.skills.length > 3 ? <span className="al-tag">+{person.skills.length - 3}</span> : null}
          </span>
        </span>
        <span className="flex flex-col gap-0.5 max-md:hidden">
          <span className="flex items-center gap-1.5 text-xs">
            <StatusDot status={person.status} />
            {person.status}
          </span>
          <span className="al-mono text-[11px] text-(--al-muted)">
            {person.lastContact ? formatDate(person.lastContact.date, 'month') : 'bez kontaktu'}
          </span>
        </span>
      </Link>
      {call ? (
        <a
          href={call}
          aria-label={`Zavolať ${person.display}`}
          className="flex w-13 shrink-0 items-center justify-center border-l-[1.5px] border-dashed border-(--al-dash) text-(--al-green) md:hidden"
        >
          <Icon name="phone" className="size-[22px]" />
        </a>
      ) : null}
    </li>
  )
}
