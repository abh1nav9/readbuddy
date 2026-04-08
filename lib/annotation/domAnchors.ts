import type { PdfRect, WebRangeAnchor } from "@/lib/annotation/types";

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const isTextNode = (node: Node | null): node is Text => Boolean(node && node.nodeType === Node.TEXT_NODE);

const getFirstTextNode = (node: Node): Text | null => {
  if (isTextNode(node)) {
    return node;
  }

  for (const child of Array.from(node.childNodes)) {
    const text = getFirstTextNode(child);
    if (text) {
      return text;
    }
  }

  return null;
};

const getLastTextNode = (node: Node): Text | null => {
  if (isTextNode(node)) {
    return node;
  }

  const children = Array.from(node.childNodes);
  for (let i = children.length - 1; i >= 0; i -= 1) {
    const text = getLastTextNode(children[i]);
    if (text) {
      return text;
    }
  }

  return null;
};

const resolveBoundary = (
  container: Node,
  offset: number,
  isStart: boolean,
): { node: Text; offset: number } | null => {
  if (isTextNode(container)) {
    return {
      node: container,
      offset: clamp(offset, 0, container.data.length),
    };
  }

  const children = Array.from(container.childNodes);
  if (children.length === 0) {
    return null;
  }

  const clampedIndex = clamp(offset, 0, children.length);
  const candidate = isStart ? children[clampedIndex] ?? children[children.length - 1] : children[clampedIndex - 1] ?? children[0];

  if (!candidate) {
    return null;
  }

  const textNode = isStart ? getFirstTextNode(candidate) : getLastTextNode(candidate);
  if (!textNode) {
    return null;
  }

  return {
    node: textNode,
    offset: isStart ? 0 : textNode.data.length,
  };
};

export const getNodePath = (root: Node, node: Node): number[] | null => {
  const path: number[] = [];
  let current: Node | null = node;

  while (current && current !== root) {
    const parentNode: Node | null = current.parentNode;
    if (!parentNode) {
      return null;
    }

    const index = Array.prototype.indexOf.call(parentNode.childNodes, current) as number;
    if (index < 0) {
      return null;
    }

    path.unshift(index);
    current = parentNode;
  }

  return current === root ? path : null;
};

export const getNodeFromPath = (root: Node, path: number[]): Node | null => {
  let current: Node | null = root;

  for (const index of path) {
    if (!current?.childNodes[index]) {
      return null;
    }
    current = current.childNodes[index];
  }

  return current;
};

export const serializeRange = (root: HTMLElement, range: Range): WebRangeAnchor | null => {
  const start = resolveBoundary(range.startContainer, range.startOffset, true);
  const end = resolveBoundary(range.endContainer, range.endOffset, false);

  if (!start || !end) {
    return null;
  }

  const startPath = getNodePath(root, start.node);
  const endPath = getNodePath(root, end.node);

  if (!startPath || !endPath) {
    return null;
  }

  return {
    engine: "web",
    mode: "range",
    startPath,
    startOffset: start.offset,
    endPath,
    endOffset: end.offset,
    quote: range.toString().slice(0, 2000),
  };
};

export const restoreRange = (root: HTMLElement, anchor: WebRangeAnchor): Range | null => {
  const startNode = getNodeFromPath(root, anchor.startPath);
  const endNode = getNodeFromPath(root, anchor.endPath);

  if (!isTextNode(startNode) || !isTextNode(endNode)) {
    return null;
  }

  const range = document.createRange();
  range.setStart(startNode, clamp(anchor.startOffset, 0, startNode.data.length));
  range.setEnd(endNode, clamp(anchor.endOffset, 0, endNode.data.length));
  return range;
};

export const rangeToNormalizedRects = (range: Range, container: HTMLElement): PdfRect[] => {
  const containerRect = container.getBoundingClientRect();
  if (!containerRect.width || !containerRect.height) {
    return [];
  }

  return Array.from(range.getClientRects())
    .map((rect) => ({
      x: (rect.left - containerRect.left) / containerRect.width,
      y: (rect.top - containerRect.top) / containerRect.height,
      width: rect.width / containerRect.width,
      height: rect.height / containerRect.height,
    }))
    .filter((rect) => rect.width > 0 && rect.height > 0);
};
