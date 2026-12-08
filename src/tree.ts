/** Interactive collapsible tree view for a parsed JSON value. */

export interface TreeResult {
  element: HTMLElement
  nodeCount: number
  truncated: boolean
}

/** Safety cap so huge documents never freeze the page. */
export const MAX_TREE_NODES = 20_000

const truncate = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text

function toggleNode(node: HTMLElement): void {
  const isCollapsed = node.classList.toggle('collapsed')
  const toggle = node.querySelector<HTMLButtonElement>(':scope > .tree-line .tree-toggle')
  toggle?.setAttribute('aria-expanded', String(!isCollapsed))
}

export function expandAll(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.tree-node.collapsed').forEach((node) => {
    node.classList.remove('collapsed')
    const toggle = node.querySelector<HTMLButtonElement>(':scope > .tree-line .tree-toggle')
    toggle?.setAttribute('aria-expanded', 'true')
  })
}

export function collapseAll(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.tree-node').forEach((node) => {
    const children = node.querySelector<HTMLElement>(':scope > .tree-children')
    if (children && children.childElementCount > 0) {
      node.classList.add('collapsed')
      const toggle = node.querySelector<HTMLButtonElement>(':scope > .tree-line .tree-toggle')
      toggle?.setAttribute('aria-expanded', 'false')
    }
  })
}

export function buildTree(root: unknown): TreeResult {
  const element = document.createElement('div')
  element.className = 'tree'
  let nodeCount = 0
  let truncated = false

  const makeBadge = (type: string, label: string): HTMLSpanElement => {
    const badge = document.createElement('span')
    badge.className = `type-badge type-${type}`
    badge.textContent = label
    return badge
  }

  const makeToggle = (node: HTMLElement): HTMLButtonElement => {
    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'tree-toggle'
    toggle.tabIndex = -1
    toggle.setAttribute('aria-label', 'Toggle children')
    toggle.setAttribute('aria-expanded', 'true')
    toggle.addEventListener('click', () => toggleNode(node))
    return toggle
  }

  const build = (key: string | null, value: unknown, depth: number): HTMLElement => {
    nodeCount += 1
    const node = document.createElement('div')
    node.className = 'tree-node'
    const lineEl = document.createElement('div')
    lineEl.className = 'tree-line'
    lineEl.style.setProperty('--depth', String(depth))
    node.append(lineEl)

    if (key !== null) {
      const keyEl = document.createElement('span')
      keyEl.className = 'tree-key'
      keyEl.textContent = key
      lineEl.append(keyEl, document.createTextNode(': '))
    }

    if (Array.isArray(value)) {
      const hasChildren = value.length > 0
      const canRenderChildren = nodeCount < MAX_TREE_NODES
      if (hasChildren && canRenderChildren) {
        lineEl.append(makeToggle(node))
      } else {
        const spacer = document.createElement('span')
        spacer.className = 'tree-toggle-spacer'
        lineEl.append(spacer)
      }
      lineEl.append(makeBadge('array', `array[${value.length}]`))
      if (hasChildren && canRenderChildren) {
        const children = document.createElement('div')
        children.className = 'tree-children'
        for (let index = 0; index < value.length; index += 1) {
          if (nodeCount >= MAX_TREE_NODES) {
            truncated = true
            break
          }
          children.append(build(String(index), value[index], depth + 1))
        }
        node.append(children)
      } else if (hasChildren) {
        truncated = true
        lineEl.append(document.createTextNode(' …'))
      }
    } else if (value !== null && typeof value === 'object') {
      const entries = Object.entries(value)
      const hasChildren = entries.length > 0
      const canRenderChildren = nodeCount < MAX_TREE_NODES
      if (hasChildren && canRenderChildren) {
        lineEl.append(makeToggle(node))
      } else {
        const spacer = document.createElement('span')
        spacer.className = 'tree-toggle-spacer'
        lineEl.append(spacer)
      }
      lineEl.append(makeBadge('object', `object{${entries.length}}`))
      if (hasChildren && canRenderChildren) {
        const children = document.createElement('div')
        children.className = 'tree-children'
        for (const [entryKey, entryValue] of entries) {
          if (nodeCount >= MAX_TREE_NODES) {
            truncated = true
            break
          }
          children.append(build(entryKey, entryValue, depth + 1))
        }
        node.append(children)
      } else if (hasChildren) {
        truncated = true
        lineEl.append(document.createTextNode(' …'))
      }
    } else {
      const display = typeof value === 'string' ? JSON.stringify(value) : String(value)
      const scalar = document.createElement('span')
      scalar.className = `tree-scalar tree-${value === null ? 'null' : typeof value}`
      scalar.textContent = truncate(display, 160)
      if (display.length > 160) scalar.title = display
      lineEl.append(scalar)
    }

    return node
  }

  element.append(build(null, root, 0))
  return { element, nodeCount, truncated }
}
