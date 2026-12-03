// Places people of the tree on a grid of generations around one person.
// Rows are generations; within a row partners sit side by side, and a few
// sweeps pull every couple towards its parents and children so lines stay
// short. Good enough for a family of a few hundred, not a general graph layout.
//
// Lines are drawn per family (parents → their children): each family gets its
// own horizontal lane between two rows, so lines of unrelated families never
// run on top of each other and read as one.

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

const LANE_GAP = 12

export type TreeNode = {
  id: string
  gen: number
  x: number
  y: number
  /** Parents, children and partners of this person that the view leaves out. */
  hidden: number
}
/** `people` are the ones the line connects: partners, or parents and one child. */
export type TreeLine = { key: string; d: string; dashed: boolean; people: string[] }
/** Where a couple's children hang from. */
export type TreeJoint = { key: string; x: number; y: number; people: string[] }

/**
 * The whole family of the focus: everyone descended from the focus's
 * ancestors (blood relatives), with their partners. A partner's own parents
 * and siblings stay out until the partner is expanded, which grows the same
 * kind of family from them. So it stays a readable tree, not a web of in-laws.
 */
const lineage = (
  family: Family,
  focus: string,
  expanded: ReadonlySet<string>,
  gen: Map<string, number>,
  add: (id: string, g: number) => boolean,
) => {
  const grow = (root: string) => {
    const ancestors = [root]
    // The loop also visits the parents it pushes on the way.
    for (const id of ancestors) {
      parentsOf(family, id).forEach((parent) => {
        if (add(parent, (gen.get(id) ?? 0) - 1)) {
          ancestors.push(parent)
        }
      })
    }
    const queue = [...ancestors]
    while (queue.length > 0) {
      const id = queue.shift() as string
      const g = gen.get(id) ?? 0
      partnersOf(family, id).forEach((partner) => add(partner, g))
      childrenOf(family, id).forEach((child) => add(child, g + 1) && queue.push(child))
    }
  }

  // An expanded person may only show up once another one is expanded.
  const grown = new Set<string>()
  let progress = true
  while (progress) {
    progress = false
    for (const root of [focus, ...expanded]) {
      if (gen.has(root) && !grown.has(root)) {
        grown.add(root)
        grow(root)
        progress = true
      }
    }
  }
}

/** Which people the mode shows, and their generation relative to the focus. */
const collect = (
  family: Family,
  focus: string,
  mode: TreeMode,
  depth: number,
  expanded: ReadonlySet<string>,
) => {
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
    lineage(family, focus, expanded, gen, add)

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
  expanded: ReadonlySet<string> = new Set(),
): { nodes: TreeNode[]; lines: TreeLine[]; joints: TreeJoint[]; width: number; height: number } => {
  if (!family.people.has(focus)) {
    return { nodes: [], lines: [], joints: [], width: 0, height: 0 }
  }
  const gen = collect(family, focus, mode, depth, expanded)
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
    hidden: [...parentsOf(family, id), ...childrenOf(family, id), ...partnersOf(family, id)].filter(
      (other) => family.people.has(other) && !gen.has(other),
    ).length,
  }))
  const at = new Map(nodes.map((node) => [node.id, node]))

  const lines: TreeLine[] = []
  const joints: TreeJoint[] = []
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
      lines.push({
        key: `p-${key}`,
        d: `M ${left.x + CARD_W} ${y} H ${right.x}`,
        dashed: false,
        people: [left.id, right.id],
      })
    }),
  )

  // Parents → children, grouped by family: the children of the same shown parents.
  type Group = { key: string; parents: string[]; children: TreeNode[]; fromX: number; fromY: number }
  const groups = new Map<string, Group>()
  nodes.forEach((child) => {
    const ps = parentsOf(family, child.id)
      .map((id) => at.get(id))
      .filter((node): node is TreeNode => node !== undefined && node.gen === child.gen - 1)
    if (ps.length === 0) {
      return
    }
    const key = ps
      .map((node) => node.id)
      .sort((a, b) => a.localeCompare(b))
      .join('|')
    const existing = groups.get(key)
    if (existing) {
      existing.children.push(child)

      return
    }
    // A couple side by side: from the middle of the line between them.
    const couple = ps.length >= 2 && Math.abs(ps[0].x - ps[1].x) <= CARD_W + COUPLE_GAP + 1
    groups.set(key, {
      key,
      parents: ps.map((node) => node.id),
      children: [child],
      fromX: couple
        ? (Math.min(ps[0].x, ps[1].x) + CARD_W + Math.max(ps[0].x, ps[1].x)) / 2
        : ps[0].x + CARD_W / 2,
      fromY: couple ? ps[0].y + CARD_H / 2 : ps[0].y + CARD_H,
    })
  })

  // Each family gets its own lane in the gap above its children. Families whose
  // horizontal runs don't overlap share a lane; the rest are stacked.
  const byRow = new Map<number, Group[]>()
  groups.forEach((group) => {
    const row = group.children[0].y
    byRow.set(row, [...(byRow.get(row) ?? []), group])
  })
  byRow.forEach((row, childY) => {
    const spans = row.map((group) => {
      const xs = [group.fromX, ...group.children.map((child) => child.x + CARD_W / 2)]

      return { group, left: Math.min(...xs), right: Math.max(...xs) }
    })
    spans.sort((a, b) => a.left - b.left || a.right - b.right)
    const laneEnds: number[] = []
    const laneOf = new Map<Group, number>()
    spans.forEach(({ group, left, right }) => {
      let lane = laneEnds.findIndex((end) => end + LANE_GAP < left)
      if (lane === -1) {
        lane = laneEnds.length
        laneEnds.push(right)
      } else {
        laneEnds[lane] = right
      }
      laneOf.set(group, lane)
    })
    const top = childY - (ROW_H - CARD_H)
    const band = ROW_H - CARD_H
    row.forEach((group) => {
      const laneY = Math.round(
        top + (band * ((laneOf.get(group) ?? 0) + 1)) / (laneEnds.length + 1),
      )
      if (group.parents.length >= 2) {
        joints.push({ key: `j-${group.key}`, x: group.fromX, y: group.fromY, people: group.parents })
      }
      group.children.forEach((child) => {
        const toX = child.x + CARD_W / 2
        lines.push({
          key: `c-${child.id}`,
          d:
            Math.abs(toX - group.fromX) < 1
              ? `M ${group.fromX} ${group.fromY} V ${child.y}`
              : `M ${group.fromX} ${group.fromY} V ${laneY} H ${toX} V ${child.y}`,
          dashed: Boolean(family.people.get(child.id)?.uncertain),
          people: [...group.parents, child.id],
        })
      })
    })
  })

  const width = Math.max(...nodes.map((node) => node.x + CARD_W)) + 24
  const height = Math.max(...nodes.map((node) => node.y + CARD_H)) + 24

  return { nodes, lines, joints, width, height }
}
