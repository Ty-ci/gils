// Prepares the family spreadsheet: creates the tabs the site uses, writes their
// instruction rows and headers (row 3), keeps data cells as plain text, and adds
// the `rodina-view` / `rodina-edit` passwords. Safe to run again: it only adds
// what is missing and never deletes data.
//
//   npm run setup:sheet            tabs, headers, passwords
//   npm run setup:sheet -- --seed  …and the sample family, if `osoby` is empty
//
// Reads GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY and GOOGLE_SHEET_ID from
// the environment or `.env.local`. The sheet must be shared with the service
// account as Editor.

import { createSign, randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

import schema from '../src/lib/rodina/schema.json' with { type: 'json' }
import seed from '../src/lib/rodina/seed.json' with { type: 'json' }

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
const sheetId = clean(process.env.GOOGLE_SHEET_ID)
if (!email || !key || !sheetId) {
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
const api = async (path, init = {}) => {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
      ...init.headers,
    },
  })
  if (!response.ok) {
    throw new Error(`${path}: ${response.status} ${await response.text()}`)
  }

  return response.json()
}

const tabs = {
  keys: {
    note: 'Heslá webu. Value = heslo; zmena platí do minúty. Riadky 1–2 sú poznámky, hlavička je v riadku 3.',
    columns: [
      ['key', 'Key'],
      ['value', 'Value'],
      ['note', 'Note'],
    ],
  },
  changelog: {
    note: 'História zmien – web sem zapisuje každú úpravu. Do „Note (manual)“ môžete písať poznámky.',
    columns: [
      ['t', 'Timestamp'],
      ['r', 'Route'],
      ['c', 'Change'],
      ['n', 'Note (manual)'],
    ],
  },
  ...schema,
}

const meta = await api('?fields=sheets.properties(sheetId,title)')
const existing = new Map(
  meta.sheets.map((sheet) => [sheet.properties.title, sheet.properties.sheetId]),
)
const missing = Object.keys(tabs).filter((title) => !existing.has(title))
if (missing.length) {
  const result = await api(':batchUpdate', {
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

// Instructions (rows 1–2) and headers (row 3) where row 3 is still empty.
const ranges = Object.keys(tabs).map((title) => `${title}!A1:AZ3`)
const current = await api(
  `/values:batchGet?${ranges.map((range) => `ranges=${encodeURIComponent(range)}`).join('&')}`,
)
const data = []
const formatting = []
Object.entries(tabs).forEach(([title, tab], index) => {
  const rows = current.valueRanges[index].values ?? []
  if ((rows[2] ?? []).length === 0) {
    data.push({
      range: `${title}!A1:A2`,
      values: [
        [tab.note],
        ['Nemeňte názvy stĺpcov v riadku 3 – web podľa nich hľadá údaje. Poradie meniť môžete.'],
      ],
    })
    data.push({ range: `${title}!A3`, values: [tab.columns.map(([, header]) => header)] })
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
            backgroundColor: { red: 0.95, green: 0.93, blue: 0.88 },
          },
        },
        fields: 'userEnteredFormat(textFormat,backgroundColor)',
      },
    },
    {
      // Dates stay text („1924-03“), never turned into a date or number.
      repeatCell: {
        range: { sheetId: id, startRowIndex: 3 },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
  )
})
if (data.length) {
  await api('/values:batchUpdate', {
    method: 'POST',
    body: JSON.stringify({ valueInputOption: 'RAW', data }),
  })
  console.log('Hlavičky a poznámky zapísané.')
}
await api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: formatting }) })

// Passwords.
const keyRows = (await api(`/values/${encodeURIComponent('keys!A4:B200')}`)).values ?? []
const haveKeys = new Set(keyRows.map((row) => row[0]))
const newKeys = [
  ['rodina-view', 'Prezeranie rodinnej kroniky'],
  ['rodina-edit', 'Zápis a úpravy v kronike'],
  ['whole-web-view', 'Ostatné zamknuté stránky webu'],
  ['whole-web-edit', 'Úpravy ostatných stránok'],
]
  .filter(([name]) => !haveKeys.has(name))
  .map(([name, note]) => [name, randomBytes(6).toString('base64url'), note])
if (newKeys.length) {
  await api(
    `/values/${encodeURIComponent('keys!A3:C')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({ values: newKeys }),
    },
  )
  console.log('\nNové heslá (zmeníte ich v karte „keys“):')
  newKeys.forEach(([name, value]) => console.log(`  ${name.padEnd(16)} ${value}`))
}

// Sample family.
if (process.argv.includes('--seed')) {
  const people = (await api(`/values/${encodeURIComponent('osoby!A4:A')}`)).values ?? []
  if (people.length > 0) {
    console.log('\nKarta „osoby“ už má údaje – ukážková rodina sa nepridáva.')
  } else {
    const values = Object.entries(seed).map(([title, rows]) => ({
      range: `${title}!A4`,
      values: rows.map((row) => tabs[title].columns.map(([column]) => row[column] ?? '')),
    }))
    await api('/values:batchUpdate', {
      method: 'POST',
      body: JSON.stringify({ valueInputOption: 'RAW', data: values }),
    })
    console.log(
      '\nUkážková rodina pridaná (Kováčovci a Hudecovci). Keď začnete s vlastnou, riadky vymažte.',
    )
  }
}

console.log(`\nHotovo: https://docs.google.com/spreadsheets/d/${sheetId}/edit`)
