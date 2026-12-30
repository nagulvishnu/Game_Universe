import "./locations"; // registers the flattened zones and water basins inside the worker, matching the main thread
import { buildChunk, type ChunkRequest } from "./meshdata";

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ChunkRequest>) => void) | null;
  postMessage: (message: unknown, transfer: Transferable[]) => void;
};

scope.onmessage = (e) => {
  const data = buildChunk(e.data);
  scope.postMessage(data, [data.positions.buffer, data.normals.buffer, data.colors.buffer, data.indices.buffer, data.trees.buffer] as Transferable[]);
};
