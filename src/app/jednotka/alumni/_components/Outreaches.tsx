'use client'

// Oslovenia: every outreach and how it travelled. On the phone in the field:
// for each spojka a button that opens their chat with the message already
// filled in (and notes „napísané“), „Preposlal(a) ✓“, a reminder after
// silence, and a big „Zapísať odpoveď“ for whoever answers.

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { ContactEditor } from '@/app/jednotka/alumni/_components/editors'
import { personHref } from '@/app/jednotka/alumni/_components/PersonBits'
import { Empty, Icon, PageHead } from '@/app/jednotka/alumni/_components/ui'
import { ROUTE, useAlumni, useAlumniContext } from '@/app/jednotka/alumni/_lib/AlumniContext'
import {
  contactLinks,
  fillMessage,
  formatDate,
  isoToday,
  type Outreach,
  type SpojkaTrack,
} from '@/lib/alumni/model'
import { newId } from '@/lib/alumni/schema'

const STAGES = ['Napísané', 'Preposlal(a)', 'Odozva']

const daysSince = (date: string) => (Date.now() - Date.parse(date)) / 86_400_000

const stamp = (track: SpojkaTrack, outreach: Outreach) => {
  if (track.stage === 3) {
    return { text: `odozva ${track.responses}`, color: 'var(--al-green)' }
  }
  if (track.stage === 2) {
    return { text: 'preposlal(a)', color: '#3d6a8c' }
  }
  if (track.stage === 1) {
    const written = track.person.contacts.find((c) => c.outreachId === outreach.id)
    const days = written ? Math.floor(daysSince(written.date)) : 0

    return { text: days >= 2 ? `ticho ${days} dni` : 'napísané', color: days >= 2 ? 'var(--al-orange-ink)' : 'var(--al-muted)' }
  }

  return { text: 'ešte nenapísané', color: 'var(--al-orange-ink)' }
}

const summaryOf = (outreach: Outreach) => {
  const forwarded = outreach.spojky.filter((track) => track.stage >= 2).length

  return { forwarded, total: outreach.spojky.length, answered: outreach.responses.length, coming: outreach.coming }
}

// ── List ─────────────────────────────────────────────────────────────────────

export const OutreachList = () => {
  const alumni = useAlumni()

  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-5 px-4 pt-6 pb-12 md:px-6 md:pt-7">
      <PageHead
        kicker="ZÁPISNÍK Č. 4 · OSLOVENIA"
        title="Oslovenia"
        actions={
          <Link href={`${ROUTE}/kruhy`} className="al-btn al-btn-primary">
            <Icon name="plus" />
            Nové oslovenie
          </Link>
        }
      >
        <p className="m-0 max-w-[600px] text-(--al-body)">
          Každé oslovenie začína plánom v Kruhoch: vyberieš publikum, systém navrhne spojky. Tu potom
          sleduješ, kto správu poslal ďalej a kto sa ozval.
        </p>
      </PageHead>
      {alumni.outreaches.length ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {alumni.outreaches.map((outreach) => {
            const { forwarded, total, answered, coming } = summaryOf(outreach)
            const open = outreach.status !== 'uzavreté'

            return (
              <li key={outreach.id}>
                <Link
                  href={`${ROUTE}/oslovenia/${encodeURIComponent(outreach.id)}`}
                  className={`al-card flex flex-wrap items-center gap-x-5 gap-y-2 p-4 text-(--al-ink) no-underline hover:bg-(--al-paper) ${open ? 'al-lifted' : ''}`}
                >
                  <span className="flex min-w-0 flex-[1_1_260px] flex-col">
                    <span className="al-mono text-xs text-(--al-muted)">{formatDate(outreach.date)}</span>
                    <span className="al-display text-lg font-bold">{outreach.name}</span>
                    <span className="text-[13px] text-(--al-muted)">{outreach.audience}</span>
                  </span>
                  <span className="al-mono flex gap-4 text-sm">
                    <span>
                      <b className="al-display text-xl">{forwarded}</b>/{total} spojok
                    </span>
                    <span>
                      <b className="al-display text-xl">{answered}</b> odpovedí
                    </span>
                    <span>
                      <b className="al-display text-xl text-(--al-green)">{coming}</b> príde
                    </span>
                  </span>
                  <span className="al-stamp" style={{ color: open ? 'var(--al-orange-ink)' : 'var(--al-muted)' }}>
                    {open ? 'beží' : 'uzavreté'}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <Empty>Zatiaľ žiadne oslovenie. Začni v Kruhoch – vyber, koho chceš zasiahnuť, a spusti plán.</Empty>
      )}
    </div>
  )
}

// ── Detail ───────────────────────────────────────────────────────────────────

const SpojkaCard = ({ outreach, track }: { outreach: Outreach; track: SpojkaTrack }) => {
  const { editing, save } = useAlumniContext()
  const { person } = track
  const circles = person.circles.filter((c) => c.spojka).map((c) => c.circle)
  const text = fillMessage(outreach.message, person, circles)
  const links = contactLinks(person, text)
  const href =
    links.preferred === 'whatsapp' && links.whatsapp
      ? links.whatsapp
      : links.preferred === 'email' && links.email
        ? links.email
        : links.sms || links.email || links.whatsapp
  const s = stamp(track, outreach)
  const reach = new Set(circles.flatMap((circle) => circle.members.map((m) => m.person.id))).size

  const log = (state: 'napísané' | 'preposlal', note = '') =>
    void save(
      [{ op: 'upsert', tab: 'kontakty', row: { id: newId('c'), person: person.id, date: isoToday(), state, outreach: outreach.id, via: '', note } }],
      `${outreach.name}: ${person.display} – ${state}`,
    )

  return (
    <article
      className={`flex flex-col gap-2.5 rounded-lg bg-(--al-card) p-3 ${track.stage <= 1 ? 'border-2 border-(--al-orange)' : 'border-[1.5px] border-(--al-ink)'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <Link href={personHref(person.id)} className="al-display text-lg/tight font-bold text-(--al-ink) no-underline">
            {person.display}
          </Link>
          <span className="truncate text-xs text-(--al-muted)">
            {circles.length ? `${circles.map((c) => c.name).join(', ')} · ${reach} ľudí` : 'zatiaľ nie je spojkou žiadneho kruhu'}
          </span>
        </span>
        <span className="al-stamp shrink-0" style={{ color: s.color }}>
          {s.text}
        </span>
      </div>
      <ol aria-label="Stav" className="m-0 grid list-none grid-cols-3 gap-1 p-0">
        {STAGES.map((label, index) => (
          <li key={label} className={`flex flex-col gap-1 text-xs ${index < track.stage ? 'font-semibold text-(--al-ink)' : 'text-(--al-muted)'}`}>
            <span
              className="h-1.5 rounded-sm"
              style={index < track.stage ? { background: 'var(--al-green)' } : { boxShadow: 'inset 0 0 0 1.5px #a89f88' }}
            />
            {label}
          </li>
        ))}
      </ol>
      {track.lastNote ? <p className="m-0 text-[13px] text-(--al-body)">{track.lastNote}</p> : null}
      {outreach.status !== 'uzavreté' && track.stage < 2 ? (
        <div className="grid grid-cols-2 gap-2">
          {href ? (
            <a
              href={href}
              target={href.startsWith('http') ? '_blank' : undefined}
              rel="noopener noreferrer"
              onClick={() => (editing ? log('napísané') : undefined)}
              className={`al-btn ${track.stage === 0 ? 'al-btn-green' : 'al-btn-primary'}`}
            >
              <Icon name="chat" className="size-[18px]" />
              {track.stage === 0 ? 'Napísať' : 'Pripomenúť'}
            </a>
          ) : (
            <span className="self-center text-[13px] text-(--al-orange-ink)">Bez kontaktu</span>
          )}
          {editing ? (
            <button type="button" className="al-btn" onClick={() => log('preposlal')}>
              Preposlal(a) <Icon name="check" className="size-4" />
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

export const OutreachDetail = ({ id }: { id: string }) => {
  const alumni = useAlumni()
  const { editing, save, notify } = useAlumniContext()
  const [answering, setAnswering] = useState(false)
  const outreach = alumni.outreachById.get(id)

  const direct = useMemo(() => {
    if (!outreach) {
      return []
    }
    const audience = outreach.audienceIds.length
      ? outreach.audienceIds.flatMap((pid) => alumni.byId.get(pid) ?? [])
      : alumni.people.filter((p) => p.hasContact)
    const covered = new Set(
      outreach.spojky.flatMap((track) =>
        [track.person.id, ...track.person.circles.filter((c) => c.spojka).flatMap((c) => c.circle.members.map((m) => m.person.id))],
      ),
    )

    return audience.filter((p) => !covered.has(p.id) && p.hasContact)
  }, [alumni, outreach])

  if (!outreach) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <Empty>
          Toto oslovenie nepoznáme. <Link href={`${ROUTE}/oslovenia`}>Všetky oslovenia</Link>
        </Empty>
      </div>
    )
  }

  const { forwarded, total, answered, coming } = summaryOf(outreach)
  const open = outreach.status !== 'uzavreté'
  const emails = direct.map((p) => p.row.email).filter(Boolean)

  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-5 px-4 pt-4 pb-32 md:px-6 md:pt-6">
      <Link href={`${ROUTE}/oslovenia`} className="al-display flex min-h-11 items-center gap-1 self-start font-medium text-(--al-ink) no-underline">
        <Icon name="back" />
        Oslovenia
      </Link>
      <div className="flex flex-col gap-1">
        <span className="al-mono text-xs text-(--al-muted)">
          {formatDate(outreach.date)} · {outreach.audience} · {open ? 'beží' : 'uzavreté'}
        </span>
        <h1 className="al-display m-0 text-[28px]/tight font-bold text-(--al-ink) md:text-4xl">{outreach.name}</h1>
      </div>

      <section aria-label="Priebeh" className="al-card al-lifted grid grid-cols-3 gap-2 p-4">
        <div className="flex flex-col">
          <span className="al-display text-[28px]/none font-bold">
            {forwarded}
            <span className="text-base text-(--al-muted)">/{total}</span>
          </span>
          <span className="text-xs text-(--al-body)">spojok preposlalo</span>
        </div>
        <div className="flex flex-col border-l border-dashed border-(--al-dash) pl-2.5">
          <span className="al-display text-[28px]/none font-bold">{answered}</span>
          <span className="text-xs text-(--al-body)">odpovedalo</span>
        </div>
        <div className="flex flex-col border-l border-dashed border-(--al-dash) pl-2.5">
          <span className="al-display text-[28px]/none font-bold text-(--al-green)">{coming}</span>
          <span className="text-xs text-(--al-body)">príde</span>
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="al-rule m-0">Spojky</h2>
        <div className="grid gap-2.5 md:grid-cols-2">
          {[...outreach.spojky]
            .sort((a, b) => a.stage - b.stage)
            .map((track) => (
              <SpojkaCard key={track.person.id} outreach={outreach} track={track} />
            ))}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="al-rule m-0">Priamo, mimo kruhov</h2>
        <div className="flex items-center justify-between gap-2 rounded-lg border-[1.5px] border-dashed border-(--al-ink) p-3">
          <span className="text-sm">
            <b>{direct.length}</b> ľudí nedosiahne žiadna spojka
          </span>
          <button
            type="button"
            className="al-btn al-btn-small"
            disabled={!emails.length}
            onClick={() => {
              void navigator.clipboard.writeText(emails.join(', ')).then(
                () => notify(`Skopírovaných ${emails.length} e-mailov – vlož ich do skrytej kópie.`),
                () => notify('Kopírovanie nevyšlo.', 'error'),
              )
            }}
          >
            <Icon name="copy" className="size-4" />
            E-maily ({emails.length})
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="al-rule m-0">Kto sa ozval</h2>
        {outreach.responses.length ? (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {outreach.responses.map((contact) => {
              const person = alumni.byId.get(contact.personId)
              const via = contact.viaId ? alumni.byId.get(contact.viaId) : null

              return (
                <li key={contact.id}>
                  <Link
                    href={personHref(contact.personId)}
                    title={[contact.note, via ? `cez ${via.display}` : ''].filter(Boolean).join(' · ')}
                    className={`al-tag px-2.5 py-1 text-sm text-(--al-ink) no-underline ${contact.state === 'príde' ? 'al-tag-green' : ''}`}
                  >
                    {person?.display} · {contact.stateLabel}
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <Empty>Zatiaľ sa nikto neozval.</Empty>
        )}
        <p className="m-0 text-[13px] text-(--al-muted)">
          Každá odpoveď sa zapíše aj do profilu – tak vidno, kto je naozaj aktívny a ktorá spojka funguje.
        </p>
      </section>

      <details className="text-sm">
        <summary className="min-h-10 cursor-pointer content-center font-semibold">Text správy</summary>
        <p className="al-card m-0 mt-2 p-3 whitespace-pre-line">{outreach.message || '—'}</p>
      </details>

      {editing && open ? (
        <button
          type="button"
          className="al-btn al-btn-dashed self-start"
          onClick={() => void save([{ op: 'upsert', tab: 'oslovenia', row: { ...outreach.row, status: 'uzavreté' } }], `Oslovenie uzavreté: ${outreach.name}`)}
        >
          Uzavrieť oslovenie
        </button>
      ) : null}

      {editing ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+var(--phone-bottom))] z-40 bg-(--al-ink) px-3.5 py-3 md:static md:bg-transparent md:p-0">
          <button
            type="button"
            className="al-display flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-0 bg-(--al-nav-accent) text-base font-bold text-(--al-ink) md:w-auto md:px-6"
            onClick={() => setAnswering(true)}
          >
            <Icon name="plus" />
            Zapísať odpoveď
          </button>
        </div>
      ) : null}
      {answering ? (
        <ContactEditor
          isOpen
          onClose={() => setAnswering(false)}
          outreachId={outreach.id}
          viaOptions={outreach.spojky.map((track) => track.person)}
          defaultState="príde"
        />
      ) : null}
    </div>
  )
}
