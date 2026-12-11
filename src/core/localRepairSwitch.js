// LEVEL_STUDIO_NO_LOCAL_REPAIR=1 switches the local (no-request) repairs off, so a recorded run can be replayed with and without them.
// The browser has no `process`; there the repairs are always on.
export const localRepairDisabled = () => !!globalThis.process?.env?.LEVEL_STUDIO_NO_LOCAL_REPAIR;

// LEVEL_STUDIO_NO_CONNECTIONS=1 (or, in the browser, globalThis.__LEVEL_STUDIO_NO_CONNECTIONS__ = true) switches the connection design off: the AI is
// not asked for `connections` and any it returns are ignored, so a request can be generated with and without it for comparison.
export const connectionsDisabled = () => !!(globalThis.process?.env?.LEVEL_STUDIO_NO_CONNECTIONS || globalThis.__LEVEL_STUDIO_NO_CONNECTIONS__);

// Stage lighting and backdrop finish (warm lights over the subject of a walled room, a lifted dark backdrop outdoors). In the browser,
// globalThis.__LEVEL_STUDIO_NO_AMBIENCE__ = true shows the stage without it, so the same stage can be compared before and after.
export const ambienceDisabled = () => !!(globalThis.process?.env?.LEVEL_STUDIO_NO_AMBIENCE || globalThis.__LEVEL_STUDIO_NO_AMBIENCE__);
