// Where blocks go in a workout (CIQ-244). Pure. A place is a position in the list as it stands:
// 0 = before the first block, blocks.length = after the last.

export const insertBlock = (blocks, at, block) => [...blocks.slice(0, at), block, ...blocks.slice(at)]

// The block with this id moved to place `at`. The same list when that changes nothing.
export function moveBlock(blocks, id, at) {
  const from = blocks.findIndex(b => b.id === id)
  const to = at > from ? at - 1 : at // taking it out shifts the places after it
  if (from < 0 || to < 0 || to >= blocks.length || to === from) return blocks
  return insertBlock(blocks.filter(b => b.id !== id), to, blocks[from])
}

// The place for something dropped at height y, from each block's middle, top to bottom.
export const dropPlace = (middles, y) => middles.filter(m => m < y).length
