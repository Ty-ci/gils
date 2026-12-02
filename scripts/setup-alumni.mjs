// Prepares the alumni spreadsheet: creates the tabs the CRM uses, writes their
// instruction rows and headers (row 3), keeps data cells as plain text, adds a
// `changelog` tab, and adds the `alumni-view` / `alumni-edit` passwords to the
// MAIN spreadsheet's `keys` tab (all passwords live there). Safe to run
// again: it only adds what is missing and never deletes data.
//
//   node scripts/setup-alumni.mjs            tabs, headers, passwords
//   node scripts/setup-alumni.mjs --seed  …and the invented sample troop, if `alumni` is empty
//
// Reads GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, GOOGLE_SHEET_ID and
// (optionally) ALUMNI_SHEET_ID from the environment or `.env.local`. Both
// sheets must be shared with the service account as Editor.

import { createSign, randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

import schema from '../src/lib/alumni/schema.json' with { type: 'json' }
import seed from '../src/lib/alumni/seed.json' with { type: 'json' }

const DEFAULT_ALUMNI_SHEET_ID = '129cLCXPBX7DJ-dysA8Og-7VGf0zgluQaMTf9dOWdQco'

const clean = (value) =>
  (value ?? '')
    .trim()
    .replace(/^["']/, '')
    .replace(/["',]+$/, '')
    .trim()

if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2]
    }
  }
}

const email = clean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL)
const key = clean(process.env.GOOGLE_PRIVATE_KEY).replaceAll('\\n', '\n')
const mainSheetId = clean(process.env.GOOGLE_SHEET_ID)
const alumniSheetId = clean(process.env.ALUMNI_SHEET_ID) || DEFAULT_ALUMNI_SHEET_ID
if (!email || !key || !mainSheetId) {
  console.error(
    'Chýba GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY alebo GOOGLE_SHEET_ID (.env.local).',
  )
  process.exit(1)
}

const b64 = (value) => Buffer.from(value).toString('base64url')
const token = async () => {
  const now = Math.floor(Date.now() / 1000)
  const body = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(
    JSON.stringify({
      iss: email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  )}`
  const signature = createSign('RSA-SHA256').update(body).sign(key, 'base64url')
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${body}.${signature}`,
    }),
  })
  if (!response.ok) {
    throw new Error(`Google odmietol service account (${response.status}).`)
  }

  return (await response.json()).access_token
}

const accessToken = await token()
const api = async (sheetId, path, init = {}) => {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
      ...init.headers,
    },
  })
  if (!response.ok) {
    const text = await response.text()
    if (response.status === 403 || response.status === 404) {
      throw new Error(
        `Tabuľka ${sheetId} nie je zdieľaná so service accountom ${email} (ako Editor). ${response.status}`,
      )
    }
    throw new Error(`${path}: ${response.status} ${text}`)
  }

  return response.json()
}

const tabs = {
  ...schema,
  changelog: {
    note: 'História zmien – web sem zapisuje každú úpravu alumni. Do „Note (manual)“ môžete písať poznámky.',
    columns: [
      ['t', 'Timestamp'],
      ['r', 'Route'],
      ['c', 'Change'],
      ['n', 'Note (manual)'],
    ],
  },
}

const alumni = (path, init) => api(alumniSheetId, path, init)

const meta = await alumni('?fields=sheets.properties(sheetId,title)')
const existing = new Map(
  meta.sheets.map((sheet) => [sheet.properties.title, sheet.properties.sheetId]),
)
const missing = Object.keys(tabs).filter((title) => !existing.has(title))
if (missing.length) {
  const result = await alumni(':batchUpdate', {
    method: 'POST',
    body: JSON.stringify({
      requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
    }),
  })
  result.replies.forEach((reply) =>
    existing.set(reply.addSheet.properties.title, reply.addSheet.properties.sheetId),
  )
  console.log(`Pridané karty: ${missing.join(', ')}`)
}

// Instructions (rows 1–2) and headers (row 3) where row 3 is still empty;
// columns added to the schema later are appended to an existing header.
const ranges = Object.keys(tabs).map((title) => `${title}!A1:AZ3`)
const current = await alumni(
  `/values:batchGet?${ranges.map((range) => `ranges=${encodeURIComponent(range)}`).join('&')}`,
)
const columnLetter = (index) => {
  let letters = ''
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters
  }

  return letters
}
const data = []
const formatting = []
Object.entries(tabs).forEach(([title, tab], index) => {
  const rows = current.valueRanges[index].values ?? []
  const header = rows[2] ?? []
  if (header.length === 0) {
    data.push({
      range: `${title}!A1:A2`,
      values: [
        [tab.note],
        ['Nemeňte názvy stĺpcov v riadku 3 – web podľa nich hľadá údaje. Poradie meniť môžete.'],
      ],
    })
    data.push({ range: `${title}!A3`, values: [tab.columns.map(([, name]) => name)] })
  } else {
    const have = new Set(header.map((name) => name.trim()))
    const added = tab.columns.map(([, name]) => name).filter((name) => !have.has(name))
    if (added.length) {
      data.push({ range: `${title}!${columnLetter(header.length)}3`, values: [added] })
      console.log(`Karta ${title}: pridané stĺpce ${added.join(', ')}`)
    }
  }
  const id = existing.get(title)
  formatting.push(
    {
      updateSheetProperties: {
        properties: { sheetId: id, gridProperties: { frozenRowCount: 3 } },
        fields: 'gridProperties.frozenRowCount',
      },
    },
    {
      repeatCell: {
        range: { sheetId: id, startRowIndex: 2, endRowIndex: 3 },
        cell: {
          userEnteredFormat: {
            textFormat: { bold: true },
            backgroundColor: { red: 0.89, green: 0.85, blue: 0.75 },
          },
        },
        fields: 'userEnteredFormat(textFormat,backgroundColor)',
      },
    },
    {
      // Years and dates stay text („2003“, „2026-09-14“), never turned into numbers.
      repeatCell: {
        range: { sheetId: id, startRowIndex: 3 },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
  )
})
if (data.length) {
  await alumni('/values:batchUpdate', {
    method: 'POST',
    body: JSON.stringify({ valueInputOption: 'RAW', data }),
  })
  console.log('Hlavičky a poznámky zapísané.')
}
await alumni(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: formatting }) })

// Passwords - in the main sheet's `keys` tab, next to the site's others.
const keyRows =
  (await api(mainSheetId, `/values/${encodeURIComponent('keys!A4:B200')}`)).values ?? []
const haveKeys = new Set(keyRows.map((row) => row[0]))
const newKeys = [
  ['alumni-view', 'Prezeranie alumni Jednotky (len vedenie)'],
  ['alumni-edit', 'Zápis a úpravy alumni, kruhov a oslovení'],
]
  .filter(([name]) => !haveKeys.has(name))
  .map(([name, note]) => [name, randomBytes(6).toString('base64url'), note])
if (newKeys.length) {
  await api(
    mainSheetId,
    `/values/${encodeURIComponent('keys!A3:C')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: 'POST', body: JSON.stringify({ values: newKeys }) },
  )
  console.log('\nNové heslá (zmeníte ich v karte „keys“ hlavnej tabuľky):')
  newKeys.forEach(([name, value]) => console.log(`  ${name.padEnd(14)} ${value}`))
}

// Sample troop.
if (process.argv.includes('--seed')) {
  const people = (await alumni(`/values/${encodeURIComponent('alumni!A4:A')}`)).values ?? []
  if (people.length > 0) {
    console.log('\nKarta „alumni“ už má údaje – ukážkové údaje sa nepridávajú.')
  } else {
    const values = Object.entries(seed).map(([title, rows]) => ({
      range: `${title}!A4`,
      values: rows.map((row) => tabs[title].columns.map(([column]) => row[column] ?? '')),
    }))
    await alumni('/values:batchUpdate', {
      method: 'POST',
      body: JSON.stringify({ valueInputOption: 'RAW', data: values }),
    })
    console.log('\nUkážkový zbor pridaný (vymyslení ľudia). Keď začnete s vlastnými, riadky vymažte.')
  }
}

console.log(`\nHotovo: https://docs.google.com/spreadsheets/d/${alumniSheetId}/edit`)
