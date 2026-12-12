// The build (cli/build.mjs) replaces __SPECBOUND_VERSION__ with package.json's version.
// Running the source directly, without the build, reports a placeholder instead.
declare const __SPECBOUND_VERSION__: string;

export const VERSION: string =
  typeof __SPECBOUND_VERSION__ === "string" ? __SPECBOUND_VERSION__ : "0.0.0-source";
