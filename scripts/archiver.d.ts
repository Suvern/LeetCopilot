declare module 'archiver' {
  import type { Writable } from 'node:stream';
  import type { ZlibOptions } from 'node:zlib';

  interface ArchiverInstance {
    pipe<T extends Writable>(destination: T): T;
    directory(dirpath: string, destpath: false | string): this;
    finalize(): Promise<void>;
    pointer(): number;
    on(event: 'error' | 'warning', listener: (error: Error) => void): this;
  }

  interface ArchiverOptions {
    zlib?: ZlibOptions;
  }

  export default function archiver(format: 'zip' | 'tar', options?: ArchiverOptions): ArchiverInstance;
}
