# EarthOS

Extract the ZIP. On Windows, double-click start-local.cmd, then open http://localhost:8765/ in your browser. The launcher uses Python 3. If the site is already running, refresh it instead.

## Demonstrate breadth-first search

1. Open Water Lab (`/bfs/`) and find Drainage records.
2. Click Bengaluru network to select Silk Board Junction, then press Esc to close the map.
3. Click Check this pin. When the nearby lines load, click Trace connected drains (BFS).
4. On the map, compare the connected trace with Show nearby lines. Close the map to see the BFS point and segment counts.

Open drainage-bfs.mjs and find the queue loop inside traceConnectedDrains. The starting point is the mapped coordinate closest to the pin. The algorithm reads vertices from the front of a FIFO queue, adds unvisited neighbors at the back, and uses a visited set so a loop in the network cannot cause repeated visits. It runs in O(V + E) time for V vertices and E edges in the nearby mapped graph.

This trace shows mapped connectivity. Drainage direction and hydraulic capacity require separate data.
