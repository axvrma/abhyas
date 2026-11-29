import { Component, OnDestroy, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface AlgoStep {
  line: number;
  explanation: string;
  items: Array<{ label: string; value: string | number; active?: boolean; highlight?: 'emerald' | 'amber' | 'red' }>;
  auxiliaryLabel: string;
  auxiliaryState: string;
}

export interface AlgoDefinition {
  id: string;
  name: string;
  category: string;
  defaultInput: string;
  inputHint: string;
  pseudocode: string[];
  buildSteps: (rawInput: string) => { steps: AlgoStep[]; error?: string };
}

function parseNumArray(raw: string, minLen = 2, maxLen = 16): number[] | null {
  const parts = raw
    .split(/[\s,]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map(Number);
  if (parts.length < minLen || parts.length > maxLen || parts.some((n) => Number.isNaN(n))) {
    return null;
  }
  return parts;
}

const ALGORITHMS: AlgoDefinition[] = [
  {
    id: 'two-pointers',
    name: 'Two Pointers (Pair Target Sum)',
    category: 'Linear Pointers',
    defaultInput: '1, 2, 4, 6, 8, 9, 14 | target=10',
    inputHint: 'Sorted numbers | target=N',
    pseudocode: [
      'l = 0, r = nums.length - 1',
      'while l < r:',
      '  sum = nums[l] + nums[r]',
      '  if sum == target: return [l, r]',
      '  if sum < target: l++ else r--',
    ],
    buildSteps: (raw) => {
      const [arrPart, targetPart] = raw.split('|');
      const nums = parseNumArray(arrPart || '');
      const targetMatch = (targetPart || '10').match(/-?\d+/);
      if (!nums || !targetMatch) return { steps: [], error: 'Provide sorted numbers and | target=N' };
      const sorted = [...nums].sort((a, b) => a - b);
      const target = Number(targetMatch[0]);
      const steps: AlgoStep[] = [];
      let l = 0;
      let r = sorted.length - 1;
      steps.push({
        line: 0,
        explanation: `Initialized l=0 (${sorted[l]}) and r=${r} (${sorted[r]}) targeting ${target}.`,
        items: sorted.map((v, idx) => ({ label: `[${idx}]`, value: v, active: idx === l || idx === r })),
        auxiliaryLabel: 'Pointers',
        auxiliaryState: `l=${l}, r=${r}, target=${target}`,
      });
      while (l < r) {
        const sum = sorted[l] + sorted[r];
        if (sum === target) {
          steps.push({
            line: 3,
            explanation: `nums[${l}] + nums[${r}] = ${sum} matches target ${target}!`,
            items: sorted.map((v, idx) => ({
              label: `[${idx}]`,
              value: v,
              active: idx === l || idx === r,
              highlight: idx === l || idx === r ? 'emerald' : undefined,
            })),
            auxiliaryLabel: 'Match Found',
            auxiliaryState: `[${l}, ${r}] -> ${sorted[l]} + ${sorted[r]} = ${target}`,
          });
          break;
        }
        const moveLeft = sum < target;
        steps.push({
          line: 4,
          explanation: `Sum ${sum} is ${moveLeft ? '<' : '>'} ${target}, so move ${moveLeft ? 'l++' : 'r--'}.`,
          items: sorted.map((v, idx) => ({
            label: `[${idx}]`,
            value: v,
            active: idx === l || idx === r,
            highlight: idx === l || idx === r ? 'amber' : undefined,
          })),
          auxiliaryLabel: 'Comparison',
          auxiliaryState: `l=${l}, r=${r}, sum=${sum}`,
        });
        if (moveLeft) l++;
        else r--;
      }
      return { steps };
    },
  },
  {
    id: 'sliding-window',
    name: 'Sliding Window (Max Sum Size K)',
    category: 'Windowing',
    defaultInput: '2, 1, 5, 1, 3, 2 | k=3',
    inputHint: 'Numbers | k=3',
    pseudocode: [
      'windowSum = 0, maxSum = -Infinity, l = 0',
      'for r from 0 to n - 1:',
      '  windowSum += nums[r]',
      '  if r >= k - 1:',
      '    maxSum = max(maxSum, windowSum); windowSum -= nums[l++]',
    ],
    buildSteps: (raw) => {
      const [arrPart, kPart] = raw.split('|');
      const nums = parseNumArray(arrPart || '');
      const k = Number((kPart || '3').match(/\d+/)?.[0] || 3);
      if (!nums || k < 1 || k > nums.length) return { steps: [], error: 'Invalid array or window size k' };
      const steps: AlgoStep[] = [];
      let sum = 0;
      let maxSum = -Infinity;
      let l = 0;
      for (let r = 0; r < nums.length; r++) {
        sum += nums[r];
        steps.push({
          line: 2,
          explanation: `Expanded right to r=${r} (val=${nums[r]}), window [${l}..${r}] sum=${sum}.`,
          items: nums.map((v, i) => ({
            label: `[${i}]`,
            value: v,
            active: i >= l && i <= r,
            highlight: i >= l && i <= r ? 'emerald' : undefined,
          })),
          auxiliaryLabel: 'Window State',
          auxiliaryState: `l=${l}, r=${r}, windowSum=${sum}, maxSum=${maxSum === -Infinity ? '—' : maxSum}`,
        });
        if (r >= k - 1) {
          maxSum = Math.max(maxSum, sum);
          const outgoing = nums[l];
          sum -= outgoing;
          l++;
          steps.push({
            line: 4,
            explanation: `Recorded maxSum=${maxSum} and slid left pointer out (removed ${outgoing}).`,
            items: nums.map((v, i) => ({
              label: `[${i}]`,
              value: v,
              active: i >= l && i <= r,
              highlight: i >= l && i <= r ? 'amber' : undefined,
            })),
            auxiliaryLabel: 'After Slide',
            auxiliaryState: `next l=${l}, windowSum=${sum}, maxSum=${maxSum}`,
          });
        }
      }
      return { steps };
    },
  },
  {
    id: 'binary-search',
    name: 'Binary Search',
    category: 'Searching',
    defaultInput: '3, 7, 11, 15, 19, 24, 31, 42 | target=19',
    inputHint: 'Sorted numbers | target=N',
    pseudocode: [
      'l = 0, r = n - 1',
      'while l <= r:',
      '  mid = l + floor((r - l) / 2)',
      '  if nums[mid] == target: return mid',
      '  if nums[mid] < target: l = mid + 1 else r = mid - 1',
    ],
    buildSteps: (raw) => {
      const [arrPart, tPart] = raw.split('|');
      const nums = parseNumArray(arrPart || '');
      const target = Number((tPart || '19').match(/-?\d+/)?.[0] ?? 19);
      if (!nums) return { steps: [], error: 'Provide sorted array | target=N' };
      const sorted = [...nums].sort((a, b) => a - b);
      const steps: AlgoStep[] = [];
      let l = 0;
      let r = sorted.length - 1;
      while (l <= r) {
        const mid = l + Math.floor((r - l) / 2);
        const hit = sorted[mid] === target;
        steps.push({
          line: hit ? 3 : 2,
          explanation: `Checked mid=${mid} (val=${sorted[mid]}) inside range [${l}..${r}].`,
          items: sorted.map((v, i) => ({
            label: `[${i}]`,
            value: v,
            active: i >= l && i <= r,
            highlight: i === mid ? (hit ? 'emerald' : 'amber') : undefined,
          })),
          auxiliaryLabel: 'Search Interval',
          auxiliaryState: `l=${l}, mid=${mid}, r=${r}, target=${target}`,
        });
        if (hit) break;
        if (sorted[mid] < target) l = mid + 1;
        else r = mid - 1;
      }
      return { steps };
    },
  },
  {
    id: 'sorting',
    name: 'Sorting (Insertion Sort)',
    category: 'Sorting',
    defaultInput: '9, 4, 7, 2, 5, 1',
    inputHint: 'Comma-separated numbers',
    pseudocode: [
      'for i = 1 to n - 1:',
      '  key = arr[i], j = i - 1',
      '  while j >= 0 and arr[j] > key:',
      '    arr[j + 1] = arr[j]; j--',
      '  arr[j + 1] = key',
    ],
    buildSteps: (raw) => {
      const arr = parseNumArray(raw);
      if (!arr) return { steps: [], error: 'Provide 2..16 integers.' };
      const a = [...arr];
      const steps: AlgoStep[] = [];
      for (let i = 1; i < a.length; i++) {
        const key = a[i];
        let j = i - 1;
        while (j >= 0 && a[j] > key) {
          a[j + 1] = a[j];
          j--;
        }
        a[j + 1] = key;
        steps.push({
          line: 4,
          explanation: `Inserted key=${key} into sorted prefix [0..${i}] at index ${j + 1}.`,
          items: a.map((v, idx) => ({
            label: `[${idx}]`,
            value: v,
            active: idx <= i,
            highlight: idx === j + 1 ? 'emerald' : undefined,
          })),
          auxiliaryLabel: 'Sorted Prefix',
          auxiliaryState: `i=${i}, key=${key}, placedAt=${j + 1}`,
        });
      }
      return { steps };
    },
  },
  {
    id: 'stack',
    name: 'Stack Operations (Valid Parentheses)',
    category: 'Stack',
    defaultInput: '({[]})',
    inputHint: 'Bracket string ()[]{}',
    pseudocode: [
      'stack = []',
      'for ch in s:',
      '  if ch is opening: stack.push(ch)',
      '  else if stack.pop() matches ch: continue',
      '  else return false',
    ],
    buildSteps: (raw) => {
      const s = raw.trim() || '({[]})';
      const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
      const stack: string[] = [];
      const steps: AlgoStep[] = [];
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if ('([{'.includes(ch)) {
          stack.push(ch);
          steps.push({
            line: 2,
            explanation: `Pushed opening bracket '${ch}' onto stack.`,
            items: s.split('').map((c, idx) => ({ label: `${idx}`, value: c, active: idx === i, highlight: idx === i ? 'emerald' : undefined })),
            auxiliaryLabel: 'Stack (bottom -> top)',
            auxiliaryState: `[ ${stack.join(' , ')} ]`,
          });
        } else {
          const popped = stack.pop();
          const ok = popped === pairs[ch];
          steps.push({
            line: ok ? 3 : 4,
            explanation: ok ? `Popped '${popped}' matching '${ch}'.` : `Mismatch for '${ch}' (top was '${popped ?? 'empty'}').`,
            items: s.split('').map((c, idx) => ({ label: `${idx}`, value: c, active: idx === i, highlight: ok ? 'emerald' : 'red' })),
            auxiliaryLabel: 'Stack (bottom -> top)',
            auxiliaryState: `[ ${stack.join(' , ')} ]`,
          });
          if (!ok) break;
        }
      }
      return { steps };
    },
  },
  {
    id: 'linked-list-reversal',
    name: 'In-Place Linked List Reversal',
    category: 'Linked List',
    defaultInput: '10, 20, 30, 40, 50',
    inputHint: 'Node values',
    pseudocode: [
      'prev = null, cur = head',
      'while cur != null:',
      '  next = cur.next',
      '  cur.next = prev',
      '  prev = cur; cur = next',
    ],
    buildSteps: (raw) => {
      const nodes = parseNumArray(raw) || [10, 20, 30, 40, 50];
      const steps: AlgoStep[] = [];
      for (let i = 0; i < nodes.length; i++) {
        const reversed = nodes.slice(0, i + 1).reverse();
        const remaining = nodes.slice(i + 1);
        steps.push({
          line: 3,
          explanation: `Reversed node ${nodes[i]} to point to ${i === 0 ? 'null' : nodes[i - 1]}.`,
          items: nodes.map((v, idx) => ({
            label: idx === i ? 'cur' : idx < i ? 'rev' : 'fwd',
            value: v,
            active: idx === i,
            highlight: idx <= i ? 'emerald' : undefined,
          })),
          auxiliaryLabel: 'List Links',
          auxiliaryState: `prev: ${reversed.join(' -> ')} -> null | rem: ${remaining.join(' -> ') || 'null'}`,
        });
      }
      return { steps };
    },
  },
  {
    id: 'tree-bfs',
    name: 'Tree BFS (Level Order)',
    category: 'Trees',
    defaultInput: '1, 2, 3, 4, 5, 6, 7',
    inputHint: 'Level-order binary tree array',
    pseudocode: [
      'queue = [root]',
      'while queue not empty:',
      '  levelSize = queue.length',
      '  pop levelSize nodes, enqueue children',
    ],
    buildSteps: (raw) => {
      const tree = parseNumArray(raw, 1, 15) || [1, 2, 3, 4, 5, 6, 7];
      const steps: AlgoStep[] = [];
      let q = [0];
      let level = 0;
      while (q.length > 0) {
        const next: number[] = [];
        for (const idx of q) {
          if (2 * idx + 1 < tree.length) next.push(2 * idx + 1);
          if (2 * idx + 2 < tree.length) next.push(2 * idx + 2);
        }
        steps.push({
          line: 3,
          explanation: `Visited Level ${level}: [${q.map((i) => tree[i]).join(', ')}].`,
          items: tree.map((v, i) => ({
            label: `n${i}`,
            value: v,
            active: q.includes(i),
            highlight: q.includes(i) ? 'emerald' : undefined,
          })),
          auxiliaryLabel: 'Next Queue',
          auxiliaryState: `[ ${next.map((i) => tree[i]).join(', ')} ]`,
        });
        q = next;
        level++;
      }
      return { steps };
    },
  },
  {
    id: 'tree-dfs',
    name: 'Tree DFS (Preorder Recursive)',
    category: 'Trees',
    defaultInput: '1, 2, 3, 4, 5, 6, 7',
    inputHint: 'Level-order binary tree array',
    pseudocode: [
      'dfs(node):',
      '  if !node return',
      '  visit(node)',
      '  dfs(node.left)',
      '  dfs(node.right)',
    ],
    buildSteps: (raw) => {
      const tree = parseNumArray(raw, 1, 15) || [1, 2, 3, 4, 5, 6, 7];
      const steps: AlgoStep[] = [];
      const visited: number[] = [];
      const dfs = (idx: number) => {
        if (idx >= tree.length) return;
        visited.push(tree[idx]);
        steps.push({
          line: 2,
          explanation: `DFS visited node ${tree[idx]} (index ${idx}).`,
          items: tree.map((v, i) => ({
            label: `n${i}`,
            value: v,
            active: i === idx,
            highlight: i === idx ? 'emerald' : visited.includes(v) ? 'amber' : undefined,
          })),
          auxiliaryLabel: 'Preorder Trace',
          auxiliaryState: `[ ${visited.join(' -> ')} ]`,
        });
        dfs(2 * idx + 1);
        dfs(2 * idx + 2);
      };
      dfs(0);
      return { steps };
    },
  },
  {
    id: 'graph-bfs',
    name: 'Graph BFS (Shortest Hop Path)',
    category: 'Graphs',
    defaultInput: '0-1, 0-2, 1-3, 2-4, 3-5, 4-5',
    inputHint: 'Edges u-v',
    pseudocode: [
      'queue = [0], visited = {0}',
      'while queue not empty:',
      '  u = queue.shift()',
      '  for v in adj[u]: if !visited[v]: visited.add(v); queue.push(v)',
    ],
    buildSteps: (raw) => {
      const adj = new Map<number, number[]>();
      for (const pair of raw.split(',')) {
        const [u, v] = pair.trim().split('-').map(Number);
        if (!Number.isNaN(u) && !Number.isNaN(v)) {
          adj.set(u, [...(adj.get(u) ?? []), v]);
          adj.set(v, [...(adj.get(v) ?? []), u]);
        }
      }
      const nodes = Array.from(adj.keys()).sort((a, b) => a - b);
      if (nodes.length === 0) return { steps: [], error: 'Enter edges like 0-1, 1-2' };
      const q = [nodes[0]];
      const visited = new Set([nodes[0]]);
      const order: number[] = [];
      const steps: AlgoStep[] = [];
      while (q.length) {
        const u = q.shift()!;
        order.push(u);
        for (const v of adj.get(u) ?? []) {
          if (!visited.has(v)) {
            visited.add(v);
            q.push(v);
          }
        }
        steps.push({
          line: 3,
          explanation: `Dequeued node ${u}, discovered neighbors [${(adj.get(u) ?? []).join(', ')}].`,
          items: nodes.map((n) => ({
            label: `V${n}`,
            value: order.includes(n) ? 'Done' : visited.has(n) ? 'Queued' : 'Unseen',
            active: n === u,
            highlight: n === u ? 'emerald' : visited.has(n) ? 'amber' : undefined,
          })),
          auxiliaryLabel: 'Queue & Order',
          auxiliaryState: `Order: [${order.join(',')}] | Queue: [${q.join(',')}]`,
        });
      }
      return { steps };
    },
  },
  {
    id: 'graph-dfs',
    name: 'Graph DFS',
    category: 'Graphs',
    defaultInput: '0-1, 0-2, 1-3, 2-4, 3-5',
    inputHint: 'Edges u-v',
    pseudocode: [
      'dfs(u):',
      '  visited.add(u)',
      '  for v in adj[u]:',
      '    if !visited.has(v): dfs(v)',
    ],
    buildSteps: (raw) => {
      const adj = new Map<number, number[]>();
      for (const pair of raw.split(',')) {
        const [u, v] = pair.trim().split('-').map(Number);
        if (!Number.isNaN(u) && !Number.isNaN(v)) {
          adj.set(u, [...(adj.get(u) ?? []), v]);
          adj.set(v, [...(adj.get(v) ?? []), u]);
        }
      }
      const nodes = Array.from(adj.keys()).sort((a, b) => a - b);
      if (nodes.length === 0) return { steps: [], error: 'Enter edges like 0-1, 1-2' };
      const visited = new Set<number>();
      const trace: number[] = [];
      const steps: AlgoStep[] = [];
      const dfs = (u: number) => {
        visited.add(u);
        trace.push(u);
        steps.push({
          line: 1,
          explanation: `Entered vertex ${u}; marking visited.`,
          items: nodes.map((n) => ({
            label: `V${n}`,
            value: visited.has(n) ? 'Visited' : 'Unseen',
            active: n === u,
            highlight: n === u ? 'emerald' : visited.has(n) ? 'amber' : undefined,
          })),
          auxiliaryLabel: 'DFS Trace',
          auxiliaryState: `[ ${trace.join(' -> ')} ]`,
        });
        for (const v of adj.get(u) ?? []) {
          if (!visited.has(v)) dfs(v);
        }
      };
      dfs(nodes[0]);
      return { steps };
    },
  },
  {
    id: 'dijkstra',
    name: 'Dijkstra Shortest Path',
    category: 'Weighted Graphs',
    defaultInput: '0-1:4, 0-2:1, 2-1:2, 1-3:1, 2-3:5',
    inputHint: 'Weighted edges u-v:w',
    pseudocode: [
      'dist[src] = 0, pq.push([0, src])',
      'while pq not empty:',
      '  [d, u] = pq.popMin()',
      '  for [v, w] in adj[u]: relax dist[v] = min(dist[v], d + w)',
    ],
    buildSteps: (raw) => {
      const adj = new Map<number, Array<[number, number]>>();
      for (const seg of raw.split(',')) {
        const m = seg.trim().match(/^(\d+)-(\d+):(\d+)$/);
        if (m) {
          const u = Number(m[1]), v = Number(m[2]), w = Number(m[3]);
          adj.set(u, [...(adj.get(u) ?? []), [v, w]]);
          if (!adj.has(v)) adj.set(v, []);
        }
      }
      const nodes = Array.from(adj.keys()).sort((a, b) => a - b);
      if (nodes.length === 0) return { steps: [], error: 'Format: 0-1:4, 0-2:1' };
      const dist = new Map<number, number>(nodes.map((n) => [n, n === nodes[0] ? 0 : Infinity]));
      const settled = new Set<number>();
      const steps: AlgoStep[] = [];
      for (let step = 0; step < nodes.length; step++) {
        const u = nodes
          .filter((n) => !settled.has(n))
          .sort((a, b) => (dist.get(a) ?? Infinity) - (dist.get(b) ?? Infinity))[0];
        if (u === undefined || dist.get(u) === Infinity) break;
        settled.add(u);
        for (const [v, w] of adj.get(u) ?? []) {
          const cand = (dist.get(u) ?? Infinity) + w;
          if (cand < (dist.get(v) ?? Infinity)) dist.set(v, cand);
        }
        steps.push({
          line: 3,
          explanation: `Settled node ${u} (dist=${dist.get(u)}) and relaxed outgoing edges.`,
          items: nodes.map((n) => ({
            label: `dist[${n}]`,
            value: dist.get(n) === Infinity ? '∞' : dist.get(n)!,
            active: n === u,
            highlight: n === u ? 'emerald' : settled.has(n) ? 'amber' : undefined,
          })),
          auxiliaryLabel: 'Settled Set',
          auxiliaryState: `{ ${Array.from(settled).join(', ')} }`,
        });
      }
      return { steps };
    },
  },
  {
    id: 'union-find',
    name: 'Union Find (Disjoint Set)',
    category: 'Connectivity',
    defaultInput: '0-1, 2-3, 1-2, 0-3',
    inputHint: 'Unions u-v',
    pseudocode: [
      'find(x): parent[x] == x ? x : parent[x] = find(parent[x])',
      'union(u, v):',
      '  ru = find(u), rv = find(v)',
      '  if ru == rv: cycle detected! else parent[rv] = ru',
    ],
    buildSteps: (raw) => {
      const parent = [0, 1, 2, 3, 4, 5];
      const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
      const steps: AlgoStep[] = [];
      for (const seg of raw.split(',')) {
        const [u, v] = seg.trim().split('-').map(Number);
        if (Number.isNaN(u) || Number.isNaN(v) || u > 5 || v > 5) continue;
        const ru = find(u), rv = find(v);
        const cycle = ru === rv;
        if (!cycle) parent[rv] = ru;
        steps.push({
          line: 3,
          explanation: cycle ? `union(${u},${v}): same root ${ru} -> Cycle detected!` : `union(${u},${v}): attached root ${rv} under ${ru}.`,
          items: parent.map((p, idx) => ({
            label: `node ${idx}`,
            value: `p=${p}`,
            active: idx === u || idx === v,
            highlight: cycle && (idx === u || idx === v) ? 'red' : idx === u || idx === v ? 'emerald' : undefined,
          })),
          auxiliaryLabel: 'Parent Array',
          auxiliaryState: `[ ${parent.join(', ')} ]`,
        });
      }
      return { steps };
    },
  },
  {
    id: 'fibonacci-dp',
    name: 'Fibonacci DP (1D Tabulation)',
    category: 'Dynamic Programming',
    defaultInput: '7',
    inputHint: 'n (2..15)',
    pseudocode: [
      'dp[0] = 0, dp[1] = 1',
      'for i = 2 to n:',
      '  dp[i] = dp[i - 1] + dp[i - 2]',
      'return dp[n]',
    ],
    buildSteps: (raw) => {
      const n = Math.min(15, Math.max(2, Number(raw.trim()) || 7));
      const dp = new Array<number>(n + 1).fill(0);
      dp[1] = 1;
      const steps: AlgoStep[] = [];
      for (let i = 2; i <= n; i++) {
        dp[i] = dp[i - 1] + dp[i - 2];
        steps.push({
          line: 2,
          explanation: `Computed dp[${i}] = dp[${i - 1}](${dp[i - 1]}) + dp[${i - 2}](${dp[i - 2]}) = ${dp[i]}.`,
          items: dp.map((v, idx) => ({
            label: `dp[${idx}]`,
            value: idx <= i ? v : '?',
            active: idx === i,
            highlight: idx === i ? 'emerald' : idx === i - 1 || idx === i - 2 ? 'amber' : undefined,
          })),
          auxiliaryLabel: 'Recurrence',
          auxiliaryState: `dp[${i}] = ${dp[i]}`,
        });
      }
      return { steps };
    },
  },
  {
    id: 'knapsack-dp',
    name: '0/1 Knapsack DP',
    category: 'Dynamic Programming',
    defaultInput: 'w=1,3,4 | v=15,20,30 | cap=4',
    inputHint: 'w=.. | v=.. | cap=N',
    pseudocode: [
      'dp[0..cap] = 0',
      'for each item (w, v):',
      '  for c = cap down to w:',
      '    dp[c] = max(dp[c], dp[c - w] + v)',
    ],
    buildSteps: (raw) => {
      const wMatch = raw.match(/w=([\d,\s]+)/)?.[1] || '1,3,4';
      const vMatch = raw.match(/v=([\d,\s]+)/)?.[1] || '15,20,30';
      const cap = Math.min(10, Math.max(1, Number(raw.match(/cap=(\d+)/)?.[1] || 4)));
      const weights = parseNumArray(wMatch, 1, 6) || [1, 3, 4];
      const values = parseNumArray(vMatch, 1, 6) || [15, 20, 30];
      const dp = new Array<number>(cap + 1).fill(0);
      const steps: AlgoStep[] = [];
      for (let i = 0; i < Math.min(weights.length, values.length); i++) {
        const w = weights[i], v = values[i];
        for (let c = cap; c >= w; c--) {
          dp[c] = Math.max(dp[c], dp[c - w] + v);
        }
        steps.push({
          line: 3,
          explanation: `Processed item #${i + 1} (weight=${w}, value=${v}) iterating capacity backwards.`,
          items: dp.map((val, c) => ({
            label: `cap=${c}`,
            value: val,
            highlight: val > 0 ? 'emerald' : undefined,
          })),
          auxiliaryLabel: '1D DP Table',
          auxiliaryState: `Best at cap=${cap}: ${dp[cap]}`,
        });
      }
      return { steps };
    },
  },
  {
    id: 'lcs-dp',
    name: 'Longest Common Subsequence (LCS)',
    category: 'String DP',
    defaultInput: 'abcde | ace',
    inputHint: 'stringA | stringB',
    pseudocode: [
      'for i = 1..m, j = 1..n:',
      '  if A[i-1] == B[j-1]: dp[i][j] = 1 + dp[i-1][j-1]',
      '  else: dp[i][j] = max(dp[i-1][j], dp[i][j-1])',
    ],
    buildSteps: (raw) => {
      const [aRaw, bRaw] = raw.split('|');
      const a = (aRaw || 'abcde').trim().slice(0, 8);
      const b = (bRaw || 'ace').trim().slice(0, 8);
      const m = a.length, n = b.length;
      const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
      const steps: AlgoStep[] = [];
      for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
          dp[i][j] = a[i - 1] === b[j - 1] ? 1 + dp[i - 1][j - 1] : Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
        steps.push({
          line: 1,
          explanation: `Completed row i=${i} (prefix "${a.slice(0, i)}" vs "${b}").`,
          items: dp[i].map((val, j) => ({
            label: j === 0 ? '∅' : b[j - 1],
            value: val,
            active: j === n,
            highlight: val > 0 ? 'emerald' : undefined,
          })),
          auxiliaryLabel: `Row ${i} DP`,
          auxiliaryState: `LCS("${a.slice(0, i)}", "${b}") = ${dp[i][n]}`,
        });
      }
      return { steps };
    },
  },
];

@Component({
  selector: 'ab-algo-visualizer',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <!-- Left: Algorithm Controls & State -->
      <div class="lg:col-span-8 ab-card p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold">Interactive Algorithm Visualizer</h2>
            <p class="text-xs text-[var(--ab-text-muted)]">15 foundational DSA algorithms driven by actual execution states.</p>
          </div>
          <select
            class="ab-input !w-auto text-xs"
            [ngModel]="selectedAlgoId()"
            (ngModelChange)="selectAlgo($event)"
            aria-label="Select algorithm"
          >
            @for (algo of algorithms; track algo.id) {
              <option [value]="algo.id">{{ algo.name }}</option>
            }
          </select>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <input
            type="text"
            class="ab-input flex-1 min-w-[200px] font-mono text-xs"
            [ngModel]="customInput()"
            (ngModelChange)="customInput.set($event)"
            [placeholder]="currentAlgo().inputHint"
            aria-label="Algorithm input"
          />
          <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="runBuild()">Load Input</button>
        </div>

        @if (errorMsg()) {
          <div class="p-2 rounded text-xs ab-badge-red">{{ errorMsg() }}</div>
        }

        <!-- Controls -->
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--ab-border)]">
          <div class="flex items-center gap-1.5">
            <button type="button" class="ab-btn text-xs" (click)="prev()" [disabled]="stepIdx() <= 0">Prev</button>
            <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="togglePlay()">
              {{ playing() ? 'Pause' : 'Play' }}
            </button>
            <button type="button" class="ab-btn text-xs" (click)="next()" [disabled]="stepIdx() >= steps().length - 1">Next</button>
            <button type="button" class="ab-btn text-xs" (click)="reset()">Reset</button>
          </div>

          <div class="flex items-center gap-2 text-xs text-[var(--ab-text-muted)]">
            <span>Step {{ steps().length ? stepIdx() + 1 : 0 }} / {{ steps().length }}</span>
            <label for="algo-speed">Speed</label>
            <select id="algo-speed" class="ab-input !w-auto !py-1 text-xs" [ngModel]="speedMs()" (ngModelChange)="speedMs.set(+$event)">
              <option [value]="1200">0.5x</option>
              <option [value]="700">1x</option>
              <option [value]="350">2x</option>
            </select>
          </div>
        </div>

        @if (currentStep(); as step) {
          <div class="p-3 rounded bg-[var(--ab-bg-subtle)] text-xs text-[var(--ab-text-primary)]">
            {{ step.explanation }}
          </div>

          <!-- Visual Data Structure State -->
          <div class="flex flex-wrap gap-2 py-2">
            @for (cell of step.items; track $index) {
              <div
                class="min-w-[56px] px-2.5 py-2 rounded border text-center transition-colors"
                [class.border-[var(--ab-accent)]]="cell.active"
                [class.border-[var(--ab-border)]]="!cell.active"
                [style.backgroundColor]="
                  cell.highlight === 'emerald'
                    ? 'var(--ab-emerald-bg)'
                    : cell.highlight === 'amber'
                      ? 'var(--ab-amber-bg)'
                      : cell.highlight === 'red'
                        ? 'var(--ab-red-bg)'
                        : 'var(--ab-bg-canvas)'
                "
              >
                <div class="text-[10px] text-[var(--ab-text-muted)] font-mono">{{ cell.label }}</div>
                <div class="text-sm font-mono font-semibold">{{ cell.value }}</div>
              </div>
            }
          </div>

          <div class="p-2.5 rounded border border-[var(--ab-border)] text-xs font-mono">
            <span class="text-[var(--ab-text-muted)]">{{ step.auxiliaryLabel }}:</span>
            <span class="ml-2 text-[var(--ab-text-primary)]">{{ step.auxiliaryState }}</span>
          </div>
        }

        <!-- Pseudocode Highlighter -->
        <div class="rounded border border-[var(--ab-border)] overflow-hidden">
          <div class="px-3 py-1.5 text-[11px] font-semibold bg-[var(--ab-bg-subtle)] border-b border-[var(--ab-border)]">
            Pseudocode Execution Trace
          </div>
          <pre class="p-3 text-xs font-mono overflow-x-auto m-0">@for (line of currentAlgo().pseudocode; track $index) {<div class="px-2 py-0.5 rounded" [class.bg-[var(--ab-accent-subtle)]]="currentStep() && currentStep()!.line === $index" [class.font-semibold]="currentStep() && currentStep()!.line === $index">{{ $index + 1 }}. {{ line }}</div>}</pre>
        </div>
      </div>

      <!-- Right: Manual Dry-Run Scratchpad -->
      <div class="lg:col-span-4 ab-card p-4 flex flex-col gap-3">
        <div>
          <h3 class="text-sm font-semibold">Manual Dry-Run Table</h3>
          <p class="text-xs text-[var(--ab-text-muted)]">Trace pointer states, stack frames, or DP transitions manually before coding.</p>
        </div>
        <div class="flex gap-1.5">
          <input
            type="text"
            class="ab-input text-xs font-mono"
            [(ngModel)]="dryStepCol"
            placeholder="Step / i"
            aria-label="Dry run step"
          />
          <input
            type="text"
            class="ab-input text-xs font-mono"
            [(ngModel)]="dryVarsCol"
            placeholder="l, r, stack, dp"
            aria-label="Dry run state"
          />
          <button type="button" class="ab-btn text-xs shrink-0" (click)="addDryRow()">Add</button>
        </div>
        <div class="ab-table-wrapper flex-1 max-h-[340px]">
          <table class="ab-table">
            <thead>
              <tr>
                <th>Step</th>
                <th>Variables / State</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of dryRows(); track $index) {
                <tr>
                  <td class="font-mono text-xs">{{ row.step }}</td>
                  <td class="font-mono text-xs">{{ row.state }}</td>
                  <td class="text-right">
                    <button type="button" class="text-xs text-[var(--ab-red)]" (click)="removeDryRow($index)">×</button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="3" class="text-xs text-[var(--ab-text-muted)] text-center py-4">
                    Add manual trace rows to verify invariants on paper-style tables.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class AlgoVisualizerComponent implements OnDestroy {
  readonly algorithms = ALGORITHMS;
  readonly selectedAlgoId = signal<string>(ALGORITHMS[0].id);
  readonly customInput = signal<string>(ALGORITHMS[0].defaultInput);
  readonly steps = signal<AlgoStep[]>([]);
  readonly stepIdx = signal<number>(0);
  readonly playing = signal<boolean>(false);
  readonly speedMs = signal<number>(700);
  readonly errorMsg = signal<string | null>(null);

  dryStepCol = '';
  dryVarsCol = '';
  readonly dryRows = signal<Array<{ step: string; state: string }>>([]);

  private timer: ReturnType<typeof setInterval> | null = null;

  readonly currentAlgo = computed(
    () => this.algorithms.find((a) => a.id === this.selectedAlgoId()) ?? this.algorithms[0],
  );
  readonly currentStep = computed(() => this.steps()[this.stepIdx()] ?? null);

  constructor() {
    this.runBuild();
  }

  selectAlgo(id: string) {
    this.pause();
    this.selectedAlgoId.set(id);
    this.customInput.set(this.currentAlgo().defaultInput);
    this.runBuild();
  }

  runBuild() {
    this.pause();
    const res = this.currentAlgo().buildSteps(this.customInput());
    this.errorMsg.set(res.error ?? null);
    this.steps.set(res.steps);
    this.stepIdx.set(0);
  }

  next() {
    if (this.stepIdx() < this.steps().length - 1) this.stepIdx.update((i) => i + 1);
    else this.pause();
  }

  prev() {
    if (this.stepIdx() > 0) this.stepIdx.update((i) => i - 1);
  }

  reset() {
    this.pause();
    this.stepIdx.set(0);
  }

  togglePlay() {
    if (this.playing()) {
      this.pause();
    } else {
      if (this.stepIdx() >= this.steps().length - 1) this.stepIdx.set(0);
      this.playing.set(true);
      this.timer = setInterval(() => this.next(), this.speedMs());
    }
  }

  pause() {
    this.playing.set(false);
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  addDryRow() {
    if (!this.dryStepCol.trim() && !this.dryVarsCol.trim()) return;
    this.dryRows.update((rows) => [
      ...rows,
      { step: this.dryStepCol.trim() || `S${rows.length + 1}`, state: this.dryVarsCol.trim() },
    ]);
    this.dryStepCol = '';
    this.dryVarsCol = '';
  }

  removeDryRow(idx: number) {
    this.dryRows.update((rows) => rows.filter((_, i) => i !== idx));
  }

  ngOnDestroy() {
    this.pause();
  }
}
