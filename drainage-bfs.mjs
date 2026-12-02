// Treat each mapped coordinate as a vertex and each consecutive pair as an undirected edge.
export function traceConnectedDrains(groups, pin) {
  const graph = new Map();
  const edges = [];
  const longitudeScale = Math.cos(pin.lat * Math.PI / 180);
  let start = null;
  let nearestDistance = Infinity;

  function vertex(point) {
    const [lon, lat] = point;
    const key = lon.toFixed(6) + ',' + lat.toFixed(6);
    if (!graph.has(key)) {
      graph.set(key, []);
      const distance = Math.hypot((lon - pin.lon) * longitudeScale, lat - pin.lat);
      if (distance < nearestDistance) {
        start = key;
        nearestDistance = distance;
      }
    }
    return key;
  }

  for (const [kind, lines] of Object.entries(groups)) {
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const from = vertex(line[i - 1]);
        const to = vertex(line[i]);
        if (from === to) continue;
        const edge = edges.length;
        edges.push({kind, line: [line[i - 1], line[i]]});
        graph.get(from).push({neighbor: to, edge});
        graph.get(to).push({neighbor: from, edge});
      }
    }
  }

  const connected = {};
  if (start === null) return {groups: connected, vertices: 0, segments: 0};

  // Breadth-first search: append at the back and read from the front of the queue.
  const queue = [start];
  const visited = new Set(queue);
  const visitedEdges = new Set();
  for (let front = 0; front < queue.length; front++) {
    for (const {neighbor, edge} of graph.get(queue[front])) {
      if (!visitedEdges.has(edge)) {
        visitedEdges.add(edge);
        const {kind, line} = edges[edge];
        (connected[kind] ??= []).push(line);
      }
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }

  return {groups: connected, vertices: visited.size, segments: visitedEdges.size};
}
