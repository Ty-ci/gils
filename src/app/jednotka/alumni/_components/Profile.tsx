'use client'

// One alumnus: the card (who, where, how to reach), what they can help with,
// their scouting path with handovers, the „rodokmeň“ (who led them, whom they
// led), their circles, the contact log, and consent. In edit mode every part
// can be changed in place.

import Link from 'next/link'
import { useState } from 'react'

import { ContactEditor, PathEditor, PersonEditor } from '@/app/jednotka/alumni/_components/editors'
import { ContactButtons, personColor, personHref, RoleList } from '@/app/jednotka/alumni/_components/PersonBits'
import { Avatar, Empty, Field, Icon, Sheet, YearStrip } from '@/app/jednotka/alumni/_components/ui'
import { ROUTE, useAlumni, useAlumniContext } from '@/app/jednotka/alumni/_lib/AlumniContext'
import {
  formatDate,
  formatInterval,
  holderName,
  isResponse,
  ledBy,
  ledPeople,
  type Person,
  relayLabel,
} from '@/lib/alumni/model'

const Section = ({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) => (
  <section className="flex flex-col gap-3">
    <div className="al-rule flex items-center justify-between gap-2">
      <h2 className="m-0 text-[13px] font-bold">{title}</h2>
      {action}
    </div>
    {children}
  </section>
)

const SmallAction = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    className="al-display flex min-h-9 cursor-pointer items-center gap-1 rounded-sm bg-transparent px-2 text-[13px] font-semibold tracking-normal text-(--al-green) normal-case hover:bg-(--al-green-tint)"
  >
    <Icon name="plus" className="size-4" />
    {children}
  </button>
)

const CircleAdder = ({ person, isOpen, onClose }: { person: Person; isOpen: boolean; onClose: () => void }) => {
  const alumni = useAlumni()
  const { save } = useAlumniContext()
  const [circle, setCircle] = useState('')
  const [spojka, setSpojka] = useState(false)
  const available = alumni.circles.filter(
    (each) => !person.circles.some((membership) => membership.circle === each),
  )

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Pridať do kruhu"
      footer={
        <>
          <button type="button" className="al-btn" onClick={onClose}>
            Zrušiť
          </button>
          <button
            type="button"
            className="al-btn al-btn-green"
            disabled={!circle}
            onClick={() => {
              onClose()
              void save(
                [
                  {
                    op: 'upsert',
                    tab: 'kruhy_clenovia',
                    row: { id: `${circle}:${person.id}`, circle, person: person.id, spojka: spojka ? 'áno' : '' },
                  },
                ],
                `${person.display} → kruh ${alumni.circleById.get(circle)?.name ?? circle}`,
              )
            }}
          >
            Pridať
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Kruh">
          <select className="al-input" value={circle} onChange={(e) => setCircle(e.target.value)}>
            <option value="">— vyber —</option>
            {available.map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex min-h-11 items-center gap-2.5">
          <input type="checkbox" className="size-5 accent-(--al-orange)" checked={spojka} onChange={() => setSpojka((s) => !s)} />
          Je spojka tohto kruhu – správy cez neho/ňu dostanú ostatní
        </label>
      </div>
    </Sheet>
  )
}

type Open = null | 'edit' | 'contact' | 'clenstvo' | 'funkcie' | 'circle'

const Profile = ({ id }: { id: string }) => {
  const alumni = useAlumni()
  const { editing, save, confirm } = useAlumniContext()
  const [open, setOpen] = useState<Open>(null)
  const person = alumni.byId.get(id)

  if (!person) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <Empty>
          Takého človeka v zázname nemáme. <Link href={ROUTE}>Späť do adresára</Link>
        </Empty>
      </div>
    )
  }

  const leaders = ledBy(alumni, person)
  const led = ledPeople(alumni, person)
  const ledLaterLeaders = led.filter((other) => other.roles.length > 0)
  const color = personColor(person)
  const close = () => setOpen(null)

  const removeRow = async (tab: 'clenstvo' | 'funkcie' | 'kontakty' | 'kruhy_clenovia', rowId: string, label: string) => {
    if (await confirm(`Vymazať: ${label}?`, { confirmLabel: 'Vymazať', danger: true })) {
      void save([{ op: 'delete', tab, id: rowId }], `${person.display}: vymazané ${label}`)
    }
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-6">
      <Link
        href={ROUTE}
        className="al-display flex min-h-11 items-center gap-1 self-start font-medium text-(--al-ink) no-underline"
      >
        <Icon name="back" />
        Adresár
      </Link>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        {/* Left: the card and how to reach them. */}
        <div className="flex flex-col gap-5 lg:sticky lg:top-4 lg:w-[400px] lg:shrink-0">
          <section className="al-card al-lifted al-tape relative flex flex-col gap-4 p-5 pt-6">
            <span
              className="al-stamp absolute top-5 right-4"
              style={{ color: person.status === 'aktívny' ? 'var(--al-green)' : person.status === 'nedohľadateľný' ? 'var(--al-orange-ink)' : 'var(--al-muted)' }}
              title={person.statusSet ? 'Zapísané v tabuľke' : 'Odvodené z denníka kontaktov'}
            >
              {person.status}
            </span>
            <div className="flex items-center gap-3.5 pr-24">
              <Avatar person={person} size={72} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <h1 className="al-display m-0 text-4xl/none font-bold text-(--al-ink)">{person.display}</h1>
                <span>{[person.nick ? person.name : '', person.born && `*${person.born}`].filter(Boolean).join(' · ')}</span>
              </div>
            </div>
            <dl className="m-0 grid grid-cols-[92px_1fr] gap-x-2.5 gap-y-1.5 text-sm">
              {person.city ? (
                <>
                  <dt className="al-label pt-0.5">Žije</dt>
                  <dd className="m-0">{person.city}</dd>
                </>
              ) : null}
              {person.row.profession || person.row.employer ? (
                <>
                  <dt className="al-label pt-0.5">Profesia</dt>
                  <dd className="m-0">{[person.row.profession, person.row.employer].filter(Boolean).join(', ')}</dd>
                </>
              ) : null}
              <dt className="al-label pt-0.5">V zbore</dt>
              <dd className="al-mono m-0 text-[13px]">
                {person.span ? formatInterval(person.span) : 'nezapísané'}
                {person.mainUnit ? ` · ${person.mainUnit.name}` : ''}
              </dd>
              {person.row.channel || person.row.contactNote ? (
                <>
                  <dt className="al-label pt-0.5">Najlepšie</dt>
                  <dd className="m-0">{[person.row.channel, person.row.contactNote].filter(Boolean).join(', ')}</dd>
                </>
              ) : null}
            </dl>
            {person.isSpojka ? (
              <div className="flex items-center gap-2 rounded-md border-[1.5px] border-(--al-orange) bg-(--al-highlight) px-3 py-2.5 text-sm text-(--al-orange-deep)">
                <Icon name="signal" className="text-(--al-orange-ink)" />
                <span>
                  <b>Spojka</b> pre {person.circles.filter((c) => c.spojka).length}{' '}
                  {person.circles.filter((c) => c.spojka).length === 1 ? 'kruh' : 'kruhy'} · dosiahne{' '}
                  {new Set(person.circles.filter((c) => c.spojka).flatMap(({ circle }) => circle.members.map((m) => m.person.id))).size}{' '}
                  ľudí
                  {relayLabel(person) ? ` · preposlal(a) ${relayLabel(person)} oslovení` : ''}
                </span>
              </div>
            ) : null}
            {editing ? (
              <button type="button" className="al-btn" onClick={() => setOpen('edit')}>
                <Icon name="edit" className="size-4" />
                Upraviť údaje
              </button>
            ) : null}
          </section>

          <ContactButtons person={person} onLog={editing ? () => setOpen('contact') : undefined} />

          {person.skills.length ? (
            <Section title="Vie pomôcť s">
              <div className="flex flex-wrap gap-2">
                {person.skills.map((skill) => (
                  <span key={skill} className="al-tag al-tag-green px-2.5 py-0.5 text-sm">
                    {skill}
                  </span>
                ))}
              </div>
            </Section>
          ) : null}

          {person.row.note ? (
            <p className="m-0 rounded-md bg-(--al-card) p-3 text-sm text-(--al-body) italic">{person.row.note}</p>
          ) : null}
        </div>

        {/* Right: the story and the log. */}
        <div className="flex min-w-0 flex-1 flex-col gap-7">
          <Section
            title="Skautská cesta"
            action={
              editing ? (
                <span className="flex gap-1">
                  <SmallAction onClick={() => setOpen('clenstvo')}>členstvo</SmallAction>
                  <SmallAction onClick={() => setOpen('funkcie')}>funkcia</SmallAction>
                </span>
              ) : null
            }
          >
            <div className="flex flex-col gap-1">
              <YearStrip
                span={person.span}
                leads={person.leads}
                color={color}
                first={alumni.firstYear}
                last={alumni.lastYear}
                width={Math.min(560, 340)}
                height={18}
              />
              <span className="al-mono flex w-[340px] justify-between text-[11px] text-(--al-muted)">
                <span>{alumni.firstYear}</span>
                <span>{alumni.lastYear}</span>
              </span>
            </div>
            <RoleList person={person} />
            {editing && (person.memberships.length || person.roles.length) ? (
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
                {person.memberships.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 border-b border-dashed border-(--al-dash)">
                    <span>
                      člen {m.unit?.name ?? '?'} · <span className="al-mono">{formatInterval(m.span)}</span>
                    </span>
                    <button type="button" aria-label="Vymazať členstvo" className="flex size-10 cursor-pointer items-center justify-center bg-transparent text-(--al-orange-ink)" onClick={() => removeRow('clenstvo', m.id, `členstvo ${m.unit?.name ?? ''}`)}>
                      <Icon name="trash" className="size-4" />
                    </button>
                  </li>
                ))}
                {person.roles.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 border-b border-dashed border-(--al-dash)">
                    <span>
                      {r.role} {r.unit?.name ?? ''} · <span className="al-mono">{formatInterval(r.span)}</span>
                    </span>
                    <button type="button" aria-label="Vymazať funkciu" className="flex size-10 cursor-pointer items-center justify-center bg-transparent text-(--al-orange-ink)" onClick={() => removeRow('funkcie', r.id, `funkcia ${r.role}`)}>
                      <Icon name="trash" className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {person.roles.length ? (
              <Link href={`${ROUTE}/linia?zvyraznit=${encodeURIComponent(person.id)}`} className="al-display min-h-11 self-start font-semibold">
                Ukázať v línii funkcií →
              </Link>
            ) : null}
          </Section>

          {leaders.length || led.length ? (
            <Section title="Skautský rodokmeň">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="al-card flex flex-col gap-1.5 p-3">
                  <span className="al-label">Viedli ho/ju</span>
                  <span className="text-sm">
                    {leaders.length
                      ? leaders.map((holder, index) => (
                          <span key={holder.personId ?? holder.label}>
                            {index ? ', ' : ''}
                            {holder.personId ? <Link href={personHref(holder.personId)}>{holderName(alumni, holder)}</Link> : holder.label}
                          </span>
                        ))
                      : '—'}
                  </span>
                </div>
                <div className="al-card flex flex-col gap-1.5 p-3">
                  <span className="al-label">V družine viedol/viedla</span>
                  <span className="text-sm">
                    <b className="al-display text-[22px]">{led.length}</b> ľudí
                    {ledLaterLeaders.length ? `, z nich ${ledLaterLeaders.length} neskôr viedli` : ''}
                  </span>
                  {led.length ? (
                    <span className="text-[13px] text-(--al-muted)">
                      {led.slice(0, 8).map((other, index) => (
                        <span key={other.id}>
                          {index ? ', ' : ''}
                          <Link href={personHref(other.id)}>{other.display}</Link>
                        </span>
                      ))}
                      {led.length > 8 ? ` a ďalší` : ''}
                    </span>
                  ) : null}
                </div>
              </div>
              <span className="text-[13px] text-(--al-muted)">
                Odvodené z členstva v družinách a z funkcií – netreba zapisovať ručne.
              </span>
            </Section>
          ) : null}

          <Section title="Kruhy" action={editing ? <SmallAction onClick={() => setOpen('circle')}>do kruhu</SmallAction> : null}>
            {person.circles.length ? (
              <div className="flex flex-col gap-2">
                {person.circles.map(({ circle, spojka }) => {
                  const others = circle.spojky.filter((s) => s !== person)
                  const link = circle.members.find((m) => m.person === person)

                  return (
                    <div key={circle.id} className="flex items-stretch gap-1">
                      <Link
                        href={`${ROUTE}/kruhy#${circle.id}`}
                        className={`flex min-h-[52px] flex-1 items-center justify-between gap-2 rounded-md bg-(--al-card) px-3 text-(--al-ink) no-underline ${
                          spojka ? 'border-[1.5px] border-(--al-orange)' : 'border border-[#a89f88]'
                        }`}
                      >
                        <span className="flex flex-col">
                          <b>{circle.name}</b>
                          <span className="text-xs text-(--al-muted)">
                            {[circle.kind, spojka ? 'je spojka' : others.length ? `spojka: ${others.map((s) => s.display).join(', ')}` : 'bez spojky'].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className="al-mono text-[13px]">{circle.members.length}</span>
                      </Link>
                      {editing && link ? (
                        <>
                          <button
                            type="button"
                            className="al-btn al-btn-small px-2"
                            aria-pressed={spojka}
                            title={spojka ? 'Zrušiť ako spojku' : 'Urobiť spojkou'}
                            onClick={() =>
                              void save(
                                [{ op: 'upsert', tab: 'kruhy_clenovia', row: { id: link.linkId, circle: circle.id, person: person.id, spojka: spojka ? '' : 'áno' } }],
                                `${person.display}: ${spojka ? 'už nie je' : 'je'} spojka kruhu ${circle.name}`,
                              )
                            }
                          >
                            <Icon name="signal" className={`size-4 ${spojka ? 'text-(--al-orange)' : ''}`} />
                            <span className="sr-only">{spojka ? 'Zrušiť ako spojku' : 'Urobiť spojkou'}</span>
                          </button>
                          <button
                            type="button"
                            className="al-btn al-btn-small px-2"
                            aria-label={`Odobrať z kruhu ${circle.name}`}
                            onClick={() => removeRow('kruhy_clenovia', link.linkId, `z kruhu ${circle.name}`)}
                          >
                            <Icon name="x" className="size-4" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            ) : (
              <Empty>Zatiaľ nepatrí do žiadneho kruhu. Kruhy sú cesta, ako ho/ju zastihnúť cez ostatných.</Empty>
            )}
          </Section>

          <Section title="Denník kontaktov" action={editing ? <SmallAction onClick={() => setOpen('contact')}>zápis</SmallAction> : null}>
            {person.contacts.length ? (
              <ul className="m-0 flex list-none flex-col p-0">
                {person.contacts.map((contact) => {
                  const outreach = contact.outreachId ? alumni.outreachById.get(contact.outreachId) : null
                  const via = contact.viaId ? alumni.byId.get(contact.viaId) : null

                  return (
                    <li key={contact.id} className="grid grid-cols-[72px_1fr_auto] gap-2.5 border-b border-dashed border-(--al-dash) py-2.5">
                      <span className="al-mono text-xs text-(--al-muted)">{formatDate(contact.date)}</span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        {outreach ? (
                          <Link href={`${ROUTE}/oslovenia/${encodeURIComponent(outreach.id)}`} className="font-semibold">
                            {outreach.name}
                          </Link>
                        ) : null}
                        {contact.note ? <span className="text-sm">{contact.note}</span> : null}
                        <span className="flex flex-wrap gap-1.5">
                          <span className={`al-tag ${isResponse(contact.state) ? 'al-tag-green' : ''} font-semibold`}>
                            {contact.stateLabel || '—'}
                          </span>
                          {via ? <span className="al-tag">cez {via.display}</span> : null}
                        </span>
                      </span>
                      {editing ? (
                        <button type="button" aria-label="Vymazať zápis" className="flex size-10 cursor-pointer items-center justify-center bg-transparent text-(--al-orange-ink)" onClick={() => removeRow('kontakty', contact.id, `kontakt ${formatDate(contact.date)}`)}>
                          <Icon name="trash" className="size-4" />
                        </button>
                      ) : (
                        <span />
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <Empty>Zatiaľ žiadny zápis. Každé stretnutie či odpoveď sem zapíš – podľa toho vidno, kto je naozaj aktívny.</Empty>
            )}
          </Section>

          <section className="flex flex-col gap-2.5 rounded-lg border-[1.5px] border-dashed border-(--al-muted) p-4">
            <h2 className="al-display m-0 text-[13px] font-bold tracking-[0.14em] uppercase">Súhlas a viditeľnosť</h2>
            <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 text-sm">
              <span>Súhlas so spracovaním údajov</span>
              <span className="al-stamp rotate-0" style={{ color: person.consent === 'áno' ? 'var(--al-green)' : 'var(--al-orange-ink)' }}>
                {person.consent}
                {person.row.consentDate ? ` · ${formatDate(person.row.consentDate)}` : ''}
              </span>
              <span>Kto vidí kontakty</span>
              <span className="al-mono text-xs font-semibold">{person.row.visibility === 'alumni' ? 'aj alumni' : 'len vedenie'}</span>
            </div>
            <span className="text-[13px] text-(--al-muted)">
              Pripravené pre neskoršiu úroveň „alumni vidia alumni“: bez súhlasu ostane ostatným viditeľná len prezývka a kruhy.
            </span>
          </section>
        </div>
      </div>

      {open === 'edit' ? <PersonEditor person={person} isOpen onClose={close} /> : null}
      {open === 'contact' ? <ContactEditor isOpen onClose={close} personId={person.id} /> : null}
      {open === 'clenstvo' || open === 'funkcie' ? <PathEditor person={person} kind={open} isOpen onClose={close} /> : null}
      {open === 'circle' ? <CircleAdder person={person} isOpen onClose={close} /> : null}
    </div>
  )
}

export default Profile
