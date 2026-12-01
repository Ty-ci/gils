// GET /rodina/media/<drive file id>[?w=800] — a photo, recording or video from
// Google Drive, for anyone whose browser holds the view password (set as a
// cookie by `authorizeMedia`). Files never need public sharing.

import { cookies } from 'next/headers'
import type { NextRequest } from 'next/server'

import { hasAccess } from '@/lib/access/check'
import { fetchFile, MEDIA_COOKIE } from '@/lib/rodina/drive'
import { isDemo } from '@/lib/rodina/store'

const passHeaders = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'last-modified',
]

export const GET = async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) => {
  const { id } = await params
  const jar = await cookies()
  if (!(await hasAccess('rodina-view', jar.get(MEDIA_COOKIE)?.value))) {
    return new Response('Prístup zamietnutý', { status: 401 })
  }
  if (isDemo() || !/^[\w-]{10,}$/.test(id)) {
    return new Response('Nenájdené', { status: 404 })
  }

  const widthParam = Number(request.nextUrl.searchParams.get('w'))
  const upstream = await fetchFile(id, {
    range: request.headers.get('range'),
    width: Number.isFinite(widthParam) && widthParam > 0 ? widthParam : null,
  }).catch(() => null)

  if (!upstream?.ok) {
    return new Response('Súbor sa nepodarilo načítať', {
      status: upstream?.status === 404 ? 404 : 502,
    })
  }

  const headers = new Headers()
  passHeaders.forEach((name) => {
    const value = upstream.headers.get(name)
    if (value) {
      headers.set(name, value)
    }
  })
  headers.set('cache-control', 'private, max-age=86400')

  return new Response(upstream.body, { status: upstream.status, headers })
}
