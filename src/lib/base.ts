/** The folder the app is hosted in ("" at the root of a site, otherwise for example "/dayplanner").
    Next adds it to links and to its own files; files asked for by hand need it spelled out. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
