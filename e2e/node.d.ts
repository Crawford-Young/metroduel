// The little of Node that the one-file spec uses. @types/node is not a dependency of this app.
declare module 'node:fs/promises' {
  export function copyFile(from: string, to: string): Promise<void>
  export function mkdtemp(prefix: string): Promise<string>
  export function readdir(path: string): Promise<string[]>
  export function readFile(path: string, encoding: 'utf8'): Promise<string>
  export function rm(
    path: string,
    options: { recursive: boolean; force: boolean },
  ): Promise<void>
  export function stat(path: string): Promise<{ size: number }>
  export function writeFile(path: string, data: string): Promise<void>
}
declare module 'node:os' {
  export function tmpdir(): string
}
declare module 'node:path' {
  export function join(...parts: string[]): string
}
declare module 'node:url' {
  export function pathToFileURL(path: string): { href: string }
}
