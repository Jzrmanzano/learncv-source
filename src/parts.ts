// Cloudflare serves files of up to 25 MiB, so a larger model is stored as parts
// next to a small list of them (made by the scripts in scripts/). This joins the
// parts back into one download. OWL-ViT (finder.ts) and the interactive
// segmenter (vision.ts) both use it.

export interface Progress { loaded: number; total: number }

/** A model's list of parts: the whole file's size, then the parts' names, in order */
export interface PartList { size: number; parts: string[] }

/** Fetches a list of parts once, and later calls share it. After a failure the next call tries again. */
export function partList(url: string): () => Promise<PartList> {
  let list: Promise<PartList> | null = null;
  return () => {
    if (!list) {
      list = fetch(url).then(r => {
        if (!r.ok) throw new Error(`could not download the model's file list (HTTP ${r.status})`);
        return r.json() as Promise<PartList>;
      });
      list.catch(() => (list = null));
    }
    return list;
  };
}

/**
 * One response that streams `urls` one after another, as if they were one file.
 * Nothing downloads until the response is read.
 */
export function joined(urls: string[], total: number, onBytes: (loaded: number) => void): Response {
  let next = 0, loaded = 0;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        if (!reader) {
          if (next === urls.length) return controller.close();
          const url = urls[next++], res = await fetch(url);
          if (!res.ok || !res.body) throw new Error(`could not download ${url.split('/').pop()} (HTTP ${res.status})`);
          reader = res.body.getReader();
        }
        const chunk = await reader.read();
        if (chunk.done) {
          reader = null;
          continue;
        }
        loaded += chunk.value.length;
        onBytes(loaded);
        return controller.enqueue(chunk.value);
      }
    },
  }, { highWaterMark: 0 });
  return new Response(body, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(total) } });
}
