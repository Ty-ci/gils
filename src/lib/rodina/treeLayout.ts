// Places people of the tree on a grid of generations around one person.
// Rows are generations; within a row partners sit side by side, and a few
// sweeps pull every couple towards its parents and children so lines stay
// short. Good enough for a family of a few hundred, not a general graph layout.

import { childrenOf, type Family, parentsOf, partnersOf, siblingsOf } from '@/lib/rodina/graph'

export const treeModes = ['hodiny', 'predkovia', 'potomkovia', 'vsetci'] as const
export type TreeMode = (typeof treeModes)[number]

export const treeModeLabels: Record<TreeMode, string> = {
  hodiny: 'Presýpacie hodiny',
  predkovia: 'Predkovia',
  potomkovia: 'Potomkovia',
  vsetci: 'Celá rodina',
}

export const CARD_W = 208
export const CARD_H = 84
const COUPLE_GAP = 20
const BLOCK_GAP = 44
export const ROW_H = 190

export type TreeNode = { id: string; gen: number; x: number; y: number }
export type TreeLine = { key: string; d: string; dashed: boolean }

/** Which people the mode shows, and their generation relative to the focus. */
const collect = (family: Family, focus: string, mode: TreeMode, depth: number) => {
  const gen = new Map<string, number>([[focus, 0]])
  const add = (id: string, g: number) => {
    if (!gen.has(id) && family.people.has(id)) {
      gen.set(id, g)

      return true
    }

    return false
  }

  const up = (id: string, g: number) => {
    if (-g >= depth) {
      return
    }
    parentsOf(family, id).forEach((parent) => {
      if (add(parent, g - 1)) {
        up(parent, g - 1)
      }
    })
  }
  const down = (id: string, g: number, withPartners: boolean) => {
    if (g >= depth) {
      return
    }
    childrenOf(family, id).forEach((child) => {
      if (add(child, g + 1)) {
        if (withPartners) {
          partnersOf(family, child).forEach((partner) => add(partner, g + 1))
        }
        down(child, g + 1, withPartners)
      }
    })
  }

  if (mode === 'vsetci') {
    const queue = [focus]
    while (queue.length > 0) {
      const id = queue.shift() as string
      const g = gen.get(id) ?? 0
      parentsOf(family, id).forEach((other) => add(other, g - 1) && queue.push(other))
      childrenOf(family, id).forEach((other) => add(other, g + 1) && queue.push(other))
      partnersOf(family, id).forEach((other) => add(other, g) && queue.push(other))
    }

    return gen
  }

  if (mode !== 'potomkovia') {
    up(focus, 0)
  }
  if (mode !== 'predkovia') {
    partnersOf(family, focus).forEach((partner) => add(partner, 0))
    down(focus, 0, true)
    partnersOf(family, focus).forEach((partner) => down(partner, 0, true))
  }
  if (mode === 'hodiny') {
    siblingsOf(family, focus).forEach((sibling) => add(sibling, 0))
  }

  return gen
}

export const layoutTree = (
  family: Family,
  focus: string,
  mode: TreeMode,
  depth = 4,
): { nodes: TreeNode[]; lines: TreeLine[]; width: number; height: number } => {
  if (!family.people.has(focus)) {
    return { nodes: [], lines: [], width: 0, height: 0 }
  }
  const gen = collect(family, focus, mode, depth)
  const gens = [...new Set(gen.values())].sort((a, b) => a - b)

  // Couples as blocks, in discovery order.
  const rows = new Map<number, string[][]>()
  const placed = new Set<string>()
  gen.forEach((g, id) => {
    if (placed.has(id)) {
      return
    }
    const block = [id]
    placed.add(id)
    partnersOf(family, id).forEach((partner) => {
      if (gen.get(partner) === g && !placed.has(partner)) {
        block.push(partner)
        placed.add(partner)
      }
    })
    // Men first in a couple, so lines don't cross needlessly; stable otherwise.
    block.sort(
      (a, b) =>
        (family.people.get(a)?.sex === 'm' ? -1 : 0) - (family.people.get(b)?.sex === 'm' ? -1 : 0),
    )
    rows.set(g, [...(rows.get(g) ?? []), block])
  })

  const x = new Map<string, number>()
  const blockWidth = (block: string[]) => block.length * CARD_W + (block.length - 1) * COUPLE_GAP
  const placeRow = (blocks: string[][]) => {
    let cursor = 0
    blocks.forEach((block) => {
      block.forEach((id, index) => x.set(id, cursor + index * (CARD_W + COUPLE_GAP)))
      cursor += blockWidth(block) + BLOCK_GAP
    })
  }
  gens.forEach((g) => placeRow(rows.get(g) ?? []))

  const centerOf = (ids: string[]) => {
    const xs = ids.map((id) => x.get(id)).filter((value): value is number => value !== undefined)

    return xs.length ? xs.reduce((sum, value) => sum + value, 0) / xs.length + CARD_W / 2 : null
  }
  const blockCenter = (block: string[]) => centerOf(block) as number

  const neighbours = (block: string[], direction: 'up' | 'down') =>
    block
      .flatMap((id) => (direction === 'up' ? parentsOf(family, id) : childrenOf(family, id)))
      .filter((id) => gen.has(id))

  // Ordering sweeps.
  for (let pass = 0; pass < 4; pass += 1) {
    const order = pass % 2 === 0 ? gens : [...gens].reverse()
    order.forEach((g) => {
      const blocks = rows.get(g) ?? []
      const keyed = blocks.map((block) => {
        const target = centerOf(neighbours(block, pass % 2 === 0 ? 'up' : 'down'))

        return { block, key: target ?? blockCenter(block) }
      })
      keyed.sort((a, b) => a.key - b.key)
      rows.set(
        g,
        keyed.map((item) => item.block),
      )
      placeRow(rows.get(g) ?? [])
    })
  }

  // Centre couples over their children / under their parents, without overlaps.
  for (let pass = 0; pass < 6; pass += 1) {
    const order = pass % 2 === 0 ? [...gens].reverse() : gens
    order.forEach((g) => {
      const blocks = rows.get(g) ?? []
      let minLeft = Number.NEGATIVE_INFINITY
      blocks.forEach((block) => {
        const target = centerOf(neighbours(block, pass % 2 === 0 ? 'down' : 'up'))
        const width = blockWidth(block)
        const current = x.get(block[0]) as number
        let left = target === null ? current : target - width / 2
        left = Math.max(left, minLeft)
        block.forEach((id, index) => x.set(id, left + index * (CARD_W + COUPLE_GAP)))
        minLeft = left + width + BLOCK_GAP
      })
    })
  }

  const minX = Math.min(...[...x.values()])
  const minGen = gens[0] ?? 0
  const nodes: TreeNode[] = [...gen.entries()].map(([id, g]) => ({
    id,
    gen: g,
    x: (x.get(id) ?? 0) - minX + 24,
    y: (g - minGen) * ROW_H + 24,
  }))
  const at = new Map(nodes.map((node) => [node.id, node]))

  const lines: TreeLine[] = []
  // Partners: a short line between the two cards.
  const drawnCouples = new Set<string>()
  nodes.forEach((node) =>
    partnersOf(family, node.id).forEach((partner) => {
      const other = at.get(partner)
      const key = [node.id, partner].sort((a, b) => a.localeCompare(b)).join('|')
      if (!other || other.gen !== node.gen || drawnCouples.has(key)) {
        return
      }
      drawnCouples.add(key)
      const [left, right] = node.x < other.x ? [node, other] : [other, node]
      const y = left.y + CARD_H / 2
      lines.push({ key: `p-${key}`, d: `M ${left.x + CARD_W} ${y} H ${right.x}`, dashed: false })
    }),
  )
  // Parents → child: from the couple's midpoint (or the single parent) down.
  nodes.forEach((child) => {
    const ps = parentsOf(family, child.id)
      .map((id) => at.get(id))
      .filter((node): node is TreeNode => node !== undefined && node.gen === child.gen - 1)
    if (ps.length === 0) {
      return
    }
    const fromX =
      ps.length >= 2 && Math.abs(ps[0].x - ps[1].x) <= CARD_W + COUPLE_GAP + 1
        ? (Math.min(ps[0].x, ps[1].x) + CARD_W + Math.max(ps[0].x, ps[1].x)) / 2
        : ps[0].x + CARD_W / 2
    const fromY = ps.length >= 2 ? ps[0].y + CARD_H / 2 : ps[0].y + CARD_H
    const toX = child.x + CARD_W / 2
    const midY = child.y - (ROW_H - CARD_H) / 2
    const person = family.people.get(child.id)
    lines.push({
      key: `c-${child.id}`,
      d: `M ${fromX} ${fromY} V ${midY} H ${toX} V ${child.y}`,
      dashed: Boolean(person?.uncertain),
    })
  })

  const width = Math.max(...nodes.map((node) => node.x + CARD_W)) + 24
  const height = Math.max(...nodes.map((node) => node.y + CARD_H)) + 24

  return { nodes, lines, width, height }
}
