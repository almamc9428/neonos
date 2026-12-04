// GJS (GNOME JavaScript) modules. Typed loosely on purpose so the build
// needs no extra type packages; the GTK API is documented at docs.gtk.org.
declare module 'gi://*' { const m: any; export default m; }
declare module 'system' { const m: any; export default m; }
declare const TextDecoder: any;
declare const TextEncoder: any;
declare function logError(e: unknown, msg?: string): void;
declare function log(msg: string): void;
