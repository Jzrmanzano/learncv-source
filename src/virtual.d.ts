// Made by the learncv-split-files plugin in vite.config.ts
declare module 'virtual:split-files' {
  interface SplitFile {
    /** Size of the joined file in bytes */
    size: number;
    /** The parts in order, as paths from the site's base */
    parts: string[];
  }
  const files: { ortWasm: SplitFile };
  export default files;
}
