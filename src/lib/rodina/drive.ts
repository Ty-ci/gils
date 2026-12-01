// Google Drive files behind the chronicle's photos and recordings (server-only).
// Files stay private: they are shared with the service account (best: one
// folder for all of them) and streamed to the browser by
// `src/app/rodina/media/[id]/route.ts`, which checks the password first.

import 'server-only'

import { DRIVE_READ_SCOPE, getAccessToken } from '@/lib/google-sheets/client'
import type { MediaKind } from '@/lib/rodina/graph'

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files'

/** The httpOnly cookie carrying the view password for media requests. */
export const MEDIA_COOKIE = 'rodina-media'

export type DriveFileInfo = {
  id: string
  name: string
  mimeType: string
  kind: MediaKind
  /** When the photo was taken (EXIF) or the file created, `YYYY-MM-DD`. */
  date: string
  thumbnailLink: string | null
}

export const kindFromMime = (mime: string): MediaKind => {
  if (mime.startsWith('image/')) {
    return 'foto'
  }
  if (mime.startsWith('audio/')) {
    return 'audio'
  }
  if (mime.startsWith('video/')) {
    return 'video'
  }

  return 'dokument'
}

/** EXIF `2009:12:24 18:30:00` or RFC 3339 → `2009-12-24`. */
const toDay = (value: string | undefined) => {
  const match = value ? /^(\d{4})[:-](\d{2})[:-](\d{2})/.exec(value) : null

  return match ? `${match[1]}-${match[2]}-${match[3]}` : ''
}

export class DriveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** Name, type and dates of a file; throws `DriveError` 404 when the service account can't see it. */
export const inspectFile = async (id: string): Promise<DriveFileInfo> => {
  const token = await getAccessToken(DRIVE_READ_SCOPE)
  const url = new URL(`${DRIVE_API}/${encodeURIComponent(id)}`)
  url.searchParams.set(
    'fields',
    'id,name,mimeType,createdTime,thumbnailLink,imageMediaMetadata(time),videoMediaMetadata(durationMillis)',
  )
  url.searchParams.set('supportsAllDrives', 'true')

  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new DriveError(`Drive returned ${response.status}`, response.status)
  }
  const data = (await response.json()) as {
    id: string
    name: string
    mimeType: string
    createdTime?: string
    thumbnailLink?: string
    imageMediaMetadata?: { time?: string }
  }

  return {
    id: data.id,
    name: data.name,
    mimeType: data.mimeType,
    kind: kindFromMime(data.mimeType),
    date: toDay(data.imageMediaMetadata?.time) || '',
    thumbnailLink: data.thumbnailLink ?? null,
  }
}

/**
 * The file's bytes as a fetch Response, passing a `Range` header through so
 * audio and video can seek. With `width` and an image, Drive's resized
 * thumbnail instead of the full photo.
 */
export const fetchFile = async (
  id: string,
  { range, width }: { range?: string | null; width?: number | null } = {},
): Promise<Response> => {
  const token = await getAccessToken(DRIVE_READ_SCOPE)

  if (width) {
    const info = await inspectFile(id).catch(() => null)
    if (info?.thumbnailLink && info.kind === 'foto') {
      // Thumbnail links end in `=s220`; asking for another size is supported.
      const sized = info.thumbnailLink.replace(
        new RegExp(String.raw`=s\d+(-c)?$`),
        `=s${Math.min(width, 2000)}`,
      )
      const thumb = await fetch(sized, { headers: { authorization: `Bearer ${token}` } })
      if (thumb.ok) {
        return thumb
      }
    }
  }

  const url = new URL(`${DRIVE_API}/${encodeURIComponent(id)}`)
  url.searchParams.set('alt', 'media')
  url.searchParams.set('supportsAllDrives', 'true')

  return fetch(url, {
    headers: { authorization: `Bearer ${token}`, ...(range ? { range } : {}) },
    cache: 'no-store',
  })
}
